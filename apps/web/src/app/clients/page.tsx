'use client'
import { useState, useEffect } from 'react'
import { apiFetch, formatINR } from '@/lib/api'
import Sidebar from '@/components/Sidebar'
import { Users, Plus } from 'lucide-react'
import Link from 'next/link'

export default function ClientsPage() {
  const [clients, setClients] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiFetch('/clients').then(r => {
      setClients(r.data || [])
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [])

  return (
    <div className="app-frame">
      <Sidebar />
      <main className="main-stage overflow-y-auto h-screen scrollbar-none">
        
        <header className="mb-10 flex items-center justify-between border-b border-white/5 pb-6">
          <div>
            <h1 className="text-3xl font-elegant italic text-white/90">Entity Directory</h1>
             <p className="text-sm font-medium text-white/30 mt-1">Global node list representing partnered organizations.</p>
          </div>
          <Link href="/clients/new" className="flex items-center gap-2 btn-premium py-2 bg-white/5 text-white border border-white/10 hover:bg-white/10 px-4 text-xs decoration-none">
            <Plus size={14} /> Add Entity
          </Link>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {loading ? (
             <div className="col-span-full py-16 text-center text-sm font-medium text-white/30 border border-dashed border-white/10 rounded-2xl">
                Fetching Entities from Supabase...
             </div>
          ) : clients.length === 0 ? (
             <div className="col-span-full py-16 text-center text-sm font-medium text-white/30 border border-dashed border-white/10 rounded-2xl">
                No entities mapped in the registry.
             </div>
          ) : (
            clients.map(c => (
              <div key={c.id} className="premium-card flex flex-col justify-between p-6 cursor-pointer group">
                 <div className="flex justify-between items-start mb-6">
                   <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                     <Users size={16} className="text-white/40 group-hover:text-white transition-colors" />
                   </div>
                   <div className="flex gap-2">
                     <span className={`flex items-center gap-1.5 text-[10px] px-2 py-0.5 rounded border uppercase font-bold tracking-widest ${c.reliability_score > 70 ? 'bg-green-500/5 text-green-400 border-green-500/20' : 'bg-orange-500/5 text-orange-400 border-orange-500/20'}`}>
                       <div className={`w-1.5 h-1.5 rounded-full ${c.reliability_score > 70 ? 'bg-green-400' : 'bg-orange-400'} animate-pulse`}></div>
                       System Trust: {c.reliability_score}%
                     </span>
                   </div>
                 </div>
                 
                 <div>
                   <h3 className="font-semibold text-white/90 mb-1 leading-tight tracking-tight">{c.name}</h3>
                   <p className="text-xs text-white/40 font-medium mb-6">{c.email}</p>
                   
                   <div className="pt-4 border-t border-white/5 flex items-center justify-between">
                      <span className="text-[10px] text-white/30 uppercase font-bold tracking-widest">Total Value At Risk</span>
                      <span className="font-semibold text-sm text-white tracking-tight">{formatINR(c.total_outstanding || 0)}</span>
                   </div>
                 </div>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  )
}
