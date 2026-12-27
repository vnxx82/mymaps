import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Activity,
  ChevronRight,
  ClipboardList,
  Download,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Save,
  Settings,
  Trash2,
  Upload,
  X,
  Navigation,
  Volume2,
  HeartPulse,
  Pause,
} from 'lucide-react';
import type { ReactNode } from 'react';
import {
  CaloriesIcon,
  DistanceIcon,
  ElevationIcon,
  MapFoldIcon,
  PaceIcon,
  StopwatchIcon,
  StreakIcon,
  TrophyIcon,
} from '../components/ui/SportIcons';
import { useAuthStore } from '../store/useAuthStore';
import { useDataStore } from '../store/useDataStore';
import { useTrackingStore } from '../store/useTrackingStore';
import {
  estimateCalories,
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
} from '../lib/geo/distance';
import { downloadTextFile, exportSessionsToCsv } from '../lib/geo/gpx';
import { RPE_SCALE_LABELS, formatPaceTickFromMin } from '../lib/labels';
import { exportAllLocalData } from '../lib/db';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  calculateStreakDays,
  getSessionsForYear,
  getYearlySummary,
  toLocalDateKey,
} from '../lib/stats';
import { ActivityCard } from '../components/progress/ActivityCard';
import { SessionDetailModal } from '../components/progress/SessionDetailModal';
import { RecapShareModal } from '../components/progress/RecapShareModal';
import { Switch } from '../components/ui/Switch';
import type {
  ActivityType,
  AlleyMode,
  FeelingRating,
  Gender,
  WorkoutSession,
} from '../types/domain';

const GENDER_LABELS: Record<Gender, string> = {
  unspecified: 'Tidak disebutkan',
  male: 'Laki-laki',
  female: 'Perempuan',
  other: 'Lainnya',
};

interface ProfileDraft {
  displayName: string;
  heightCm: string;
  weightKg: string;
  birthYear: string;
  gender: Gender;
  weeklyTargetKm: string;
}

function buildProfileDraft(
  user: {
    displayName: string;
    heightCm?: number;
    weightKg?: number;
    birthYear?: number | null;
    gender?: Gender;
    weeklyTargetKm?: number;
  } | null
): ProfileDraft {
  return {
    displayName: user?.displayName || '',
    heightCm: String(user?.heightCm ?? 170),
    weightKg: String(user?.weightKg ?? 65),
    birthYear: user?.birthYear ? String(user.birthYear) : '',
    gender: user?.gender ?? 'unspecified',
    weeklyTargetKm: String(user?.weeklyTargetKm ?? 15),
  };
}

