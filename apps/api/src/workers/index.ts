import { Worker, Job } from 'bullmq';
import { getRedis } from '../lib/redis';
import { supabase } from '../lib/supabase';
import { sendWhatsApp, sendEmail } from '../services/comms';
import { computePriorityScores, updateClientBehaviorScore } from '../services/priorityEngine';
import { differenceInDays, parseISO, format, addDays } from 'date-fns';

// ─── ESCALATION LADDER ────────────────────────────────────────
function getTemplateTypeForDay(overdueDays: number, brokenPromises: number): string {
  if (overdueDays >= 45 || brokenPromises >= 2) return 'escalation';
  if (overdueDays >= 20) return 'firm';
  if (overdueDays >= 10) return 'reminder';
  return 'friendly';
}

async function getTemplate(businessId: string, channel: string, templateType: string, language = 'en') {
  const { data } = await supabase
    .from('message_templates')
    .select('body, subject, wa_template_id')
    .or(`business_id.is.null,business_id.eq.${businessId}`)
    .eq('channel', channel)
    .eq('template_type', templateType)
    .eq('language', language)
    .eq('is_active', true)
    .limit(1)
    .single();
  return data;
}

function renderTemplate(body: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce(
    (msg, [k, v]) => msg.replace(new RegExp(`{{${k}}}`, 'g'), v),
    body
  );
}

