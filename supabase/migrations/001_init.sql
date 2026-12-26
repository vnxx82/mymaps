-- MyMaps Database Schema (PostgreSQL + JSONB + Row Level Security)
-- Ringan dan optimal untuk pemakaian pribadi / komunitas kecil (2-5 orang) tanpa ketergantungan PostGIS.

create extension if not exists "pgcrypto";

-- 1. PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Pelari MyMaps',
  goal text not null default 'fitness' check (goal in ('beginner_5k', 'fitness', 'stamina_10k', 'speed_interval', 'daily_walk')),
  level text not null default 'beginner' check (level in ('beginner', 'intermediate', 'advanced')),
  height_cm numeric(5,1) not null default 170 check (height_cm between 50 and 250),
  weight_kg numeric(5,1) not null default 65 check (weight_kg between 20 and 300),
  birth_year int check (birth_year between 1900 and 2100),
  gender text not null default 'unspecified' check (gender in ('male', 'female', 'other', 'unspecified')),
  weekly_target_km numeric(6,2) not null default 15,
  days_per_week int not null default 3 check (days_per_week between 1 and 7),
  alley_mode text not null default 'prefer_alleys' check (alley_mode in ('prefer_alleys', 'balanced', 'avoid_alleys')),
  gps_max_accuracy_m int not null default 25 check (gps_max_accuracy_m between 5 and 100),
  checkpoint_radius_m int not null default 20 check (checkpoint_radius_m between 5 and 100),
  voice_enabled boolean not null default true,
  vibration_enabled boolean not null default true,
  auto_pause boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 2. ROUTES
create table if not exists public.routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  description text not null default '',
  activity_type text not null default 'run' check (activity_type in ('run', 'walk')),
  routing_mode text not null default 'hybrid' check (routing_mode in ('valhalla', 'osrm', 'manual', 'hybrid')),
  alley_mode text not null default 'prefer_alleys' check (alley_mode in ('prefer_alleys', 'balanced', 'avoid_alleys')),
  total_distance_m numeric(10,2) not null default 0,
  waypoints_json jsonb not null default '[]'::jsonb,
  coordinates_json jsonb not null default '[]'::jsonb,
  maneuvers_json jsonb not null default '[]'::jsonb,
  checkpoints_json jsonb not null default '[]'::jsonb,
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. TRAINING PROGRAMS
create table if not exists public.training_programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  description text not null default '',
  goal text not null default 'fitness',
  level text not null default 'beginner',
  duration_weeks int not null default 4 check (duration_weeks between 1 and 24),
  days_json jsonb not null default '[]'::jsonb,
  is_active boolean not null default false,
  start_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. WORKOUT SESSIONS (Catatan Progress & Track GPS)
create table if not exists public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  route_id uuid references public.routes (id) on delete set null,
  program_id uuid references public.training_programs (id) on delete set null,
  program_day_id text,
  title text not null,
  activity_type text not null default 'run' check (activity_type in ('run', 'walk')),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  moving_duration_s int not null default 0,
  elapsed_duration_s int not null default 0,
  distance_m numeric(10,2) not null default 0,
  planned_distance_m numeric(10,2),
  avg_pace_sec_per_km numeric(8,2),
  calories_est int not null default 0,
  splits_json jsonb not null default '[]'::jsonb,
  track_json jsonb not null default '[]'::jsonb,
  checkpoint_logs_json jsonb not null default '[]'::jsonb,
  elevation_gain_m numeric(8,2) not null default 0,
  avg_heart_rate_bpm int check (avg_heart_rate_bpm between 20 and 260),
  max_heart_rate_bpm int check (max_heart_rate_bpm between 20 and 260),
  rpe_rating int check (rpe_rating between 1 and 5),
  feeling text check (feeling in ('great', 'good', 'ok', 'tired')),
  notes text not null default '',
  is_manual boolean not null default false,
  created_at timestamptz not null default now()
);

-- INDEXES
create index if not exists idx_routes_user_id on public.routes (user_id);
create index if not exists idx_programs_user_id on public.training_programs (user_id);
create index if not exists idx_sessions_user_id_started on public.workout_sessions (user_id, started_at desc);

-- ROW LEVEL SECURITY (RLS) - Data lokasi pribadi terkunci per pengguna
alter table public.profiles enable row level security;
alter table public.routes enable row level security;
alter table public.training_programs enable row level security;
alter table public.workout_sessions enable row level security;

-- Policies: Profiles
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Policies: Routes
create policy "routes_select_own_or_shared" on public.routes
  for select using (auth.uid() = user_id or is_shared = true);
create policy "routes_insert_own" on public.routes
  for insert with check (auth.uid() = user_id);
create policy "routes_update_own" on public.routes
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "routes_delete_own" on public.routes
  for delete using (auth.uid() = user_id);

-- Policies: Training Programs
create policy "programs_all_own" on public.training_programs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Policies: Workout Sessions
create policy "sessions_all_own" on public.workout_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Auto-create profile row saat pengguna baru mendaftar
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
