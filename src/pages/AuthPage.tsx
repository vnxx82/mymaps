import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronUp, HardDrive, Loader2 } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { isSupabaseConfigured } from '../lib/supabase';

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-hairline text-sm text-ink placeholder:text-muted';

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const REVEAL = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
};

const FEATURES = [
  {
    label: 'Ukur rute',
    desc: 'Gambar jalur atau tempel tautan, lalu tandai checkpoint penting di sepanjang rute.',
  },
  {
    label: 'Rekam GPS',
    desc: 'Pantau jarak, pace, dan arahan checkpoint tanpa harus terus melihat layar.',
  },
  {
    label: 'Program',
    desc: 'Susun target latihan mingguan, lalu centang sesi yang sudah selesai.',
  },
];

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function ErrorAlert({ message }: { message: string }) {
  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
    >
      {message}
    </motion.div>
  );
}

type AuthMode = 'login' | 'signup';

export function AuthPage() {
  const { signInGoogle, signInEmail, signUpEmail, signInLocalDemo, loading, error, clearError } =
    useAuthStore();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const passwordLongEnough = password.length >= 6;
  const digitCount = (password.match(/\d/g) ?? []).length;
  const passwordHasDigits = digitCount >= 3;
  const passwordValid = passwordLongEnough && passwordHasDigits;
  const passwordScore = Number(passwordLongEnough) + Number(passwordHasDigits);
  const [localName, setLocalName] = useState('');
  const [showLocal, setShowLocal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const switchMode = (next: AuthMode) => {
    clearError();
    setNotice(null);
    setMode(next);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || googleLoading) return;
    clearError();
    setNotice(null);
    if (mode === 'login') {
      await signInEmail(email, password);
      return;
    }
    const { needsConfirmation } = await signUpEmail(email, password);
    if (needsConfirmation) {
      setNotice('Akun dibuat. Buka tautan konfirmasi di kotak masuk emailmu, lalu masuk di sini.');
      setPassword('');
    }
  };

  const handleGoogle = async () => {
    if (loading || googleLoading) return;
    clearError();
    setNotice(null);
    setGoogleLoading(true);
    await signInGoogle();
    if (useAuthStore.getState().error) setGoogleLoading(false);
  };

  const handleLocalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    clearError();
    signInLocalDemo(localName.trim() || 'Pelari MyMaps');
  };

  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-2">
      {/* Panel kiri: hanya desktop (split-screen) */}
      <aside className="hidden border-r border-white/10 bg-hero-flat text-white lg:flex lg:flex-col lg:justify-between lg:gap-12 lg:p-12 xl:p-16">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, ease: EASE }}
          className="flex items-center gap-3"
        >
          <img
            src="/icons/icon.svg"
            alt=""
            width={40}
            height={40}
            className="h-10 w-10 rounded-full ring-1 ring-white/25"
          />
          <span className="text-lg font-extrabold tracking-tight">MyMaps</span>
        </motion.div>

        <motion.div
          {...REVEAL}
          transition={{ duration: 0.45, ease: EASE, delay: 0.05 }}
          className="max-w-lg space-y-5"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6eb7ff]">
            Lari · Jalan · Ukur Rute
          </p>
          <p className="text-4xl font-extrabold leading-[1.08] tracking-tight xl:text-[2.75rem]">
            Rute sampai gang sempit, tercatat rapi.
          </p>
          <p className="max-w-md text-[15px] leading-relaxed text-slate-300">
            Ukur jalur, simpan checkpoint, dan jalankan program latihan mingguan. Masuk dengan
            email atau Google agar data tersimpan aman.
          </p>
        </motion.div>

        <motion.div
          {...REVEAL}
          transition={{ duration: 0.45, ease: EASE, delay: 0.12 }}
          className="max-w-lg"
        >
          <dl className="border-t border-white/10">
            {FEATURES.map(({ label, desc }) => (
              <div
                key={label}
                className="flex gap-5 border-b border-white/10 py-3.5 xl:gap-8"
              >
                <dt className="w-24 shrink-0 text-xs font-semibold text-slate-100 xl:w-28">
                  {label}
                </dt>
                <dd className="text-xs leading-relaxed text-slate-400">{desc}</dd>
              </div>
            ))}
          </dl>
          
        </motion.div>
      </aside>

      {/* Kolom kanan: form di desktop, satu kolom penuh di bawah lg */}
      <main className="flex min-h-screen items-start px-5 py-10 sm:px-8 lg:items-center lg:px-12 lg:py-14 xl:px-16">
        <div className="mx-auto w-full max-w-sm lg:mx-0">
          {/* Brand: hanya mobile/tablet */}
          <motion.header
            {...REVEAL}
            transition={{ duration: 0.4, ease: EASE }}
            className="mb-9 flex flex-col items-center space-y-2 lg:hidden"
          >
            <img
              src="/icons/icon.svg"
              alt=""
              width={64}
              height={64}
              className="h-14 w-14 rounded-full ring-1 ring-black/10 dark:ring-white/20"
            />
            <h1 className="pt-2 text-2xl font-extrabold tracking-tight text-ink">MyMaps</h1>
            <p className="text-sm leading-relaxed text-muted text-center">
              Program latihan dan alat ukur rute lari sampai ke gang sempit.
            </p>
          </motion.header>

          {/* Judul: tampil di semua ukuran layar */}
          <motion.div
            {...REVEAL}
            transition={{ duration: 0.4, ease: EASE }}
            className="mb-6 space-y-1.5 lg:mb-8"
          >
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">
              {mode === 'login' ? 'Masuk ke MyMaps' : 'Buat akun MyMaps'}
            </h1>
            <p className="text-sm leading-relaxed text-muted">
              {mode === 'login'
                ? 'Masuk dengan email dan password, atau pakai akun Google.'
                : 'Buat akun baru dengan email dan password, atau pakai Google.'}
            </p>
          </motion.div>

          <motion.section
            aria-label="Masuk ke akun"
            {...REVEAL}
            transition={{ duration: 0.45, ease: EASE, delay: 0.08 }}
            className="space-y-4"
          >
            {/* Pilihan mode: Masuk atau Daftar */}
            <div
              role="tablist"
              aria-label="Pilih masuk atau daftar"
              className="grid grid-cols-2 gap-1 rounded-full border border-hairline bg-subtle p-1"
            >
              {(['login', 'signup'] as const).map((value) => {
                const active = mode === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchMode(value)}
                    className={`relative cursor-pointer rounded-full px-3 py-2 text-xs font-bold transition-colors ${
                      active ? 'text-ink' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="auth-mode-pill"
                        transition={{ duration: 0.22, ease: EASE }}
                        className="absolute inset-0 rounded-full bg-card shadow-sm ring-1 ring-hairline"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative">{value === 'login' ? 'Masuk' : 'Daftar'}</span>
                  </button>
                );
              })}
            </div>

            {!isSupabaseConfigured && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                Login akun belum aktif di build ini karena server belum terhubung.
              </p>
            )}

            <motion.form
              key={mode}
              onSubmit={handleEmailSubmit}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: EASE }}
              className="space-y-3"
            >
              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-xs font-semibold text-ink">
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
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-password" className="block text-xs font-semibold text-ink">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'login' ? 'Password kamu' : 'Buat password'}
                    className={`${INPUT_CLASS} pr-10`}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted hover:text-ink cursor-pointer"
                  >
                    {showPassword ? (
                      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.37 18.37 0 0 1 3.86-1.86" />
                        <path d="M9.9 4.24A9.25 9.25 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.2 2.84" />
                        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>

                {mode === 'signup' && (
                  <div className="space-y-2 pt-1">
                    <div
                      role="progressbar"
                      aria-label="Kekuatan password"
                      aria-valuemin={0}
                      aria-valuemax={2}
                      aria-valuenow={passwordScore}
                      className="h-1.5 w-full overflow-hidden rounded-full bg-hairline"
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 motion-reduce:transition-none ${
                          passwordValid
                            ? 'bg-emerald-500'
                            : passwordScore === 1
                              ? 'bg-amber-500'
                              : 'bg-rose-400'
                        }`}
                        style={{ width: `${(passwordScore / 2) * 100}%` }}
                      />
                    </div>
                    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                      <li
                        className={`flex items-center gap-1 ${
                          passwordLongEnough ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted'
                        }`}
                      >
                        <Check
                          className={`h-3 w-3 shrink-0 ${passwordLongEnough ? '' : 'opacity-40'}`}
                          aria-hidden="true"
                        />
                        Minimal 6 karakter
                      </li>
                      <li
                        className={`flex items-center gap-1 ${
                          passwordHasDigits ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted'
                        }`}
                      >
                        <Check
                          className={`h-3 w-3 shrink-0 ${passwordHasDigits ? '' : 'opacity-40'}`}
                          aria-hidden="true"
                        />
                        Minimal 3 angka ({Math.min(digitCount, 3)}/3)
                      </li>
                    </ul>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  !isSupabaseConfigured ||
                  loading ||
                  googleLoading ||
                  (mode === 'signup' && !passwordValid)
                }
                className="btn-press flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-accent px-4 py-3 text-sm font-bold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading && !googleLoading && (
                  <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                )}
                {mode === 'login' ? 'Masuk' : 'Buat akun'}
              </button>

            </motion.form>

            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-hairline" aria-hidden="true" />
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted">atau</span>
              <span className="h-px flex-1 bg-hairline" aria-hidden="true" />
            </div>

            <button
              type="button"
              onClick={handleGoogle}
              disabled={!isSupabaseConfigured || loading || googleLoading}
              className="btn-press flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border border-hairline bg-card px-4 py-3 text-sm font-bold text-ink hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
            >
              {googleLoading ? (
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white">
                  <GoogleIcon />
                </span>
              )}
              {googleLoading ? 'Membuka halaman Google...' : 'Lanjutkan dengan Google'}
            </button>

            <AnimatePresence initial={false}>
              {error && <ErrorAlert message={error} />}
            </AnimatePresence>

            <AnimatePresence initial={false}>
              {notice && (
                <motion.p
                  role="status"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  {notice}
                </motion.p>
              )}
            </AnimatePresence>

            {/* Mode Lokal: disembunyikan di balik tombol kecil */}
            <div className="pt-8 text-center">
              <button
                type="button"
                onClick={() => {
                  clearError();
                  setShowLocal((v) => !v);
                }}
                aria-expanded={showLocal}
                aria-controls="local-mode-panel"
                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-muted hover:text-ink"
              >
                <HardDrive className="h-3 w-3 shrink-0" aria-hidden="true" />
                Mode Lokal (tanpa akun)
                <ChevronUp
                  className={`h-3 w-3 shrink-0 transition-transform motion-reduce:transition-none ${
                    showLocal ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              <AnimatePresence initial={false}>
                {showLocal && (
                  <motion.form
                    key="local-mode"
                    id="local-mode-panel"
                    onSubmit={handleLocalSubmit}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: EASE }}
                    className="overflow-hidden text-left"
                  >
                    <div className="mt-3 space-y-2.5 rounded-2xl border border-hairline bg-card p-3.5">
                      <p className="text-[11px] leading-relaxed text-muted">
                        Data hanya tersimpan di browser ini. Bisa dicadangkan lewat Backup JSON di
                        menu Kamu.
                      </p>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="local-display-name"
                          className="block text-[11px] font-semibold text-muted"
                        >
                          Nama panggilan <span className="font-normal">(opsional)</span>
                        </label>
                        <input
                          id="local-display-name"
                          type="text"
                          maxLength={40}
                          value={localName}
                          onChange={(e) => setLocalName(e.target.value)}
                          placeholder="Contoh: Raka"
                          autoComplete="nickname"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="btn-press flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-hairline px-4 py-2 text-xs font-semibold text-ink hover:bg-subtle disabled:opacity-60"
                      >
                        {loading && (
                          <Loader2 className="h-3.5 w-3.5 motion-safe:animate-spin" aria-hidden="true" />
                        )}
                        Mulai Pakai
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </motion.section>


        </div>
      </main>
    </div>
  );
}
