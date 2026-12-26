import { useState } from 'react';
import { ShieldCheck, ArrowRight, HardDrive, Loader2 } from 'lucide-react';
import { RoutePinIcon, WalkerIcon } from '../components/ui/SportIcons';
import { useAuthStore } from '../store/useAuthStore';
import { isSupabaseConfigured } from '../lib/supabase';

export function AuthPage() {
  const { signInEmail, signUpEmail, signInLocalDemo, loading, error, clearError } = useAuthStore();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [localName, setLocalName] = useState('');
  const [showCloudInfo, setShowCloudInfo] = useState(isSupabaseConfigured);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearError();
    if (mode === 'login') {
      await signInEmail(email.trim(), password);
    } else {
      await signUpEmail(email.trim(), password, displayName.trim());
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-canvas text-ink">
      {/* Panel editorial datar (tanpa gradien & tanpa blob dekoratif) */}
      <div className="lg:w-[48%] bg-hero-flat text-white p-7 sm:p-11 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-accent flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-5 h-5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="butt" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M5 17c2 0 3-4 5-4s2 3 4 3 3-7 5-9" />
                <circle cx="5" cy="17" r="1.6" fill="currentColor" stroke="none" />
                <circle cx="19" cy="7" r="1.6" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <span className="text-xl font-extrabold tracking-tight">MyMaps</span>
          </div>
          <span className="font-mono text-[11px] text-slate-400 tracking-wide">
            LARI • JALAN • UKUR RUTE
          </span>
        </div>

        <div className="mt-9 lg:mt-0 space-y-6">
          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-extrabold leading-[1.12] tracking-tight">
              Alat ukur rute lari
              <br />
              sampai ke gang sempit.
            </h1>
            <p className="text-slate-300 text-sm sm:text-[15px] max-w-md leading-relaxed">
              Rancang jalur pejalan kaki, tandai checkpoint dengan radius geofence,
              dan catat progress latihan langsung dari browser HP atau PC.
            </p>
          </div>

          {/* Diagram skematis rute lapangan (bukan klaim metrik pemasaran) */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>DIAGRAM RUTE • LOOP CONTOH</span>
              <span className="text-slate-300">SNAP + MANUAL</span>
            </div>
            <svg
              viewBox="0 0 340 120"
              className="w-full h-28 block"
              role="img"
              aria-label="Ilustrasi rute gang dengan checkpoint"
            >
              <defs>
                <pattern id="auth-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(148,163,184,0.14)" strokeWidth="0.8" />
                </pattern>
              </defs>
              <rect width="340" height="120" rx="10" fill="url(#auth-grid)" />
              {/* Segmen snap */}
              <polyline
                points="32,90 88,82 118,46 198,38 232,76"
                fill="none"
                stroke="#0a84ff"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Segmen manual (gang belum terpetakan) */}
              <polyline
                points="232,76 296,62 308,28"
                fill="none"
                stroke="#94A3B8"
                strokeWidth="2.6"
                strokeDasharray="6 5"
                strokeLinecap="round"
              />
              {/* Titik checkpoint */}
              <circle cx="32" cy="90" r="6" fill="#059669" stroke="#0F172A" strokeWidth="2" />
              <text x="26" y="110" fill="#CBD5E1" fontSize="9" fontFamily="monospace">S</text>

              <circle cx="118" cy="46" r="5" fill="#0a84ff" stroke="#FFFFFF" strokeWidth="1.8" />
              <text x="106" y="34" fill="#CBD5E1" fontSize="9" fontFamily="monospace">CP1</text>

              <circle cx="232" cy="76" r="5" fill="#0284C7" stroke="#FFFFFF" strokeWidth="1.8" />
              <text x="219" y="96" fill="#CBD5E1" fontSize="9" fontFamily="monospace">AIR</text>

              <circle cx="308" cy="28" r="6" fill="#FFFFFF" stroke="#0a84ff" strokeWidth="2.2" />
              <text x="303" y="16" fill="#CBD5E1" fontSize="9" fontFamily="monospace">F</text>
            </svg>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <RoutePinIcon className="w-4 h-4 text-slate-300" />
                Routing gang & manual hybrid
              </span>
              <span className="inline-flex items-center gap-1.5">
                <WalkerIcon className="w-4 h-4 text-slate-300" />
                Filter noise GPS & Vincenty
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-300" />
                Tersimpan aman di perangkat
              </span>
            </div>
          </div>
        </div>

        <p className="mt-8 text-xs text-slate-500">
          Dirancang ringan untuk pemakaian pribadi dan review rute bersama teman (ekspor/impor GPX).
        </p>
      </div>

      {/* Form login kanan / bawah */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md surface-card rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="text-2xl font-extrabold text-ink tracking-tight">
              {mode === 'login' ? 'Masuk ke MyMaps' : 'Buat Akun Baru'}
            </h2>
            <p className="text-sm text-muted mt-1">
              {isSupabaseConfigured
                ? 'Sinkronkan rute, checkpoint, dan catatan latihanmu ke cloud.'
                : 'Mode cloud belum dihubungkan — langsung gunakan Mode Lokal di perangkat ini.'}
            </p>
          </div>

          {/* Satu-satunya tombol aksen utama pada layar */}
          <div className="space-y-2.5">
            <div>
              <label
                htmlFor="local-display-name"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
              >
                Nama Panggilan (opsional)
              </label>
              <input
                id="local-display-name"
                type="text"
                maxLength={40}
                value={localName}
                onChange={(e) => setLocalName(e.target.value)}
                placeholder="Contoh: Raka"
                className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
              />
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => signInLocalDemo(localName.trim() || 'Pelari MyMaps')}
              className="btn-press w-full flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-xl bg-accent text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <HardDrive className="w-4 h-4" aria-hidden="true" />
              )}
              Mulai Pakai (Mode Lokal / Offline)
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <p className="text-[11px] text-muted leading-relaxed">
              Cocok untuk langsung mencoba. Semua rute &amp; catatan disimpan di browser perangkat ini dan bisa dicadangkan kapan saja lewat menu <strong>Backup JSON</strong>.
            </p>
          </div>

          <div className="relative flex items-center gap-3">
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
            <button
              type="button"
              onClick={() => setShowCloudInfo((v) => !v)}
              className="text-[11px] font-medium text-muted uppercase tracking-wider hover:text-ink cursor-pointer"
            >
              {isSupabaseConfigured
                ? 'atau akun Supabase'
                : showCloudInfo
                ? 'Sembunyikan info akun cloud'
                : 'Info sinkronisasi cloud'}
            </button>
            <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
          </div>

          {!isSupabaseConfigured ? (
            showCloudInfo && (
              <div className="p-3.5 rounded-xl bg-subtle border border-hairline text-xs text-muted leading-relaxed space-y-1">
                <p className="font-semibold text-ink">Akun Cloud belum diaktifkan</p>
                <p>
                  Pengelola aplikasi belum menghubungkan server Supabase. Kamu tetap bisa memakai seluruh fitur MyMaps lewat <strong>Mode Lokal</strong> di atas dan berbagi rute ke teman menggunakan file <strong>GPX</strong>.
                </p>
              </div>
            )
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-display-name"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Nama Tampilan
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  required
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Contoh: Raka Pratama"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-press w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-subtle text-ink font-semibold text-sm cursor-pointer disabled:opacity-60"
            >
              {loading && (
                <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden="true" />
              )}
              {mode === 'login' ? 'Masuk dengan Email' : 'Daftar Akun'}
            </button>
          </form>

          <p className="text-center text-xs text-muted">
            {mode === 'login' ? 'Belum punya akun? ' : 'Sudah punya akun? '}
            <button
              type="button"
              onClick={() => {
                clearError();
                setMode(mode === 'login' ? 'register' : 'login');
              }}
              className="font-semibold text-ink underline underline-offset-4 hover:text-accent-safe cursor-pointer"
            >
              {mode === 'login' ? 'Daftar sekarang' : 'Masuk'}
            </button>
          </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
