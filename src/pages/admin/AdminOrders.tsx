import { useEffect, useMemo, useState } from 'react'
import { MessageCircle, Pencil } from 'lucide-react'
import { dataService } from '@/data'
import type { Order, OrderStatus } from '@/types'
import { formatCurrency, formatMsisdn } from '@/utils/format'
import { channelBadgeClass, channelLabel } from '@/utils/channels'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { EditOrderModal } from '@/pages/admin/EditOrderModal'

/**
 * The website's orders are a work queue — each one is somebody waiting to be
 * answered. Sales recorded from elsewhere are already finished, so mixing
 * them in buries the queue under things that need nothing. Hence the filter,
 * which defaults to everything but makes "just the queue" one tap away.
 */
type Scope = 'all' | 'website' | 'offsite'

const SCOPE_LABELS: Record<Scope, string> = {
  all: 'All sales',
  website: 'From the website',
  offsite: 'Recorded elsewhere',
}

const STATUS_OPTIONS: OrderStatus[] = ['new', 'contacted', 'completed', 'cancelled']

/** Only a bare 7-digit local mobile can be dialled or messaged on wa.me. */
function isLocalMobile(contact: string): boolean {
  return /^[0-9]{7}$/.test(contact)
}

const STATUS_STYLES: Record<OrderStatus, string> = {
  new: 'bg-lagoon-soft text-lagoon',
  contacted: 'bg-gold-soft text-gold',
  completed: 'bg-lagoon text-sand',
  cancelled: 'bg-muted/15 text-muted',
}

export function AdminOrders() {
  useDocumentMeta('Orders — Salhi Admin')
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [scope, setScope] = useState<Scope>('all')
  const [editing, setEditing] = useState<Order | null>(null)

  const visible = useMemo(() => {
    if (scope === 'website') return orders.filter((o) => o.channel === 'website')
    if (scope === 'offsite') return orders.filter((o) => o.channel !== 'website')
    return orders
  }, [orders, scope])

  useEffect(() => {
    dataService.listOrders().then((o) => {
      setOrders(o)
      setLoading(false)
    })
  }, [])

  async function handleStatusChange(order: Order, status: OrderStatus) {
    setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status } : o)))
    await dataService.updateOrderStatus(order.id, status)
  }

  /**
   * The saved row replaces the one in the list rather than being merged into
   * it, so what is on screen is what the database actually stored — including
   * anything it normalised on the way in, like an emptied buyer name.
   */
  function handleOrderSaved(updated: Order) {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
  }

  if (loading) return <p className="text-sm text-muted">Loading orders…</p>

  if (orders.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-surface/50 px-4 py-10 text-center text-sm text-muted">
        No sales yet. Numbers sold on Facebook, Viber or in person show up here once you record
        them from the Numbers page.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(SCOPE_LABELS) as Scope[]).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setScope(s)}
            aria-pressed={scope === s}
            className={`flex h-9 items-center rounded-full border px-3.5 text-sm font-medium transition-colors ${
              scope === s
                ? 'border-lagoon bg-lagoon text-sand'
                : 'border-border bg-surface text-ink hover:bg-lagoon-soft'
            }`}
          >
            {SCOPE_LABELS[s]}
          </button>
        ))}
      </div>

      {visible.length === 0 && (
        <p className="rounded-xl border border-dashed border-border bg-surface/50 px-4 py-8 text-center text-sm text-muted">
          Nothing in this view yet.
        </p>
      )}

      {visible.map((order) => (
        <div key={order.id} className="rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-semibold text-ink">{order.customerName}</p>
              {/* An off-site buyer may have left a handle, or nothing at all.
                  Only a real local mobile gets the +960 and the chat button;
                  anything else is shown as written so it is still useful. */}
              {isLocalMobile(order.customerContact) ? (
                <p className="font-numeric text-sm text-muted">+960 {order.customerContact}</p>
              ) : order.customerContact ? (
                <p className="text-sm text-muted">{order.customerContact}</p>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${channelBadgeClass(order.channel)}`}>
                {channelLabel(order.channel)}
              </span>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${STATUS_STYLES[order.status]}`}>
                {order.status}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-1 border-t border-border pt-3">
            {order.items.map((item) => (
              <div key={item.msisdn} className="flex items-center justify-between text-sm">
                <span className="font-numeric text-ink">{formatMsisdn(item.msisdn)}</span>
                <span className="text-muted capitalize">{item.provider} · {item.category}</span>
                <span className="font-numeric text-ink">MVR {formatCurrency(item.price)}</span>
              </div>
            ))}
          </div>

          {order.note && (
            <p className="mt-3 rounded-lg bg-surface/60 px-3 py-2 text-sm text-muted">{order.note}</p>
          )}

          <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
            <div>
              <p className="text-xs text-muted">{new Date(order.createdAt).toLocaleString()}</p>
              <p className="font-numeric font-semibold text-ink">Total MVR {formatCurrency(order.total)}</p>
              {/* Line items carry the price the number was listed at; the total
                  is what actually came in. Those routinely differ, and a card
                  showing 7,900 above a total of 7,000 with no explanation
                  reads as a mistake. Naming the gap turns it into the most
                  useful figure here: what the discount actually was. Website
                  orders are included because their total can now be corrected
                  to what was taken at handover, which is the whole point of
                  being able to edit one. */}
              {(() => {
                const listed = order.items.reduce((sum, i) => sum + i.price, 0)
                const gap = order.total - listed
                if (gap === 0) return null
                return (
                  <p className="text-xs text-muted">
                    Listed at <span className="font-numeric">MVR {formatCurrency(listed)}</span> ·{' '}
                    <span className={gap < 0 ? 'text-gold' : 'text-lagoon'}>
                      MVR {formatCurrency(Math.abs(gap))} {gap < 0 ? 'under' : 'over'}
                    </span>
                  </p>
                )
              })()}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditing(order)}
                aria-label={`Edit sale ${order.orderRef}`}
                title="Correct this sale"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-ink hover:bg-lagoon-soft"
              >
                <Pencil size={16} />
              </button>
              <select
                value={order.status}
                onChange={(e) => handleStatusChange(order, e.target.value as OrderStatus)}
                aria-label={`Status for order ${order.orderRef}`}
                className="h-10 rounded-full border border-border bg-surface px-3 text-sm font-medium text-ink capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lagoon"
              >
                {STATUS_OPTIONS.map((s) => (
                  <option key={s} value={s} className="capitalize">
                    {s}
                  </option>
                ))}
              </select>
              {isLocalMobile(order.customerContact) && (
                <a
                  href={`https://wa.me/960${order.customerContact}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Chat with ${order.customerName} on WhatsApp`}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-lagoon text-sand hover:bg-lagoon/90"
                >
                  <MessageCircle size={16} />
                </a>
              )}
            </div>
          </div>
        </div>
      ))}

      {editing && (
        <EditOrderModal
          order={editing}
          onClose={() => setEditing(null)}
          onSaved={handleOrderSaved}
        />
      )}
    </div>
  )
}
