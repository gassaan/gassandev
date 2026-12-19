-- Salhi Numbers — record sales made away from the website
--
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Idempotent, so re-running is safe.
--
-- ONLY needed if your project was created before these columns existed. A
-- project set up from the current schema.sql already has them.
--
-- Until this runs, the admin's "Record a sale" button will fail: the columns
-- it writes are not there yet. Everything else keeps working.
--
-- What it adds:
--   channel  — where the sale came from. Every existing row is a website
--              order, so they are all set to 'website', which is a fact about
--              those rows rather than a guess.
--   note     — free text for off-site sales (which group, who introduced
--              them, what was agreed).
--
-- It also relaxes the contact rule. Website checkout still has to collect a
-- 7-digit local mobile, but a number sold on Facebook Marketplace or handed
-- over at the shop often leaves no local number at all — a profile name, or
-- nothing. The old constraint would have refused those sales outright.

alter table public.orders
  add column if not exists channel text not null default 'website';

alter table public.orders
  add column if not exists note text;

-- Drop first so re-running picks up an edited list instead of failing.
alter table public.orders drop constraint if exists orders_channel_check;
alter table public.orders
  add constraint orders_channel_check check (
    channel in ('website', 'facebook', 'instagram', 'viber', 'whatsapp', 'in_person', 'other')
  );

-- ADDING YOUR OWN CHANNEL: add it to the list above, re-run this file, then
-- add the same value to SALES_CHANNELS in src/utils/channels.ts and to the
-- SalesChannel union in src/types.ts. All three have to agree.

-- The original column-level rule applied to every order regardless of where
-- it came from; it is replaced by one that only binds the website.
alter table public.orders drop constraint if exists orders_customer_contact_check;
alter table public.orders drop constraint if exists orders_contact_shape;
alter table public.orders
  add constraint orders_contact_shape check (
    case when channel = 'website'
      then customer_contact ~ '^[0-9]{7}$'
      else char_length(customer_contact) <= 120
    end
  );

create index if not exists orders_channel_idx on public.orders (channel);
