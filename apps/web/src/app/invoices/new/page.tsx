'use client'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Sidebar from '@/components/Sidebar'
import { createClient } from '@/lib/supabase'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import Link from 'next/link'

export default function NewInvoicePage() {
  const router = useRouter()
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [clients, setClients] = useState<any[]>([])
  
  const [form, setForm] = useState({ 
    client_id: '', 
    invoice_number: `INV-2026-${Math.floor(Math.random() * 9000) + 1000}`, 
    amount: '', 
    issue_date: new Date().toISOString().split('T')[0], 
    due_date: '', 
    status: 'pending' 
  })

  useEffect(() => {
    supabase.from('clients').select('id, name').then(({data}) => {
      setClients(data || [])
      if (data && data.length > 0) setForm(f => ({...f, client_id: data[0].id}))
    })
  }, [supabase])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    const { error } = await supabase.from('invoices').insert([{
      ...form, amount: Number(form.amount)
    }])
    setLoading(false)
    if (!error) {
      router.push('/invoices')
    } else {
      alert("Error generating ledger: " + error.message)
    }
  }

  return (
    <div className="app-frame">
      <Sidebar />
      <main className="main-stage overflow-y-auto h-screen scrollbar-none">
        <header className="mb-10 border-b border-white/5 pb-6">
          <Link href="/invoices" className="text-white/40 hover:text-white flex items-center gap-2 text-xs font-semibold uppercase tracking-widest mb-6 transition-colors">
             <ArrowLeft size={14} /> Return to Treasury
          </Link>
          <h1 className="text-3xl font-elegant italic text-white/90">Generate Outstanding Ledger</h1>
          <p className="text-sm font-medium text-white/30 mt-1">Bind a new financial obligation to an existing network node.</p>
        </header>

        <form onSubmit={handleSubmit} className="premium-card max-w-2xl bg-gradient-to-b from-white/[0.02] to-transparent">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            <div className="col-span-full">
               <label className="tag-subtle block mb-2">Select Target Entity</label>
               <select 
                 required 
                 className="w-full bg-white/[0.02] border border-white/10 rounded-lg py-3 px-4 text-white focus:outline-none focus:border-white/30 transition-colors appearance-none"
                 value={form.client_id} onChange={e => setForm({...form, client_id: e.target.value})}
               >
                 {clients.map(c => <option key={c.id} value={c.id} className="text-black bg-white">{c.name}</option>)}
               </select>
            </div>

            <div>
               <label className="tag-subtle block mb-2">Ledger / Reference #</label>
               <input 
                 required type="text" 
                 className="w-full bg-white/[0.02] border border-white/10 rounded-lg py-3 px-4 text-white font-mono text-sm focus:outline-none focus:border-white/30 transition-colors"
                 value={form.invoice_number} onChange={e => setForm({...form, invoice_number: e.target.value})}
               />
            </div>
            
            <div>
               <label className="tag-subtle block mb-2">Capital Amount (INR)</label>
               <div className="relative">
                 <span className="absolute left-4 top-3 text-white/40">₹</span>
                 <input 
                   required type="number" 
                   className="w-full bg-white/[0.02] border border-white/10 rounded-lg py-3 pl-10 pr-4 text-white font-semibold focus:outline-none focus:border-white/30 transition-colors"
                   placeholder="150000"
                   value={form.amount} onChange={e => setForm({...form, amount: e.target.value})}
                 />
               </div>
            </div>

            <div>
               <label className="tag-subtle block mb-2">Issue Date</label>
               <input 
                 required type="date" 
                 className="w-full bg-white/[0.02] border border-white/10 rounded-lg py-3 px-4 text-white/70 focus:outline-none focus:border-white/30 transition-colors"
                 value={form.issue_date} onChange={e => setForm({...form, issue_date: e.target.value})}
               />
            </div>

            <div>
               <label className="tag-subtle block mb-2">Mandatory Due Date</label>
               <input 
                 required type="date" 
                 className="w-full bg-white/[0.02] border border-white/10 rounded-lg py-3 px-4 text-white focus:outline-none focus:border-white/30 border-red-500/30 transition-colors"
                 value={form.due_date} onChange={e => setForm({...form, due_date: e.target.value})}
               />
            </div>
          </div>

          <div className="mt-10 border-t border-white/5 pt-6 flex justify-end">
             <button disabled={loading || clients.length === 0} type="submit" className="btn-premium flex items-center gap-2 shadow-lg">
                <CheckCircle2 size={16} /> {loading ? 'Validating...' : 'Cryptographically Sign & Generate'}
             </button>
          </div>
        </form>

      </main>
    </div>
  )
}
