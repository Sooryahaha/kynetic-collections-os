import { Router } from 'express';
import { AuthRequest } from '../middleware/auth';
import { supabase } from '../lib/supabase';
import { createError } from '../middleware/errorHandler';
import { z } from 'zod';
import { differenceInDays, parseISO } from 'date-fns';
import { emitEvent } from '../events/emitter';

const router = Router();

// ─── Validation Schemas ────────────────────────────────────────
const CreateInvoiceSchema = z.object({
  client_id: z.string().uuid(),
  invoice_number: z.string().min(1).max(100),
  invoice_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  total_amount: z.number().positive(),
  gst_amount: z.number().min(0).default(0),
  tds_amount: z.number().min(0).default(0),
  notes: z.string().optional(),
  external_ref: z.string().optional(),
});

function computeAgingBucket(dueDate: string): string {
  const days = differenceInDays(new Date(), parseISO(dueDate));
  if (days <= 0) return 'current';
  if (days <= 30) return '0_30';
  if (days <= 60) return '30_60';
  if (days <= 90) return '60_90';
  return '90_plus';
}

// ─── GET /invoices ─────────────────────────────────────────────
router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const { status, aging_bucket, client_id, page = '1', per_page = '20' } = req.query;
    const businessId = req.user!.business_id;
    const offset = (parseInt(page as string) - 1) * parseInt(per_page as string);

    let query = supabase
      .from('invoices')
      .select(`
        id, invoice_number, invoice_date, due_date, total_amount,
        gst_amount, tds_amount, net_payable, amount_paid,
        amount_outstanding, status, aging_bucket, notes, created_at,
        clients(id, name, phone, email),
        priority_scores(score)
      `, { count: 'exact' })
      .eq('business_id', businessId)
      .order('created_at', { ascending: false })
      .range(offset, offset + parseInt(per_page as string) - 1);

    if (status) query = query.eq('status', status);
    if (aging_bucket) query = query.eq('aging_bucket', aging_bucket);
    if (client_id) query = query.eq('client_id', client_id);

    const { data, error, count } = await query;
    if (error) throw createError(error.message, 500);

    res.json({ data, meta: { total: count, page: parseInt(page as string), per_page: parseInt(per_page as string) } });
  } catch (err) { next(err); }
});

// ─── GET /invoices/aging-summary ──────────────────────────────
router.get('/aging-summary', async (req: AuthRequest, res, next) => {
  try {
    const businessId = req.user!.business_id;
    const { data, error } = await supabase
      .from('invoices')
      .select('aging_bucket, amount_outstanding, status')
      .eq('business_id', businessId)
      .neq('status', 'paid')
      .neq('status', 'written_off');

    if (error) throw createError(error.message, 500);

    const summary = {
      current: 0, '0_30': 0, '30_60': 0, '60_90': 0, '90_plus': 0,
      total_outstanding: 0,
    };
    data?.forEach((inv: any) => {
      const bucket = inv.aging_bucket as keyof typeof summary;
      if (bucket in summary) (summary as any)[bucket] += Number(inv.amount_outstanding);
      summary.total_outstanding += Number(inv.amount_outstanding);
    });
    res.json(summary);
  } catch (err) { next(err); }
});

// ─── GET /invoices/:id ─────────────────────────────────────────
router.get('/:id', async (req: AuthRequest, res, next) => {
  try {
    const { data, error } = await supabase
      .from('invoices')
      .select(`
        *, clients(*),
        payments(*),
        follow_ups(*, created_at),
        promises_to_pay(*),
        invoice_events(*)
      `)
      .eq('id', req.params.id)
      .eq('business_id', req.user!.business_id)
      .single();

    if (error || !data) throw createError('Invoice not found', 404, 'NOT_FOUND');
    res.json(data);
  } catch (err) { next(err); }
});

