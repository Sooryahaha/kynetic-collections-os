'use client'
import { useState, useEffect } from 'react'
import { apiFetch, formatINR } from '@/lib/api'
import Sidebar from '@/components/Sidebar'
import { CalendarCheck, Link2Off } from 'lucide-react'

export default function PromisesPage() {
  const [promises, setPromises] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiFetch('/promises').then(r => {
      setPromises(r.data || [])
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [])

  return (
    <div className="app-frame">
      <Sidebar />
      <main className="main-stage overflow-y-auto h-screen scrollbar-none">
        
        <header className="mb-10 flex items-center justify-between border-b border-white/5 pb-6">
          <div>
            <h1 className="text-3xl font-elegant italic text-white/90">Smart Ledger</h1>
             <p className="text-sm font-medium text-white/30 mt-1">Cross-referencing stated promises with actual execution patterns.</p>
          </div>
        </header>

        <div className="premium-card !p-0 overflow-hidden">
          {loading ? (
             <div className="py-24 flex items-center justify-center text-sm font-medium text-white/30">
               Synchronizing Ledger...
             </div>
          ) : promises.length === 0 ? (
             <div className="py-24 flex flex-col items-center justify-center border-dashed border border-white/5 bg-white/[0.01]">
               <div className="w-12 h-12 flex items-center justify-center rounded-full bg-white/5 border border-white/10 mb-4">
                  <Link2Off size={18} className="text-white/30" />
               </div>
               <div className="text-sm font-semibold text-white/60 mb-2">Null State Detected</div>
               <div className="text-xs text-white/30 text-center max-w-sm">
                 The Supabase network contains no active promises. No obligations are currently chained to external entities.
               </div>
             </div>
          ) : (
            <table className="w-full text-left border-collapse">
              {/* If promises ever get added to DB, they would render here smoothly */}
              <thead className="bg-white/[0.02]">
                <tr className="border-b border-white/5">
                  <th className="font-semibold text-[10px] uppercase tracking-widest text-white/30 px-6 py-4">Entity</th>
                  <th className="font-semibold text-[10px] uppercase tracking-widest text-white/30 px-6 py-4">Target Remittance</th>
                  <th className="font-semibold text-[10px] uppercase tracking-widest text-white/30 px-6 py-4">Execution Date</th>
                </tr>
              </thead>
              <tbody>
                  {promises.map(p => (
                    <tr key={p.id} className="hover:bg-white/[0.02] border-b border-white/[0.05] transition-colors">
                      <td className="px-6 py-4 font-semibold text-[13px] text-white/90">{p.clientName}</td>
                      <td className="px-6 py-4 font-mono text-[13px] text-white/70">{formatINR(p.target_remittance)}</td>
                      <td className="px-6 py-4 text-[13px] text-white/50">{new Date(p.execution_date).toLocaleDateString()}</td>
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
