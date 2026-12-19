import { useMemo, useState } from 'react'
import { Modal } from '@/components/Modal'
import { dataService } from '@/data'
import type { Order, PhoneNumber, SalesChannel } from '@/types'
import { OFFSITE_CHANNELS } from '@/utils/channels'
import { formatCurrency, formatMsisdn, getSellingPrice } from '@/utils/format'

const fieldClass =
  'h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lagoon'

/** Local YYYY-MM-DD, so the date box opens on today in Malé, not in UTC. */
function todayLocal(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Noon local, deliberately. `new Date('2026-12-19')` is parsed as UTC
 * midnight, which in Malé is 5am the same day but in a negative offset would
 * land on the day before — a sale could file itself under the wrong date
 * purely by where the browser is. Noon is far enough from both edges that no
 * offset on earth moves the day.
 */
function isoFromDateInput(value: string): string {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0).toISOString()
}

export function RecordSaleModal({
  numbers,
  onClose,
  onRecorded,
}: {
  numbers: PhoneNumber[]
  onClose: () => void
  onRecorded: (order: Order, soldIds: string[]) => void
}) {
  const listTotal = useMemo(
    () => numbers.reduce((sum, n) => sum + getSellingPrice(n), 0),
    [numbers],
  )

  const [channel, setChannel] = useState<Exclude<SalesChannel, 'website'>>('facebook')
  const [total, setTotal] = useState(String(listTotal))
  const [soldOn, setSoldOn] = useState(todayLocal())
  const [buyerName, setBuyerName] = useState('')
  const [buyerContact, setBuyerContact] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const received = Number(total)
  const validAmount = total !== '' && !Number.isNaN(received) && received >= 0
  // What the discount actually was. Shown while typing, because the whole
  // point of recording the real figure is seeing how far it sits from asking.
  const difference = validAmount ? received - listTotal : 0

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')

    if (!validAmount) {
      setError('Enter the amount you received.')
      return
    }
    if (!soldOn) {
      setError('Pick the date the sale happened.')
      return
    }
    if (isoFromDateInput(soldOn) > new Date().toISOString()) {
      setError('That date is in the future.')
      return
    }

    setSubmitting(true)
    try {
      const ids = numbers.map((n) => n.id)
      const order = await dataService.recordOffsiteSale({
        numberIds: ids,
        channel,
        total: received,
        soldAt: isoFromDateInput(soldOn),
        buyerName,
        buyerContact,
        note,
      })
      onRecorded(order, ids)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the sale.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal title={numbers.length === 1 ? 'Record a sale' : `Record a sale · ${numbers.length} numbers`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="rounded-xl border border-border bg-surface p-3">
          <div className="flex flex-col gap-1">
            {numbers.map((n) => (
              <div key={n.id} className="flex items-center justify-between text-sm">
                <span className="font-numeric text-ink">{formatMsisdn(n.msisdn)}</span>
                <span className="text-xs capitalize text-muted">
                  {n.provider} · {n.category}
                </span>
                <span className="font-numeric text-muted">MVR {formatCurrency(getSellingPrice(n))}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 border-t border-border pt-2 text-xs text-muted">
            Listed at <span className="font-numeric text-ink">MVR {formatCurrency(listTotal)}</span>
            {numbers.length > 1 && ` across ${numbers.length} numbers`}. Recording this marks{' '}
            {numbers.length === 1 ? 'it' : 'them'} sold.
          </p>
        </div>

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

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm text-ink">
            Amount received (MVR)
            <input
              value={total}
              onChange={(e) => setTotal(e.target.value.replace(/[^\d]/g, ''))}
              inputMode="numeric"
              required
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
            <span className="text-xs text-muted">The day it sold, not today.</span>
          </label>
        </div>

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

        <label className="flex flex-col gap-1 text-sm text-ink">
          Note <span className="text-xs text-muted">(optional)</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Which group, who introduced them, what was agreed"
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
            disabled={submitting}
            className="h-11 flex-1 rounded-xl bg-lagoon text-sm font-semibold text-sand hover:bg-lagoon/90 disabled:opacity-60"
          >
            {submitting ? 'Saving…' : 'Record sale'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
