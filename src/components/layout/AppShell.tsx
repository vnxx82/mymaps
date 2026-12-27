import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Home,
  CalendarRange,
  Moon,
  Sun,
  Cloud,
  CloudOff,
  HardDrive,
  Plus,
  Search,
  Navigation,
  Volume2,
  HeartPulse,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useTrackingStore } from '../../store/useTrackingStore';
import { Switch } from '../ui/Switch';
import { isSupabaseConfigured } from '../../lib/supabase';
import { MapFoldIcon, RecordTargetIcon } from '../ui/SportIcons';

interface AppShellProps {
  children: ReactNode;
  hideHeader?: boolean;
  hideBottomNav?: boolean;
}

export function AppShell({ children, hideHeader = false, hideBottomNav = false }: AppShellProps) {
  const { user, updateProfile } = useAuthStore();
  const trackingStatus = useTrackingStore((s) => s.status);
  const location = useLocation();
  const navigate = useNavigate();
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const quickAddRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!quickAddOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (quickAddRef.current && !quickAddRef.current.contains(e.target as Node)) {
        setQuickAddOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickAddOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [quickAddOpen]);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const isDark = user?.theme === 'dark';
  const toggleTheme = () => updateProfile({ theme: isDark ? 'light' : 'dark' });
  const isRecordingRoute = location.pathname === '/record';
  const userInitial = (user?.displayName || 'M').trim().slice(0, 1).toUpperCase();

  const FIRST_RUN_FLAG = 'mymaps_first_run_permissions_seen';
  const [showFirstRunPermissions, setShowFirstRunPermissions] = useState(false);

  useEffect(() => {
    if (!user) return;
    if (typeof localStorage === 'undefined') return;
    if (localStorage.getItem(FIRST_RUN_FLAG)) return;
    setShowFirstRunPermissions(true);
  }, [user]);

  const markFirstRunPermissionsSeen = () => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(FIRST_RUN_FLAG, '1');
    } catch {
      // ignore
    }
    setShowFirstRunPermissions(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {!hideHeader && (
        <header className="sticky top-0 z-30 pt-safe border-b border-hairline bg-card">
          <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
            {/* Brand wordmark bersih ala Strava */}
            <button
              onClick={() => navigate('/')}
              aria-label="MyMaps — ke beranda"
              className="flex items-center gap-2 cursor-pointer btn-press rounded-lg"
            >
              <img
                src="/icons/icon.svg"
                alt=""
                width={28}
                height={28}
                className="w-7 h-7 rounded-full ring-1 ring-black/10 dark:ring-white/25"
              />
              <span className="font-black tracking-tight text-xl text-ink" aria-hidden="true">
                My<span className="text-accent">Maps</span>
              </span>
              {trackingStatus === 'recording' && !isRecordingRoute && (
                <span className="px-2 py-0.5 rounded-full bg-accent text-white text-[10px] font-bold flex items-center gap-1 motion-safe:animate-pulse">
                  <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  LIVE
                </span>
              )}
            </button>

            {/* Aksi cepat kanan atas (ala Strava: +, Cari, Status, Tema) */}
            <div className="flex items-center gap-1">
              <span
                title={
                  !online
                    ? 'Sedang offline — data tersimpan lokal'
                    : user?.isLocalDemo || !isSupabaseConfigured
                    ? 'Mode Lokal (tersimpan di perangkat)'
                    : 'Terhubung ke Supabase'
                }
                className={`${!online ? 'inline-flex' : 'hidden sm:inline-flex'} items-center gap-1 px-2 py-1 mr-1 rounded-full text-[11px] font-medium border ${
                  !online
                    ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                    : user?.isLocalDemo || !isSupabaseConfigured
                    ? 'bg-accent-soft text-accent-safe border-accent-soft'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                }`}
              >
                {!online ? (
                  <>
                    <CloudOff className="w-3 h-3" aria-hidden="true" />
                    Offline
                  </>
                ) : user?.isLocalDemo || !isSupabaseConfigured ? (
                  <>
                    <HardDrive className="w-3 h-3" aria-hidden="true" />
                    Lokal
                  </>
                ) : (
                  <>
                    <Cloud className="w-3 h-3" aria-hidden="true" />
                    Cloud
                  </>
                )}
              </span>

              <div ref={quickAddRef} className="relative">
                <button
                  type="button"
                  onClick={() => setQuickAddOpen((v) => !v)}
                  aria-label="Menu tambah cepat"
                  aria-haspopup="menu"
                  aria-expanded={quickAddOpen}
                  title="Tambah cepat"
                  className="btn-press w-9 h-9 rounded-full flex items-center justify-center text-ink hover:bg-subtle cursor-pointer"
                >
                  <Plus className="w-5 h-5" strokeWidth={1.9} />
                </button>
                {quickAddOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-1.5 w-52 rounded-2xl bg-card border border-hairline shadow-xl p-1.5 z-50 text-xs font-semibold"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/record');
                      }}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-subtle text-ink cursor-pointer"
                    >
                      Mulai Rekam GPS
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/map');
                      }}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-subtle text-ink cursor-pointer"
                    >
                      Buat Rute &amp; Checkpoint
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setQuickAddOpen(false);
                        navigate('/you?manual=1');
                      }}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-subtle text-ink cursor-pointer"
                    >
                      Catat Latihan Manual
                    </button>
                  </div>
                )}
              </div>

              <button
                onClick={() => navigate('/map?search=1')}
                aria-label="Cari rute atau lokasi"
                title="Buka Peta & cari lokasi"
                className="btn-press w-9 h-9 rounded-full flex items-center justify-center text-ink hover:bg-subtle cursor-pointer"
              >
                <Search className="w-4.5 h-4.5" strokeWidth={1.9} />
              </button>

              <button
                onClick={toggleTheme}
                aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
                title={isDark ? 'Mode terang' : 'Mode gelap'}
                className="btn-press w-9 h-9 rounded-full flex items-center justify-center text-ink hover:bg-subtle cursor-pointer"
              >
                {isDark ? <Sun className="w-4.5 h-4.5" strokeWidth={1.9} /> : <Moon className="w-4.5 h-4.5" strokeWidth={1.9} />}
              </button>
            </div>
          </div>
        </header>
      )}

      {showFirstRunPermissions && user && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="first-run-title"
        >
          <div
            className="w-full max-w-md rounded-3xl bg-card border border-hairline shadow-2xl p-5 space-y-5 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="first-run-title" className="text-lg font-extrabold">
                Izin pertama kali
              </h2>
              <button
                type="button"
                onClick={markFirstRunPermissionsSeen}
                aria-label="Tutup"
                className="p-2 rounded-lg text-muted hover:text-ink hover:bg-subtle cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm leading-relaxed text-muted">
              MyMaps butuh beberapa izin agar rekam dan panduan suara bisa bekerja dengan baik.
              Kamu bisa mengatur ini sekarang atau nanti di Pengaturan.
            </p>

            <div className="space-y-3">
              <PermissionRow
                icon={<Navigation className="w-5 h-5" />}
                title="Lokasi"
                hint="Untuk merekam jalur dan mendeteksi checkpoint."
                permissionKey="geolocation"
                requestLocation={() => {
                  if (typeof navigator === 'undefined' || !navigator.geolocation) {
                    updateProfile({ gpsMaxAccuracyM: 25 });
                    return;
                  }
                  navigator.geolocation.getCurrentPosition(
                    () => updateProfile({ gpsMaxAccuracyM: 25 }),
                    () => {},
                    { enableHighAccuracy: true, timeout: 10000 }
                  );
                }}
              />

              <div className="rounded-2xl border border-hairline bg-subtle p-3.5">
                <div className="flex items-start gap-3.5">
                  <span className="text-ink shrink-0" aria-hidden="true">
                    <Volume2 className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-ink">Panduan suara</div>
                    <div className="text-xs text-muted leading-relaxed mt-0.5">
                      Arahan belokan dan checkpoint.
                    </div>
                  </div>
                  <Switch
                    checked={user?.voiceEnabled ?? true}
                    onChange={(next) => updateProfile({ voiceEnabled: next })}
                    label="Panduan suara"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-hairline bg-subtle p-3.5">
                <div className="flex items-start gap-3.5">
                  <span className="text-ink shrink-0" aria-hidden="true">
                    <HeartPulse className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-ink">Getaran</div>
                    <div className="text-xs text-muted leading-relaxed mt-0.5">
                      Getar singkat saat sinyal GPS terkunci atau checkpoint terdeteksi.
                    </div>
                  </div>
                  <Switch
                    checked={user?.vibrationEnabled ?? true}
                    onChange={(next) => updateProfile({ vibrationEnabled: next })}
                    label="Getaran"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  updateProfile({ voiceEnabled: true, vibrationEnabled: true, gpsMaxAccuracyM: 25 });
                  markFirstRunPermissionsSeen();
                }}
                className="btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-accent text-white text-xs font-semibold cursor-pointer"
              >
                Izinkan Semua
              </button>
              <button
                type="button"
                onClick={markFirstRunPermissionsSeen}
                className="btn-press inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-hairline text-xs font-semibold text-muted hover:text-ink cursor-pointer"
              >
                Lanjut Tanpa Mengubah
              </button>
            </div>
          </div>
        </div>
      )}

      <main className={`flex-1 ${hideBottomNav ? '' : 'pb-22'}`}>
        {hideBottomNav ? (
          children
        ) : (
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        )}
      </main>

      {/* Bottom Nav 5 item seimbang & rapi ala referensi Strava */}
      {!hideBottomNav && (
        <nav
          aria-label="Navigasi utama"
          className="fixed bottom-0 inset-x-0 z-40 pb-safe bg-card border-t border-hairline"
        >
          <div className="max-w-3xl mx-auto px-2 h-16 grid grid-cols-5 items-center">
            <NavTab to="/" icon={<Home className="w-5 h-5" strokeWidth={1.9} />} label="Home" />
            <NavTab to="/map" icon={<MapFoldIcon className="w-5 h-5" />} label="Peta" />
            <NavTab
              to="/record"
              icon={
                <span className="relative flex items-center justify-center">
                  <RecordTargetIcon className="w-6 h-6" />
                  {trackingStatus === 'recording' && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-500 border-2 border-[var(--bg-card)]" />
                  )}
                </span>
              }
              label={trackingStatus === 'recording' ? 'LIVE' : 'Rekam'}
            />
            <NavTab
              to="/programs"
              icon={<CalendarRange className="w-5 h-5" strokeWidth={1.9} />}
              label="Program"
            />
            <NavTab
              to="/you"
              icon={
                <span className="w-6 h-6 rounded-full bg-hero-flat dark:bg-slate-200 text-white dark:text-slate-900 text-[11px] font-extrabold flex items-center justify-center">
                  {userInitial}
                </span>
              }
              label="Kamu"
            />
          </div>
        </nav>
      )}
    </div>
  );
}

