import type { SalesChannel } from '@/types'

/**
 * Every way a number can leave the shop.
 *
 * `website` is the only one the shop records by itself — it is what checkout
 * writes. Everything else happens somewhere we don't control (a Marketplace
 * listing, a Viber group, a handover at the shop) and only enters the books
 * because someone typed it in afterwards.
 *
 * Adding a channel means three edits that have to agree: this list, the
 * SalesChannel union in types.ts, and the check constraint on orders.channel
 * in supabase/schema.sql and supabase/sales-channels.sql. The constraint is
 * deliberate: a mistyped channel would quietly split one row into a category
 * of its own in every total, and nothing would ever point it out.
 */
export const SALES_CHANNELS: { value: SalesChannel; label: string; short: string }[] = [
  { value: 'website', label: 'Website', short: 'Web' },
  { value: 'facebook', label: 'Facebook / Marketplace', short: 'Facebook' },
  { value: 'instagram', label: 'Instagram', short: 'Instagram' },
  { value: 'viber', label: 'Viber', short: 'Viber' },
  { value: 'whatsapp', label: 'WhatsApp direct', short: 'WhatsApp' },
  { value: 'in_person', label: 'In person', short: 'In person' },
  { value: 'other', label: 'Somewhere else', short: 'Other' },
]

/** The ones a sale can be recorded against by hand — i.e. not the website. */
export const OFFSITE_CHANNELS = SALES_CHANNELS.filter((c) => c.value !== 'website')

const BY_VALUE = new Map(SALES_CHANNELS.map((c) => [c.value, c]))

/**
 * Falls back to the raw value rather than throwing. A row written by a newer
 * version of the admin, or by hand in the SQL editor, should still show up in
 * the list with its own name instead of taking the page down.
 */
export function channelLabel(value: SalesChannel | string): string {
  return BY_VALUE.get(value as SalesChannel)?.short ?? value
}

export function channelFullLabel(value: SalesChannel | string): string {
  return BY_VALUE.get(value as SalesChannel)?.label ?? value
}

/**
 * Badge styling. Two treatments only, on purpose: the house colour for sales
 * the shop made itself, and a neutral for everything brought in from
 * elsewhere. Giving each channel its own brand colour would put Facebook
 * blue, Instagram pink and WhatsApp green on one violet page, none of which
 * would pass contrast on it, and all of which would compete with the accent
 * that means "this needs you". The channel is told apart by its name.
 */
export function channelBadgeClass(value: SalesChannel | string): string {
  return value === 'website'
    ? 'bg-lagoon-soft text-lagoon'
    : 'bg-muted/15 text-ink'
}
