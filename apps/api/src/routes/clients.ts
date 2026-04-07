import { Router } from 'express';
import { AuthRequest } from '../middleware/auth';
import { supabase } from '../lib/supabase';
import { createError } from '../middleware/errorHandler';

const router = Router();

// ─── GET /clients ─────────────────────────────────────────────
router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .eq('business_id', req.user!.business_id)
      .eq('is_active', true)
      .order('name');

    if (error) throw createError(error.message, 500);
    res.json(data);
  } catch (err) { next(err); }
});

// ─── GET /clients/:id ─────────────────────────────────────────
router.get('/:id', async (req: AuthRequest, res, next) => {
  try {
    const { data: client, error } = await supabase
      .from('clients')
      .select('*')
      .eq('id', req.params.id)
      .eq('business_id', req.user!.business_id)
      .single();

    if (error || !client) throw createError('Client not found', 404);

    const { data: invoices } = await supabase
      .from('invoices')
      .select('id, invoice_number, total_amount, amount_outstanding, status, due_date, aging_bucket')
      .eq('client_id', req.params.id)
      .eq('business_id', req.user!.business_id)
      .order('due_date', { ascending: false });

    res.json({ ...client, invoices });
  } catch (err) { next(err); }
});

// ─── POST /clients ────────────────────────────────────────────
router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const { name, gstin, pan, phone, email, address, payment_terms, language_pref } = req.body;
    if (!name) throw createError('name is required', 400);

    const { data, error } = await supabase
      .from('clients')
      .insert({
        business_id: req.user!.business_id,
        name, gstin, pan, phone, email, address,
        payment_terms: payment_terms || 30,
        language_pref: language_pref || 'en',
      })
      .select().single();

    if (error) throw createError(error.message, 500);
    res.status(201).json(data);
  } catch (err) { next(err); }
});

// ─── PATCH /clients/:id ───────────────────────────────────────
router.patch('/:id', async (req: AuthRequest, res, next) => {
  try {
    const allowed = ['name', 'gstin', 'pan', 'phone', 'email', 'address', 'payment_terms', 'language_pref', 'is_active'];
    const updates: Record<string, any> = {};
    for (const key of allowed) { if (key in req.body) updates[key] = req.body[key]; }

    const { data, error } = await supabase
      .from('clients')
      .update(updates)
      .eq('id', req.params.id)
      .eq('business_id', req.user!.business_id)
      .select().single();

    if (error) throw createError(error.message, 500);
    res.json(data);
  } catch (err) { next(err); }
});

// ─── GET /clients/:id/behavior ────────────────────────────────
router.get('/:id/behavior', async (req: AuthRequest, res, next) => {
  try {
    const { data: client } = await supabase
      .from('clients')
      .select('avg_payment_delay, promise_reliability, response_rate, total_overdue_count')
      .eq('id', req.params.id)
      .eq('business_id', req.user!.business_id)
      .single();

    if (!client) throw createError('Client not found', 404);

    const { data: invoices } = await supabase
      .from('invoices')
      .select('status, amount_outstanding, aging_bucket')
      .eq('client_id', req.params.id)
      .eq('business_id', req.user!.business_id);

    const stats = {
      ...client,
      total_invoices: invoices?.length ?? 0,
      open_invoices: invoices?.filter((i: any) => i.status !== 'paid').length ?? 0,
      total_outstanding: invoices?.reduce((s: number, i: any) => s + Number(i.amount_outstanding), 0) ?? 0,
    };

    res.json(stats);
  } catch (err) { next(err); }
});

export default router;
