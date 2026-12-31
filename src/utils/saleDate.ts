/**
 * Date handling shared by the two dialogs that set when a sale happened —
 * recording one and correcting one afterwards. It lives here rather than in
 * either dialog because the noon trick below is subtle enough that two copies
 * would eventually stop agreeing.
 */

/** Local YYYY-MM-DD, so a date box opens on today in Malé, not in UTC. */
export function todayLocal(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The YYYY-MM-DD a stored ISO timestamp falls on, in the reader's own zone. */
export function dateInputFromIso(iso: string): string {
  const d = new Date(iso)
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
export function isoFromDateInput(value: string): string {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0).toISOString()
}

/**
 * Whether a YYYY-MM-DD from a date box names a day after today.
 *
 * Compares the day strings, never the instants. Comparing instants is what
 * the first version of this check did, and it was wrong in a way that only
 * showed itself for half of each day: `isoFromDateInput` puts a sale at noon,
 * so for every hour before local noon "today" tested as being in the future
 * and a sale recorded that morning was refused. YYYY-MM-DD sorts
 * lexicographically in the same order it sorts chronologically, so this
 * compares what the question is actually about — which day was picked.
 */
export function isFutureDate(value: string): boolean {
  return value > todayLocal()
}
