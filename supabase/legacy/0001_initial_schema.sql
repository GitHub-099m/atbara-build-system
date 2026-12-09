-- Atbara Build System — initial schema
-- نفّذ هذا الملف في قاعدة بيانات Supabase بعد مراجعة الصلاحيات.

create extension if not exists pgcrypto;

create type public.app_role as enum ('admin', 'engineer', 'client');
create type public.project_status as enum ('draft', 'active', 'paused', 'completed', 'archived');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  role public.app_role not null default 'client',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text,
  email text,
  address text,
  notes text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id),
  name text not null,
  location text not null default 'عطبرة، السودان',
  project_type text not null default 'residential',
  status public.project_status not null default 'draft',
  land_area_m2 numeric(14,2),
  built_area_m2 numeric(14,2),
  floors integer not null default 1 check (floors > 0),
  currency_code text not null default 'SDG',
  notes text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_role public.app_role not null,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  unit text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.resource_prices (
  id uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources(id),
  supplier_name text,
  location text not null default 'عطبرة',
  unit_price numeric(16,2) not null check (unit_price >= 0),
  currency_code text not null default 'SDG',
  transport_cost numeric(16,2) not null default 0 check (transport_cost >= 0),
  price_date date not null default current_date,
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.estimates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  version integer not null default 1 check (version > 0),
  title text not null default 'التقدير الأولي',
  currency_code text not null default 'SDG',
  exchange_rate numeric(16,4),
  price_snapshot jsonb not null default '{}'::jsonb,
  assumptions jsonb not null default '[]'::jsonb,
  subtotal numeric(18,2) not null default 0,
  contingency numeric(18,2) not null default 0,
  grand_total numeric(18,2) not null default 0,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(project_id, version)
);

create table public.boq_items (
  id uuid primary key default gen_random_uuid(),
  estimate_id uuid not null references public.estimates(id) on delete cascade,
  parent_id uuid references public.boq_items(id) on delete cascade,
  code text,
  description text not null,
  category text not null,
  unit text not null,
  quantity numeric(18,4) not null default 0 check (quantity >= 0),
  waste_percent numeric(6,2) not null default 0 check (waste_percent between 0 and 100),
  unit_price numeric(18,2) not null default 0 check (unit_price >= 0),
  total numeric(18,2) not null default 0 check (total >= 0),
  sort_order integer not null default 0
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  transaction_type text not null check (transaction_type in ('expense', 'payment', 'income')),
  category text not null,
  description text,
  amount numeric(18,2) not null check (amount >= 0),
  currency_code text not null default 'SDG',
  transaction_date date not null default current_date,
  recorded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.progress_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  stage_name text not null,
  progress_percent numeric(5,2) not null check (progress_percent between 0 and 100),
  notes text,
  update_date date not null default current_date,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  content_type text,
  uploaded_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  entity_type text not null,
  entity_id uuid,
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index projects_client_id_idx on public.projects(client_id);
create index projects_created_by_idx on public.projects(created_by);
create index resource_prices_lookup_idx on public.resource_prices(resource_id, price_date desc);
create index estimates_project_id_idx on public.estimates(project_id, version desc);
create index boq_items_estimate_id_idx on public.boq_items(estimate_id);
create index transactions_project_date_idx on public.transactions(project_id, transaction_date desc);
create index progress_project_date_idx on public.progress_updates(project_id, update_date desc);

-- RLS enabled. Policies must be added and tested before production use.
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.resources enable row level security;
alter table public.resource_prices enable row level security;
alter table public.estimates enable row level security;
alter table public.boq_items enable row level security;
alter table public.transactions enable row level security;
alter table public.progress_updates enable row level security;
alter table public.attachments enable row level security;
alter table public.audit_logs enable row level security;

-- Intentionally no permissive policies yet: this is a secure-by-default scaffold.
-- Add role-aware policies before connecting any production client.
