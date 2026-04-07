-- ============================================================
-- KollectIQ — PostgreSQL Schema
-- Run this in Supabase SQL Editor
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── BUSINESSES ───────────────────────────────────────────────
CREATE TABLE businesses (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name              VARCHAR(255) NOT NULL,
  gstin             VARCHAR(15),
  pan               VARCHAR(10),
  phone             VARCHAR(15),
  email             VARCHAR(255),
  timezone          VARCHAR(50) DEFAULT 'Asia/Kolkata',
  subscription_tier VARCHAR(20) DEFAULT 'starter' CHECK (subscription_tier IN ('starter','growth','pro')),
  subscription_end  TIMESTAMPTZ,
  settings          JSONB DEFAULT '{}',
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

-- ─── USERS ───────────────────────────────────────────────────
CREATE TABLE users (
  id          UUID PRIMARY KEY,  -- matches Supabase auth.users.id
  business_id UUID REFERENCES businesses(id) ON DELETE CASCADE,
  name        VARCHAR(255),
  phone       VARCHAR(15),
  email       VARCHAR(255),
  role        VARCHAR(20) DEFAULT 'staff' CHECK (role IN ('owner','admin','staff')),
  is_active   BOOLEAN DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ─── CLIENTS ─────────────────────────────────────────────────
CREATE TABLE clients (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id         UUID REFERENCES businesses(id) ON DELETE CASCADE,
  name                VARCHAR(255) NOT NULL,
  gstin               VARCHAR(15),
  pan                 VARCHAR(10),
  phone               VARCHAR(15),
  email               VARCHAR(255),
  address             TEXT,
  payment_terms       INTEGER DEFAULT 30,
  language_pref       VARCHAR(10) DEFAULT 'en',
  avg_payment_delay   INTEGER DEFAULT 0,
  promise_reliability FLOAT DEFAULT 1.0,
  response_rate       FLOAT DEFAULT 1.0,
  total_overdue_count INTEGER DEFAULT 0,
  is_active           BOOLEAN DEFAULT TRUE,
  created_at          TIMESTAMPTZ DEFAULT NOW()
);

-- ─── INVOICES ────────────────────────────────────────────────
CREATE TABLE invoices (
  id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id        UUID REFERENCES businesses(id) ON DELETE CASCADE,
  client_id          UUID REFERENCES clients(id),
  invoice_number     VARCHAR(100) NOT NULL,
  invoice_date       DATE NOT NULL,
  due_date           DATE NOT NULL,
  total_amount       NUMERIC(14,2) NOT NULL,
  gst_amount         NUMERIC(14,2) DEFAULT 0,
  tds_amount         NUMERIC(14,2) DEFAULT 0,
  net_payable        NUMERIC(14,2),
  amount_paid        NUMERIC(14,2) DEFAULT 0,
  amount_outstanding NUMERIC(14,2),
  status             VARCHAR(20) DEFAULT 'sent' CHECK (status IN ('draft','sent','overdue','partial','paid','disputed','written_off')),
  aging_bucket       VARCHAR(20) DEFAULT 'current' CHECK (aging_bucket IN ('current','0_30','30_60','60_90','90_plus')),
  currency           VARCHAR(3) DEFAULT 'INR',
  notes              TEXT,
  attachment_url     TEXT,
  external_ref       VARCHAR(255),
  dispute_reason     TEXT,
  is_duplicate_flag  BOOLEAN DEFAULT FALSE,
  created_at         TIMESTAMPTZ DEFAULT NOW(),
  updated_at         TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(business_id, invoice_number)
);

-- Auto-compute net_payable and amount_outstanding
CREATE OR REPLACE FUNCTION compute_invoice_amounts()
RETURNS TRIGGER AS $$
BEGIN
  NEW.net_payable := NEW.total_amount - NEW.tds_amount;
  IF NEW.amount_outstanding IS NULL THEN
    NEW.amount_outstanding := NEW.net_payable - NEW.amount_paid;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER invoice_amounts_trigger
BEFORE INSERT OR UPDATE ON invoices
FOR EACH ROW EXECUTE FUNCTION compute_invoice_amounts();

-- ─── PAYMENTS ────────────────────────────────────────────────
CREATE TABLE payments (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id    UUID REFERENCES invoices(id),
  business_id   UUID REFERENCES businesses(id) ON DELETE CASCADE,
  client_id     UUID REFERENCES clients(id),
  amount        NUMERIC(14,2) NOT NULL,
  payment_date  DATE NOT NULL,
  payment_mode  VARCHAR(20) CHECK (payment_mode IN ('upi','neft','rtgs','cheque','cash','other')),
  utr_number    VARCHAR(100),
  razorpay_ref  VARCHAR(100),
  is_verified   BOOLEAN DEFAULT FALSE,
  notes         TEXT,
  created_by    UUID,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ─── FOLLOW-UPS ──────────────────────────────────────────────
CREATE TABLE follow_ups (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id        UUID REFERENCES invoices(id) ON DELETE CASCADE,
  business_id       UUID REFERENCES businesses(id) ON DELETE CASCADE,
  client_id         UUID REFERENCES clients(id),
  channel           VARCHAR(20) CHECK (channel IN ('whatsapp','email','call','sms')),
  template_type     VARCHAR(20) CHECK (template_type IN ('friendly','reminder','firm','escalation','legal')),
  message_body      TEXT,
  status            VARCHAR(20) DEFAULT 'scheduled' CHECK (status IN ('scheduled','sent','delivered','read','failed')),
  sent_at           TIMESTAMPTZ,
  response_received BOOLEAN DEFAULT FALSE,
  response_text     TEXT,
  response_at       TIMESTAMPTZ,
  wa_message_id     VARCHAR(255),
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

-- ─── PROMISES TO PAY ─────────────────────────────────────────
CREATE TABLE promises_to_pay (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id      UUID REFERENCES invoices(id) ON DELETE CASCADE,
  client_id       UUID REFERENCES clients(id),
  business_id     UUID REFERENCES businesses(id) ON DELETE CASCADE,
  promised_date   DATE NOT NULL,
  promised_amount NUMERIC(14,2),
  status          VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','fulfilled','broken','partial')),
  reminder_sent   BOOLEAN DEFAULT FALSE,
  notes           TEXT,
  logged_by       UUID,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  fulfilled_at    TIMESTAMPTZ
);

-- ─── INVOICE EVENTS (AUDIT LOG) ──────────────────────────────
CREATE TABLE invoice_events (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id  UUID REFERENCES invoices(id) ON DELETE CASCADE,
  business_id UUID REFERENCES businesses(id) ON DELETE CASCADE,
  event_type  VARCHAR(100) NOT NULL,
  event_data  JSONB DEFAULT '{}',
  actor_type  VARCHAR(20) CHECK (actor_type IN ('system','user','client','webhook')),
  actor_id    UUID,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ─── PRIORITY SCORES ─────────────────────────────────────────
CREATE TABLE priority_scores (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id        UUID REFERENCES invoices(id) ON DELETE CASCADE UNIQUE,
  business_id       UUID REFERENCES businesses(id) ON DELETE CASCADE,
  score             FLOAT NOT NULL DEFAULT 0,
  score_breakdown   JSONB DEFAULT '{}',
  computed_at       TIMESTAMPTZ DEFAULT NOW(),
  included_in_queue BOOLEAN DEFAULT FALSE
);

-- ─── MESSAGE TEMPLATES ───────────────────────────────────────
CREATE TABLE message_templates (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id   UUID REFERENCES businesses(id) ON DELETE CASCADE,
  name          VARCHAR(100) NOT NULL,
  language      VARCHAR(10) DEFAULT 'en',
  channel       VARCHAR(20) CHECK (channel IN ('whatsapp','email')),
  template_type VARCHAR(20) CHECK (template_type IN ('friendly','reminder','firm','escalation','legal')),
  subject       TEXT,
  body          TEXT NOT NULL,
  wa_template_id VARCHAR(255),
  is_active     BOOLEAN DEFAULT TRUE,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- ─── UPI PAYMENT LINKS ───────────────────────────────────────
CREATE TABLE upi_payment_links (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  invoice_id       UUID REFERENCES invoices(id) ON DELETE CASCADE,
  business_id      UUID REFERENCES businesses(id) ON DELETE CASCADE,
  link_url         TEXT,
  razorpay_link_id VARCHAR(255),
  amount           NUMERIC(14,2),
  expires_at       TIMESTAMPTZ,
  status           VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','paid','expired','cancelled')),
  created_at       TIMESTAMPTZ DEFAULT NOW()
);

-- ─── INDEXES ─────────────────────────────────────────────────
CREATE INDEX idx_invoices_business_status ON invoices(business_id, status);
CREATE INDEX idx_invoices_business_aging ON invoices(business_id, aging_bucket);
CREATE INDEX idx_invoices_client ON invoices(client_id);
CREATE INDEX idx_invoices_due_date ON invoices(due_date);
CREATE INDEX idx_follow_ups_invoice ON follow_ups(invoice_id);
CREATE INDEX idx_follow_ups_business ON follow_ups(business_id);
CREATE INDEX idx_promises_to_pay_invoice ON promises_to_pay(invoice_id);
CREATE INDEX idx_promises_to_pay_status ON promises_to_pay(business_id, status, promised_date);
CREATE INDEX idx_invoice_events_invoice ON invoice_events(invoice_id);
CREATE INDEX idx_invoice_events_business ON invoice_events(business_id, created_at);
CREATE INDEX idx_priority_scores_business ON priority_scores(business_id, score DESC);
CREATE INDEX idx_payments_invoice ON payments(invoice_id);
CREATE INDEX idx_clients_business ON clients(business_id);

-- ─── ROW LEVEL SECURITY ───────────────────────────────────────
ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE promises_to_pay ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_events ENABLE ROW LEVEL SECURITY;

-- Users can only see their own business data
CREATE POLICY "business_isolation" ON invoices
  USING (business_id = (SELECT business_id FROM users WHERE id = auth.uid()));

CREATE POLICY "business_isolation" ON clients
  USING (business_id = (SELECT business_id FROM users WHERE id = auth.uid()));

CREATE POLICY "business_isolation" ON payments
  USING (business_id = (SELECT business_id FROM users WHERE id = auth.uid()));

CREATE POLICY "business_isolation" ON follow_ups
  USING (business_id = (SELECT business_id FROM users WHERE id = auth.uid()));

CREATE POLICY "business_isolation" ON promises_to_pay
  USING (business_id = (SELECT business_id FROM users WHERE id = auth.uid()));

-- ─── SEED DEFAULT TEMPLATES ──────────────────────────────────
INSERT INTO message_templates (name, language, channel, template_type, subject, body) VALUES
('Friendly Reminder EN', 'en', 'whatsapp', 'friendly', NULL,
 'Hi {{client_name}} 👋, this is a gentle reminder that invoice {{invoice_number}} for {{amount}} was due on {{due_date}}. Please arrange payment at your earliest convenience. Thank you! 🙏'),

('Payment Reminder EN', 'en', 'whatsapp', 'reminder', NULL,
 'Hi {{client_name}}, your invoice {{invoice_number}} for {{amount}} is now {{overdue_days}} days overdue. Request you to please process the payment today. Thank you.'),

('Firm Reminder EN', 'en', 'whatsapp', 'firm', NULL,
 'Dear {{client_name}}, despite our earlier reminders, payment of {{amount}} for invoice {{invoice_number}} remains outstanding for {{overdue_days}} days. We request immediate payment to avoid further escalation. Please reply to this message or contact us.'),

('Escalation EN', 'en', 'whatsapp', 'escalation', NULL,
 'Dear {{client_name}}, this is our final reminder for invoice {{invoice_number}} amounting to {{amount}}, now {{overdue_days}} days overdue. If payment is not received within 7 days, we will be forced to take formal action. Please contact us immediately.'),

('Friendly Reminder HI', 'hi', 'whatsapp', 'friendly', NULL,
 'नमस्ते {{client_name}} 👋, आपको याद दिलाना चाहते हैं कि इनवॉइस {{invoice_number}} की राशि {{amount}} की देय तिथि {{due_date}} थी। कृपया जल्द से जल्द भुगतान करें। धन्यवाद! 🙏'),

('Firm Reminder HI', 'hi', 'whatsapp', 'firm', NULL,
 'प्रिय {{client_name}}, इनवॉइस {{invoice_number}} की राशि {{amount}} {{overdue_days}} दिनों से बकाया है। कृपया तुरंत भुगतान करें।'),

('Email Friendly EN', 'en', 'email', 'friendly',
 'Payment Reminder — Invoice {{invoice_number}}',
 'Dear {{client_name}},\n\nI hope this message finds you well. This is a gentle reminder that Invoice {{invoice_number}} for {{amount}} was due on {{due_date}}.\n\nWe would appreciate if you could process the payment at your earliest convenience.\n\nThank you for your continued business.\n\nWarm regards'),

('Email Firm EN', 'en', 'email', 'firm',
 'Urgent: Payment Overdue — Invoice {{invoice_number}}',
 'Dear {{client_name}},\n\nDespite our previous reminders, we note that Invoice {{invoice_number}} for {{amount}} remains unpaid and is now {{overdue_days}} days overdue.\n\nWe request you to make the payment immediately to avoid further action.\n\nRegards');
