import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronUp, HardDrive, Loader2 } from 'lucide-react';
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

export function AuthPage() {
  const { signInGoogle, signInLocalDemo, loading, error, clearError } = useAuthStore();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [localName, setLocalName] = useState('');
  const [showLocal, setShowLocal] = useState(false);

  const handleGoogle = async () => {
    if (loading || googleLoading) return;
    clearError();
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
            Google agar data tersimpan aman.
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
          <p className="pt-4 text-xs text-slate-400">
            Dirancang ringan untuk pemakaian pribadi.
          </p>
        </motion.div>
      </aside>

      {/* Kolom kanan: form di desktop, satu kolom penuh di bawah lg */}
      <main className="flex min-h-screen items-start px-5 py-10 sm:px-8 lg:items-center lg:px-12 lg:py-14 xl:px-16">
        <div className="mx-auto w-full max-w-sm lg:mx-0">
          {/* Brand: hanya mobile/tablet */}
          <motion.header
            {...REVEAL}
            transition={{ duration: 0.4, ease: EASE }}
            className="mb-9 space-y-2 lg:hidden"
          >
            <img
              src="/icons/icon.svg"
              alt=""
              width={56}
              height={56}
              className="h-14 w-14 rounded-full ring-1 ring-black/10 dark:ring-white/20"
            />
            <h1 className="pt-2 text-2xl font-extrabold tracking-tight text-ink">MyMaps</h1>
            <p className="text-sm leading-relaxed text-muted">
              Program latihan dan alat ukur rute lari sampai ke gang sempit.
            </p>
          </motion.header>

          {/* Judul: hanya desktop */}
          <motion.div
            {...REVEAL}
            transition={{ duration: 0.4, ease: EASE }}
            className="mb-8 hidden space-y-1.5 lg:block"
          >
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">Masuk ke MyMaps</h1>
            <p className="text-sm leading-relaxed text-muted">
              Gunakan akun Google untuk masuk dan menyimpan datamu.
            </p>
          </motion.div>

          <motion.section
            aria-label="Masuk dengan Google"
            {...REVEAL}
            transition={{ duration: 0.45, ease: EASE, delay: 0.08 }}
            className="space-y-4"
          >
            {!isSupabaseConfigured && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                Login Google belum aktif di build ini karena server belum terhubung.
              </p>
            )}

            <button
              type="button"
              onClick={handleGoogle}
              disabled={!isSupabaseConfigured || loading || googleLoading}
              className="btn-press flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-full bg-accent px-4 py-3 text-sm font-bold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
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

            <p className="text-center text-xs leading-relaxed text-muted">
              Data rute dan program tersimpan di akun cloudmu.
            </p>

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

          <motion.p
            {...REVEAL}
            transition={{ duration: 0.4, ease: EASE, delay: 0.14 }}
            className="mt-9 text-xs leading-relaxed text-muted lg:hidden"
          >
            Dirancang ringan untuk pemakaian pribadi.
          </motion.p>
        </div>
      </main>
    </div>
  );
}
