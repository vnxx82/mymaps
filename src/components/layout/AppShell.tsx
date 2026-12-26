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
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useTrackingStore } from '../../store/useTrackingStore';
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
