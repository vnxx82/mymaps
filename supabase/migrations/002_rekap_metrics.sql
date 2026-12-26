-- MyMaps — Migrasi tambahan untuk database yang sudah menjalankan 001_init.sql.
-- Menambahkan data profil personal (tinggi/berat/tahun lahir/gender) dan metrik rekap aktivitas
-- (elevasi, heart rate rata-rata & maksimum). Aman dijalankan berulang kali (idempotent).

-- 1. PROFILES: data personal untuk estimasi kalori & rekap
alter table public.profiles
  add column if not exists height_cm numeric(5,1) not null default 170 check (height_cm between 50 and 250);

alter table public.profiles
  add column if not exists weight_kg numeric(5,1) not null default 65 check (weight_kg between 20 and 300);

alter table public.profiles
  add column if not exists birth_year int check (birth_year between 1900 and 2100);

alter table public.profiles
  add column if not exists gender text not null default 'unspecified'
    check (gender in ('male', 'female', 'other', 'unspecified'));

-- 2. WORKOUT_SESSIONS: metrik rekap tambahan
alter table public.workout_sessions
  add column if not exists elevation_gain_m numeric(8,2) not null default 0;

alter table public.workout_sessions
  add column if not exists avg_heart_rate_bpm int check (avg_heart_rate_bpm between 20 and 260);

alter table public.workout_sessions
  add column if not exists max_heart_rate_bpm int check (max_heart_rate_bpm between 20 and 260);

-- Catatan: track_json pada sesi baru memuat 6 elemen per titik:
-- [lng, lat, timestampMs, cumulativeDistanceM, altitudeM?, heartRateBpm?].
-- Data lama dengan 4 elemen tetap kompatibel tanpa migrasi.
