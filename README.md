# MyMaps — Program Latihan & Alat Ukur Rute

Aplikasi Web / PWA (*Progressive Web App*) bergaya bersih terinspirasi Strava dengan **aksen biru modern** untuk latihan **lari/jogging & jalan kaki**, dilengkapi pengukuran jarak akurat (WGS84 Vincenty), dukungan **gang/jalan sempit**, checkpoint *geofence*, navigasi real-time, rekomendasi program, builder program kustom, dan catatan progress.

## Menjalankan Secara Lokal

```powershell
cd D:\MyMaps
npm install
npm run dev
```

Buka URL yang tampil di terminal (biasanya `http://localhost:5173`).

> Login memakai **email + password** atau **Google** lewat Supabase (URL dan publishable key bawaan sudah ada di kode, bisa ditimpa lewat `.env`). Di server Supabase, provider **Email** dan **Google** harus aktif. **Mode Lokal / Offline (`IndexedDB`)** bisa dibuka lewat tombol kecil **Mode Lokal (tanpa akun)** di bagian bawah halaman masuk.

## Pengujian & Build Produksi

```powershell
npm run test:run
npm run build
```

## Menghubungkan Supabase (Opsional — Cloud Login & Sinkronisasi)

1. Buat proyek gratis di [Supabase](https://supabase.com).
2. Buka **SQL Editor**, lalu jalankan migrasi secara berurutan:
   - `supabase/migrations/001_init.sql` (skema awal — sudah termasuk kolom terbaru untuk instalasi baru)
   - `supabase/migrations/002_rekap_metrics.sql` (wajib untuk database yang sudah terlanjur menjalankan versi lama `001_init.sql`; aman dijalankan berulang)
3. Salin `.env.example` menjadi `.env`, lalu isi:
   ```env
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
4. Restart `npm run dev` (atau tambahkan *environment variables* tersebut di dashboard hosting).

## Hosting Gratis (HTTPS Wajib untuk GPS Nyata di HP)

1. Push folder `D:\MyMaps` ke repository GitHub.
2. Sambungkan ke **Cloudflare Pages** atau **Vercel** (gratis):
   - Build command: `npm run build`
   - Output directory: `dist`
3. Buka URL `https://...` dari browser HP → pilih **Add to Home Screen** agar terpasang sebagai aplikasi PWA.

## Berbagi Rute dengan Teman

Gunakan tombol **Ekspor GPX** pada rute atau aktivitas, lalu kirim file `.gpx` ke teman. Teman dapat membukanya lewat tab **Peta → Tersimpan → Impor GPX**.
