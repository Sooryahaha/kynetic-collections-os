'use client'
import { useState, useEffect } from 'react'
import { apiFetch, formatINR, agingLabel, statusColor } from '@/lib/api'
import Sidebar from '@/components/Sidebar'
import Link from 'next/link'

const AGING_TABS = ['all', '0_30', '30_60', '60_90', '90_plus', 'paid']

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('all')
  const [search, setSearch] = useState('')

  useEffect(() => {
    setLoading(true)
    apiFetch(`/invoices`).then(r => {
      setInvoices(r.data || [])
      setLoading(false)
    }).catch(() => {
      setInvoices([])
      setLoading(false)
    })
  }, [])

  // Basic client-side filtering since API currently ignores tabs
  const filtered = invoices.filter(inv => {
     const matchSearch = inv.client?.name?.toLowerCase().includes(search.toLowerCase()) || inv.invoice_number?.toLowerCase().includes(search.toLowerCase())
     if (!matchSearch) return false
     
     if (tab === 'paid') return inv.status === 'paid'
     if (tab === 'all') return true
     
     const days = (new Date().getTime() - new Date(inv.due_date).getTime()) / (1000 * 3600 * 24)
     if (tab === '0_30') return days >= 0 && days <= 30 && inv.status !== 'paid'
     if (tab === '30_60') return days > 30 && days <= 60 && inv.status !== 'paid'
     if (tab === '60_90') return days > 60 && days <= 90 && inv.status !== 'paid'
     if (tab === '90_plus') return days > 90 && inv.status !== 'paid'
     return true
  })

  return (
    <div className="app-frame">
      <Sidebar />
      <main className="main-stage overflow-y-auto h-screen scrollbar-none">
        <header className="mb-8 flex items-center justify-between border-b border-white/5 pb-6">
          <div>
            <h1 className="text-3xl font-elegant italic text-white/90">Treasury Ledgers</h1>
            <p className="text-sm font-medium text-white/30 mt-1">Manage network receivables and aging parameters.</p>
          </div>
          <Link href="/invoices/new" className="btn-premium py-2 px-4 shadow-md bg-white text-black font-semibold text-xs decoration-none block">
            + Generate Invoice
          </Link>
        </header>

        <div className="flex gap-2 overflow-x-auto pb-4 mb-2 scrollbar-none">
          {AGING_TABS.map(t => (
            <button 
              key={t}
              className={`px-4 py-2 rounded-lg whitespace-nowrap text-xs font-bold transition-all border ${tab === t ? 'bg-white text-black border-white' : 'bg-white/[0.02] text-white/40 border-white/10 hover:bg-white/5'}`}
              onClick={() => setTab(t)}
            >
              {agingLabel(t)}
            </button>
          ))}
        </div>

        <div className="relative mb-6 max-w-sm">
          <input 
            type="text" 
            placeholder="Query entity or reference #..." 
            className="w-full pl-10 px-4 bg-white/[0.02] border border-white/10 text-[13px] text-white py-2.5 rounded-lg focus:outline-none focus:border-white/30 transition-colors"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <svg className="absolute left-3.5 top-3 z-10 text-white/30" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="6" cy="6" r="4"/><path d="M12 12l-3-3"/></svg>
        </div>

        <div className="premium-card !p-0 overflow-hidden">
          {loading ? (
            <div className="p-16 text-center text-[13px] text-white/30 font-medium tracking-wide">Querying Supabase Network...</div>
          ) : filtered.length === 0 ? (
            <div className="p-16 text-center text-[13px] text-white/30 font-medium tracking-wide">No structured ledgers match parameters.</div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/5 bg-white/[0.01]">
                  <th className="font-semibold text-[10px] uppercase tracking-widest text-white/30 px-6 py-4">Entity</th>
                  <th className="font-semibold text-[10px] uppercase tracking-widest text-white/30 px-6 py-4">Reference</th>
                  <th className="font-semibold text-[10px] uppercase tracking-widest text-white/30 px-6 py-4">Amount</th>
                  <th className="font-semibold text-[10px] uppercase tracking-widest text-white/30 px-6 py-4">Status</th>
                  <th className="font-semibold text-[10px] uppercase tracking-widest text-white/30 px-6 py-4">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filtered.map(inv => (
                  <tr key={inv.id} className="hover:bg-white/[0.02] transition-colors cursor-pointer" onClick={() => window.location.href = `/invoices/${inv.id}`}>
                    <td className="px-6 py-4">
                       <span className="font-semibold text-[13px] text-white/90">{inv.client?.name || 'Unknown'}</span>
                    </td>
                    <td className="px-6 py-4">
                       <span className="font-mono text-[11px] text-white/40">{inv.invoice_number}</span>
                    </td>
                    <td className="px-6 py-4">
                       <span className="font-semibold text-[13px] text-white tracking-tight">{formatINR(inv.amount)}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-[10px] font-bold tracking-widest uppercase ${statusColor(inv.status)}`}>
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-[12px] font-medium text-white/40">
                         {new Date(inv.due_date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  )
}