// ─── MAIN EVENT PROCESSOR ─────────────────────────────────────
async function processEvent(job: Job): Promise<void> {
  const { type, data } = job.data;
  console.log(`[WORKER] Processing: ${type}`, data);

  switch (type) {
    // ── Invoice created → schedule first reminder ─────────────
    case 'INVOICE_CREATED': {
      await computePriorityScores(data.business_id);
      // Log event
      await supabase.from('invoice_events').insert({
        invoice_id: data.invoice_id, business_id: data.business_id,
        event_type: 'INVOICE_CREATED', event_data: data, actor_type: 'system',
      });
      break;
    }

    // ── Invoice overdue → auto-send Day-1 reminder ────────────
    case 'INVOICE_OVERDUE': {
      const { data: invoice } = await supabase
        .from('invoices')
        .select('*, clients(*)')
        .eq('id', data.invoice_id)
        .single();

      if (!invoice || invoice.status === 'disputed') break;

      const overdueDays = differenceInDays(new Date(), parseISO(invoice.due_date));
      const templateType = getTemplateTypeForDay(overdueDays, 0);
      const lang = invoice.clients?.language_pref || 'en';
      const channel = 'whatsapp';

      const tmpl = await getTemplate(data.business_id, channel, templateType, lang);
      if (!tmpl) break;

      const amountFormatted = `₹${Number(invoice.amount_outstanding).toLocaleString('en-IN')}`;
      const body = renderTemplate(tmpl.body, {
        client_name: invoice.clients?.name || 'Sir/Madam',
        amount: amountFormatted,
        invoice_number: invoice.invoice_number,
        due_date: format(parseISO(invoice.due_date), 'dd MMM yyyy'),
        overdue_days: String(overdueDays),
      });

      try {
        const result = await sendWhatsApp(invoice.clients?.phone, body);
        await supabase.from('follow_ups').insert({
          invoice_id: data.invoice_id, business_id: data.business_id,
          client_id: invoice.client_id, channel, template_type: templateType,
          message_body: body, status: 'sent',
          sent_at: new Date().toISOString(), wa_message_id: result.message_id,
        });
      } catch (err) {
        console.error('[WORKER] WhatsApp failed, falling back to email:', err);
        const emailTmpl = await getTemplate(data.business_id, 'email', templateType, lang);
        if (emailTmpl && invoice.clients?.email) {
          const emailBody = renderTemplate(emailTmpl.body, {
            client_name: invoice.clients?.name, amount: amountFormatted,
            invoice_number: invoice.invoice_number,
            due_date: format(parseISO(invoice.due_date), 'dd MMM yyyy'),
            overdue_days: String(overdueDays),
          });
          await sendEmail(invoice.clients.email, emailTmpl.subject || `Payment Reminder — ${invoice.invoice_number}`, emailBody);
          await supabase.from('follow_ups').insert({
            invoice_id: data.invoice_id, business_id: data.business_id,
            client_id: invoice.client_id, channel: 'email', template_type: templateType,
            message_body: emailBody, status: 'sent', sent_at: new Date().toISOString(),
          });
        }
      }

      await supabase.from('invoice_events').insert({
        invoice_id: data.invoice_id, business_id: data.business_id,
        event_type: 'INVOICE_OVERDUE', event_data: { overdue_days: overdueDays }, actor_type: 'system',
      });
      break;
    }

    // ── Manual follow-up send ─────────────────────────────────
    case 'SEND_FOLLOWUP': {
      const { invoice_id, business_id, client_id, channel, template_type, custom_message } = data;
      const { data: invoice } = await supabase
        .from('invoices')
        .select('*, clients(*)')
        .eq('id', invoice_id).single();

      if (!invoice) break;

      let body = custom_message;
      if (!body) {
        const lang = invoice.clients?.language_pref || 'en';
        const tmpl = await getTemplate(business_id, channel, template_type, lang);
        if (tmpl) {
          const amountFormatted = `₹${Number(invoice.amount_outstanding).toLocaleString('en-IN')}`;
          const overdueDays = differenceInDays(new Date(), parseISO(invoice.due_date));
          body = renderTemplate(tmpl.body, {
            client_name: invoice.clients?.name || 'Sir/Madam',
            amount: amountFormatted,
            invoice_number: invoice.invoice_number,
            due_date: format(parseISO(invoice.due_date), 'dd MMM yyyy'),
            overdue_days: String(Math.max(0, overdueDays)),
          });
        }
      }
      if (!body) break;

      let waMessageId: string | undefined;
      if (channel === 'whatsapp') {
        const r = await sendWhatsApp(invoice.clients?.phone, body);
        waMessageId = r.message_id;
      } else if (channel === 'email') {
        await sendEmail(invoice.clients?.email, `Payment Reminder — ${invoice.invoice_number}`, body);
      }

      await supabase.from('follow_ups').insert({
        invoice_id, business_id, client_id, channel, template_type,
        message_body: body, status: 'sent',
        sent_at: new Date().toISOString(), wa_message_id: waMessageId,
      });
      break;
    }

    // ── Payment received → stop reminders + update scores ─────
    case 'INVOICE_PAID': {
      const { invoice_id, business_id, client_id } = data;
      await supabase.from('invoices').update({ updated_at: new Date().toISOString() }).eq('id', invoice_id);
      await supabase.from('promises_to_pay').update({ status: 'fulfilled', fulfilled_at: new Date().toISOString() })
        .eq('invoice_id', invoice_id).eq('status', 'active');
      await supabase.from('invoice_events').insert({
        invoice_id, business_id, event_type: 'INVOICE_PAID', event_data: data, actor_type: 'system',
      });
      await updateClientBehaviorScore(client_id, business_id);
      await computePriorityScores(business_id);
      break;
    }

    // ── Partial payment → recalculate scores ──────────────────
    case 'INVOICE_PARTIALLY_PAID': {
      await computePriorityScores(data.business_id);
      await supabase.from('invoice_events').insert({
        invoice_id: data.invoice_id, business_id: data.business_id,
        event_type: 'PAYMENT_RECEIVED_PARTIAL', event_data: data, actor_type: 'system',
      });
      break;
    }

    // ── Disputed → log + stop automation ─────────────────────
    case 'INVOICE_DISPUTED': {
      await supabase.from('invoice_events').insert({
        invoice_id: data.invoice_id, business_id: data.business_id,
        event_type: 'INVOICE_DISPUTED', event_data: data, actor_type: 'user',
      });
      break;
    }

    // ── Promise created → schedule pre-reminder ───────────────
    case 'PROMISE_CREATED': {
      const { promise_id, invoice_id, business_id, promised_date } = data;
      const reminderDate = addDays(parseISO(promised_date), -2);
      const now = new Date();
      const delay = reminderDate.getTime() - now.getTime();

      if (delay > 0) {
        // Schedule a delayed job for promise reminder
        const { Queue } = await import('bullmq');
        const { getRedis } = await import('../lib/redis');
        const q = new Queue('kollectiq-events', { connection: getRedis() });
        await q.add('PROMISE_DUE', { type: 'PROMISE_DUE', data: { promise_id, invoice_id, business_id }, ts: new Date().toISOString() }, { delay });
      }
      await supabase.from('invoice_events').insert({
        invoice_id, business_id, event_type: 'PROMISE_CREATED',
        event_data: { promise_id, promised_date }, actor_type: 'user',
      });
      break;
    }

    // ── Promise due → send reminder ───────────────────────────
    case 'PROMISE_DUE': {
      const { promise_id, invoice_id, business_id } = data;
      const { data: promise } = await supabase
        .from('promises_to_pay')
        .select('*, invoices(*, clients(*))')
        .eq('id', promise_id).single();

      if (!promise || promise.status !== 'active') break;

      const invoice = promise.invoices;
      const body = `Hi ${invoice.clients?.name}, this is a reminder that you committed to paying ₹${Number(promise.promised_amount).toLocaleString('en-IN')} for invoice ${invoice.invoice_number} by ${format(parseISO(promise.promised_date), 'dd MMM yyyy')}. Please complete the payment. Thank you.`;

      await sendWhatsApp(invoice.clients?.phone, body);
      await supabase.from('promises_to_pay').update({ reminder_sent: true }).eq('id', promise_id);
      break;
    }

    // ── Razorpay webhook payment → auto reconcile ─────────────
    case 'PAYMENT_RECEIVED_WEBHOOK': {
      const { invoice_id, amount, utr } = data;
      const { data: invoice } = await supabase
        .from('invoices')
        .select('client_id, amount_outstanding, amount_paid, net_payable, business_id, status')
        .eq('id', invoice_id).single();

      if (!invoice || invoice.status === 'paid') break;

      const newPaid = Number(invoice.amount_paid) + amount;
      const newOutstanding = Number(invoice.net_payable) - newPaid;
      const newStatus = newOutstanding <= 0 ? 'paid' : 'partial';

      await supabase.from('invoices').update({
        amount_paid: newPaid, amount_outstanding: Math.max(0, newOutstanding),
        status: newStatus, updated_at: new Date().toISOString(),
      }).eq('id', invoice_id);

      await supabase.from('payments').insert({
        invoice_id, business_id: invoice.business_id, client_id: invoice.client_id,
        amount, payment_date: format(new Date(), 'yyyy-MM-dd'),
        payment_mode: 'upi', utr_number: utr, is_verified: true,
      });

      if (newStatus === 'paid') {
        await supabase.from('promises_to_pay').update({ status: 'fulfilled', fulfilled_at: new Date().toISOString() })
          .eq('invoice_id', invoice_id).eq('status', 'active');
      }
      await updateClientBehaviorScore(invoice.client_id, invoice.business_id);
      break;
    }

    default:
      console.log(`[WORKER] Unhandled event type: ${type}`);
  }
}

