create extension if not exists pgcrypto;

create table if not exists public.client_os_settings (
  client_id text primary key,
  assistant_name text not null default 'Tony G',
  daily_sync_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.client_os_settings enable row level security;

create table if not exists public.client_source_connections (
  id uuid primary key default gen_random_uuid(),
  client_id text not null,
  provider text not null,
  provider_account_id text not null,
  account_label text not null,
  status text not null default 'connected' check (status in ('connected', 'pending', 'error')),
  sync_status text not null default 'idle' check (sync_status in ('idle', 'queued', 'syncing', 'error')),
  connected_at timestamptz not null default now(),
  last_sync_at timestamptz,
  scope text,
  expires_at timestamptz,
  resource_selection_mode text not null default 'all' check (resource_selection_mode in ('all', 'selected')),
  selected_resource_ids text[] not null default '{}'::text[],
  resource_snapshot jsonb not null default '[]'::jsonb,
  raw_metadata jsonb not null default '{}'::jsonb,
  access_token_encrypted text,
  refresh_token_encrypted text,
  unique (client_id, provider)
);

alter table public.client_source_connections
  add column if not exists resource_selection_mode text not null default 'all'
    check (resource_selection_mode in ('all', 'selected'));

alter table public.client_source_connections
  add column if not exists selected_resource_ids text[] not null default '{}'::text[];

alter table public.client_source_connections
  add column if not exists resource_snapshot jsonb not null default '[]'::jsonb;

alter table public.client_source_connections enable row level security;

create index if not exists client_source_connections_client_id_idx on public.client_source_connections (client_id);
create index if not exists client_source_connections_sync_idx on public.client_source_connections (client_id, sync_status);

grant usage on schema public to service_role;
grant select, insert, update, delete on public.client_os_settings to service_role;
grant select, insert, update, delete on public.client_source_connections to service_role;

insert into public.client_os_settings (client_id, assistant_name, daily_sync_enabled)
values ('tong', 'Tony G', true)
on conflict (client_id) do nothing;
