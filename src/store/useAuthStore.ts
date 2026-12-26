import { create } from 'zustand';
import { db, enqueueSync } from '../lib/db';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { buildInitialDemoData } from '../lib/seedData';
import type { UserProfile } from '../types/domain';

const LOCAL_USER_ID = 'local-user';
const SESSION_KEY = 'mymaps_active_user_id';

function createDefaultProfile(
  id: string,
  email: string,
  displayName: string,
  isLocalDemo: boolean
): UserProfile {
  return {
    id,
    email,
    displayName,
    isLocalDemo,
    goal: 'beginner_5k',
    level: 'beginner',
    heightCm: 170,
    weightKg: 65,
    birthYear: null,
    gender: 'unspecified',
    weeklyTargetKm: 15,
    daysPerWeek: 3,
    alleyMode: 'prefer_alleys',
    gpsMaxAccuracyM: 25,
    checkpointRadiusM: 20,
    voiceEnabled: true,
    vibrationEnabled: true,
    autoPause: true,
    theme: 'light',
    mapStyle: 'liberty',
    updatedAt: new Date().toISOString(),
  };
}

type RemoteProfileRow = {
  display_name?: string | null;
  goal?: UserProfile['goal'] | null;
  level?: UserProfile['level'] | null;
  height_cm?: number | string | null;
  weight_kg?: number | string | null;
  birth_year?: number | string | null;
  gender?: UserProfile['gender'] | null;
  weekly_target_km?: number | string | null;
  days_per_week?: number | string | null;
  alley_mode?: UserProfile['alleyMode'] | null;
  gps_max_accuracy_m?: number | string | null;
  checkpoint_radius_m?: number | string | null;
  voice_enabled?: boolean | null;
  vibration_enabled?: boolean | null;
  auto_pause?: boolean | null;
};

function mergeRemoteProfile(
  local: UserProfile,
  remote: RemoteProfileRow | null
): UserProfile {
  if (!remote) return local;
  return {
    ...local,
    displayName: remote.display_name || local.displayName,
    goal: remote.goal || local.goal,
    level: remote.level || local.level,
    heightCm: Number(remote.height_cm ?? local.heightCm),
    weightKg: Number(remote.weight_kg ?? local.weightKg),
    birthYear: remote.birth_year ? Number(remote.birth_year) : null,
    gender: remote.gender || local.gender,
    weeklyTargetKm: Number(remote.weekly_target_km ?? local.weeklyTargetKm),
    daysPerWeek: Number(remote.days_per_week ?? local.daysPerWeek),
    alleyMode: remote.alley_mode || local.alleyMode,
    gpsMaxAccuracyM: Number(remote.gps_max_accuracy_m ?? local.gpsMaxAccuracyM),
    checkpointRadiusM: Number(remote.checkpoint_radius_m ?? local.checkpointRadiusM),
    voiceEnabled: Boolean(remote.voice_enabled ?? local.voiceEnabled),
    vibrationEnabled: Boolean(remote.vibration_enabled ?? local.vibrationEnabled),
    autoPause: Boolean(remote.auto_pause ?? local.autoPause),
  };
}

