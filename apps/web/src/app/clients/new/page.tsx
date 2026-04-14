'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Sidebar from '@/components/Sidebar'
import { createClient } from '@/lib/supabase'
import { ArrowLeft, Plus } from 'lucide-react'
import Link from 'next/link'

export default function NewClientPage() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ name: '', email: '', phone: '', industry: '', reliability_score: 95 })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    const { error } = await supabase.from('clients').insert([{
      ...form
    }])
    setLoading(false)
    if (!error) {
      router.push('/clients')
    } else {
      alert("Error creating entity: " + error.message)
    }
  }

  return (
    <div className="app-frame">
      <Sidebar />
      <main className="main-stage overflow-y-auto h-screen scrollbar-none">
        <header className="mb-10 border-b border-white/5 pb-6">
          <Link href="/clients" className="text-white/40 hover:text-white flex items-center gap-2 text-xs font-semibold uppercase tracking-widest mb-6 transition-colors">
             <ArrowLeft size={14} /> Return to Entities
          </Link>
          <h1 className="text-3xl font-elegant italic text-white/90">Declare New Entity</h1>
          <p className="text-sm font-medium text-white/30 mt-1">Register a corporate node to the Supabase network.</p>
        </header>

        <form onSubmit={handleSubmit} className="premium-card max-w-2xl bg-gradient-to-b from-white/[0.02] to-transparent">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="col-span-full">
               <label className="tag-subtle block mb-2">Entity Name</label>
               <input 
                 required type="text" 
                 className="w-full bg-white/[0.02] border border-white/10 rounded-lg py-3 px-4 text-white focus:outline-none focus:border-white/30 transition-colors"
                 placeholder="e.g. Acme Corporation"
                 value={form.name} onChange={e => setForm({...form, name: e.target.value})}
               />
            </div>
            
            <div>
               <label className="tag-subtle block mb-2">Contact Email</label>
               <input 
                 required type="email" 
                 className="w-full bg-white/[0.02] border border-white/10 rounded-lg py-3 px-4 text-white focus:outline-none focus:border-white/30 transition-colors"
                 placeholder="billing@acme.com"
                 value={form.email} onChange={e => setForm({...form, email: e.target.value})}
               />
            </div>

            <div>
               <label className="tag-subtle block mb-2">Direct Line</label>
               <input 
                 type="text" 
                 className="w-full bg-white/[0.02] border border-white/10 rounded-lg py-3 px-4 text-white focus:outline-none focus:border-white/30 transition-colors"
                 placeholder="+91 00000 00000"
                 value={form.phone} onChange={e => setForm({...form, phone: e.target.value})}
               />
            </div>

            <div>
               <label className="tag-subtle block mb-2">Industry Sector</label>
               <input 
                 type="text" 
                 className="w-full bg-white/[0.02] border border-white/10 rounded-lg py-3 px-4 text-white focus:outline-none focus:border-white/30 transition-colors"
                 placeholder="e.g. Logistics, Fintech"
                 value={form.industry} onChange={e => setForm({...form, industry: e.target.value})}
               />
            </div>

            <div className="col-span-full border-t border-white/5 pt-6 mt-2">
               <div className="flex items-center gap-3 mb-2">
                  <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></div>
                  <span className="text-sm font-semibold tracking-wide text-white">Algorithms standing by...</span>
               </div>
               <p className="text-xs text-white/40 leading-relaxed max-w-lg">
                 Upon entity creation, the Kynetic Agent Engine will monitor all future ledger activity. Initial baseline Business Trust Score is assigned automatically to <strong className="text-white/60">95%</strong>.
               </p>
            </div>
          </div>

          <div className="mt-10 border-t border-white/5 pt-6 flex justify-end">
             <button disabled={loading} type="submit" className="btn-premium flex items-center gap-2 shadow-lg">
                <Plus size={16} /> {loading ? 'Transmitting...' : 'Commit Entity Record'}
             </button>
          </div>
        </form>

      </main>
    </div>
  )
}
