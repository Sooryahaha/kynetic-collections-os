-- KollectIQ Base Schema Initialization

-- 1. Create Clients Table
CREATE TABLE public.clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    industry TEXT,
    reliability_score INTEGER DEFAULT 85,
    status TEXT DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Create Invoices Table
CREATE TABLE public.invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
    invoice_number TEXT NOT NULL UNIQUE,
    amount NUMERIC NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('paid', 'pending', 'overdue')),
    issue_date TIMESTAMP WITH TIME ZONE NOT NULL,
    due_date TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 3. Create Action/Intelligence Queue Table
CREATE TABLE public.actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID REFERENCES public.invoices(id) ON DELETE CASCADE,
    client_name TEXT NOT NULL,
    amount_outstanding NUMERIC NOT NULL,
    overdue_days INTEGER NOT NULL,
    suggested_action TEXT NOT NULL,
    has_broken_promise BOOLEAN DEFAULT false,
    priority INTEGER DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.actions ENABLE ROW LEVEL SECURITY;

-- 5. Policies (Allow all for rapid prototyping)
CREATE POLICY "Enable read access for all users - clients" ON public.clients FOR SELECT USING (true);
CREATE POLICY "Enable all access for all users - clients" ON public.clients FOR ALL USING (true);

CREATE POLICY "Enable read access for all users - invoices" ON public.invoices FOR SELECT USING (true);
CREATE POLICY "Enable all access for all users - invoices" ON public.invoices FOR ALL USING (true);

CREATE POLICY "Enable read access for all users - actions" ON public.actions FOR SELECT USING (true);
CREATE POLICY "Enable all access for all users - actions" ON public.actions FOR ALL USING (true);

-- 6. Insert Mock Data
INSERT INTO public.clients (id, name, email, phone, industry) VALUES 
('aaaaaaaa-0000-0000-0000-000000000000', 'Mehta Technologies', 'billing@mehta.tech', '+91 98765 43210', 'Software'),
('bbbbbbbb-0000-0000-0000-000000000000', 'Sharma Logistics', 'finance@sharmalogistics.in', '+91 87654 32109', 'Transport');

INSERT INTO public.invoices (id, client_id, invoice_number, amount, status, issue_date, due_date) VALUES 
('11111111-0000-0000-0000-000000000000', 'aaaaaaaa-0000-0000-0000-000000000000', 'INV-2026-001', 450000, 'overdue', '2026-01-15', '2026-02-15'),
('22222222-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-000000000000', 'INV-2026-002', 82000, 'pending', '2026-03-01', '2026-04-15');

INSERT INTO public.actions (invoice_id, client_name, amount_outstanding, overdue_days, suggested_action) VALUES 
('11111111-0000-0000-0000-000000000000', 'Mehta Technologies', 450000, 50, 'Escalate soft-followup to structured formal notice.');
