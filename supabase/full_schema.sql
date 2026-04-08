-- ============================================================
--  OpsHelm OS — Complete Database Schema
--  Run this ONCE in your new Supabase project:
--  Dashboard → SQL Editor → New query → paste → Run
-- ============================================================

-- ── 1. Custom ENUM types ──────────────────────────────────────────────────────

create type app_role        as enum ('admin', 'growth_manager', 'operator');
create type campaign_status as enum ('draft', 'active', 'paused', 'completed');
create type lead_status     as enum ('DISC','QUAL','HREV','OUTD','RPLD','DEMO','CONV','NORSP','ARCH');
create type message_status  as enum ('queued','sent','delivered','replied','failed');
create type platform_type   as enum ('instagram','tiktok','linkedin','email','whatsapp');
create type template_type   as enum ('day1','day3','day7');

-- ── 2. Core tables ────────────────────────────────────────────────────────────

create table brands (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  logo_url      text,
  signup_target int,
  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);

create table campaigns (
  id             uuid primary key default gen_random_uuid(),
  brand_id       uuid not null references brands(id) on delete cascade,
  name           text not null,
  platform       platform_type not null,
  status         campaign_status default 'draft',
  daily_limit    int default 50,
  icp_definition text,
  signup_target  int,
  start_date     date,
  end_date       date,
  created_by     uuid references auth.users(id),
  created_at     timestamptz default now(),
  updated_at     timestamptz default now()
);

create table leads (
  id                  uuid primary key default gen_random_uuid(),
  brand_id            uuid not null references brands(id) on delete cascade,
  campaign_id         uuid not null references campaigns(id) on delete cascade,
  platform            platform_type not null,
  full_name           text,
  handle              text,
  company_name        text,
  score               int,
  status              lead_status default 'QUAL',
  notes               text,
  reply_received      boolean default false,
  messages_sent_count int default 0,
  last_contact_date   timestamptz,
  next_followup_date  date,
  converted_date      date,
  archived_reason     text,
  discovery_date      date default current_date,
  assigned_to         uuid references auth.users(id),
  created_at          timestamptz default now(),
  updated_at          timestamptz default now()
);

create table templates (
  id            uuid primary key default gen_random_uuid(),
  campaign_id   uuid not null references campaigns(id) on delete cascade,
  template_type template_type default 'day1',
  variant       text default 'A',
  subject       text,
  body          text not null,
  cta           text,
  active        boolean default false,
  approved_at   timestamptz,
  approved_by   uuid references auth.users(id),
  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);

create table messages_log (
  id            uuid primary key default gen_random_uuid(),
  lead_id       uuid not null references leads(id) on delete cascade,
  template_id   uuid references templates(id),
  sent_by       uuid references auth.users(id),
  status        message_status default 'sent',
  reply_content text,
  sent_at       timestamptz default now(),
  created_at    timestamptz default now()
);

create table follow_up_schedules (
  id             uuid primary key default gen_random_uuid(),
  lead_id        uuid not null references leads(id) on delete cascade,
  scheduled_type text not null,          -- 'day3' | 'day7'
  scheduled_for  date not null,
  status         text default 'pending', -- 'pending' | 'completed'
  completed_at   timestamptz,
  created_at     timestamptz default now()
);

create table outreach_accounts (
  id                    uuid primary key default gen_random_uuid(),
  brand_id              uuid not null references brands(id) on delete cascade,
  platform              platform_type not null,
  handle                text not null,
  status                text default 'active',
  credentials_encrypted text,
  created_at            timestamptz default now(),
  updated_at            timestamptz default now()
);

create table analytics_snapshots (
  id               uuid primary key default gen_random_uuid(),
  campaign_id      uuid not null references campaigns(id) on delete cascade,
  date             date default current_date,
  leads_discovered int,
  leads_qualified  int,
  messages_sent    int,
  replies_received int,
  conversions      int,
  response_rate    numeric(5,2),
  conversion_rate  numeric(5,2),
  created_at       timestamptz default now()
);

create table profiles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  full_name  text,
  avatar_url text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table user_roles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       app_role default 'growth_manager',
  created_at timestamptz default now()
);

-- ── 3. Scheduled sends (auto-email queue) ────────────────────────────────────

create table scheduled_sends (
  id            uuid primary key default gen_random_uuid(),
  lead_id       uuid not null,
  template_id   uuid,
  campaign_id   uuid not null,
  email_to      text not null,
  email_subject text not null,
  email_body    text not null,
  scheduled_for timestamptz not null,
  status        text default 'pending', -- pending | processing | sent | failed | cancelled
  created_at    timestamptz default now(),
  sent_at       timestamptz,
  error_message text,
  created_by    uuid
);

-- Disable RLS on scheduled_sends so the backend scheduler (anon key) can process it
alter table scheduled_sends disable row level security;

-- Index for efficient scheduler polling
create index idx_scheduled_sends_pending
  on scheduled_sends (status, scheduled_for)
  where status = 'pending';

-- ── 4. Row Level Security — allow all authenticated users ────────────────────
-- (This is a single-team tool; all authenticated users share the same workspace)

alter table brands               enable row level security;
alter table campaigns            enable row level security;
alter table leads                enable row level security;
alter table templates            enable row level security;
alter table messages_log         enable row level security;
alter table follow_up_schedules  enable row level security;
alter table outreach_accounts    enable row level security;
alter table analytics_snapshots  enable row level security;
alter table profiles             enable row level security;
alter table user_roles           enable row level security;

-- Grant full access to any signed-in user
create policy "auth_all_brands"               on brands               for all to authenticated using (true) with check (true);
create policy "auth_all_campaigns"            on campaigns            for all to authenticated using (true) with check (true);
create policy "auth_all_leads"                on leads                for all to authenticated using (true) with check (true);
create policy "auth_all_templates"            on templates            for all to authenticated using (true) with check (true);
create policy "auth_all_messages_log"         on messages_log         for all to authenticated using (true) with check (true);
create policy "auth_all_follow_up_schedules"  on follow_up_schedules  for all to authenticated using (true) with check (true);
create policy "auth_all_outreach_accounts"    on outreach_accounts    for all to authenticated using (true) with check (true);
create policy "auth_all_analytics_snapshots"  on analytics_snapshots  for all to authenticated using (true) with check (true);
create policy "auth_all_profiles"             on profiles             for all to authenticated using (true) with check (true);
create policy "auth_all_user_roles"           on user_roles           for all to authenticated using (true) with check (true);

-- ── 5. Auto-create profile on signup ─────────────────────────────────────────

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (user_id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ── 6. has_role helper function ───────────────────────────────────────────────

create or replace function public.has_role(_user_id uuid, _role app_role)
returns boolean language sql security definer as $$
  select exists (
    select 1 from user_roles
    where user_id = _user_id and role = _role
  );
$$;
