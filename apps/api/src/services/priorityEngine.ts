import { supabase } from '../lib/supabase';
import { differenceInDays, parseISO } from 'date-fns';

interface InvoiceForScoring {
  id: string;
  due_date: string;
  amount_outstanding: number;
  clients: {
    avg_payment_delay: number;
    promise_reliability: number;
    response_rate: number;
  };
  promises_to_pay: { status: string }[];
  follow_ups: { response_received: boolean }[];
}

export function scoreSingleInvoice(inv: InvoiceForScoring): { score: number; breakdown: Record<string, number> } {
  const overdueDays = Math.max(0, differenceInDays(new Date(), parseISO(inv.due_date)));
  const normalizedAmount = Math.min(100, (Number(inv.amount_outstanding) / 500000) * 100);
  const delayScore = Math.min(100, (inv.clients?.avg_payment_delay || 0) / 120 * 100);
  const brokenPromises = (inv.promises_to_pay || []).filter(p => p.status === 'broken').length;
  const brokenScore = Math.min(100, brokenPromises * 25);
  const noResponseStreak = (inv.follow_ups || []).filter(f => !f.response_received).length;
  const noResponseScore = Math.min(100, noResponseStreak * 15);

  const score =
    (Math.min(100, overdueDays) * 0.35) +
    (normalizedAmount * 0.25) +
    (delayScore * 0.20) +
    (brokenScore * 0.15) +
    (noResponseScore * 0.05);

  return {
    score: parseFloat(score.toFixed(2)),
    breakdown: {
      overdue_days_factor: parseFloat((Math.min(100, overdueDays) * 0.35).toFixed(2)),
      amount_factor: parseFloat((normalizedAmount * 0.25).toFixed(2)),
      delay_history_factor: parseFloat((delayScore * 0.20).toFixed(2)),
      broken_promises_factor: parseFloat((brokenScore * 0.15).toFixed(2)),
      no_response_factor: parseFloat((noResponseScore * 0.05).toFixed(2)),
    },
  };
}

export async function computePriorityScores(businessId: string): Promise<void> {
  const { data: invoices, error } = await supabase
    .from('invoices')
    .select(`
      id, due_date, amount_outstanding,
      clients(avg_payment_delay, promise_reliability, response_rate),
      promises_to_pay(status),
      follow_ups(response_received)
    `)
    .eq('business_id', businessId)
    .in('status', ['overdue', 'sent', 'partial']);

  if (error || !invoices) return;

  const upserts = invoices.map((inv: any) => {
    const { score, breakdown } = scoreSingleInvoice(inv);
    return {
      invoice_id: inv.id,
      business_id: businessId,
      score,
      score_breakdown: breakdown,
      computed_at: new Date().toISOString(),
      included_in_queue: score > 20,
    };
  });

  // Upsert scores
  await supabase.from('priority_scores').upsert(upserts, { onConflict: 'invoice_id' });
}

export async function updateClientBehaviorScore(clientId: string, businessId: string): Promise<void> {
  const { data: invoices } = await supabase
    .from('invoices')
    .select('due_date, status, amount_outstanding')
    .eq('client_id', clientId)
    .eq('business_id', businessId)
    .eq('status', 'paid');

  const { data: payments } = await supabase
    .from('payments')
    .select('payment_date, invoice_id')
    .eq('client_id', clientId)
    .eq('business_id', businessId);

  const { data: promises } = await supabase
    .from('promises_to_pay')
    .select('status')
    .eq('client_id', clientId)
    .eq('business_id', businessId);

  const { data: followups } = await supabase
    .from('follow_ups')
    .select('response_received')
    .eq('client_id', clientId)
    .eq('business_id', businessId);

  const total = promises?.length || 0;
  const fulfilled = promises?.filter(p => p.status === 'fulfilled').length || 0;
  const promiseReliability = total > 0 ? fulfilled / total : 1.0;

  const totalFU = followups?.length || 0;
  const responded = followups?.filter(f => f.response_received).length || 0;
  const responseRate = totalFU > 0 ? responded / totalFU : 1.0;

  await supabase.from('clients').update({
    promise_reliability: parseFloat(promiseReliability.toFixed(2)),
    response_rate: parseFloat(responseRate.toFixed(2)),
    total_overdue_count: invoices?.length || 0,
  }).eq('id', clientId);
}
