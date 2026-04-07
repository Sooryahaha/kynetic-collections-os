# KollectIQ — Receivables & Collections OS

> **"Get Paid. On Time. Every Time."**  
> India's Financial Trust Infrastructure Layer — starting with Collections.

---

## Project Structure

```
apps/
  web/     → Next.js 15 PWA (mobile-first frontend)
  api/     → Node.js + Express backend (modular monolith)
```

---

## Quick Start

### 1. Environment Setup

```bash
# Backend
cp apps/api/.env.example apps/api/.env
# Fill in: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, REDIS_URL,
#          RAZORPAY_KEY_ID/SECRET, WHATSAPP_ACCESS_TOKEN, RESEND_API_KEY

# Frontend
cp apps/web/.env.local.example apps/web/.env.local
# Fill in: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_API_URL
```

### 2. Database Setup

1. Open Supabase → SQL Editor
2. Run `apps/api/schema.sql` (creates all tables, indexes, RLS, seed templates)

### 3. Run Locally

```bash
# Frontend (port 3000)
cd apps/web && npm run dev

# Backend (port 5001) — requires Redis running locally
cd apps/api && npm run dev

# Redis (via Docker)
docker run -d -p 6379:6379 redis:alpine
```

### 4. WhatsApp Business API Setup

1. Create Meta Business account → WhatsApp Business API
2. Get `WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_ACCESS_TOKEN`
3. Set webhook URL: `https://your-api.domain/api/v1/webhooks/whatsapp`
4. Set `WHATSAPP_VERIFY_TOKEN` in your .env
5. Approve message templates in Meta Business Manager

---

## Architecture

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (PWA, mobile-first) |
| Backend | Node.js + Express (TypeScript) |
| Database | PostgreSQL via Supabase |
| Auth | Supabase Auth (OTP) |
| Queue | BullMQ + Redis |
| WhatsApp | Meta Cloud API |
| Email | Resend |
| Payments | Razorpay (UPI links + webhooks) |
| Deploy | Vercel (web) + Railway (api) |

---

## Key Features (MVP)

- **Priority Engine** — daily ranked action queue with 5-factor scoring
- **Smart Follow-Ups** — WhatsApp + Email with escalation ladder (Day 1 → Day 45+)
- **Promise-to-Pay** — log commitments, auto-remind, detect broken promises
- **Payment Tracking** — manual + Razorpay webhook auto-reconciliation
- **UPI Payment Links** — one-tap link generation via Razorpay
- **India Compliance** — GST + TDS fields on every invoice
- **Audit Trail** — every action logged to `invoice_events`

---

## Deploy

### Frontend → Vercel
```bash
cd apps/web && vercel --prod
# Set env vars in Vercel dashboard
```

### Backend → Railway
```bash
# Connect GitHub repo to Railway
# Set env vars in Railway dashboard
# Railway auto-detects Node.js and runs npm run start
```

---

## Data Intelligence (Phase 2 Ready)

The `invoice_events` table captures every state change:
- Payment delays
- Response behavior  
- Promise reliability
- Follow-up effectiveness

This data feeds the Phase 2 **Business Credit Intelligence Engine**.
