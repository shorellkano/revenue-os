-- OpsHelm OS — Scheduled Sends table
-- Run this once in your Supabase SQL Editor (Dashboard → SQL Editor → New query)

create table if not exists scheduled_sends (
  id              uuid default gen_random_uuid() primary key,
  lead_id         uuid not null,
  template_id     uuid,
  campaign_id     uuid not null,
  email_to        text not null,
  email_subject   text not null,
  email_body      text not null,
  scheduled_for   timestamptz not null,
  status          text default 'pending',   -- pending | processing | sent | failed | cancelled
  created_at      timestamptz default now(),
  sent_at         timestamptz,
  error_message   text,
  created_by      uuid
);

-- Disable RLS so the backend scheduler (anon key) can read and update rows
alter table scheduled_sends disable row level security;

-- Index for efficient scheduler polling
create index if not exists idx_scheduled_sends_pending
  on scheduled_sends (status, scheduled_for)
  where status = 'pending';
