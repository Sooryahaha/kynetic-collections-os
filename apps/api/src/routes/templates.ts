import { Router } from 'express';
import { AuthRequest } from '../middleware/auth';
import { supabase } from '../lib/supabase';
import { createError } from '../middleware/errorHandler';

const router = Router();

router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const { channel, template_type, language } = req.query;
    let query = supabase
      .from('message_templates')
      .select('*')
      .or(`business_id.is.null,business_id.eq.${req.user!.business_id}`)
      .eq('is_active', true);

    if (channel) query = query.eq('channel', channel);
    if (template_type) query = query.eq('template_type', template_type);
    if (language) query = query.eq('language', language);

    const { data, error } = await query.order('template_type');
    if (error) throw createError(error.message, 500);
    res.json(data);
  } catch (err) { next(err); }
});

router.post('/', async (req: AuthRequest, res, next) => {
  try {
    const { name, language, channel, template_type, subject, body, wa_template_id } = req.body;
    if (!name || !body || !channel || !template_type) {
      throw createError('name, body, channel, template_type are required', 400);
    }
    const { data, error } = await supabase
      .from('message_templates')
      .insert({ business_id: req.user!.business_id, name, language: language || 'en', channel, template_type, subject, body, wa_template_id })
      .select().single();

    if (error) throw createError(error.message, 500);
    res.status(201).json(data);
  } catch (err) { next(err); }
});

export default router;
