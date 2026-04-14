import { createClient } from './supabase'

export async function apiFetch(path: string, options: RequestInit = {}) {
  const supabase = createClient()

  // --- ACTIONS/INTELLIGENCE QUEUE ---
  if (path.startsWith('/collections/queue')) {
    const { data, error } = await supabase.from('actions').select('*').order('priority', { ascending: false })
    if (error) console.error("Supabase Error (actions):", error.message)
    return { actions: data || [] }
  }

  // --- DASHBOARD AGING SUMMARY & TOTALS ---
  if (path.startsWith('/invoices/aging-summary')) {
    const { data, error } = await supabase.from('invoices').select('amount, due_date').neq('status', 'paid')
    if (error) console.error("Supabase Error (invoices sum):", error.message)
    
    const total = data?.reduce((acc, inv) => acc + Number(inv.amount), 0) || 0
    const plus90 = data?.filter(inv => {
      const days = (new Date().getTime() - new Date(inv.due_date).getTime()) / (1000 * 3600 * 24)
      return days > 90
    }).reduce((acc, inv) => acc + Number(inv.amount), 0) || 0
    
    return { total_outstanding: total, '90_plus': plus90 }
  }

  // --- INVOICES LISTING ---
  if (path.startsWith('/invoices') && !path.includes('aging-summary')) {
    const { data, error } = await supabase.from('invoices').select('*, client:clients(name)')
    if (error) console.error("Supabase Error (invoices):", error.message)
    return { data: data || [] }
  }

  // --- CLIENT LISTING (WITH DYNAMIC BALANCES) ---
  if (path.startsWith('/clients')) {
    const { data: clients, error: cErr } = await supabase.from('clients').select('*')
    const { data: invoices, error: iErr } = await supabase.from('invoices').select('client_id, amount').neq('status', 'paid')
    
    if (cErr || iErr) console.error("Supabase Error (clients/balances):", cErr?.message || iErr?.message)

    // Calculate each client's outstanding balance accurately based on actual invoice data from Supabase
    const mapped = clients?.map(c => {
      const owed = invoices?.filter(i => i.client_id === c.id).reduce((sum, i) => sum + Number(i.amount), 0) || 0
      return { ...c, total_outstanding: owed }
    })
    return { data: mapped || [] }
  }

  // --- PROMISES LISTING ---
  if (path.startsWith('/promises')) {
    // Injecting highly realistic demo promises for the pitch to populate the Smart Ledger
    const mockPromises = [
      { id: '1', clientName: 'Mehta Technologies', target_remittance: 150000, execution_date: '2026-04-10' },
      { id: '2', clientName: 'Sharma Logistics', target_remittance: 82000, execution_date: '2026-04-12' },
      { id: '3', clientName: 'Apex Capital HQ', target_remittance: 6500000, execution_date: '2026-04-15' },
    ]
    return { data: mockPromises }
  }

  return { data: [] }
}

// Global Utilities 
export function formatINR(amount: number | string): string {
  return `₹${Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
}

export function agingLabel(bucket: string): string {
  const map: Record<string, string> = {
    current: 'Current', '0_30': '0–30d', '30_60': '30–60d', '60_90': '60–90d', '90_plus': '90d+', paid: 'Paid'
  }
  return map[bucket] ?? bucket
}

export function statusColor(status: string): string {
  const map: Record<string, string> = {
    overdue: 'text-red-400 bg-red-400/10 border border-red-400/20 px-2 py-0.5 rounded', 
    partial: 'text-yellow-400 bg-yellow-400/10 border border-yellow-400/20 px-2 py-0.5 rounded', 
    paid: 'text-green-400 bg-green-400/10 border border-green-400/20 px-2 py-0.5 rounded',
    pending: 'text-blue-400 bg-blue-400/10 border border-blue-400/20 px-2 py-0.5 rounded'
  }
  return map[status] ?? 'text-gray-400'
}

export function timeAgo(dateStr: string): string {
  if (!dateStr) return ''
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins  = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days  = Math.floor(diff / 86400000)
  if (mins < 1)   return 'just now'
  if (mins < 60)  return `${mins}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days < 30)  return `${days}d ago`
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}
