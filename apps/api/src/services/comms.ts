import axios from 'axios';
import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export async function sendWhatsApp(phone: string, message: string): Promise<{ message_id: string }> {
  if (!phone) throw new Error('Phone number is required for WhatsApp');

  // Normalize Indian phone number
  const normalized = phone.replace(/\D/g, '');
  const to = normalized.startsWith('91') ? normalized : `91${normalized}`;

  const response = await axios.post(
    `${process.env.WHATSAPP_API_URL}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body: message },
    },
    {
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
    }
  );

  return { message_id: response.data.messages?.[0]?.id };
}

export async function sendEmail(to: string, subject: string, body: string): Promise<{ message_id: string }> {
  if (!to) throw new Error('Email address is required');

  const { data, error } = await resend.emails.send({
    from: process.env.EMAIL_FROM || 'noreply@kollectiq.in',
    to,
    subject,
    html: `<div style="font-family:sans-serif;max-width:600px;margin:auto">${body.replace(/\n/g, '<br>')}</div>`,
  });

  if (error) throw new Error(`Email send failed: ${error.message}`);
  return { message_id: data?.id || '' };
}