export function YouPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, updateProfile, signOut } = useAuthStore();
  const {
    routes,
    sessions,
    saveSession,
    deleteSession,
    clearDemoData,
    syncNow,
    syncing,
    pendingSyncCount,
    importBackupJson,
  } = useDataStore();
  const trackingStatus = useTrackingStore((s) => s.status);
  const resetTrackingSession = useTrackingStore((s) => s.resetSession);

  const [subTab, setSubTab] = useState<'progress' | 'activities' | 'settings'>(
    searchParams.get('manual') === '1' ? 'activities' : 'progress'
  );
  const [sportFilter, setSportFilter] = useState<'all' | 'run' | 'walk'>('all');
  const [filterType, setFilterType] = useState<'all' | 'run' | 'walk' | 'manual'>('all');
  const [selectedSession, setSelectedSession] = useState<WorkoutSession | null>(null);
  const [recapSession, setRecapSession] = useState<WorkoutSession | null>(null);
  const [manualOpen, setManualOpen] = useState(searchParams.get('manual') === '1');
  const [toast, setToast] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const profileFormRef = useRef<HTMLFormElement | null>(null);

  const hasDemoData = useMemo(
    () =>
      routes.some((r) => r.id.startsWith('demo-')) ||
      sessions.some((s) => s.id.startsWith('demo-')),
    [routes, sessions]
  );

  // Form data pribadi
  const [profileDraft, setProfileDraft] = useState<ProfileDraft>(() => buildProfileDraft(user));
  const [profileErrors, setProfileErrors] = useState<Partial<Record<keyof ProfileDraft, string>>>({});
  const loadedUserIdRef = useRef<string | null>(user?.id ?? null);

  // Manual log form
  const [mTitle, setMTitle] = useState('');
  const [mType, setMType] = useState<ActivityType>('run');
  const [mKm, setMKm] = useState('3.0');
  const [mMin, setMMin] = useState('22');
  const [mElevation, setMElevation] = useState('');
  const [mAvgHr, setMAvgHr] = useState('');
  const [mRpe, setMRpe] = useState(3);
  const [mFeeling, setMFeeling] = useState<FeelingRating>('good');
  const [mNotes, setMNotes] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (loadedUserIdRef.current === (user?.id ?? null)) return;
    loadedUserIdRef.current = user?.id ?? null;
    setProfileDraft(buildProfileDraft(user));
    setProfileErrors({});
  }, [user]);

  useEffect(() => {
    if (!manualOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setManualOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [manualOpen]);

  const currentYear = new Date().getFullYear();
  const yearSessions = useMemo(() => getSessionsForYear(sessions, currentYear), [sessions, currentYear]);
  const yearly = useMemo(() => getYearlySummary(sessions, currentYear), [sessions, currentYear]);
  const streakDays = useMemo(() => calculateStreakDays(sessions), [sessions]);

  // Data minggu ini + 12 minggu terakhir (ala chart Kemajuan Strava)
  const filteredBySport = useMemo(
    () =>
      sportFilter === 'all'
        ? sessions
        : sessions.filter((s) => s.activityType === sportFilter),
    [sessions, sportFilter]
  );

  const thisWeek = useMemo(() => {
    const today = new Date();
    const diffToMon = today.getDay() === 0 ? -6 : 1 - today.getDay();
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() + diffToMon);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    const list = filteredBySport.filter((s) => {
      const t = new Date(s.startedAt).getTime();
      return t >= start.getTime() && t <= end.getTime();
    });
    const distM = list.reduce((a, b) => a + b.distanceM, 0);
    const durS = list.reduce((a, b) => a + b.movingDurationS, 0);
    const elevM = list.reduce((a, b) => a + (b.elevationGainM ?? 0), 0);
    const label = `${start.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    return { distM, durS, elevM, label, count: list.length };
  }, [filteredBySport]);

  const twelveWeekData = useMemo(() => {
    const buckets: { label: string; km: number }[] = [];
    const today = new Date();
    const diffToMon = today.getDay() === 0 ? -6 : 1 - today.getDay();
    const currentMon = new Date(today.getFullYear(), today.getMonth(), today.getDate() + diffToMon);

    for (let i = 11; i >= 0; i--) {
      const start = new Date(currentMon);
      start.setDate(currentMon.getDate() - i * 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      const sumM = filteredBySport
        .filter((s) => {
          const t = new Date(s.startedAt).getTime();
          return t >= start.getTime() && t <= end.getTime();
        })
        .reduce((a, b) => a + b.distanceM, 0);
      buckets.push({
        label:
          i === 0
            ? 'Ini'
            : i % 4 === 0
            ? start.toLocaleDateString('id-ID', { month: 'short' }).toUpperCase()
            : '',
        km: Number((sumM / 1000).toFixed(2)),
      });
    }
    return buckets;
  }, [filteredBySport]);

  // Mini matriks 28 hari terakhir (ala kartu "Beruntun" Strava)
  const dotMatrix = useMemo(() => {
    const activeKeys = new Set(sessions.map((s) => toLocalDateKey(new Date(s.startedAt))));
    const today = new Date();
    const todayKey = toLocalDateKey(today);
    const items: { key: string; active: boolean; isToday: boolean }[] = [];
    for (let i = 27; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const key = toLocalDateKey(d);
      items.push({ key, active: activeKeys.has(key), isToday: key === todayKey });
    }
    return items;
  }, [sessions]);

  const paceTrendData = useMemo(() => {
    return [...yearSessions]
      .filter((s) => s.avgPaceSecPerKm && s.distanceM >= 500 && !s.isSimulated)
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())
      .slice(0, 10)
      .reverse()
      .map((s) => ({
        date: new Date(s.startedAt).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
        }),
        paceMin: Number(((s.avgPaceSecPerKm || 0) / 60).toFixed(2)),
      }));
  }, [yearSessions]);

  const filteredSessions = useMemo(
    () =>
      sessions.filter((s) => {
        if (filterType === 'all') return true;
        if (filterType === 'manual') return s.isManual;
        return s.activityType === filterType;
      }),
    [sessions, filterType]
  );

  const selectedRoute = useMemo(
    () => (selectedSession?.routeId ? routes.find((r) => r.id === selectedSession.routeId) ?? null : null),
    [routes, selectedSession]
  );

  const handleOpenEditProfile = () => {
    setSubTab('settings');
    window.setTimeout(() => {
      profileFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const errors: Partial<Record<keyof ProfileDraft, string>> = {};
    const name = profileDraft.displayName.trim();
    const height = Number(profileDraft.heightCm);
    const weight = Number(profileDraft.weightKg);
    const weeklyTarget = Number(profileDraft.weeklyTargetKm);
    const birthYearRaw = profileDraft.birthYear.trim();
    const birthYear = birthYearRaw ? Number(birthYearRaw) : null;

    if (name.length < 1 || name.length > 40) errors.displayName = 'Nama wajib 1–40 karakter.';
    if (!Number.isFinite(height) || height < 100 || height > 250) errors.heightCm = 'Harus 100–250 cm.';
    if (!Number.isFinite(weight) || weight < 25 || weight > 300) errors.weightKg = 'Harus 25–300 kg.';
    if (
      birthYearRaw &&
      (!Number.isInteger(birthYear) || (birthYear as number) < 1920 || (birthYear as number) > currentYear)
    ) {
      errors.birthYear = `Harus 1920–${currentYear}.`;
    }
    if (!Number.isFinite(weeklyTarget) || weeklyTarget < 1 || weeklyTarget > 200) {
      errors.weeklyTargetKm = 'Harus 1–200 km.';
    }

    setProfileErrors(errors);
    if (Object.keys(errors).length > 0) {
      showToast('Periksa kembali data pribadi.');
      return;
    }

    await updateProfile({
      displayName: name,
      heightCm: Math.round(height),
      weightKg: Math.round(weight * 10) / 10,
      birthYear,
      gender: profileDraft.gender,
      weeklyTargetKm: Math.round(weeklyTarget),
    });
    setProfileDraft((prev) => ({ ...prev, displayName: name }));
    showToast('Data pribadi tersimpan!');
  };

  const handleSaveManualLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setManualError(null);
    const km = Number(mKm);
    const minutes = Number(mMin);
    if (!Number.isFinite(km) || km <= 0) {
      setManualError('Jarak harus lebih dari 0 km.');
      return;
    }
    if (!Number.isFinite(minutes) || minutes <= 0) {
      setManualError('Durasi harus lebih dari 0 menit.');
      return;
    }
    const elevationRaw = mElevation.trim() ? Number(mElevation) : null;
    if (elevationRaw !== null && (!Number.isFinite(elevationRaw) || elevationRaw < 0 || elevationRaw > 10000)) {
      setManualError('Elevasi harus di antara 0–10.000 m.');
      return;
    }
    const hrRaw = mAvgHr.trim() ? Number(mAvgHr) : null;
    if (hrRaw !== null && (!Number.isFinite(hrRaw) || hrRaw < 30 || hrRaw > 250)) {
      setManualError('Heart rate harus 30–250 bpm.');
      return;
    }

    const distM = Math.max(0, km * 1000);
    const durS = Math.max(60, minutes * 60);
    const nowIso = new Date().toISOString();
    const record: WorkoutSession = {
      id: crypto.randomUUID(),
      userId: user.id,
      title: mTitle.trim() || (mType === 'run' ? 'Lari Manual' : 'Jalan Manual'),
      activityType: mType,
      startedAt: nowIso,
      endedAt: nowIso,
      movingDurationS: durS,
      elapsedDurationS: durS,
      distanceM: distM,
      avgPaceSecPerKm: distM > 0 ? durS / (distM / 1000) : null,
      caloriesEst: estimateCalories(distM, mType, user.weightKg),
      elevationGainM: elevationRaw !== null ? Math.round(elevationRaw) : undefined,
      avgHeartRateBpm: hrRaw !== null ? Math.round(hrRaw) : null,
      maxHeartRateBpm: null,
      splits: [],
      track: [],
      checkpointLogs: [],
      rpeRating: mRpe,
      feeling: mFeeling,
      notes: mNotes,
      isManual: true,
      createdAt: nowIso,
    };
    await saveSession(record, Boolean(user.isLocalDemo));
    setManualOpen(false);
    setMTitle('');
    setMNotes('');
    setMElevation('');
    setMAvgHr('');
    setManualError(null);
    showToast('Catatan manual ditambahkan!');
  };

  const handleExportBackup = async () => {
    if (!user) return;
    const data = await exportAllLocalData(user.id);
    downloadTextFile(
      `mymaps-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(data, null, 2),
      'application/json'
    );
    showToast('Backup JSON diunduh');
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    try {
      const text = await file.text();
      const count = await importBackupJson(user.id, text, Boolean(user.isLocalDemo));
      showToast(`Berhasil memulihkan ${count} data!`);
    } catch {
      showToast('File backup JSON tidak valid');
    } finally {
      e.target.value = '';
    }
  };

  const manualEstimatedCalories = estimateCalories(
    Math.max(0, (Number(mKm) || 0) * 1000),
    mType,
    user?.weightKg
  );

  return (
    <div className="max-w-3xl mx-auto pb-8">
      {toast && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-4 py-2 rounded-full bg-accent text-white text-xs font-semibold shadow-lg pointer-events-none"
        >
          {toast}
        </div>
      )}

      {/* Header Profil ringkas */}
      <section className="px-4 pt-5 pb-4 space-y-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-14 h-14 rounded-full bg-hero-flat dark:bg-slate-200 text-white dark:text-slate-900 font-black text-xl flex items-center justify-center shrink-0">
            {(user?.displayName || 'M').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold tracking-tight text-ink truncate">
              {user?.displayName || 'Pelari'}
            </h1>
            <p className="text-xs text-muted mt-0.5 tabular-nums">
              {sessions.length} aktivitas • {routes.length} rute
            </p>
            <p className="text-[11px] text-muted truncate">
              {user?.isLocalDemo ? 'Mode Lokal (Offline)' : user?.email}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleOpenEditProfile}
            className="btn-press py-2.5 rounded-full border border-hairline bg-subtle/60 hover:bg-subtle text-ink text-xs font-bold cursor-pointer"
          >
            Edit Profil
          </button>
          <button
            type="button"
            onClick={handleExportBackup}
            className="btn-press py-2.5 rounded-full border border-hairline bg-subtle/60 hover:bg-subtle text-ink text-xs font-bold cursor-pointer"
          >
            Backup JSON
          </button>
        </div>
      </section>

      {/* 3 Tab Ikon dengan Garis Bawah Aksen */}
      <div
        role="group"
        aria-label="Bagian profil"
        className="sticky-below-header sticky z-20 bg-card border-b border-hairline grid grid-cols-3"
      >
        {(
          [
            ['progress', 'Kemajuan', ClipboardList],
            ['activities', 'Aktivitas', Activity],
            ['settings', 'Pengaturan', Settings],
          ] as const
        ).map(([key, label, Icon]) => {
          const active = subTab === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setSubTab(key)}
              className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-bold transition cursor-pointer ${
                active ? 'text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={1.85} aria-hidden="true" />
              <span>{label}</span>
              {active && <span className="absolute bottom-0 inset-x-0 h-0.5 bg-accent" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {/* ===== TAB 1: KEMAJUAN ===== */}
      {subTab === 'progress' && (
        <div className="px-4 pt-4 space-y-3">
          {/* Ringkasan Minggu Ini + Grafik Garis 12 Minggu */}
          <section className="surface-card rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] text-muted">Minggu ini</div>
                <div className="text-sm font-extrabold text-ink">{thisWeek.label}</div>
              </div>
              <select
                aria-label="Filter jenis olahraga"
                value={sportFilter}
                onChange={(e) => setSportFilter(e.target.value as 'all' | 'run' | 'walk')}
                className="px-2.5 py-1 rounded-full bg-subtle border border-hairline text-xs font-semibold text-ink cursor-pointer"
              >
                <option value="all">Semua</option>
                <option value="run">Lari</option>
                <option value="walk">Jalan Kaki</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3 tabular-nums">
              <div>
                <div className="text-[11px] text-muted">Jarak</div>
                <div className="text-xl font-extrabold text-ink">
                  {formatDistance(thisWeek.distM)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted">Waktu</div>
                <div className="text-xl font-extrabold text-ink">
                  {formatDuration(thisWeek.durS)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted">Elevasi</div>
                <div className="text-xl font-extrabold text-ink">
                  {formatElevation(thisWeek.elevM)}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] text-muted font-medium">12 minggu terakhir</div>
              {twelveWeekData.every((b) => b.km === 0) ? (
                <p className="text-xs text-muted text-center py-8 bg-subtle/60 rounded-xl">
                  Belum ada jarak tercatat dalam 12 minggu terakhir.
                </p>
              ) : (
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={twelveWeekData} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        orientation="right"
                        tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                        axisLine={false}
                        tickLine={false}
                        unit=" km"
                        width={42}
                      />
                      <Tooltip
                        formatter={(v) => [`${v} km`, 'Jarak']}
                        cursor={{ stroke: 'var(--border-color)' }}
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid var(--border-color)',
                          backgroundColor: 'var(--bg-card)',
                          fontSize: '12px',
                        }}
                        labelStyle={{ color: 'var(--text-muted)' }}
                        itemStyle={{ color: 'var(--text-primary)' }}
                      />
                      <Line
                        type="linear"
                        dataKey="km"
                        stroke="var(--color-accent)"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: 'var(--bg-card)', stroke: 'var(--color-accent)', strokeWidth: 2 }}
                        activeDot={{ r: 5, fill: 'var(--color-accent)' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>

          {/* Kartu Beruntun + Mini Matriks 28 Hari */}
          <section className="surface-card rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-ink">Beruntun</h2>
              <span className="text-xs text-muted">28 hari terakhir</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
                  <StreakIcon className="w-6 h-6" filled />
                </div>
                <div>
                  <div className="text-2xl font-extrabold tabular-nums text-ink leading-none">
                    {streakDays}
                  </div>
                  <div className="text-xs text-muted mt-0.5">hari beruntun</div>
                </div>
              </div>

              <div
                role="img"
                aria-label={`Kalender 28 hari terakhir: ${dotMatrix.filter((d) => d.active).length} hari aktif`}
                className="grid grid-cols-7 gap-1.5"
              >
                {dotMatrix.map((d) => (
                  <span
                    key={d.key}
                    title={d.key}
                    aria-hidden="true"
                    className={`w-2.5 h-2.5 rounded-full ${
                      d.active
                        ? 'bg-accent'
                        : d.isToday
                        ? 'border border-ink bg-transparent'
                        : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  />
                ))}
              </div>
            </div>
          </section>

          {/* Ringkasan Tahunan: Rekor Pribadi + Akumulasi */}
          <section className="surface-card rounded-2xl p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-ink flex items-center gap-1.5">
                <TrophyIcon filled className="w-4 h-4 text-accent" />
                Ringkasan {currentYear}
              </h2>
              <span className="text-[11px] text-muted">Tanpa sesi simulasi</span>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center tabular-nums">
              <div className="space-y-1">
                <DistanceIcon className="w-4 h-4 mx-auto text-accent" />
                <div className="text-[10px] font-semibold text-muted uppercase">Terjauh</div>
                <div className="text-sm font-extrabold text-ink">
                  {formatDistance(yearly.longestDistanceM)}
                </div>
              </div>
              <div className="space-y-1">
                <PaceIcon className="w-4 h-4 mx-auto text-accent" />
                <div className="text-[10px] font-semibold text-muted uppercase">Pace Lari</div>
                <div className="text-sm font-extrabold text-ink">
                  {formatPace(yearly.fastestRunPaceSecPerKm)}
                </div>
              </div>
              <div className="space-y-1">
                <CaloriesIcon className="w-4 h-4 mx-auto text-accent" />
                <div className="text-[10px] font-semibold text-muted uppercase">Kalori</div>
                <div className="text-sm font-extrabold text-ink">
                  {yearly.totalCalories}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-hairline grid grid-cols-4 gap-2 text-center tabular-nums">
              <div>
                <div className="text-[10px] text-muted">Total Jarak</div>
                <div className="text-sm font-extrabold text-ink">
                  {formatDistance(yearly.totalDistanceM)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-muted">Sesi</div>
                <div className="text-sm font-extrabold text-ink">{yearly.totalSessions}</div>
              </div>
              <div>
                <div className="text-[10px] text-muted">Elevasi</div>
                <div className="text-sm font-extrabold text-ink">
                  {formatElevation(yearly.totalElevationM)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-muted">Hari Aktif</div>
                <div className="text-sm font-extrabold text-ink">{yearly.activeDays}</div>
              </div>
            </div>
          </section>

          {/* Tren Pace */}
          {paceTrendData.length >= 2 && (
            <section className="surface-card rounded-2xl p-4 space-y-2">
              <h2 className="text-sm font-extrabold text-ink">Tren Pace {currentYear} (mm:ss /km)</h2>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={paceTrendData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.2} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                      width={42}
                      axisLine={false}
                      tickLine={false}
                      domain={['auto', 'auto']}
                      tickFormatter={(v) => formatPaceTickFromMin(Number(v))}
                    />
                    <Tooltip
                      formatter={(v) => [`${formatPaceTickFromMin(Number(v))} /km`, 'Pace']}
                      cursor={{ stroke: 'var(--border-color)' }}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid var(--border-color)',
                        backgroundColor: 'var(--bg-card)',
                        fontSize: '12px',
                      }}
                      labelStyle={{ color: 'var(--text-muted)' }}
                      itemStyle={{ color: 'var(--text-primary)' }}
                    />
                    <Line
                      type="monotone"
                      dataKey="paceMin"
                      stroke="var(--color-accent)"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: 'var(--color-accent)' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}
        </div>
      )}

      {/* ===== TAB 2: AKTIVITAS ===== */}
      {subTab === 'activities' && (
        <div className="px-4 pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5 overflow-x-auto">
              {(['all', 'run', 'walk', 'manual'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filterType === f}
                  onClick={() => setFilterType(f)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition ${
                    filterType === f
                      ? 'bg-accent text-white border-accent'
                      : 'border-hairline text-muted hover:text-ink'
                  }`}
                >
                  {f === 'all' ? 'Semua' : f === 'run' ? 'Lari' : f === 'walk' ? 'Jalan' : 'Manual'}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadTextFile('mymaps-progress.csv', exportSessionsToCsv(sessions), 'text/csv')
                }
                className="btn-press inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-hairline text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setManualError(null);
                  setManualOpen(true);
                }}
                className="btn-press inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-accent text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Catat Manual
              </button>
            </div>
          </div>

          {filteredSessions.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center text-xs text-muted">
              Belum ada aktivitas pada filter ini.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredSessions.map((s) => (
                <ActivityCard
                  key={s.id}
                  session={s}
                  linkedRoute={routes.find((r) => r.id === s.routeId)}
                  onOpen={() => setSelectedSession(s)}
                  onRecap={() => setRecapSession(s)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Catat Manual */}
      {/* ===== TAB 5: PENGATURAN ===== */}
      {subTab === 'settings' && (
        <div className="px-4 pt-4 space-y-4">
          {/* Data Pribadi */}
          <section className="surface-card rounded-2xl divide-y divide-hairline">
            <div className="px-4 py-3">
              <h2 className="text-sm font-extrabold text-ink">Data Pribadi</h2>
              <p className="text-[11px] text-muted mt-0.5">
                Berat badan dipakai untuk estimasi kalori.
              </p>
            </div>
            <form
              ref={profileFormRef}
              onSubmit={handleSaveProfile}
              noValidate
              className="px-4 pb-4 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label htmlFor="profile-display-name" className="font-semibold text-muted">
                    Nama Tampilan
                  </label>
                  <input
                    id="profile-display-name"
                    value={profileDraft.displayName}
                    maxLength={40}
                    onChange={(e) => {
                      setProfileDraft((p) => ({ ...p, displayName: e.target.value }));
                      if (profileErrors.displayName) setProfileErrors((p) => ({ ...p, displayName: undefined }));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-subtle border border-hairline"
                  />
                  {profileErrors.displayName && (
                    <p className="mt-1 text-[11px] text-rose-500">{profileErrors.displayName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="profile-weekly-target" className="font-semibold text-muted">
                    Target Mingguan (km)
                  </label>
                  <input
                    id="profile-weekly-target"
                    type="number"
                    min={1}
                    max={200}
                    value={profileDraft.weeklyTargetKm}
                    onChange={(e) => {
                      setProfileDraft((p) => ({ ...p, weeklyTargetKm: e.target.value }));
                      if (profileErrors.weeklyTargetKm) setProfileErrors((p) => ({ ...p, weeklyTargetKm: undefined }));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-subtle border border-hairline"
                  />
                  {profileErrors.weeklyTargetKm && (
                    <p className="mt-1 text-[11px] text-rose-500">{profileErrors.weeklyTargetKm}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="profile-height" className="font-semibold text-muted">
                    Tinggi Badan (cm)
                  </label>
                  <input
                    id="profile-height"
                    type="number"
                    min={100}
                    max={250}
                    value={profileDraft.heightCm}
                    onChange={(e) => {
                      setProfileDraft((p) => ({ ...p, heightCm: e.target.value }));
                      if (profileErrors.heightCm) setProfileErrors((p) => ({ ...p, heightCm: undefined }));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-subtle border border-hairline"
                  />
                  {profileErrors.heightCm && (
                    <p className="mt-1 text-[11px] text-rose-500">{profileErrors.heightCm}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="profile-weight" className="font-semibold text-muted">
                    Berat Badan (kg)
                  </label>
                  <input
                    id="profile-weight"
                    type="number"
                    step="0.1"
                    min={25}
                    max={300}
                    value={profileDraft.weightKg}
                    onChange={(e) => {
                      setProfileDraft((p) => ({ ...p, weightKg: e.target.value }));
                      if (profileErrors.weightKg) setProfileErrors((p) => ({ ...p, weightKg: undefined }));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-subtle border border-hairline"
                  />
                  {profileErrors.weightKg && (
                    <p className="mt-1 text-[11px] text-rose-500">{profileErrors.weightKg}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="profile-birth-year" className="font-semibold text-muted">
                    Tahun Lahir (opsional)
                  </label>
                  <input
                    id="profile-birth-year"
                    type="number"
                    min={1920}
                    max={currentYear}
                    value={profileDraft.birthYear}
                    onChange={(e) => {
                      setProfileDraft((p) => ({ ...p, birthYear: e.target.value }));
                      if (profileErrors.birthYear) setProfileErrors((p) => ({ ...p, birthYear: undefined }));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-subtle border border-hairline"
                  />
                  {profileErrors.birthYear && (
                    <p className="mt-1 text-[11px] text-rose-500">{profileErrors.birthYear}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="profile-gender" className="font-semibold text-muted">
                    Gender
                  </label>
                  <select
                    id="profile-gender"
                    value={profileDraft.gender}
                    onChange={(e) => {
                      setProfileDraft((p) => ({ ...p, gender: e.target.value as Gender }));
                      if (profileErrors.gender) setProfileErrors((p) => ({ ...p, gender: undefined }));
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs"
                  >
                    {Object.entries(GENDER_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>{label}</option>
                    ))}
                  </select>
                  {profileErrors.gender && (
                    <p className="mt-1 text-[11px] text-rose-500">{profileErrors.gender}</p>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-accent text-white text-xs font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Simpan
                </button>
                <button
                  type="button"
                  className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-hairline text-xs font-semibold text-muted hover:text-ink cursor-pointer"
                  onClick={() => {
                    setProfileDraft(buildProfileDraft(user));
                    setProfileErrors({});
                  }}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Kembali
                </button>
              </div>
            </form>
          </section>

          {/* Perizinan Aplikasi */}
          <section className="surface-card rounded-2xl">
            <div className="px-4 py-3">
              <h2 className="text-sm font-extrabold text-ink">Perizinan Aplikasi</h2>
              <p className="text-[11px] text-muted mt-0.5">
                Atur izin dasar yang dibutuhkan MyMaps.
              </p>
            </div>
            <div className="px-4 pb-4 space-y-3">
              <div className="rounded-2xl border border-hairline bg-subtle p-3.5">
                <div className="flex items-start gap-3.5">
                  <Navigation className="w-5 h-5 text-ink shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-ink">Lokasi</div>
                    <p className="text-[11px] text-muted mt-0.5 leading-relaxed">
                      Untuk merekam jalur dan mendeteksi checkpoint.
                    </p>
                  </div>
                  <div className="shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800">
                      Diperlukan saat rekam
                    </span>
                  </div>
                </div>
              </div>

              <ToggleRow
                icon={<Volume2 className="w-5 h-5" />}
                label="Panduan suara"
                hint="Arahan belokan dan checkpoint."
                checked={user?.voiceEnabled ?? true}
                onChange={(next) => updateProfile({ voiceEnabled: next })}
              />

              <ToggleRow
                icon={<HeartPulse className="w-5 h-5" />}
                label="Getaran"
                hint="Getar singkat saat sinyal GPS terkunci atau checkpoint terdeteksi."
                checked={user?.vibrationEnabled ?? true}
                onChange={(next) => updateProfile({ vibrationEnabled: next })}
              />
            </div>
          </section>

          {/* Routing dan Panduan */}
          <section className="surface-card rounded-2xl">
            <div className="px-4 py-3">
              <h2 className="text-sm font-extrabold text-ink">Routing dan Panduan</h2>
              <p className="text-[11px] text-muted mt-0.5">
                Atur cara perhitungan rute dan panduan saat rekam.
              </p>
            </div>
            <div className="px-4 pb-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label htmlFor="settings-alley-mode" className="font-semibold text-muted">
                    Mode Routing Gang Default
                  </label>
                  <select
                    id="settings-alley-mode"
                    value={user?.alleyMode || 'prefer_alleys'}
                    onChange={(e) => updateProfile({ alleyMode: e.target.value as AlleyMode })}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-subtle border border-hairline text-xs"
                  >
                    <option value="prefer_alleys">Prioritaskan Gang & Setapak</option>
                    <option value="balanced">Seimbang</option>
                    <option value="avoid_alleys">Hindari Gang Kecil</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="settings-gps-accuracy" className="font-semibold text-muted">
                    Ambang Akurasi GPS
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      id="settings-gps-accuracy"
                      type="range"
                      min={10}
                      max={50}
                      value={user?.gpsMaxAccuracyM ?? 25}
                      onChange={(e) => updateProfile({ gpsMaxAccuracyM: Number(e.target.value) })}
                      className="flex-1 accent-accent"
                    />
                    <span className="tabular-nums text-[11px] text-muted w-9 text-right">
                      {user?.gpsMaxAccuracyM ?? 25} m
                    </span>
                  </div>
                  <p className="text-[11px] text-muted mt-0.5 leading-relaxed">
                    GPS dianggap siap saat akurasi lebih baik dari nilai ini.
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="settings-checkpoint-radius" className="font-semibold text-muted">
                  Radius Default Checkpoint
                </label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    id="settings-checkpoint-radius"
                    type="range"
                    min={10}
                    max={50}
                    value={user?.checkpointRadiusM ?? 20}
                    onChange={(e) => updateProfile({ checkpointRadiusM: Number(e.target.value) })}
                    className="flex-1 accent-accent"
                  />
                  <span className="tabular-nums text-[11px] text-muted w-9 text-right">
                    {user?.checkpointRadiusM ?? 20} m
                  </span>
                </div>
                <p className="text-[11px] text-muted mt-0.5 leading-relaxed">
                  Checkpoint otomatis terdeteksi saat kamu memasuki radius ini.
                </p>
              </div>

              <ToggleRow
                icon={<Volume2 className="w-5 h-5" />}
                label="Panduan suara"
                hint="Arahan belokan dan checkpoint."
                checked={user?.voiceEnabled ?? true}
                onChange={(next) => updateProfile({ voiceEnabled: next })}
              />

              <ToggleRow
                icon={<HeartPulse className="w-5 h-5" />}
                label="Getaran pos cek"
                hint="Getar singkat saat checkpoint terdeteksi."
                checked={user?.vibrationEnabled ?? true}
                onChange={(next) => updateProfile({ vibrationEnabled: next })}
              />

              <ToggleRow
                icon={<Pause className="w-5 h-5" />}
                label="Auto-pause saat diam"
                hint="Timer berhenti otomatis saat kamu diam."
                checked={user?.autoPause ?? true}
                onChange={(next) => updateProfile({ autoPause: next })}
              />
            </div>
          </section>

          {/* Sinkronisasi Cloud dan Backup */}
          <details className="group surface-card rounded-2xl">
            <summary className="px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <div className="min-w-0">
                <div className="text-sm font-extrabold">Sinkronisasi Cloud dan Backup</div>
                <div className="text-[11px] text-muted truncate">
                  {user?.isLocalDemo || !isSupabaseConfigured
                    ? 'Data tersimpan lokal di perangkat ini'
                    : `${pendingSyncCount} perubahan menunggu sinkron`}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted shrink-0 transition-transform group-open:rotate-90" aria-hidden="true" />
            </summary>
            <div className="px-4 pb-4 pt-1 space-y-3">
              <p className="text-xs text-muted leading-relaxed">
                {user?.isLocalDemo || !isSupabaseConfigured
                  ? 'Gunakan Backup JSON secara berkala agar data lokal tetap aman.'
                  : `Antrean sinkronisasi: ${pendingSyncCount} perubahan menunggu.`}
              </p>
              <div className="flex flex-wrap gap-2">
                {!user?.isLocalDemo && isSupabaseConfigured && (
                  <button
                    onClick={async () => {
                      if (!user) return;
                      const res = await syncNow(user.id);
                      showToast(
                        res.error
                          ? `Sinkronisasi sebagian gagal: ${res.error}`
                          : `Tersinkron: ${res.pushed} kirim, ${res.pulled} tarik`
                      );
                    }}
                    disabled={syncing}
                    className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-accent text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'motion-safe:animate-spin' : ''}`} />
                    {syncing ? 'Menyinkronkan...' : 'Sinkronkan'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-hairline text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Backup JSON
                </button>
                <input
                  ref={backupInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleImportBackup}
                />
                <button
                  type="button"
                  onClick={() => backupInputRef.current?.click()}
                  className="btn-press inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-hairline text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Restore JSON
                </button>
              </div>
            </div>
          </details>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                if (trackingStatus === 'recording' || trackingStatus === 'paused') {
                  if (
                    !confirm(
                      'Sesi latihan masih aktif dan belum disimpan. Keluar akun sekarang akan menghentikan sesi tersebut.'
                    )
                  ) {
                    return;
                  }
                  resetTrackingSession();
                }
                signOut();
              }}
              className="btn-press w-full py-3 rounded-full border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Keluar Akun
            </button>
          </div>
        </div>
      )}

      {/* Modal Catat Manual */}
      {manualOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setManualOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-log-title"
            onSubmit={handleSaveManualLog}
            noValidate
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto overscroll-contain rounded-2xl bg-card border border-hairline p-5 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 id="manual-log-title" className="text-lg font-extrabold">
                Catat Latihan Manual
              </h3>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="Tutup dialog catat latihan manual"
                className="p-2 -mr-2 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              autoFocus
              aria-label="Judul latihan"
              value={mTitle}
              onChange={(e) => setMTitle(e.target.value)}
              placeholder="Contoh: Treadmill Pagi"
              className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-muted mb-1">Jenis</label>
                <select
                  value={mType}
                  onChange={(e) => setMType(e.target.value as ActivityType)}
                  className="w-full px-2.5 py-2 rounded-xl bg-subtle border border-hairline text-xs"
                >
                  <option value="run">Lari</option>
                  <option value="walk">Jalan Kaki</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-muted mb-1">Jarak (km)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.1"
                  value={mKm}
                  onChange={(e) => setMKm(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-subtle border border-hairline text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-muted mb-1">Durasi (mnt)</label>
                <input
                  type="number"
                  min="1"
                  value={mMin}
                  onChange={(e) => setMMin(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-subtle border border-hairline text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-semibold text-muted mb-1">Elevasi (m, opsional)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={mElevation}
                  onChange={(e) => setMElevation(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-subtle border border-hairline text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-muted mb-1">HR (bpm, opsional)</label>
                <input
                  type="number"
                  min="30"
                  max="250"
                  placeholder="145"
                  value={mAvgHr}
                  onChange={(e) => setMAvgHr(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-subtle border border-hairline text-xs"
                />
              </div>
            </div>
            <div className="flex gap-2">
              {(['great', 'good', 'ok', 'tired'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setMFeeling(f)}
                  className={`flex-1 py-2 rounded-full text-xs font-semibold border cursor-pointer ${
                    mFeeling === f ? 'bg-accent text-white border-accent' : 'border-hairline text-muted'
                  }`}
                >
                  {f === 'great' ? 'Mantap' : f === 'good' ? 'Bagus' : f === 'ok' ? 'Cukup' : 'Lelah'}
                </button>
              ))}
            </div>
            <div>
              <label className="text-xs text-muted">
                Tingkat usaha ({mRpe}/5 — {RPE_SCALE_LABELS[mRpe]})
              </label>
              <input
                type="range"
                min={1}
                max={5}
                value={mRpe}
                onChange={(e) => setMRpe(Number(e.target.value))}
                className="w-full accent-accent"
              />
            </div>
            <textarea
              rows={2}
              aria-label="Catatan latihan"
              value={mNotes}
              onChange={(e) => setMNotes(e.target.value)}
              placeholder="Catatan singkat..."
              className="w-full px-3.5 py-2 rounded-xl bg-subtle border border-hairline text-sm"
            />
            <p className="text-[11px] text-muted">
              Estimasi kalori: <strong>{manualEstimatedCalories} kkal</strong> ({user?.weightKg ?? 65} kg)
            </p>
            {manualError && (
              <p role="alert" className="text-xs text-rose-500 font-medium">
                {manualError}
              </p>
            )}
            <button
              type="submit"
              className="btn-press w-full py-2.5 rounded-full bg-accent text-white text-sm font-bold cursor-pointer"
            >
              Simpan Catatan
            </button>
          </form>
        </div>
      )}

      <SessionDetailModal
        session={selectedSession}
        checkpoints={selectedRoute?.checkpoints}
        onClose={() => setSelectedSession(null)}
        onDelete={(id) => deleteSession(id, Boolean(user?.isLocalDemo))}
      />

      <RecapShareModal
        session={recapSession}
        routeTitle={routes.find((r) => r.id === recapSession?.routeId)?.title}
        checkpoints={routes.find((r) => r.id === recapSession?.routeId)?.checkpoints}
        onClose={() => setRecapSession(null)}
      />
    </div>
  );
}

function MenuRow({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-subtle transition cursor-pointer"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <span className="text-ink shrink-0">{icon}</span>
        <div className="min-w-0">
          <div className="text-sm font-bold text-ink">{title}</div>
          {subtitle && <div className="text-xs text-muted truncate">{subtitle}</div>}
        </div>
      </div>
      <ChevronRight className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
    </button>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
  icon,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  icon?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        {icon && <span className="text-ink shrink-0" aria-hidden="true">{icon}</span>}
        <div className={`${icon ? 'pl-6' : ''}`}>
          <div className="font-semibold text-ink">{label}</div>
          {hint && <div className="text-[11px] text-muted mt-0.5 leading-relaxed">{hint}</div>}
        </div>
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}
