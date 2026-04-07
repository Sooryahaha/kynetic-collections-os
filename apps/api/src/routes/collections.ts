import { Router } from 'express';
import { AuthRequest } from '../middleware/auth';
import { supabase } from '../lib/supabase';
import { createError } from '../middleware/errorHandler';
import { computePriorityScores } from '../services/priorityEngine';
import { emitEvent } from '../events/emitter';
import { z } from 'zod';

const router = Router();

// ─── GET /collections/queue — Today's Action Queue ────────────
router.get('/queue', async (req: AuthRequest, res, next) => {
  try {
    const businessId = req.user!.business_id;

    // Get open invoices not currently in a P2P
    const { data: invoices, error } = await supabase
      .from('invoices')
      .select(`
        id, invoice_number, total_amount, amount_outstanding, due_date,
        aging_bucket, status, notes,
        clients(id, name, phone, email, avg_payment_delay, promise_reliability, response_rate),
        priority_scores(score, score_breakdown, computed_at),
        promises_to_pay(id, status, promised_date)
      `)
      .eq('business_id', businessId)
      .in('status', ['overdue', 'sent', 'partial'])
      .order('created_at', { ascending: false });

    if (error) throw createError(error.message, 500);

    const today = new Date();
    const actions = (invoices || [])
      .filter((inv: any) => {
        // Suppress invoices with active P2P that hasn't expired
        const activeP2P = inv.promises_to_pay?.find(
          (p: any) => p.status === 'active' && new Date(p.promised_date) >= today
        );
        return !activeP2P;
      })
      .map((inv: any) => {
        const overdueDays = Math.max(
          0,
          Math.floor((today.getTime() - new Date(inv.due_date).getTime()) / 86400000)
        );
        const score = inv.priority_scores?.[0]?.score ?? 0;
        const brokenPromises = inv.promises_to_pay?.filter((p: any) => p.status === 'broken').length ?? 0;

        let suggestedAction = 'Send friendly reminder';
        let templateType = 'friendly';
        if (overdueDays > 30 || brokenPromises > 0) { suggestedAction = 'Send firm reminder'; templateType = 'firm'; }
        if (overdueDays > 45) { suggestedAction = 'Escalate — consider calling'; templateType = 'escalation'; }
        if (overdueDays > 60) { suggestedAction = 'Legal notice template'; templateType = 'legal'; }

        return {
          invoice_id: inv.id,
          invoice_number: inv.invoice_number,
          client_id: inv.clients?.id,
          client_name: inv.clients?.name,
          client_phone: inv.clients?.phone,
          amount_outstanding: inv.amount_outstanding,
          overdue_days: overdueDays,
          aging_bucket: inv.aging_bucket,
          priority_score: parseFloat(score.toFixed(1)),
          suggested_action: suggestedAction,
          suggested_template: templateType,
          has_broken_promise: brokenPromises > 0,
          response_rate: inv.clients?.response_rate,
        };
      })
      .sort((a: any, b: any) => b.priority_score - a.priority_score)
      .slice(0, 20);

    res.json({
      date: today.toISOString().split('T')[0],
      total_actions: actions.length,
      actions,
    });
  } catch (err) { next(err); }
});

// ─── POST /collections/follow-up ──────────────────────────────
const FollowUpSchema = z.object({
  invoice_id: z.string().uuid(),
  channel: z.enum(['whatsapp', 'email', 'sms']),
  template_type: z.enum(['friendly', 'reminder', 'firm', 'escalation', 'legal']),
  custom_message: z.string().optional(),
});

router.post('/follow-up', async (req: AuthRequest, res, next) => {
  try {
    const parsed = FollowUpSchema.safeParse(req.body);
    if (!parsed.success) throw createError(parsed.error.message, 400, 'VALIDATION_ERROR');
    const { invoice_id, channel, template_type, custom_message } = parsed.data;
    const businessId = req.user!.business_id;

    // Fetch invoice + client
    const { data: invoice, error } = await supabase
      .from('invoices')
      .select('*, clients(*)')
      .eq('id', invoice_id)
      .eq('business_id', businessId)
      .single();

    if (error || !invoice) throw createError('Invoice not found', 404, 'NOT_FOUND');
    if (invoice.status === 'disputed') throw createError('Cannot follow up on disputed invoice', 400, 'DISPUTED');

    // Emit to queue — worker handles actual send
    await emitEvent('SEND_FOLLOWUP', {
      invoice_id,
      business_id: businessId,
      client_id: invoice.client_id,
      channel,
      template_type,
      custom_message,
    });

    res.json({ queued: true, message: 'Follow-up queued for dispatch' });
  } catch (err) { next(err); }
});

// ─── GET /collections/follow-ups/:invoice_id ──────────────────
router.get('/follow-ups/:invoice_id', async (req: AuthRequest, res, next) => {
  try {
    const { data, error } = await supabase
      .from('follow_ups')
      .select('*')
      .eq('invoice_id', req.params.invoice_id)
      .eq('business_id', req.user!.business_id)
      .order('created_at', { ascending: false });

    if (error) throw createError(error.message, 500);
    res.json(data);
  } catch (err) { next(err); }
});

// ─── POST /collections/promise ────────────────────────────────
const P2PSchema = z.object({
  invoice_id: z.string().uuid(),
  promised_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  promised_amount: z.number().positive().optional(),
  notes: z.string().optional(),
});

router.post('/promise', async (req: AuthRequest, res, next) => {
  try {
    const parsed = P2PSchema.safeParse(req.body);
    if (!parsed.success) throw createError(parsed.error.message, 400, 'VALIDATION_ERROR');
    const businessId = req.user!.business_id;
    const { invoice_id, promised_date, promised_amount, notes } = parsed.data;

    const { data: inv } = await supabase
      .from('invoices')
      .select('client_id, amount_outstanding')
      .eq('id', invoice_id)
      .eq('business_id', businessId)
      .single();

    if (!inv) throw createError('Invoice not found', 404);

    const { data, error } = await supabase
      .from('promises_to_pay')
      .insert({
        invoice_id,
        client_id: inv.client_id,
        business_id: businessId,
        promised_date,
        promised_amount: promised_amount ?? inv.amount_outstanding,
        notes,
        logged_by: req.user!.id,
        status: 'active',
      })
      .select()
      .single();

    if (error) throw createError(error.message, 500);

    await emitEvent('PROMISE_CREATED', { promise_id: data.id, invoice_id, business_id: businessId, promised_date });
    res.status(201).json(data);
  } catch (err) { next(err); }
});

// ─── PATCH /collections/promise/:id ──────────────────────────
router.patch('/promise/:id', async (req: AuthRequest, res, next) => {
  try {
    const { status, notes } = req.body;
    const updates: any = { status };
    if (notes) updates.notes = notes;
    if (status === 'fulfilled') updates.fulfilled_at = new Date().toISOString();

    const { data, error } = await supabase
      .from('promises_to_pay')
      .update(updates)
      .eq('id', req.params.id)
      .eq('business_id', req.user!.business_id)
      .select()
      .single();

    if (error) throw createError(error.message, 500);
    res.json(data);
  } catch (err) { next(err); }
});

// ─── GET /collections/promises ────────────────────────────────
router.get('/promises', async (req: AuthRequest, res, next) => {
  try {
    const { data, error } = await supabase
      .from('promises_to_pay')
      .select('*, invoices(invoice_number, total_amount), clients(name, phone)')
      .eq('business_id', req.user!.business_id)
      .eq('status', 'active')
      .order('promised_date', { ascending: true });

    if (error) throw createError(error.message, 500);
    res.json(data);
  } catch (err) { next(err); }
});

export default router;
