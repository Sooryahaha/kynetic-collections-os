import { Router } from 'express';
import { AuthRequest } from '../middleware/auth';
import { supabase } from '../lib/supabase';
import { createError } from '../middleware/errorHandler';
import { addDays, format, parseISO } from 'date-fns';

const router = Router();

// ─── GET /insights/cash-inflow ────────────────────────────────
router.get('/cash-inflow', async (req: AuthRequest, res, next) => {
  try {
    const businessId = req.user!.business_id;
    const { data, error } = await supabase
      .from('invoices')
      .select('amount_outstanding, due_date, clients(avg_payment_delay)')
      .eq('business_id', businessId)
      .neq('status', 'paid')
      .neq('status', 'written_off')
      .neq('status', 'disputed');

    if (error) throw createError(error.message, 500);

    const today = new Date();
    const buckets = { next_30: 0, next_60: 0, next_90: 0 };

    data?.forEach((inv: any) => {
      const avgDelay = inv.clients?.avg_payment_delay || 0;
      const expectedDate = addDays(parseISO(inv.due_date), avgDelay);
      const daysFromNow = Math.floor((expectedDate.getTime() - today.getTime()) / 86400000);
      const amt = Number(inv.amount_outstanding);
      if (daysFromNow <= 30) buckets.next_30 += amt;
      if (daysFromNow <= 60) buckets.next_60 += amt;
      if (daysFromNow <= 90) buckets.next_90 += amt;
    });

    res.json({ ...buckets, as_of: format(today, 'yyyy-MM-dd') });
  } catch (err) { next(err); }
});

// ─── GET /insights/collection-rate ────────────────────────────
router.get('/collection-rate', async (req: AuthRequest, res, next) => {
  try {
    const businessId = req.user!.business_id;
    const { data, error } = await supabase
      .from('invoices')
      .select('total_amount, amount_paid, status')
      .eq('business_id', businessId);

    if (error) throw createError(error.message, 500);

    const totals = data?.reduce((acc: any, inv: any) => {
      acc.billed += Number(inv.total_amount);
      acc.collected += Number(inv.amount_paid);
      if (inv.status === 'paid') acc.paid_count++;
      acc.total++;
      return acc;
    }, { billed: 0, collected: 0, paid_count: 0, total: 0 });

    res.json({
      collection_rate_pct: totals.billed > 0 ? ((totals.collected / totals.billed) * 100).toFixed(1) : 0,
      ...totals,
    });
  } catch (err) { next(err); }
});

export default router;
