'use client'

import { useState, useEffect } from 'react'
import { AreaChart, Area, ResponsiveContainer } from 'recharts'
import { ArrowUpRight, ArrowRight, ShieldCheck, Mail, Phone, CalendarClock } from 'lucide-react'
import { apiFetch, formatINR } from '@/lib/api'
import Sidebar from '@/components/Sidebar'
import Link from 'next/link'

const chartData = [
  { day: '1', yield: 4000 },
  { day: '5', yield: 6000 },
  { day: '10', yield: 9000 },
  { day: '15', yield: 11000 },
  { day: '20', yield: 18000 },
  { day: '25', yield: 25000 },
  { day: '30', yield: 38000 },
]

export default function DashboardPage() {
  const [queue, setQueue] = useState<any[]>([])
  const [aging, setAging] = useState<any>(null)
  const [invoices, setInvoices] = useState<any[]>([])
  
  const handleExport = () => {
    if (!invoices || !invoices.length) return alert("Ledger has not loaded or is empty.")
    const headers = "ID,Reference,Amount,Status,DueDate\n"
    const rows = invoices.map(i => `${i.id},${i.invoice_number},${i.amount},${i.status},${i.due_date}`).join("\n")
    const blob = new Blob([headers + rows], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'kynetic-ledger-export.csv'
    a.click()
    URL.revokeObjectURL(url)
  }
  
  useEffect(() => {
    Promise.all([
      apiFetch('/collections/queue').catch(() => ({ actions: [] })),
      apiFetch('/invoices/aging-summary').catch(() => null),
      apiFetch('/invoices').catch(() => ({ data: [] }))
    ]).then(([q, a, i]) => {
      setQueue(q.actions || [])
      setAging(a)
      setInvoices(i.data || [])
    }).catch(() => {})
  }, [])

  return (
    <div className="app-frame">
      <Sidebar />
      <main className="main-stage overflow-y-auto h-screen scrollbar-none">
        
        <header className="mb-12 border-b border-white/5 pb-8 flex items-end justify-between">
           <div>
             <span className="tag-subtle block mb-3 text-white/30">Network Snapshot</span>
             <h1 className="text-4xl font-elegant italic tracking-tight text-white/90">Treasury Overview</h1>
           </div>
           <button onClick={handleExport} className="btn-premium">
              Export Ledger <ArrowUpRight size={16} />
           </button>
        </header>

        {/* Flawlessly aligned flex grid top compartment */}
        <div className="grid-top">
          {/* Main Chart Card */}
          <div className="premium-card flex flex-col justify-between h-[360px]">
             <div>
               <h2 className="tag-subtle mb-1">Total Outstanding Value</h2>
               <div className="metric-huge">{aging ? formatINR(aging.total_outstanding) : '₹0'}</div>
             </div>
             
             <div className="h-[180px] w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="elegantWhite" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity={0.1}/>
                        <stop offset="100%" stopColor="#ffffff" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <Area type="monotone" dataKey="yield" stroke="#ffffff" strokeWidth={2} fill="url(#elegantWhite)" />
                  </AreaChart>
                </ResponsiveContainer>
             </div>
          </div>

          {/* System Health Identity */}
          <div className="premium-card flex flex-col justify-between h-[360px] bg-gradient-to-b from-white/[0.02] to-transparent">
             <div>
               <h2 className="tag-subtle mb-6 text-white/50 border-b border-white/5 pb-4">System Identity</h2>
               <div className="flex items-center gap-3 text-white/80 mb-4">
                 <ShieldCheck className="text-white/40" size={18} />
                 <span className="text-sm font-medium">Nodes Secured</span>
                 <span className="ml-auto text-sm">3,492</span>
               </div>
               <div className="flex items-center gap-3 text-white/80 mb-4">
                 <CalendarClock className="text-white/40" size={18} />
                 <span className="text-sm font-medium">Next Sweep</span>
                 <span className="ml-auto text-sm">14:00 UTC</span>
               </div>
             </div>
             
             <div className="pt-6 border-t border-white/5">
                <h3 className="text-sm font-semibold mb-1 text-white">Critical Exposure</h3>
                <p className="text-4xl font-light tracking-tight text-white mb-2">{aging ? formatINR(aging['90_plus']) : '₹0'}</p>
                <p className="text-xs text-white/40">Action mandatory on 90D+ aging.</p>
             </div>
          </div>
        </div>

        {/* Bottom Sequence */}
        <div className="grid-bottom">
          {/* Action Strategy Card */}
          <div className="premium-card bg-white/[0.01]">
            <h2 className="tag-subtle mb-6">Collections Strategy</h2>
            <div className="space-y-4">
               <div className="p-4 bg-white/5 border border-white/5 rounded-xl flex gap-4">
                 <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                    1
                 </div>
                 <div>
                   <div className="text-sm font-medium text-white mb-1">Engage Prime Debtors</div>
                   <div className="text-xs text-white/40 leading-relaxed">Initiate soft-escalations on structural accounts via direct channels. Network suggests optimal return probability.</div>
                 </div>
               </div>
               <div className="p-4 bg-white/5 border border-white/5 rounded-xl flex gap-4 opacity-50">
                 <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center shrink-0">
                    2
                 </div>
                 <div>
                   <div className="text-sm font-medium text-white mb-1">Verify Clearing</div>
                   <div className="text-xs text-white/40 leading-relaxed">Cross-check inward remittances from prior promises against the digital ledger.</div>
                 </div>
               </div>
            </div>
          </div>

          {/* Ledger Priority Queue */}
          <div className="premium-card">
            <div className="flex items-center justify-between mb-8">
              <h2 className="tag-subtle !mb-0">Priority Action Ledger</h2>
              <Link href="/invoices" className="text-xs text-white/60 hover:text-white flex items-center gap-1 transition-colors">
                View All <ArrowRight size={14} />
              </Link>
            </div>
            
            <div className="flex justify-between text-[10px] uppercase font-bold text-white/30 tracking-widest border-b border-white/5 pb-2 mb-4 px-2">
              <span className="w-1/3">Entity / Identity</span>
              <span className="w-1/3 text-right">Exposure</span>
              <span className="w-1/3 text-right">Action</span>
            </div>

            <div className="space-y-1">
               {queue.length === 0 ? (
                 <div className="py-12 text-center text-sm font-medium text-white/30">Ledger perfectly balanced. No critical actions pending.</div>
               ) : queue.slice(0, 3).map((item) => (
                 <div key={item.invoice_id} className="flex items-center justify-between p-3 rounded-lg hover:bg-white/5 transition-colors group cursor-pointer border border-transparent hover:border-white/5">
                    <div className="w-1/3">
                      <div className="font-semibold text-white text-[13px]">{item.client_name}</div>
                      <div className="text-white/40 text-[11px] font-mono mt-0.5">{item.invoice_number}</div>
                    </div>
                    
                    <div className="w-1/3 text-right">
                       <div className="font-medium text-white text-[13px] tracking-tight">{formatINR(item.amount_outstanding)}</div>
                       <div className="text-[10px] text-white/40 font-medium uppercase mt-0.5">{item.overdue_days} Days Unlocked</div>
                    </div>

                    <div className="w-1/3 flex justify-end">
                       <button className="w-8 h-8 rounded-full bg-white/5 group-hover:bg-white flex items-center justify-center transition-colors">
                          <ArrowRight size={14} className="text-white/60 group-hover:text-black" />
                       </button>
                    </div>
                 </div>
               ))}
            </div>
          </div>
        </div>

      </main>
    </div>
  )
}
