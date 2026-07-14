create extension if not exists pgcrypto;

create table if not exists public.client_os_settings (
  client_id text primary key,
  assistant_name text not null default 'Tony G',
  daily_sync_enabled boolean not null default true,
  self_learning_enabled boolean not null default false,
  forced_learning_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.client_os_settings
  add column if not exists self_learning_enabled boolean not null default false;

alter table public.client_os_settings
  add column if not exists forced_learning_enabled boolean not null default true;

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
  refresh_token_encrypted text
);

alter table public.client_source_connections
  drop constraint if exists client_source_connections_client_id_provider_key;

create unique index if not exists client_source_connections_account_unique_idx
  on public.client_source_connections (client_id, provider, provider_account_id);

alter table public.client_source_connections
  add column if not exists resource_selection_mode text not null default 'all'
    check (resource_selection_mode in ('all', 'selected'));

alter table public.client_source_connections
  add column if not exists selected_resource_ids text[] not null default '{}'::text[];

alter table public.client_source_connections
  add column if not exists resource_snapshot jsonb not null default '[]'::jsonb;

alter table public.client_source_connections enable row level security;

create index if not exists client_source_connections_client_id_idx on public.client_source_connections (client_id);
create index if not exists client_source_connections_provider_idx on public.client_source_connections (client_id, provider);
create index if not exists client_source_connections_sync_idx on public.client_source_connections (client_id, sync_status);

grant usage on schema public to service_role;
grant select, insert, update, delete on public.client_os_settings to service_role;
grant select, insert, update, delete on public.client_source_connections to service_role;

insert into public.client_os_settings (client_id, assistant_name, daily_sync_enabled)
values ('tong', 'Tony G', true)
on conflict (client_id) do nothing;

create table if not exists public.client_chat_sessions (
  id text primary key,
  client_id text not null,
  title text,
  summary text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

alter table public.client_chat_sessions enable row level security;

create table if not exists public.client_chat_messages (
  id uuid primary key default gen_random_uuid(),
  session_id text not null references public.client_chat_sessions(id) on delete cascade,
  client_id text not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  cost jsonb,
  created_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

alter table public.client_chat_messages enable row level security;

create table if not exists public.client_assistant_memories (
  id uuid primary key default gen_random_uuid(),
  client_id text not null,
  session_id text references public.client_chat_sessions(id) on delete set null,
  memory_type text not null default 'conversation' check (memory_type in ('conversation', 'preference', 'instruction', 'fact')),
  content text not null,
  importance integer not null default 3 check (importance between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

alter table public.client_assistant_memories enable row level security;

create index if not exists client_chat_sessions_client_last_idx on public.client_chat_sessions (client_id, last_message_at desc);
create index if not exists client_chat_messages_session_created_idx on public.client_chat_messages (session_id, created_at asc);
create index if not exists client_assistant_memories_client_importance_idx on public.client_assistant_memories (client_id, importance desc, updated_at desc);

grant select, insert, update, delete on public.client_chat_sessions to service_role;
grant select, insert, update, delete on public.client_chat_messages to service_role;
grant select, insert, update, delete on public.client_assistant_memories to service_role;