function applyThemeClass(theme: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

interface AuthState {
  user: UserProfile | null;
  initialized: boolean;
  loading: boolean;
  error: string | null;
  initAuth: () => Promise<void>;
  signInLocalDemo: (displayName?: string) => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signUpEmail: (email: string, password: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  initialized: false,
  loading: false,
  error: null,

  initAuth: async () => {
    try {
      // Check Supabase session first if configured
      if (isSupabaseConfigured && supabase) {
        const { data } = await supabase.auth.getSession();
        const sbUser = data.session?.user;
        if (sbUser) {
          let localProfile = await db.profiles.get(sbUser.id);
          if (!localProfile) {
            const { data: remoteProfile } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', sbUser.id)
              .maybeSingle();
            const remote = (remoteProfile ?? null) as RemoteProfileRow | null;
            localProfile = createDefaultProfile(
              sbUser.id,
              sbUser.email || '',
              remote?.display_name ||
                (sbUser.user_metadata?.display_name as string) ||
                (sbUser.user_metadata?.full_name as string) ||
                (sbUser.user_metadata?.name as string) ||
                sbUser.email?.split('@')[0] ||
                'Pelari',
              false
            );
            localProfile = mergeRemoteProfile(localProfile, remote);
            await db.profiles.put(localProfile);
          }
          applyThemeClass(localProfile.theme);
          set({ user: localProfile, initialized: true });
          return;
        }
      }

      // Restore local session if exists
      const savedUserId = localStorage.getItem(SESSION_KEY);
      if (savedUserId) {
        const localProfile = await db.profiles.get(savedUserId);
        if (localProfile) {
          applyThemeClass(localProfile.theme);
          set({ user: localProfile, initialized: true });
          return;
        }
      }
      set({ user: null, initialized: true });
    } catch {
      set({ user: null, initialized: true });
    }
  },

  signInLocalDemo: async (displayName = 'Pelari MyMaps') => {
    set({ loading: true, error: null });
    try {
      let profile = await db.profiles.get(LOCAL_USER_ID);
      if (!profile) {
        profile = createDefaultProfile(LOCAL_USER_ID, 'lokal@mymaps.app', displayName, true);
        await db.profiles.put(profile);

        const existingRoutes = await db.routes.where('userId').equals(LOCAL_USER_ID).count();
        if (existingRoutes === 0) {
          const demo = buildInitialDemoData(LOCAL_USER_ID);
          await db.routes.bulkPut(demo.routes);
          await db.workoutSessions.bulkPut(demo.sessions);
          await db.trainingPrograms.bulkPut(demo.programs);
        }
      }
      localStorage.setItem(SESSION_KEY, LOCAL_USER_ID);
      applyThemeClass(profile.theme);
      set({ user: profile, loading: false });
    } catch (e) {
      set({
        loading: false,
        error: e instanceof Error ? e.message : 'Gagal masuk ke Mode Lokal.',
      });
    }
  },

  signInEmail: async (email, password) => {
    if (!isSupabaseConfigured || !supabase) {
      set({
        error: 'Supabase belum dikonfigurasi (.env kosong). Gunakan Mode Lokal untuk langsung memakai aplikasi.',
      });
      return;
    }
    set({ loading: true, error: null });
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) {
        throw new Error(error?.message || 'Email atau password salah.');
      }
      const { data: remoteProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .maybeSingle();
      const remote = (remoteProfile ?? null) as RemoteProfileRow | null;
      let profile = await db.profiles.get(data.user.id);
      if (!profile) {
        profile = createDefaultProfile(
          data.user.id,
          data.user.email || email,
          remote?.display_name ||
            (data.user.user_metadata?.display_name as string) ||
            email.split('@')[0],
          false
        );
      }
      profile = mergeRemoteProfile(profile, remote);
      await db.profiles.put(profile);
      localStorage.setItem(SESSION_KEY, data.user.id);
      applyThemeClass(profile.theme);
      set({ user: profile, loading: false });
    } catch (e) {
      set({
        loading: false,
        error: e instanceof Error ? e.message : 'Gagal login.',
      });
    }
  },

  signInGoogle: async () => {
    if (!isSupabaseConfigured || !supabase) {
      set({
        error: 'Supabase belum dikonfigurasi (.env kosong). Gunakan Mode Lokal untuk langsung memakai aplikasi.',
      });
      return;
    }
    set({ loading: true, error: null });
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (error) throw new Error(error.message);
      // Browser diarahkan ke Google; halaman akan dimuat ulang saat kembali.
    } catch (e) {
      set({
        loading: false,
        error: e instanceof Error ? e.message : 'Gagal masuk dengan Google.',
      });
    }
  },

  signUpEmail: async (email, password, displayName) => {
    if (!isSupabaseConfigured || !supabase) {
      set({
        error: 'Supabase belum dikonfigurasi (.env kosong). Gunakan Mode Lokal untuk langsung memakai aplikasi.',
      });
      return;
    }
    set({ loading: true, error: null });
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName } },
      });
      if (error) throw new Error(error.message);
      if (data.user && data.session) {
        const profile = createDefaultProfile(
          data.user.id,
          data.user.email || email,
          displayName || email.split('@')[0],
          false
        );
        await db.profiles.put(profile);
        localStorage.setItem(SESSION_KEY, data.user.id);
        applyThemeClass(profile.theme);
        set({ user: profile, loading: false });
      } else {
        set({
          loading: false,
          error: 'Pendaftaran berhasil. Silakan cek email untuk verifikasi akun sebelum masuk.',
        });
      }
    } catch (e) {
      set({
        loading: false,
        error: e instanceof Error ? e.message : 'Gagal mendaftar.',
      });
    }
  },

  signOut: async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    localStorage.removeItem(SESSION_KEY);
    set({ user: null, error: null });
  },

  updateProfile: async (patch) => {
    const current = get().user;
    if (!current) return;
    const updated: UserProfile = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    await db.profiles.put(updated);
    if (patch.theme) applyThemeClass(patch.theme);
    set({ user: updated });

    if (!updated.isLocalDemo && isSupabaseConfigured && supabase) {
      const payload = {
        id: updated.id,
        display_name: updated.displayName,
        goal: updated.goal,
        level: updated.level,
        height_cm: updated.heightCm ?? 170,
        weight_kg: updated.weightKg ?? 65,
        birth_year: updated.birthYear ?? null,
        gender: updated.gender ?? 'unspecified',
        weekly_target_km: updated.weeklyTargetKm,
        days_per_week: updated.daysPerWeek,
        alley_mode: updated.alleyMode,
        gps_max_accuracy_m: updated.gpsMaxAccuracyM,
        checkpoint_radius_m: updated.checkpointRadiusM,
        voice_enabled: updated.voiceEnabled,
        vibration_enabled: updated.vibrationEnabled,
        auto_pause: updated.autoPause,
        updated_at: updated.updatedAt,
      };
      try {
        const { error } = await supabase.from('profiles').upsert(payload);
        if (error) {
          await enqueueSync({
            table: 'profiles',
            recordId: updated.id,
            operation: 'upsert',
            payload: updated,
          });
        }
      } catch {
        await enqueueSync({
          table: 'profiles',
          recordId: updated.id,
          operation: 'upsert',
          payload: updated,
        });
      }
    }
  },

  clearError: () => set({ error: null }),
}));
