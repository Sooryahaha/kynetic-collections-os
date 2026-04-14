'use client'
import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { apiFetch, formatINR, statusColor } from '@/lib/api'
import Link from 'next/link'

export default function ClientDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')

  useEffect(() => {
    apiFetch(`/clients/${id}`)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [id])

  function showToast(msg: string) { setToast(msg); setTimeout(() => setToast(''), 2800) }

  async function sendBulkReminder() {
    const overdueInvoices = (data?.invoices || []).filter((i: any) => ['overdue', 'partial'].includes(i.status))
    for (const inv of overdueInvoices) {
      await apiFetch('/collections/follow-up', {
        method: 'POST',
        body: JSON.stringify({ invoice_id: inv.id, channel: 'whatsapp', template_type: 'reminder' }),
      })
    }
    showToast(`✅ Sent ${overdueInvoices.length} reminder(s)`)
  }

  if (loading) return <div className="app-shell"><div style={{ padding: '80px 16px' }}>{Array(3).fill(0).map((_, i) => <div key={i} className="skeleton" style={{ height: 60, marginBottom: 12 }} />)}</div></div>
  if (!data) return <div className="empty-state" style={{ paddingTop: 80 }}><button className="btn btn-ghost" onClick={() => router.back()}>Back</button></div>

  const reliabilityPct = Math.round((data.promise_reliability ?? 1) * 100)
  const responsePct = Math.round((data.response_rate ?? 1) * 100)

  return (
    <div className="app-shell">
      {toast && <div className="toast">{toast}</div>}
      <header className="header">
        <button className="header-back" onClick={() => router.back()}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <span className="header-title">{data.name}</span>
        <div />
      </header>
      <div className="page-content">
        <div className="card" style={{ padding: 18, marginTop: 16, marginBottom: 12 }}>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
            📞 {data.phone || '—'} &nbsp; ✉️ {data.email || '—'}
            {data.gstin && <><br />GSTIN: {data.gstin}</>}
          </div>
          <div className="divider" />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, textAlign: 'center' }}>
            <div>
              <div style={{ fontSize: 20, fontWeight: 700, color: reliabilityPct >= 80 ? 'var(--success)' : 'var(--danger)' }}>{reliabilityPct}%</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Promise Rate</div>
            </div>
            <div>
              <div style={{ fontSize: 20, fontWeight: 700 }}>{data.avg_payment_delay ?? 0}d</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Avg Delay</div>
            </div>
            <div>
              <div style={{ fontSize: 20, fontWeight: 700, color: responsePct >= 60 ? 'var(--success)' : 'var(--warning)' }}>{responsePct}%</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Response Rate</div>
            </div>
          </div>
        </div>
        <button className="btn btn-primary btn-full" style={{ marginBottom: 16 }} onClick={sendBulkReminder}>
          💬 Send Bulk WhatsApp Reminder
        </button>
        <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Invoices</h3>
        {(data.invoices || []).map((inv: any) => (
          <Link key={inv.id} href={`/invoices/${inv.id}`} style={{ textDecoration: 'none' }}>
            <div className="action-card" style={{ cursor: 'pointer', marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{inv.invoice_number}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Due {inv.due_date}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 700 }}>{formatINR(inv.amount_outstanding)}</div>
                  <span className={`badge ${statusColor(inv.status)}`}>{inv.status}</span>
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