function PermissionRow({
  icon,
  title,
  hint,
  permissionKey,
  requestLocation,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  permissionKey?: string;
  requestLocation?: () => void;
}) {
  const [status, setStatus] = useState<'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable'>('idle');

  useEffect(() => {
    if (!permissionKey || permissionKey !== 'geolocation') return;
    if (typeof navigator === 'undefined' || !navigator.permissions) {
      setStatus('unavailable');
      return;
    }
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((perm) => {
        setStatus(perm.state === 'granted' ? 'granted' : perm.state === 'denied' ? 'denied' : 'idle');
        perm.onchange = () => {
          setStatus(perm.state === 'granted' ? 'granted' : perm.state === 'denied' ? 'denied' : 'idle');
        };
      })
      .catch(() => {
        setStatus('unavailable');
      });
  }, [permissionKey]);

  const handleRequest = () => {
    if (requestLocation) {
      requestLocation();
      setStatus('requesting');
    }
  };

  return (
    <div className="rounded-2xl border border-hairline bg-subtle p-3.5">
      <div className="flex items-start gap-3.5">
        <span className="text-ink shrink-0" aria-hidden="true">{icon}</span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-ink">{title}</div>
          <div className="text-xs text-muted leading-relaxed mt-0.5">{hint}</div>
        </div>
        {status === 'granted' ? (
          <span className="shrink-0 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
            Diizinkan
          </span>
        ) : status === 'denied' ? (
          <span className="shrink-0 text-[10px] font-bold text-rose-600 dark:text-rose-400">
            Ditolak
          </span>
        ) : status === 'unavailable' ? (
          <span className="shrink-0 text-[10px] font-bold text-muted">Tidak tersedia</span>
        ) : (
          <button
            type="button"
            onClick={handleRequest}
            disabled={status === 'requesting'}
            className="btn-press shrink-0 px-3 py-1.5 rounded-full bg-accent text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {status === 'requesting' ? 'Meminta...' : 'Izinkan'}
          </button>
        )}
      </div>
    </div>
  );
}

function NavTab({ to, icon, label }: { to: string; icon: ReactNode; label: string }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `relative flex flex-col items-center justify-center gap-1 py-1 text-[11px] font-medium transition ${
          isActive ? 'text-ink font-semibold' : 'text-muted hover:text-ink'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span
            className={`relative px-3.5 py-1 rounded-full flex items-center justify-center transition ${
              isActive ? 'text-accent' : ''
            }`}
          >
            {isActive && (
              <motion.span
                layoutId="bottom-nav-pill"
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="absolute inset-0 rounded-full bg-accent-soft"
              />
            )}
            <span className="relative z-10">{icon}</span>
          </span>
          <span className="leading-none">{label}</span>
        </>
      )}
    </NavLink>
  );
}
