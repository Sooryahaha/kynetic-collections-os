import { Router } from 'express';
import { supabase } from '../lib/supabase';
import { emitEvent } from '../events/emitter';
import crypto from 'crypto';

const router = Router();

// ─── POST /webhooks/razorpay ──────────────────────────────────
router.post('/razorpay', async (req, res) => {
  try {
    const signature = req.headers['x-razorpay-signature'] as string;
    const body = req.body; // raw buffer
    const expectedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
      .update(body)
      .digest('hex');

    if (signature !== expectedSig) {
      return res.status(400).json({ error: 'Invalid signature' });
    }

    const event = JSON.parse(body.toString());
    if (event.event === 'payment_link.paid') {
      const notes = event.payload.payment_link.entity.notes;
      const invoice_id = notes?.invoice_id;
      const amount = event.payload.payment.entity.amount / 100;
      const utr = event.payload.payment.entity.acquirer_data?.utr;

      if (invoice_id) {
        await emitEvent('PAYMENT_RECEIVED_WEBHOOK', { invoice_id, amount, utr, source: 'razorpay' });
      }
    }
    res.json({ status: 'ok' });
  } catch (err) {
    console.error('Razorpay webhook error:', err);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// ─── GET /webhooks/whatsapp (verification) ────────────────────
router.get('/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});

// ─── POST /webhooks/whatsapp ──────────────────────────────────
router.post('/whatsapp', async (req, res) => {
  // WhatsApp sends JSON directly (not raw buffer here)
  const body = JSON.parse(req.body.toString());
  // Delegate to comms route handler logic — events handle async
  await emitEvent('WHATSAPP_WEBHOOK', { payload: body });
  res.sendStatus(200);
});

export default router;
