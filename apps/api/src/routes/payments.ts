import { Router } from 'express';
import { AuthRequest } from '../middleware/auth';
import { supabase } from '../lib/supabase';
import { createError } from '../middleware/errorHandler';
import { razorpay } from '../lib/razorpay';
import { emitEvent } from '../events/emitter';
import { z } from 'zod';

const router = Router();

const LogPaymentSchema = z.object({
  invoice_id: z.string().uuid(),
  amount: z.number().positive(),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  payment_mode: z.enum(['upi', 'neft', 'rtgs', 'cheque', 'cash', 'other']),
  utr_number: z.string().optional(),
  notes: z.string().optional(),
});

// ─── POST /payments ───────────────────────────────────────────
router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const parsed = LogPaymentSchema.safeParse(req.body);
    if (!parsed.success) throw createError(parsed.error.message, 400, 'VALIDATION_ERROR');
    const { invoice_id, amount, payment_date, payment_mode, utr_number, notes } = parsed.data;
    const businessId = req.user!.business_id;

    const { data: invoice } = await supabase
      .from('invoices')
      .select('client_id, amount_outstanding, amount_paid, net_payable, status')
      .eq('id', invoice_id)
      .eq('business_id', businessId)
      .single();

    if (!invoice) throw createError('Invoice not found', 404);
    if (['paid', 'written_off'].includes(invoice.status)) {
      throw createError('Invoice is already closed', 400, 'ALREADY_PAID');
    }

    // Log payment record
    const { data: payment, error: payErr } = await supabase
      .from('payments')
      .insert({
        invoice_id, business_id: businessId, client_id: invoice.client_id,
        amount, payment_date, payment_mode, utr_number, notes,
        created_by: req.user!.id,
      })
      .select().single();

    if (payErr) throw createError(payErr.message, 500);

    const newAmountPaid = Number(invoice.amount_paid) + amount;
    const newOutstanding = Number(invoice.net_payable) - newAmountPaid;
    const newStatus = newOutstanding <= 0 ? 'paid' : (newAmountPaid > 0 ? 'partial' : invoice.status);

    await supabase.from('invoices').update({
      amount_paid: newAmountPaid,
      amount_outstanding: Math.max(0, newOutstanding),
      status: newStatus,
      updated_at: new Date().toISOString(),
    }).eq('id', invoice_id);

    if (newStatus === 'paid') {
      await emitEvent('INVOICE_PAID', { invoice_id, business_id: businessId, client_id: invoice.client_id });
    } else {
      await emitEvent('INVOICE_PARTIALLY_PAID', { invoice_id, business_id: businessId, amount_paid: amount });
    }

    // Log audit event
    await supabase.from('invoice_events').insert({
      invoice_id, business_id: businessId,
      event_type: newStatus === 'paid' ? 'PAYMENT_RECEIVED_FULL' : 'PAYMENT_RECEIVED_PARTIAL',
      event_data: { amount, payment_mode, utr_number, new_status: newStatus, outstanding: Math.max(0, newOutstanding) },
      actor_type: 'user', actor_id: req.user!.id,
    });

    res.status(201).json({ payment, invoice_status: newStatus, amount_outstanding: Math.max(0, newOutstanding) });
  } catch (err) { next(err); }
});

// ─── GET /payments ────────────────────────────────────────────
router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const { invoice_id, client_id } = req.query;
    let query = supabase
      .from('payments')
      .select('*, invoices(invoice_number), clients(name)')
      .eq('business_id', req.user!.business_id)
      .order('created_at', { ascending: false });

    if (invoice_id) query = query.eq('invoice_id', invoice_id);
    if (client_id) query = query.eq('client_id', client_id);

    const { data, error } = await query;
    if (error) throw createError(error.message, 500);
    res.json(data);
  } catch (err) { next(err); }
});

// ─── POST /payments/upi-link ──────────────────────────────────
router.post('/upi-link', async (req: AuthRequest, res, next) => {
  try {
    const { invoice_id } = req.body;
    if (!invoice_id) throw createError('invoice_id is required', 400);

    const { data: invoice } = await supabase
      .from('invoices')
      .select('*, clients(name, phone, email)')
      .eq('id', invoice_id)
      .eq('business_id', req.user!.business_id)
      .single();

    if (!invoice) throw createError('Invoice not found', 404);

    const paymentLink = await (razorpay.paymentLink as any).create({
      amount: Math.round(Number(invoice.amount_outstanding) * 100),
      currency: 'INR',
      accept_partial: false,
      description: `Payment for Invoice ${invoice.invoice_number}`,
      customer: {
        name: invoice.clients?.name,
        contact: invoice.clients?.phone,
        email: invoice.clients?.email,
      },
      notify: { sms: true, email: true },
      reminder_enable: true,
      notes: { invoice_id, invoice_number: invoice.invoice_number },
      callback_url: `${process.env.APP_URL}/payment/success`,
      callback_method: 'get',
    });

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await supabase.from('upi_payment_links').insert({
      invoice_id, business_id: req.user!.business_id,
      link_url: paymentLink.short_url,
      razorpay_link_id: paymentLink.id,
      amount: invoice.amount_outstanding,
      expires_at: expiresAt.toISOString(),
      status: 'active',
    });

    res.json({ link_url: paymentLink.short_url, razorpay_link_id: paymentLink.id });
  } catch (err) { next(err); }
});

// ─── GET /payments/unreconciled ───────────────────────────────
router.get('/unreconciled', async (req: AuthRequest, res, next) => {
  try {
    const { data, error } = await supabase
      .from('payments')
      .select('*')
      .eq('business_id', req.user!.business_id)
      .eq('is_verified', false)
      .is('invoice_id', null);

    if (error) throw createError(error.message, 500);
    res.json(data);
  } catch (err) { next(err); }
});

export default router;
