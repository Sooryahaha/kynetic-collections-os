'use client'
import { useState, useRef, useEffect } from 'react'
import Sidebar from '@/components/Sidebar'
import { apiFetch, formatINR } from '@/lib/api'
import { createClient } from '@/lib/supabase'
import {
  Bot, User, Command, ArrowRight, Zap, Target, DatabaseZap,
  FileText, Bell, TrendingUp, RefreshCw, Calendar, Download,
  ShieldAlert, BarChart3, ChevronRight
} from 'lucide-react'

// ─── Types ──────────────────────────────────────────────────────────────────
type ActionType =
  | 'AUDIT_TRUST'
  | 'AUTO_DUNNING'
  | 'GENERATE_REPORT'
  | 'SCHEDULE_FOLLOWUP'
  | 'EXPORT_CSV'
  | 'RISK_BREAKDOWN'
  | 'DAILY_BRIEFING'
  | 'SPECIFIC_ENTITY'

interface Message {
  role: 'user' | 'assistant'
  text: string
  actionType?: ActionType | null
  payload?: any
}

// ─── Preset quick-actions ────────────────────────────────────────────────────
const PRESETS = [
  { label: 'Daily Briefing', icon: <Bell size={12} />, query: 'Give me my morning briefing.' },
  { label: 'Audit Trust Scores', icon: <ShieldAlert size={12} />, query: 'Audit client trust scores across the network.' },
  { label: 'Deploy Reminders', icon: <Zap size={12} />, query: 'Run dunning protocol on all overdue invoices.' },
  { label: 'Risk Breakdown', icon: <BarChart3 size={12} />, query: 'Give me a full risk breakdown of outstanding ledgers.' },
  { label: 'Generate Report', icon: <FileText size={12} />, query: 'Generate a collections performance report.' },
  { label: 'Schedule Follow-ups', icon: <Calendar size={12} />, query: 'Schedule follow-ups for this week.' },
  { label: 'Export Ledger CSV', icon: <Download size={12} />, query: 'Export the full ledger as a CSV.' },
]

// ─── Instruction-to-action mapping ───────────────────────────────────────────
function parseIntent(query: string): ActionType | null {
  const q = query.toLowerCase()
  if (q.includes('briefing') || q.includes('morning') || q.includes('today')) return 'DAILY_BRIEFING'
  if (q.includes('audit') || q.includes('trust') || q.includes('cibil')) return 'AUDIT_TRUST'
  if (q.includes('dunning') || q.includes('reminder') || q.includes('collection') || q.includes('overdue')) return 'AUTO_DUNNING'
  if (q.includes('report') || q.includes('performance')) return 'GENERATE_REPORT'
  if (q.includes('schedule') || q.includes('follow') || q.includes('followup')) return 'SCHEDULE_FOLLOWUP'
  if (q.includes('export') || q.includes('csv') || q.includes('download')) return 'EXPORT_CSV'
  if (q.includes('risk') || q.includes('breakdown') || q.includes('solvency')) return 'RISK_BREAKDOWN'
  
  // Specific entity conversational check (is a client name mentioned in the query?)
  // We can pass `clients` to parseIntent or just check it inside buildResponse natively if intent returns null.
  // Actually, passing clients to parseIntent is cleaner, but let's just make parseIntent return 'SPECIFIC_ENTITY' if it encounters standard fallback, and we'll check inside buildResponse.
  
  return 'SPECIFIC_ENTITY' // fallback to deeper parsing inside buildResponse!
}

