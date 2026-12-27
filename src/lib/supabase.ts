import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Nilai publik proyek Supabase (publishable key aman di bundle browser).
// Tetap bisa ditimpa lewat VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY di .env.
const DEFAULT_SUPABASE_URL = 'https://tfhiodxquqfjotxqqalf.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_45wtzIaOEWsY1Jc6JJW8LQ_ps0583SX';

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || DEFAULT_SUPABASE_URL;
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || DEFAULT_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
