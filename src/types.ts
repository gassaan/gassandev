export type Provider = 'dhiraagu' | 'ooredoo'
/** Grades, ascending. Platinum is the most elite. */
export type Category = 'silver' | 'gold' | 'platinum'
export type NumberStatus = 'available' | 'reserved' | 'sold'
export type OrderStatus = 'new' | 'contacted' | 'completed' | 'cancelled'

/**
 * Where a sale came from. 'website' is the only one the shop writes by
 * itself — every other value is recorded by hand in the admin after a number
 * sold somewhere we don't control, which is the only way those sales ever
 * reach the revenue figures.
 *
 * Adding a channel means three edits that have to agree: this union, the
 * SALES_CHANNELS list in utils/channels.ts, and the check constraint on
 * orders.channel (supabase/schema.sql and supabase/sales-channels.sql).
 */
export type SalesChannel =
  | 'website'
  | 'facebook'
  | 'instagram'
  | 'viber'
  | 'whatsapp'
  | 'in_person'
  | 'other'

export interface PhoneNumber {
  id: string
  msisdn: string
  provider: Provider
  category: Category
  patternTags: string[]
  /** Dhivehi versions of patternTags, same order. Optional: numbers created
   * before this field existed (including the seed data) simply lack it, and
   * the customer-facing display falls back to patternTags when it's absent
   * or empty. */
  patternTagsDv?: string[]
  price: number
  promoPrice: number | null
  status: NumberStatus
  isFeatured: boolean
  createdAt: string
}

export interface OrderItem {
  msisdn: string
  provider: Provider
  category: Category
  price: number
}

export interface Order {
  id: string
  orderRef: string
  customerName: string
  /**
   * A 7-digit local mobile for website orders, where checkout enforces it.
   * Off-site sales carry whatever identifies the buyer there — a Facebook
   * name, a Viber handle — or nothing at all, because a walk-in who paid
   * cash often leaves no handle worth keeping.
   */
  customerContact: string
  items: OrderItem[]
  total: number
  status: OrderStatus
  /** Where it sold. Orders placed before this existed read as 'website'. */
  channel: SalesChannel
  /** Free text, off-site sales only: which group, who introduced them, what was agreed. */
  note: string | null
  /**
   * When the sale happened — not when it was typed in. An off-site sale
   * recorded three days late belongs in the day it actually happened, or
   * every daily total is wrong in both directions.
   */
  createdAt: string
}

export interface PageView {
  path: string
  referrerHost: string | null
  sessionId: string
  createdAt: string
}

export type SortOption = 'number-asc' | 'price-asc' | 'price-desc' | 'newest'

export interface NumberFilters {
  query?: string
  matchMode?: 'contains' | 'endsWith'
  provider?: Provider | 'all'
  category?: Category | 'all'
  minPrice?: number
  maxPrice?: number
  sort?: SortOption
}

export interface CartItem {
  msisdn: string
  provider: Provider
  category: Category
  price: number
}