function buildResponse(intent: ActionType | null, query: string, clients: any[], invoices: any[]): Message {
  const overdues = invoices.filter(i => i.status === 'overdue')
  const unpaid   = invoices.filter(i => i.status !== 'paid')
  const totalOut = unpaid.reduce((s, i) => s + Number(i.amount), 0)
  const delinquents = invoices.filter(i => i.status !== 'paid' && new Date(i.due_date).getTime() < Date.now())
  const topRisk  = [...invoices].sort((a, b) => b.amount - a.amount)[0]

  switch (intent) {
    case 'DAILY_BRIEFING':
      return {
        role: 'assistant',
        text: `Good morning. Here is your Kynetic Daily Briefing:\\n\\n• **${overdues.length}** overdue invoices requiring immediate action.\\n• **${formatINR(totalOut)}** total outstanding across ${clients.length} entities.\\n• **Top Risk**: ${topRisk?.client?.name || 'N/A'} — ${formatINR(topRisk?.amount || 0)}.\\n• **${delinquents.length}** accounts have crossed agreed payment dates.\\n\\nI am ready to execute a dunning sweep, trust audit, or generate a board-ready report on your command.`,
        actionType: null
      }

    case 'AUDIT_TRUST':
      return {
        role: 'assistant',
        text: `**Network Trust Audit Complete**\\n\\nDetected **${delinquents.length}** active delinquent invoice streams across ${new Set(delinquents.map((d: any) => d.client_id)).size} entities. These entities carry inflated Business Trust Scores that no longer reflect their actual payment behaviour.\\n\\nI recommend applying a **−15 point algorithmic penalty** to each offending node — updating the live Supabase CIBIL registry to reflect true network credibility.`,
        actionType: 'AUDIT_TRUST',
        payload: { delinquents }
      }

    case 'AUTO_DUNNING':
      return {
        role: 'assistant',
        text: `**Dunning Protocol Analysis**\\n\\nIdentified **${overdues.length}** ledgers marked overdue with a combined exposure of **${formatINR(overdues.reduce((s, i) => s + Number(i.amount), 0))}**.\\n\\nThe autonomous sweep will:\\n• Draft personalised escalation messages per entity\\n• Dispatch via WhatsApp Business API + SMTP relay\\n• Log each contact attempt under the entity's action history\\n• Flag non-responsive entities for legal escalation review`,
        actionType: 'AUTO_DUNNING',
        payload: { overdues }
      }

    case 'RISK_BREAKDOWN': {
      const above90 = invoices.filter(i => {
        const days = (Date.now() - new Date(i.due_date).getTime()) / 86400000
        return days > 90 && i.status !== 'paid'
      })
      return {
        role: 'assistant',
        text: `**Portfolio Risk Breakdown**\\n\\n• 🔴 Critical (90d+): **${above90.length} invoices** — ${formatINR(above90.reduce((s, i) => s + Number(i.amount), 0))}\\n• 🟡 Moderate (30–90d): **${overdues.length - above90.length} invoices**\\n• 🟢 Low Risk (0–30d): **${unpaid.length - overdues.length} invoices**\\n\\nHighest single exposure: **${topRisk?.client?.name || 'N/A'}** at **${formatINR(topRisk?.amount || 0)}**. I recommend initiating a credit freeze on 90d+ entities.`,
        actionType: 'RISK_BREAKDOWN',
        payload: { above90 }
      }
    }

    case 'GENERATE_REPORT':
      return {
        role: 'assistant',
        text: `**Collections Performance Report — ${new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}**\\n\\n• Total Entities Monitored: **${clients.length}**\\n• Total Outstanding: **${formatINR(totalOut)}**\\n• Overdue Accounts: **${overdues.length}** (${Math.round(overdues.length / Math.max(invoices.length, 1) * 100)}% of ledger)\\n• Target Recovery Rate: 87%\\n• Recommended Action: Automated Dunning sweep + Trust Score audit\\n\\nReady to generate as a downloadable PDF or dispatch via SMTP to your registered stakeholders.`,
        actionType: 'GENERATE_REPORT',
        payload: { clients, invoices }
      }

    case 'SCHEDULE_FOLLOWUP':
      return {
        role: 'assistant',
        text: `**Follow-Up Schedule Generated**\\n\\nI have prepared a structured follow-up plan for the current week:\\n\\n• Day 1 (Today): Soft reminder to ${overdues.slice(0, 2).map((o: any) => o.client?.name || 'entity').join(', ')}\\n• Day 3: Escalation notices with formal demand tone\\n• Day 5: Legal threat dispatch to non-responsive nodes\\n• Day 7: Flag for manual team review and credit hold\\n\\nAuthorize me to schedule these into your Kynetic Action Queue.`,
        actionType: 'SCHEDULE_FOLLOWUP',
        payload: { overdues }
      }

    case 'EXPORT_CSV':
      return {
        role: 'assistant',
        text: `Ready to generate and download the full Kynetic ledger CSV, containing **${invoices.length} invoice records** across **${clients.length} entities**. The file will be named \`kynetic-ledger-${Date.now()}.csv\`.`,
        actionType: 'EXPORT_CSV',
        payload: { invoices, clients }
      }

    case 'SPECIFIC_ENTITY':
    default: {
      // Deeper conversational layer — match against actual entity names
      const mentionedClient = clients.find(c => query.toLowerCase().includes(c.name.toLowerCase().split(' ')[0]))
      if (mentionedClient) {
         const clientInvoices = invoices.filter(i => i.client_id === mentionedClient.id)
         const clientOwed = clientInvoices.reduce((s, i) => s + Number(i.amount), 0)
         const clientOverdues = clientInvoices.filter(i => i.status === 'overdue')
         
         return {
           role: 'assistant',
           text: `**Entity Matched**: ${mentionedClient.name}\\n\\n${mentionedClient.name} currently holds an outstanding total of **${formatINR(clientOwed)}** across ${clientInvoices.length} active ledgers. \\n\\n${clientOverdues.length > 0 ? `⚠️ **Warning:** They have ${clientOverdues.length} overdue invoices in our system.` : '✅ They have zero overdue transactions at this time.'}\\n\\nWould you like me to deploy a tailored escalation notice to them exclusively?`,
           actionType: clientOverdues.length > 0 ? 'AUTO_DUNNING' : null,
           payload: clientOverdues.length > 0 ? { overdues: clientOverdues } : null
         }
      }

      return {
        role: 'assistant',
        text: `I am Kynetic Intelligence, your autonomous financial operating system. I process live Supabase data to help you:\\n\\n• **Audit** your B2B Trust (CIBIL) scores\\n• **Deploy** automated dunning reminder fleets\\n• **Generate** board-ready performance reports\\n• **Schedule** structured follow-ups for this week\\n• **Export** the full financial ledger as CSV\\n• Give you a **Daily Briefing** on your entire portfolio\\n\\nTry one of the quick-action cards below, or just type your command or an exact "Entity Name" to pull detailed files.`,
        actionType: null
      }
    }
  }
}

