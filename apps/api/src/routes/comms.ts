import { Router } from 'express';
import { AuthRequest } from '../middleware/auth';
import { supabase } from '../lib/supabase';
import { createError } from '../middleware/errorHandler';
import { sendWhatsApp, sendEmail } from '../services/comms';
import { z } from 'zod';

const router = Router();

const SendSchema = z.object({
  invoice_id: z.string().uuid(),
  channel: z.enum(['whatsapp', 'email']),
  template_id: z.string().uuid().optional(),
  message_body: z.string().optional(),
});

// ─── POST /comms/send ─────────────────────────────────────────
router.post('/send', async (req: AuthRequest, res, next) => {
  try {
    const parsed = SendSchema.safeParse(req.body);
    if (!parsed.success) throw createError(parsed.error.message, 400, 'VALIDATION_ERROR');
    const { invoice_id, channel, template_id, message_body } = parsed.data;
    const businessId = req.user!.business_id;

    const { data: invoice } = await supabase
      .from('invoices')
      .select('*, clients(*)')
      .eq('id', invoice_id)
      .eq('business_id', businessId)
      .single();

    if (!invoice) throw createError('Invoice not found', 404);
    if (invoice.status === 'disputed') throw createError('Cannot message on disputed invoice', 400);

    let body = message_body;
    if (!body && template_id) {
      const { data: tmpl } = await supabase.from('message_templates').select('body').eq('id', template_id).single();
      body = tmpl?.body
        ?.replace('{{client_name}}', invoice.clients?.name)
        ?.replace('{{amount}}', `₹${Number(invoice.amount_outstanding).toLocaleString('en-IN')}`)
        ?.replace('{{invoice_number}}', invoice.invoice_number)
        ?.replace('{{due_date}}', invoice.due_date);
    }

    if (!body) throw createError('Message body or template_id is required', 400);

    let result: any;
    if (channel === 'whatsapp') {
      result = await sendWhatsApp(invoice.clients?.phone, body);
    } else {
      result = await sendEmail(invoice.clients?.email, `Payment Reminder — ${invoice.invoice_number}`, body);
    }

    // Log to follow_ups
    await supabase.from('follow_ups').insert({
      invoice_id, business_id: businessId, client_id: invoice.client_id,
      channel, message_body: body, status: 'sent',
      sent_at: new Date().toISOString(),
      wa_message_id: result?.message_id,
      template_type: req.body.template_type || 'reminder',
    });

    res.json({ sent: true, channel, message_id: result?.message_id });
  } catch (err) { next(err); }
});

// ─── GET /comms/log/:invoice_id ───────────────────────────────
router.get('/log/:invoice_id', async (req: AuthRequest, res, next) => {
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

// ─── POST /comms/webhook/whatsapp ─────────────────────────────
router.post('/webhook/whatsapp', async (req, res, next) => {
  try {
    const body = req.body;
    // Handle delivery status updates
    if (body?.entry?.[0]?.changes?.[0]?.value?.statuses) {
      const statuses = body.entry[0].changes[0].value.statuses;
      for (const s of statuses) {
        await supabase.from('follow_ups')
          .update({ status: s.status === 'read' ? 'read' : 'delivered' })
          .eq('wa_message_id', s.id);
      }
    }
    // Handle incoming replies
    if (body?.entry?.[0]?.changes?.[0]?.value?.messages) {
      const messages = body.entry[0].changes[0].value.messages;
      for (const msg of messages) {
        if (msg.type === 'text') {
          const text = msg.text.body.toLowerCase();
          // Basic NLP classification
          let responseType = 'other';
          if (/pay|paid|transfer|sent|done|credit/i.test(text)) responseType = 'payment_claim';
          if (/week|next|later|tomorrow|soon|date|by/i.test(text)) responseType = 'promise';
          if (/dispute|wrong|incorrect|not my/i.test(text)) responseType = 'dispute';

          await supabase.from('follow_ups')
            .update({
              response_received: true,
              response_text: msg.text.body,
              response_at: new Date().toISOString(),
            })
            .eq('wa_message_id', msg.context?.id);

          // Log to invoice_events
          await supabase.from('invoice_events').insert({
            event_type: 'CLIENT_REPLIED',
            event_data: { text: msg.text.body, from: msg.from, classified_as: responseType },
            actor_type: 'client',
          });
        }
      }
    }
    res.json({ status: 'ok' });
  } catch (err) { next(err); }
});

export default router;