// ─── START WORKERS ────────────────────────────────────────────
export async function startWorkers(): Promise<void> {
  const worker = new Worker('kollectiq-events', processEvent, {
    connection: getRedis(),
    concurrency: 5,
  });

  worker.on('completed', job => console.log(`[WORKER] ✅ ${job.name} completed`));
  worker.on('failed', (job, err) => console.error(`[WORKER] ❌ ${job?.name} failed:`, err.message));

  // ── Daily priority recalculation cron ─────────────────────
  const { Queue } = await import('bullmq');
  const scheduler = new Queue('kollectiq-cron', { connection: getRedis() });

  // Run aging bucket update every day at midnight IST (18:30 UTC)
  const agingWorker = new Worker('kollectiq-cron', async (job) => {
    if (job.name === 'daily-aging-update') {
      const { data: businesses } = await supabase.from('businesses').select('id');
      for (const biz of businesses || []) {
        await computePriorityScores(biz.id);

        // Check for broken promises
        const today = format(new Date(), 'yyyy-MM-dd');
        const { data: brokenPromises } = await supabase
          .from('promises_to_pay')
          .select('*, invoices(*, clients(*))')
          .eq('business_id', biz.id)
          .eq('status', 'active')
          .lte('promised_date', today);

        for (const p of brokenPromises || []) {
          await supabase.from('promises_to_pay').update({ status: 'broken' }).eq('id', p.id);
          await supabase.from('invoice_events').insert({
            invoice_id: p.invoice_id, business_id: biz.id,
            event_type: 'PROMISE_BROKEN', event_data: { promise_id: p.id }, actor_type: 'system',
          });
          await updateClientBehaviorScore(p.client_id, biz.id);
        }

        // Update aging buckets
        const { data: invoices } = await supabase
          .from('invoices')
          .select('id, due_date')
          .eq('business_id', biz.id)
          .neq('status', 'paid');

        for (const inv of invoices || []) {
          const days = differenceInDays(new Date(), parseISO(inv.due_date));
          let bucket = 'current';
          if (days > 0 && days <= 30) bucket = '0_30';
          else if (days <= 60) bucket = '30_60';
          else if (days <= 90) bucket = '60_90';
          else if (days > 90) bucket = '90_plus';

          await supabase.from('invoices').update({
            aging_bucket: bucket,
            status: days > 0 ? 'overdue' : undefined,
          }).eq('id', inv.id).neq('status', 'paid').neq('status', 'disputed');
        }
      }
    }
  }, { connection: getRedis() });

  // Schedule daily cron
  await scheduler.add('daily-aging-update', {}, {
    repeat: { pattern: '30 18 * * *' }, // 00:00 IST daily
    removeOnComplete: true,
  });

  console.log('✅ Cron scheduler started (daily aging update at 00:00 IST)');
}