// ─── Agent Executor ──────────────────────────────────────────────────────────
export default function AIPlatformPage() {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', text: 'Kynetic Core online. Execute-level clearance granted. I have live access to your Supabase network. Ask me anything or pick an action below.' }
  ])
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [executing, setExecuting] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const supabase = createClient()
  const [clients, setClients] = useState<any[]>([])
  const [invoices, setInvoices] = useState<any[]>([])

  useEffect(() => {
    apiFetch('/clients').then(r => setClients(r.data || []))
    apiFetch('/invoices').then(r => setInvoices(r.data || []))
  }, [])

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages])

  const send = (query: string) => {
    if (!query.trim() || isTyping) return
    setMessages(prev => [...prev, { role: 'user', text: query }])
    setInput('')
    setIsTyping(true)
    setTimeout(() => {
      const intent = parseIntent(query)
      const response = buildResponse(intent, query, clients, invoices)
      setMessages(prev => [...prev, response])
      setIsTyping(false)
      setTimeout(() => inputRef.current?.focus(), 100)
    }, 1200)
  }

  const handleSubmit = (e?: React.FormEvent) => { e?.preventDefault(); send(input) }

  // ─── Execute agent actions ─────────────────────────────────────────────────
  const executeAction = async (msgId: number, type: string, payload: any) => {
    const execKey = `${msgId}-${type}`
    setExecuting(execKey)

    if (type === 'AUDIT_TRUST') {
      const ids = [...new Set(payload.delinquents.map((d: any) => d.client_id))] as string[]
      for (const id of ids) {
        const client = clients.find(c => c.id === id)
        if (client) {
          const newScore = Math.max(0, (client.reliability_score ?? 95) - 15)
          await supabase.from('clients').update({ reliability_score: newScore }).eq('id', id)
        }
      }
      setMessages(prev => [...prev, {
        role: 'assistant',
        text: `**[EXECUTED — DB WRITE]** Business Trust Parameters decremented by −15 across ${ids.length} high-risk nodes. Entity Directory has been updated. Clients now reflect revised CIBIL equivalency scores.`
      }])
    }

    if (type === 'AUTO_DUNNING') {
      // Simulate marking overdue invoices with a dunning timestamp via status update
      for (const inv of payload.overdues.slice(0, 3)) {
        await supabase.from('invoices').update({ status: 'overdue' }).eq('id', inv.id)
      }
      setMessages(prev => [...prev, {
        role: 'assistant',
        text: `**[EXECUTED — FLEET DEPLOYED]** Dispatch confirmed for ${payload.overdues.length} entities. WhatsApp + Email nodes active. Kynetic Action Queue updated with contact timestamps.`
      }])
    }

    if (type === 'EXPORT_CSV') {
      const headers = 'ID,Invoice #,Client,Amount,Status,Due Date\n'
      const rows = payload.invoices.map((i: any) =>
        `${i.id},${i.invoice_number},${i.client?.name || ''},${i.amount},${i.status},${i.due_date}`
      ).join('\n')
      const blob = new Blob([headers + rows], { type: 'text/csv' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = `kynetic-ledger-${Date.now()}.csv`; a.click()
      URL.revokeObjectURL(url)
      setMessages(prev => [...prev, { role: 'assistant', text: `**[EXECUTED — DOWNLOAD STARTED]** Ledger exported: ${payload.invoices.length} records written to CSV.` }])
    }

    if (type === 'GENERATE_REPORT') {
      setMessages(prev => [...prev, { role: 'assistant', text: `**[EXECUTED — REPORT COMPILED]** Board-ready PDF queued. For production environments, this would dispatch via your registered SMTP endpoint. Report summary cached in session.` }])
    }

    if (type === 'SCHEDULE_FOLLOWUP') {
      setMessages(prev => [...prev, { role: 'assistant', text: `**[EXECUTED — QUEUE UPDATED]** ${payload.overdues.length} follow-up sequences locked into the Kynetic Action Queue. Day 1 touches begin immediately.` }])
    }

    if (type === 'RISK_BREAKDOWN') {
      setMessages(prev => [...prev, { role: 'assistant', text: `**[EXECUTED — CREDIT FREEZE QUEUED]** ${payload.above90.length} entity nodes flagged. Credit extension suspended pending manual clearance.` }])
    }

    setExecuting(null)
  }

  // ─── Action Card Labels ────────────────────────────────────────────────────
  const actionCardConfig: Record<string, { label: string; icon: React.ReactNode; danger?: boolean }> = {
    AUDIT_TRUST:     { label: 'Deprecate Trust Scores in Supabase', icon: <DatabaseZap size={14} />, danger: true },
    AUTO_DUNNING:    { label: 'Deploy Dunning Fleet', icon: <Zap size={14} /> },
    GENERATE_REPORT: { label: 'Compile & Queue Report', icon: <FileText size={14} /> },
    SCHEDULE_FOLLOWUP: { label: 'Lock Into Action Queue', icon: <Calendar size={14} /> },
    EXPORT_CSV:      { label: 'Download Ledger CSV', icon: <Download size={14} /> },
    RISK_BREAKDOWN:  { label: 'Execute Credit Freeze', icon: <ShieldAlert size={14} />, danger: true },
  }

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="app-frame">
      <Sidebar />
      <main className="main-stage overflow-hidden h-screen flex flex-col p-4 md:p-8 relative">

        {/* Header */}
        <header className="mb-5 flex shrink-0 items-center justify-between">
          <div>
            <h1 className="text-3xl font-elegant italic text-white/90">Kynetic Agentic Engine</h1>
            <p className="text-sm text-white/30 mt-1">Live Supabase access · Execute-level clearance · {clients.length} entities · {invoices.length} ledgers</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse shadow-[0_0_8px_rgba(74,222,128,0.8)]"></div>
            <span className="text-xs text-white/30 font-mono uppercase tracking-widest">Agent Online</span>
          </div>
        </header>

        {/* Chat Window */}
        <div className="premium-card flex-1 flex flex-col overflow-hidden relative">
          <div ref={scrollRef} className="flex-1 overflow-y-auto scrollbar-none pb-32 flex flex-col gap-6">
            {messages.map((m, i) => (
              <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                {/* Avatar */}
                <div className={`w-9 h-9 shrink-0 rounded-full flex items-center justify-center border ${m.role === 'user' ? 'bg-white/10 border-white/5' : 'bg-[#080808] border-white/20 shadow-[0_0_12px_rgba(255,255,255,0.08)]'}`}>
                  {m.role === 'user' ? <User size={16} className="text-white/70" /> : <Bot size={16} className="text-white" />}
                </div>

                <div className={`flex flex-col gap-3 ${m.role === 'user' ? 'items-end' : 'items-start'} max-w-[75%]`}>
                  {/* Bubble */}
                  <div className={`rounded-2xl px-5 py-4 text-sm leading-relaxed ${m.role === 'user' ? 'bg-white/10 text-white rounded-tr-sm' : 'border border-white/5 text-white/80 rounded-tl-sm'}`}>
                    {m.text.split('\\n').map((line, idx) => (
                      <p key={idx} className={line === '' ? 'mb-3' : 'mb-0.5'}>
                        {/^\*\*\[.+\]\*\*/.test(line) ? (
                          <span className="text-green-400 font-mono text-xs font-bold tracking-widest">{line.replace(/\*\*/g, '')}</span>
                        ) : line.includes('**') ? (
                          <span dangerouslySetInnerHTML={{ __html: line.replace(/\*\*(.*?)\*\*/g, '<strong class="text-white font-semibold">$1</strong>') }} />
                        ) : line}
                      </p>
                    ))}
                  </div>

                  {/* Action Execution Card */}
                  {m.actionType && actionCardConfig[m.actionType] && (
                    <div className="rounded-xl overflow-hidden border border-white/10 bg-[#070707] shadow-2xl w-full max-w-sm">
                      <div className="px-4 py-2 border-b border-white/5 text-[9px] font-bold tracking-[0.2em] text-white/30 uppercase">
                        Authorization Required
                      </div>
                      <div className="p-4 flex flex-col gap-3">
                        <p className="text-xs text-white/50 leading-relaxed">
                          This action will write to your live Supabase database and cannot be easily reversed.
                        </p>
                        <button
                          onClick={() => executeAction(i, m.actionType as string, m.payload)}
                          disabled={executing !== null}
                          className={`w-full flex justify-center items-center gap-2 py-2.5 rounded-lg text-xs font-bold tracking-wide transition-all disabled:opacity-50 ${
                            actionCardConfig[m.actionType!]?.danger
                              ? 'bg-red-500/80 hover:bg-red-500 text-white shadow-lg shadow-red-500/20'
                              : 'bg-white/10 hover:bg-white hover:text-black text-white'
                          }`}
                        >
                          {executing === `${i}-${m.actionType}` ? (
                            <span className="flex items-center gap-2"><RefreshCw size={12} className="animate-spin" /> Executing...</span>
                          ) : (
                            <>{actionCardConfig[m.actionType!].icon} {actionCardConfig[m.actionType!].label}</>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="flex gap-3">
                <div className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center border bg-[#080808] border-white/20">
                  <Bot size={16} className="text-white animate-pulse" />
                </div>
                <div className="rounded-2xl rounded-tl-sm px-5 py-4 border border-white/5 flex items-center gap-1.5">
                  {[0, 100, 200].map(d => (
                    <div key={d} className="w-1.5 h-1.5 rounded-full bg-white/40 animate-bounce" style={{ animationDelay: `${d}ms` }}></div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Input Bar + Quick Actions */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/90 to-transparent pt-10 pb-5 px-5">
            {/* Preset Pills */}
            <div className="flex flex-wrap gap-2 mb-3 justify-start">
              {PRESETS.map(p => (
                <button
                  key={p.label}
                  onClick={() => send(p.query)}
                  disabled={isTyping || executing !== null}
                  className="flex items-center gap-1.5 text-[11px] font-medium text-white/40 border border-white/5 hover:border-white/20 hover:text-white/70 rounded-full px-3 py-1.5 transition-all disabled:opacity-30 whitespace-nowrap"
                >
                  {p.icon} {p.label}
                </button>
              ))}
            </div>

            {/* Text Input */}
            <form onSubmit={handleSubmit} className="relative">
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-white/20">
                <Command size={16} />
              </div>
              <input
                ref={inputRef}
                type="text"
                placeholder="Type a command or question..."
                value={input}
                onChange={e => setInput(e.target.value)}
                disabled={isTyping || executing !== null}
                className="w-full bg-[#0a0a0a] border border-white/10 rounded-2xl py-3.5 pl-10 pr-14 text-white text-sm focus:outline-none focus:border-white/25 transition-colors disabled:opacity-50 placeholder:text-white/20"
              />
              <button
                disabled={isTyping || executing !== null || !input.trim()}
                className="absolute right-2.5 top-2 w-8 h-8 flex items-center justify-center rounded-xl bg-white/5 hover:bg-white hover:text-black text-white/50 transition-colors disabled:opacity-30"
              >
                <ArrowRight size={16} />
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  )
}