// ─── POST /invoices ────────────────────────────────────────────
router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const parsed = CreateInvoiceSchema.safeParse(req.body);
    if (!parsed.success) throw createError(parsed.error.message, 400, 'VALIDATION_ERROR');
    const data = parsed.data;
    const businessId = req.user!.business_id;

    const netPayable = data.total_amount - data.tds_amount;
    const agingBucket = computeAgingBucket(data.due_date);
    const overdue = differenceInDays(new Date(), parseISO(data.due_date)) > 0;

    const { data: invoice, error } = await supabase
      .from('invoices')
      .insert({
        business_id: businessId,
        client_id: data.client_id,
        invoice_number: data.invoice_number,
        invoice_date: data.invoice_date,
        due_date: data.due_date,
        total_amount: data.total_amount,
        gst_amount: data.gst_amount,
        tds_amount: data.tds_amount,
        net_payable: netPayable,
        amount_outstanding: netPayable,
        status: overdue ? 'overdue' : 'sent',
        aging_bucket: agingBucket,
        notes: data.notes,
        external_ref: data.external_ref,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') throw createError('Invoice number already exists', 409, 'DUPLICATE_INVOICE');
      throw createError(error.message, 500);
    }

    // Emit event
    await emitEvent('INVOICE_CREATED', { invoice_id: invoice.id, business_id: businessId });
    if (overdue) await emitEvent('INVOICE_OVERDUE', { invoice_id: invoice.id, business_id: businessId });

    res.status(201).json(invoice);
  } catch (err) { next(err); }
});

// ─── PATCH /invoices/:id ───────────────────────────────────────
router.patch('/:id', async (req: AuthRequest, res, next) => {
  try {
    const allowedFields = ['status', 'notes', 'dispute_reason', 'due_date', 'tds_amount'];
    const updates: Record<string, any> = {};
    const prevStatus = req.body._prev_status;

    for (const key of allowedFields) {
      if (key in req.body) updates[key] = req.body[key];
    }

    if (updates.due_date) {
      updates.aging_bucket = computeAgingBucket(updates.due_date);
    }

    if (updates.status === 'disputed') {
      await emitEvent('INVOICE_DISPUTED', { invoice_id: req.params.id, business_id: req.user!.business_id });
    }

    const { data, error } = await supabase
      .from('invoices')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .eq('business_id', req.user!.business_id)
      .select()
      .single();

    if (error) throw createError(error.message, 500);
    res.json(data);
  } catch (err) { next(err); }
});

// ─── POST /invoices/import ─────────────────────────────────────
router.post('/import', async (req: AuthRequest, res, next) => {
  try {
    const invoices = req.body.invoices as any[];
    if (!Array.isArray(invoices) || invoices.length === 0) {
      throw createError('invoices array is required', 400, 'VALIDATION_ERROR');
    }

    const businessId = req.user!.business_id;
    const results = { created: 0, skipped: 0, errors: [] as string[] };

    for (const inv of invoices) {
      try {
        const netPayable = inv.total_amount - (inv.tds_amount || 0);
        const agingBucket = computeAgingBucket(inv.due_date);
        const overdue = differenceInDays(new Date(), parseISO(inv.due_date)) > 0;

        await supabase.from('invoices').insert({
          business_id: businessId,
          client_id: inv.client_id,
          invoice_number: inv.invoice_number,
          invoice_date: inv.invoice_date,
          due_date: inv.due_date,
          total_amount: inv.total_amount,
          gst_amount: inv.gst_amount || 0,
          tds_amount: inv.tds_amount || 0,
          net_payable: netPayable,
          amount_outstanding: netPayable - (inv.amount_paid || 0),
          amount_paid: inv.amount_paid || 0,
          status: overdue ? 'overdue' : 'sent',
          aging_bucket: agingBucket,
          external_ref: inv.external_ref,
        });
        results.created++;
      } catch (e: any) {
        if (e.code === '23505') results.skipped++;
        else results.errors.push(`${inv.invoice_number}: ${e.message}`);
      }
    }

    res.json(results);
  } catch (err) { next(err); }
});

export default router;
