'use client'
import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { apiFetch, formatINR, statusColor, timeAgo } from '@/lib/api'

interface Invoice {
  id: string; invoice_number: string; invoice_date: string; due_date: string
  total_amount: number; gst_amount: number; tds_amount: number; net_payable: number
  amount_paid: number; amount_outstanding: number; status: string; notes: string
  clients: { id: string; name: string; phone: string; email: string; avg_payment_delay: number; promise_reliability: number }
  follow_ups: any[]; payments: any[]; promises_to_pay: any[]; invoice_events: any[]
}

type Sheet = 'send' | 'pay' | 'promise' | null

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [inv, setInv] = useState<Invoice | null>(null)
  const [loading, setLoading] = useState(true)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [toast, setToast] = useState('')

  // Form state
  const [sendChannel, setSendChannel] = useState<'whatsapp' | 'email'>('whatsapp')
  const [sendTemplate, setSendTemplate] = useState('reminder')
  const [payAmount, setPayAmount] = useState('')
  const [payMode, setPayMode] = useState('upi')
  const [payDate, setPayDate] = useState(new Date().toISOString().split('T')[0])
  const [utr, setUtr] = useState('')
  const [promiseDate, setPromiseDate] = useState('')
  const [promiseAmt, setPromiseAmt] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { load() }, [id])

  async function load() {
    setLoading(true)
    try { setInv(await apiFetch(`/invoices/${id}`) as unknown as Invoice) } catch {}
    setLoading(false)
  }

  function showToast(msg: string) { setToast(msg); setTimeout(() => setToast(''), 3000) }

  async function handleSend() {
    setBusy(true)
    try {
      await apiFetch('/collections/follow-up', {
        method: 'POST',
        body: JSON.stringify({ invoice_id: id, channel: sendChannel, template_type: sendTemplate }),
      })
      showToast('✅ Reminder queued!')
      setSheet(null)
      load()
    } catch (e: any) { showToast(`❌ ${e.message}`) }
    setBusy(false)
  }

  async function handlePay() {
    if (!payAmount) return
    setBusy(true)
    try {
      await apiFetch('/payments', {
        method: 'POST',
        body: JSON.stringify({ invoice_id: id, amount: Number(payAmount), payment_date: payDate, payment_mode: payMode, utr_number: utr }),
      })
      showToast('✅ Payment logged!')
      setSheet(null)
      load()
    } catch (e: any) { showToast(`❌ ${e.message}`) }
    setBusy(false)
  }

  async function handlePromise() {
    if (!promiseDate) return
    setBusy(true)
    try {
      await apiFetch('/collections/promise', {
        method: 'POST',
        body: JSON.stringify({ invoice_id: id, promised_date: promiseDate, promised_amount: promiseAmt ? Number(promiseAmt) : undefined }),
      })
      showToast('✅ Commitment logged!')
      setSheet(null)
      load()
    } catch (e: any) { showToast(`❌ ${e.message}`) }
    setBusy(false)
  }

  async function generateUpiLink() {
    setBusy(true)
    try {
      const r = await apiFetch('/payments/upi-link', { method: 'POST', body: JSON.stringify({ invoice_id: id }) }) as any
      await navigator.clipboard.writeText(r.link_url)
      showToast('✅ UPI link copied to clipboard!')
    } catch (e: any) { showToast(`❌ ${e.message}`) }
    setBusy(false)
  }

  async function markDisputed() {
    await apiFetch(`/invoices/${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'disputed' }) })
    showToast('⚠️ Invoice marked as disputed')
    load()
  }

  if (loading) return (
    <div className="app-shell">
      <div style={{ padding: '80px 16px' }}>
        {Array(4).fill(0).map((_, i) => <div key={i} className="skeleton" style={{ height: 60, marginBottom: 12 }} />)}
      </div>
    </div>
  )

  if (!inv) return (
    <div className="app-shell">
      <div className="empty-state" style={{ paddingTop: 80 }}>
        <div className="empty-state-icon">❌</div>
        <div className="empty-state-title">Invoice not found</div>
        <button className="btn btn-ghost" onClick={() => router.back()}>Go back</button>
      </div>
    </div>
  )

  const overdueDays = Math.max(0, Math.floor((Date.now() - new Date(inv.due_date).getTime()) / 86400000))

  return (
    <div className="app-shell">
      {toast && <div className="toast">{toast}</div>}

      {/* ── Sheet overlay ── */}
      {sheet && (
        <>
          <div className="sheet-overlay" onClick={() => setSheet(null)} />
          <div className="sheet">
            <div className="sheet-handle" />

            {/* SEND REMINDER SHEET */}
            {sheet === 'send' && <>
              <div className="sheet-title">Send Reminder</div>
              <div className="field">
                <label className="label">Channel</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {['whatsapp', 'email'].map(ch => (
                    <button key={ch} className={`btn btn-sm ${sendChannel === ch ? 'btn-primary' : 'btn-ghost'}`} style={{ flex: 1 }} onClick={() => setSendChannel(ch as any)}>
                      {ch === 'whatsapp' ? '💬 WhatsApp' : '📧 Email'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="field">
                <label className="label">Template</label>
                <select className="input" value={sendTemplate} onChange={e => setSendTemplate(e.target.value)}>
                  <option value="friendly">😊 Friendly Reminder</option>
                  <option value="reminder">🔔 Standard Reminder</option>
                  <option value="firm">⚠️ Firm Notice</option>
                  <option value="escalation">🚨 Escalation</option>
                </select>
              </div>
              <button className="btn btn-primary btn-full" disabled={busy} onClick={handleSend}>
                {busy ? 'Sending...' : 'Send Now →'}
              </button>
            </>}

            {/* LOG PAYMENT SHEET */}
            {sheet === 'pay' && <>
              <div className="sheet-title">Log Payment</div>
              <div className="field">
                <label className="label">Amount (₹)</label>
                <input className="input" type="number" placeholder={String(inv.amount_outstanding)} value={payAmount} onChange={e => setPayAmount(e.target.value)} />
              </div>
              <div className="field">
                <label className="label">Payment Date</label>
                <input className="input" type="date" value={payDate} onChange={e => setPayDate(e.target.value)} />
              </div>
              <div className="field">
                <label className="label">Mode</label>
                <select className="input" value={payMode} onChange={e => setPayMode(e.target.value)}>
                  <option value="upi">UPI</option><option value="neft">NEFT</option>
                  <option value="rtgs">RTGS</option><option value="cheque">Cheque</option>
                  <option value="cash">Cash</option><option value="other">Other</option>
                </select>
              </div>
              <div className="field">
                <label className="label">UTR / Reference (optional)</label>
                <input className="input" placeholder="UTR number" value={utr} onChange={e => setUtr(e.target.value)} />
              </div>
              <button className="btn btn-success btn-full" disabled={busy || !payAmount} onClick={handlePay}>
                {busy ? 'Saving...' : 'Mark Paid ✓'}
              </button>
            </>}

            {/* LOG PROMISE SHEET */}
            {sheet === 'promise' && <>
              <div className="sheet-title">Log Commitment</div>
              <div style={{ background: 'var(--accent-dim)', border: '1px solid rgba(59,130,246,0.2)', borderRadius: 'var(--radius-md)', padding: 12, marginBottom: 16, fontSize: 13, color: 'var(--accent-light)' }}>
                Client: {inv.clients?.name}<br />
                Outstanding: {formatINR(inv.amount_outstanding)}
              </div>
              <div className="field">
                <label className="label">Promise Date</label>
                <input className="input" type="date" value={promiseDate} onChange={e => setPromiseDate(e.target.value)} min={new Date().toISOString().split('T')[0]} />
              </div>
              <div className="field">
                <label className="label">Amount (₹) — leave blank for full</label>
                <input className="input" type="number" placeholder={String(inv.amount_outstanding)} value={promiseAmt} onChange={e => setPromiseAmt(e.target.value)} />
              </div>
              <button className="btn btn-primary btn-full" disabled={busy || !promiseDate} onClick={handlePromise}>
                {busy ? 'Saving...' : 'Save Commitment'}
              </button>
            </>}
          </div>
        </>
      )}

      {/* ── Header ── */}
      <header className="header">
        <button className="header-back" onClick={() => router.back()}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <span className="header-title">{inv.invoice_number}</span>
        <span className={`badge ${statusColor(inv.status)}`}>{inv.status.toUpperCase()}</span>
      </header>

      <div className="page-content">
        {/* ── Invoice summary card ── */}
        <div className="card" style={{ padding: 20, marginTop: 16, marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 2 }}>Client</div>
              <div style={{ fontSize: 17, fontWeight: 700 }}>{inv.clients?.name}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{inv.clients?.phone}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>Outstanding</div>
              <div className="amount-large" style={{ color: inv.status === 'paid' ? 'var(--success)' : 'var(--danger)' }}>
                {formatINR(inv.amount_outstanding)}
              </div>
            </div>
          </div>

          <div className="divider" />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 13 }}>
            {[
              ['Invoice Total', formatINR(inv.total_amount)],
              ['GST', formatINR(inv.gst_amount)],
              ['TDS Deductible', formatINR(inv.tds_amount)],
              ['Net Payable', formatINR(inv.net_payable)],
              ['Amount Paid', formatINR(inv.amount_paid)],
              ['Due Date', inv.due_date],
            ].map(([label, value]) => (
              <div key={label as string}>
                <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 2 }}>{label}</div>
                <div style={{ fontWeight: 600 }}>{value}</div>
              </div>
            ))}
          </div>

          {overdueDays > 0 && (
            <div style={{ marginTop: 12, background: 'var(--danger-dim)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 'var(--radius-sm)', padding: '8px 12px', fontSize: 13, color: '#FCA5A5' }}>
              ⏰ {overdueDays} days overdue
            </div>
          )}
        </div>

        {/* ── Action buttons ── */}
        {inv.status !== 'paid' && inv.status !== 'written_off' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 16 }}>
            <button className="btn btn-primary" onClick={() => setSheet('send')}>💬 Remind</button>
            <button className="btn btn-success" onClick={() => setSheet('pay')}>✓ Mark Paid</button>
            <button className="btn btn-ghost" onClick={() => setSheet('promise')}>🗓 Promise</button>
            <button className="btn btn-ghost" disabled={busy} onClick={generateUpiLink}>⚡ UPI Link</button>
          </div>
        )}
        {inv.status !== 'disputed' && inv.status !== 'paid' && (
          <button className="btn btn-ghost btn-full" style={{ marginBottom: 16, color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.3)' }} onClick={markDisputed}>
            ⚠️ Mark Disputed
          </button>
        )}

        {/* ── Active Promises ── */}
        {inv.promises_to_pay?.filter((p: any) => p.status === 'active').map((p: any) => (
          <div key={p.id} className="card" style={{ padding: 14, marginBottom: 10, borderColor: 'rgba(59,130,246,0.3)', background: 'var(--accent-dim)' }}>
            <div style={{ fontSize: 12, color: 'var(--accent-light)', fontWeight: 600, marginBottom: 4 }}>🗓 ACTIVE COMMITMENT</div>
            <div style={{ fontWeight: 600 }}>Pay {formatINR(p.promised_amount)} by {p.promised_date}</div>
            {p.notes && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>{p.notes}</div>}
          </div>
        ))}

        {/* ── Timeline ── */}
        <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Activity Timeline</h3>
        <div className="timeline">
          {[...((inv.follow_ups || []).map((f: any) => ({ ...f, _type: 'follow_up' }))),
            ...((inv.payments || []).map((p: any) => ({ ...p, _type: 'payment' }))),
            ...((inv.promises_to_pay || []).map((p: any) => ({ ...p, _type: 'promise' }))),
          ].sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
            .map((item: any, i) => (
            <div key={i} className="timeline-item">
              <div className="timeline-dot" style={{
                background: item._type === 'payment' ? 'var(--success)' : item._type === 'promise' ? 'var(--accent)' : 'var(--text-muted)',
              }} />
              <div className="timeline-time">{timeAgo(item.created_at || item.sent_at)}</div>
              <div className="timeline-text">
                {item._type === 'follow_up' && `${item.channel?.toUpperCase()} ${item.template_type} sent — ${item.status}${item.response_received ? ' · Got reply' : ''}`}
                {item._type === 'payment' && `Payment received: ${formatINR(item.amount)} via ${item.payment_mode}`}
                {item._type === 'promise' && `Commitment logged: Pay ${formatINR(item.promised_amount)} by ${item.promised_date} [${item.status}]`}
              </div>
            </div>
          ))}
          {!inv.follow_ups?.length && !inv.payments?.length && !inv.promises_to_pay?.length && (
            <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '12px 0' }}>No activity yet.</div>
          )}
        </div>
      </div>
    </div>
  )
}
