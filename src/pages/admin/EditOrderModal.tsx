import { useMemo, useState } from 'react'
import { Modal } from '@/components/Modal'
import { dataService } from '@/data'
import type { Order, SalesChannel } from '@/types'
import { OFFSITE_CHANNELS } from '@/utils/channels'
import { formatCurrency, formatMsisdn } from '@/utils/format'
import { dateInputFromIso, isFutureDate, isoFromDateInput, todayLocal } from '@/utils/saleDate'
import { saleFieldClass as fieldClass } from '@/pages/admin/saleFieldClass'
import type { OrderPatch } from '@/data/dataService'

/**
 * Corrects a sale that is already on the books.
 *
 * How much is editable depends on where the sale came from, and the split is
 * deliberate. A website order was written by the checkout: its buyer, contact
 * and date are the customer's own account of the transaction, and overwriting
 * them here would quietly replace evidence with a staff member's memory. Its
 * amount is a different matter — the checkout records what was asked, before
 * any haggling at handover, so it is routinely not what changed hands. A sale
 * recorded by hand has no such evidence behind any of its fields, so all of
 * them can be corrected.
 */
export function EditOrderModal({
  order,
  onClose,
  onSaved,
}: {
  order: Order
  onClose: () => void
  onSaved: (order: Order) => void
}) {
  const fromWebsite = order.channel === 'website'

  // What was asked. The line items keep their own prices when the total is
  // corrected, so this stays available to compare against however often the
  // received figure is edited.
  const listedTotal = useMemo(
    () => order.items.reduce((sum, i) => sum + i.price, 0),
    [order.items],
  )

  const [channel, setChannel] = useState<Exclude<SalesChannel, 'website'>>(
    fromWebsite ? 'facebook' : (order.channel as Exclude<SalesChannel, 'website'>),
  )
  const [total, setTotal] = useState(String(order.total))
  const [soldOn, setSoldOn] = useState(dateInputFromIso(order.createdAt))
  const [buyerName, setBuyerName] = useState(
    order.customerName === 'Not recorded' ? '' : order.customerName,
  )
  const [buyerContact, setBuyerContact] = useState(order.customerContact)
  const [note, setNote] = useState(order.note ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const received = Number(total)
  const validAmount = total !== '' && !Number.isNaN(received) && received >= 0
  const difference = validAmount ? received - listedTotal : 0

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (!validAmount) {
      setError('Enter the amount you received.')
      return
    }
    if (!fromWebsite) {
      if (!soldOn) {
        setError('Pick the date the sale happened.')
        return
      }
      if (isFutureDate(soldOn)) {
        setError('That date is in the future.')
        return
      }
    }

    // Only what actually changed goes in the patch, so a field nobody touched
    // is never rewritten with the value this dialog happened to open with.
    const patch: OrderPatch = {}
    if (received !== order.total) patch.total = received
    if ((note.trim() || null) !== order.note) patch.note = note
    if (!fromWebsite) {
      if (channel !== order.channel) patch.channel = channel
      const nextSoldAt = isoFromDateInput(soldOn)
      if (soldOn !== dateInputFromIso(order.createdAt)) patch.soldAt = nextSoldAt
      const currentName = order.customerName === 'Not recorded' ? '' : order.customerName
      if (buyerName.trim() !== currentName) patch.buyerName = buyerName
      if (buyerContact.trim() !== order.customerContact) patch.buyerContact = buyerContact
    }

    if (Object.keys(patch).length === 0) {
      onClose()
      return
    }

    setSaving(true)
    try {
      const updated = await dataService.updateOrder(order.id, patch)
      onSaved(updated)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the correction.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={`Edit sale · ${order.orderRef}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="rounded-xl border border-border bg-surface p-3">
          <div className="flex flex-col gap-1">
            {order.items.map((item) => (
              <div key={item.msisdn} className="flex items-center justify-between text-sm">
                <span className="font-numeric text-ink">{formatMsisdn(item.msisdn)}</span>
                <span className="font-numeric text-muted">MVR {formatCurrency(item.price)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 border-t border-border pt-2 text-xs text-muted">
            Listed at <span className="font-numeric text-ink">MVR {formatCurrency(listedTotal)}</span>.
            {fromWebsite
              ? ' Ordered on the website, so only the amount and the note can be corrected here.'
              : ' Recorded by hand, so anything here can be corrected.'}
          </p>
        </div>

        {!fromWebsite && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm text-ink">Where did it sell?</legend>
            <div className="flex flex-wrap gap-2">
              {OFFSITE_CHANNELS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setChannel(c.value as Exclude<SalesChannel, 'website'>)}
                  aria-pressed={channel === c.value}
                  className={`flex h-10 items-center rounded-full border px-3.5 text-sm font-medium transition-colors ${
                    channel === c.value
                      ? 'border-lagoon bg-lagoon text-sand'
                      : 'border-border bg-surface text-ink hover:bg-lagoon-soft'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm text-ink">
            Amount received (MVR)
            <input
              value={total}
              onChange={(e) => setTotal(e.target.value.replace(/[^\d]/g, ''))}
              inputMode="numeric"
              required
              autoFocus
              className={`${fieldClass} font-numeric`}
            />
            {validAmount && difference !== 0 && (
              <span className={`text-xs ${difference < 0 ? 'text-gold' : 'text-lagoon'}`}>
                {difference < 0
                  ? `MVR ${formatCurrency(Math.abs(difference))} under the listed price`
                  : `MVR ${formatCurrency(difference)} over the listed price`}
              </span>
            )}
          </label>

          {fromWebsite ? (
            <div className="flex flex-col gap-1 text-sm text-ink">
              Date of order
              <p className={`${fieldClass} flex items-center text-muted`}>
                {new Date(order.createdAt).toLocaleDateString()}
              </p>
              <span className="text-xs text-muted">Set by the checkout. Not editable.</span>
            </div>
          ) : (
            <label className="flex flex-col gap-1 text-sm text-ink">
              Date of sale
              <input
                type="date"
                value={soldOn}
                max={todayLocal()}
                onChange={(e) => setSoldOn(e.target.value)}
                required
                className={fieldClass}
              />
            </label>
          )}
        </div>

        {fromWebsite ? (
          <p className="rounded-xl border border-border bg-surface px-3 py-2 text-xs text-muted">
            Ordered by <span className="text-ink">{order.customerName}</span> ·{' '}
            <span className="font-numeric text-ink">{order.customerContact}</span>. The customer
            entered these at checkout, so they stay as they were given.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm text-ink">
              Buyer <span className="text-xs text-muted">(optional)</span>
              <input
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Name or profile"
                className={fieldClass}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-ink">
              Contact <span className="text-xs text-muted">(optional)</span>
              <input
                value={buyerContact}
                onChange={(e) => setBuyerContact(e.target.value)}
                placeholder="7712345, or a handle"
                className={fieldClass}
              />
            </label>
          </div>
        )}

        <label className="flex flex-col gap-1 text-sm text-ink">
          Note <span className="text-xs text-muted">(optional)</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Why the figure changed, what was agreed"
            className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lagoon"
          />
        </label>

        {error && (
          <p role="alert" className="rounded-xl bg-danger/15 px-3 py-2 text-sm text-danger">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-11 flex-1 rounded-xl border border-border text-sm font-semibold text-ink hover:bg-lagoon-soft"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-11 flex-1 rounded-xl bg-lagoon text-sm font-semibold text-sand transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
