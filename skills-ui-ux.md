# Standarisasi Skills Pribadi --- UI/UX & Frontend

> Dokumen ini menjadi standar pribadi yang dapat digunakan kembali
> sebagai pedoman dan instruksi untuk AI coding agent saat merancang,
> membangun, memperbaiki, atau mereview antarmuka frontend.

## 1. Tujuan dan prinsip utama

Setiap antarmuka harus terasa modern, profesional, responsif, konsisten,
cepat, dan mudah digunakan. Keindahan visual tidak boleh mengorbankan
aksesibilitas, performa, kejelasan informasi, atau kemudahan pengguna.

Prinsip yang wajib diikuti:

-   **User-first:** susun antarmuka berdasarkan kebutuhan dan alur kerja
    pengguna, bukan sekadar estetika.
-   **Consistency:** gunakan pola komponen, warna, tipografi, jarak,
    radius, dan perilaku interaksi yang konsisten.
-   **Clarity:** setiap tombol, tautan, status, dan elemen interaktif
    harus memiliki tujuan yang jelas.
-   **Responsive:** desain harus bekerja baik pada ponsel, tablet,
    laptop, dan desktop.
-   **Performance:** animasi, gambar, font, dan konten harus dimuat
    secara efisien.
-   **Accessibility:** dukung keyboard, fokus yang terlihat, kontras
    memadai, semantic HTML, dan preferensi reduced motion.
-   **Progressive enhancement:** fungsi inti tetap dapat digunakan
    meskipun animasi atau efek tambahan tidak berjalan.

## 2. Smooth scrolling --- Lenis

Gunakan **Lenis** sebagai standar smooth-scrolling untuk halaman yang
memang membutuhkan pengalaman scroll halus.

### Ketentuan implementasi

-   Gunakan satu instance Lenis yang dikelola pada tingkat
    aplikasi/layout, bukan membuat instance baru pada setiap komponen
    atau halaman.
-   Integrasikan lifecycle dengan benar: inisialisasi saat aplikasi siap
    dan lakukan cleanup saat instance tidak lagi digunakan.
-   Hindari menjalankan beberapa loop `requestAnimationFrame` untuk
    instance yang sama.
-   Pastikan scroll tetap responsif pada perangkat sentuh dan tidak
    terasa berat, tertahan, atau terlambat mengikuti gerakan pengguna.
-   Uji perilaku scroll pada halaman panjang, modal, dropdown,
    drawer/sidebar, dan elemen yang memiliki area scroll sendiri.
-   Pastikan anchor link seperti `#section-id`, navigasi ke bagian
    halaman, serta tombol kembali/maju browser tetap bekerja.
-   Jangan memaksa smooth scrolling pada semua situasi. Pertahankan
    perilaku native jika lebih tepat, terutama pada area scroll internal
    atau interaksi yang membutuhkan respons langsung.
-   Jangan sampai Lenis mengunci scroll, mengganggu fokus keyboard, atau
    merusak posisi scroll setelah navigasi.
-   Hormati `prefers-reduced-motion`; nonaktifkan atau sederhanakan
    smooth scrolling ketika pengguna meminta pengurangan gerakan.
-   Hindari konfigurasi durasi, lerp, atau easing yang membuat scroll
    terasa lamban. Prioritaskan respons dan kontrol pengguna.

### Kriteria penerimaan

-   Scroll terasa halus tetapi tetap langsung merespons input.
-   Tidak ada stutter, lompatan posisi, scroll yang tersangkut, atau
    konflik dengan komponen lain.
-   Touch scrolling, trackpad, mouse wheel, keyboard, dan anchor
    navigation berfungsi.
-   Tidak ada instance atau animation loop yang bocor setelah
    perpindahan halaman.

## 3. Animasi --- Motion

Gunakan **Motion** (Motion for JavaScript, sebelumnya dikenal sebagai
Framer Motion) untuk animasi antarmuka yang membutuhkan transisi
terkontrol.

### Prinsip animasi

-   Animasi harus memberi informasi, memperjelas perubahan state, atau
    membantu orientasi pengguna.
-   Utamakan animasi singkat, halus, dan natural. Hindari gerakan
    berlebihan, animasi dekoratif tanpa tujuan, atau efek yang
    memperlambat alur kerja.
-   Gunakan pola easing dan durasi yang konsisten di seluruh aplikasi.
-   Prioritaskan animasi properti yang efisien seperti `transform` dan
    `opacity`.
-   Hindari animasi properti layout yang mahal jika alternatif transform
    tersedia.
-   Gunakan layout animation hanya ketika benar-benar membantu memahami
    perubahan susunan elemen.
-   Pastikan elemen tidak berkedip, bergeser secara tidak sengaja, atau
    menyebabkan layout shift.
-   Gunakan exit animation secara terukur; jangan menunda tindakan
    penting hanya demi animasi.
-   Hormati `prefers-reduced-motion` dengan menghilangkan atau
    menyederhanakan gerakan non-esensial.
-   Jangan menganimasikan setiap elemen pada setiap render. Animasi
    harus selektif dan konsisten.

### Pola penggunaan yang disarankan

-   **Page transition:** transisi ringan saat berpindah halaman jika
    tidak mengganggu navigasi.
-   **Entrance:** elemen penting muncul dengan opacity dan perpindahan
    kecil.
-   **Disclosure:** dropdown, accordion, popover, dan menu memiliki
    transisi yang membantu memahami perubahan.
-   **Feedback:** perubahan status sukses, error, atau proses diberi
    feedback visual yang jelas.
-   **List changes:** item yang ditambah, dihapus, atau diurutkan dapat
    menggunakan layout transition secara selektif.

## 4. Micro-interactions

Gunakan micro-interactions untuk memberi feedback langsung atas tindakan
pengguna.

### Elemen yang perlu diperhatikan

-   Tombol: hover, focus-visible, pressed/active, disabled, dan loading.
-   Input: focus, validasi, error, helper text, dan status berhasil.
-   Checkbox, radio, switch, tab, dan segmented control: perubahan state
    harus terlihat jelas.
-   Card atau item yang dapat diklik: tampilkan affordance interaktif
    tanpa membuat seluruh elemen tampak seperti tombol jika bukan
    tombol.
-   Navigasi: tampilkan active state yang mudah dikenali.
-   Aksi asynchronous: tampilkan progress, keberhasilan, atau kegagalan
    secara jelas.
-   Copy, save, delete, submit, dan aksi penting lainnya: berikan
    konfirmasi yang sesuai.

### Standar perilaku

-   Feedback harus cepat dan tidak menghalangi pengguna.
-   Gunakan perubahan warna, opacity, border, shadow, atau transform
    secara ringan.
-   Jangan hanya mengandalkan warna untuk menyampaikan status; sertakan
    teks, ikon, atau atribut semantik bila diperlukan.
-   Sediakan focus-visible yang jelas untuk pengguna keyboard.
-   Hindari hover-only interaction karena perangkat sentuh tidak
    memiliki hover.
-   Jangan membuat tombol bergerak berlebihan atau berubah posisi ketika
    ditekan.
-   Pastikan target sentuh cukup besar dan memiliki jarak yang memadai.

## 5. Skeleton loading dan loading state

Gunakan **skeleton loading** ketika struktur konten sudah diketahui
tetapi data belum tersedia.

### Ketentuan

-   Bentuk skeleton harus menyerupai struktur konten sebenarnya,
    termasuk ukuran, rasio, dan susunan elemen.
-   Gunakan skeleton untuk area yang menunggu data, misalnya tabel,
    kartu, daftar, profil, dashboard, dan gambar.
-   Hindari mengganti seluruh halaman dengan spinner jika hanya satu
    bagian yang sedang dimuat.
-   Gunakan shimmer secara lembut dan hemat; jangan membuat animasi
    skeleton terlalu mencolok.
-   Jika waktu pemuatan sangat singkat, hindari menampilkan skeleton
    yang berkedip sesaat.
-   Pertahankan ukuran area agar konten tidak menyebabkan layout shift
    ketika selesai dimuat.
-   Berikan state berbeda untuk loading, empty, error, dan success.
-   Untuk aksi tombol, tampilkan loading state pada tombol terkait dan
    cegah submit ganda jika diperlukan.
-   Gunakan label atau atribut aksesibilitas yang sesuai, misalnya
    `aria-busy` pada area yang sedang diperbarui.

### State yang wajib dirancang

1.  **Loading:** konten sedang dimuat.
2.  **Success:** data berhasil ditampilkan.
3.  **Empty:** tidak ada data; berikan penjelasan dan tindakan
    berikutnya bila relevan.
4.  **Error:** data gagal dimuat; jelaskan masalah secara ringkas dan
    sediakan opsi mencoba kembali.
5.  **Partial loading:** bagian yang sudah tersedia tetap dapat
    digunakan ketika bagian lain masih dimuat.

## 6. Lazy loading dan optimasi pemuatan

Gunakan strategi **lazy loading** agar resource yang belum diperlukan
tidak membebani pemuatan awal.

### Gambar dan media

-   Gunakan lazy loading untuk gambar yang berada di luar viewport awal,
    misalnya `loading="lazy"`.
-   Gunakan `decoding="async"` jika sesuai.
-   Tentukan `width` dan `height` atau `aspect-ratio` untuk mencegah
    layout shift.
-   Sediakan ukuran gambar yang sesuai dengan kebutuhan tampilan; jangan
    mengirim gambar berukuran sangat besar ke layar kecil.
-   Gunakan format modern seperti AVIF atau WebP jika pipeline proyek
    mendukungnya.
-   Berikan alt text yang bermakna untuk gambar informatif; gunakan alt
    kosong untuk gambar dekoratif.
-   Jangan lazy-load gambar utama/LCP yang terlihat sejak awal.
    Prioritaskan resource penting tersebut secara tepat.

### Komponen dan kode

-   Terapkan dynamic import atau lazy loading untuk halaman dan komponen
    berat yang tidak dibutuhkan saat initial load.
-   Pisahkan kode berdasarkan route atau fitur jika sesuai dengan
    arsitektur proyek.
-   Hindari memuat library besar hanya untuk satu efek kecil.
-   Jangan melakukan lazy loading pada elemen penting yang langsung
    dibutuhkan untuk interaksi awal.
-   Tampilkan fallback/loading state saat komponen lazy sedang dimuat.

### Kriteria penerimaan

-   Initial load hanya memuat resource yang diperlukan.
-   Tidak ada gambar rusak atau ruang kosong tanpa fallback.
-   Lazy loading tidak menyebabkan konten meloncat.
-   Konten penting tetap tampil cepat dan dapat diakses.

## 7. Sistem warna --- aksen biru

Gunakan warna aksen utama:

`<code>`{=html}#0a84ff`</code>`{=html}

Warna ini menjadi identitas aksen untuk elemen interaktif dan penekanan
visual, bukan warna latar untuk semua elemen.

### Penggunaan

-   Primary button dan aksi utama.
-   Link dan navigasi aktif.
-   Focus ring dan indikator fokus.
-   Selected state pada tab, checkbox, radio, atau kontrol lain.
-   Ikon atau highlight yang membutuhkan penekanan.
-   Progress indicator dan elemen status yang relevan.

### Aturan konsistensi

-   Gunakan token/variabel desain agar warna mudah dikelola, misalnya
    `--color-accent: #0a84ff`.
-   Buat variasi hover, active, subtle background, dan border
    berdasarkan warna utama dengan tetap menjaga kontras.
-   Gunakan latar biru muda secara selektif untuk selected state atau
    highlight, bukan sebagai latar semua card.
-   Jangan menggunakan banyak warna aksen yang bersaing dengan biru
    utama.
-   Warna status seperti success, warning, dan error boleh memiliki
    warna semantik tersendiri.
-   Pastikan teks dan ikon memiliki kontras yang memadai pada latar
    terkait.
-   Pertahankan konsistensi pada light mode dan dark mode. Jangan
    sekadar membalik warna secara otomatis tanpa memeriksa kontras.

## 8. Tata letak yang mudah digunakan

Layout harus membantu pengguna memahami informasi dan menyelesaikan
tugas dengan langkah sesedikit mungkin.

### Hierarki dan struktur

-   Susun konten berdasarkan prioritas dan frekuensi penggunaan.
-   Gunakan heading yang jelas dan berurutan.
-   Letakkan aksi utama di lokasi yang mudah ditemukan.
-   Kelompokkan informasi yang saling berkaitan.
-   Hindari terlalu banyak card, border, badge, atau panel yang membuat
    tampilan penuh.
-   Gunakan whitespace secara konsisten untuk memisahkan kelompok
    informasi.
-   Hindari menampilkan informasi berulang atau dekorasi yang tidak
    menambah nilai.
-   Pastikan label tombol menjelaskan tindakan, bukan hanya menggunakan
    istilah generik.

### Navigasi

-   Navigasi harus konsisten dan mudah dipahami.
-   Tampilkan active state yang jelas.
-   Batasi kedalaman submenu dan kelompokkan menu berdasarkan konteks.
-   Pada layar kecil, gunakan pola navigasi yang mudah dijangkau dan
    tidak menutupi konten secara tidak terduga.
-   Sediakan cara yang jelas untuk menutup drawer, modal, atau menu.
-   Jangan mengandalkan gesture saja; sediakan kontrol yang terlihat.

### Responsive design

-   Rancang mobile sebagai kebutuhan utama, lalu tingkatkan layout untuk
    layar lebih besar.
-   Hindari horizontal overflow yang tidak disengaja.
-   Pastikan tabel, form, navigasi, dialog, dan card tetap dapat
    digunakan pada layar sempit.
-   Sesuaikan jumlah kolom berdasarkan ruang yang tersedia, bukan hanya
    berdasarkan ukuran perangkat tertentu.
-   Jaga ukuran teks, jarak, dan target sentuh agar nyaman digunakan.
-   Periksa layout pada lebar layar kecil, sedang, dan besar.

### Formulir

-   Gunakan label yang selalu jelas; placeholder bukan pengganti label.
-   Kelompokkan field yang berkaitan.
-   Tampilkan validasi dekat dengan field terkait.
-   Jelaskan format atau persyaratan input sebelum pengguna melakukan
    kesalahan.
-   Pertahankan input pengguna ketika terjadi error.
-   Bedakan tombol utama dan sekunder.
-   Berikan konfirmasi setelah aksi penting berhasil.

## 9. Tipografi, spacing, dan komponen

-   Gunakan skala tipografi yang konsisten untuk heading, body, label,
    dan caption.
-   Utamakan keterbacaan; hindari teks terlalu kecil atau terlalu tipis.
-   Gunakan sistem spacing yang konsisten, bukan nilai acak di setiap
    komponen.
-   Terapkan radius, border, shadow, dan tinggi kontrol secara
    konsisten.
-   Gunakan semantic HTML dan komponen yang dapat digunakan ulang.
-   Buat variasi komponen berdasarkan state dan kebutuhan, bukan
    duplikasi markup dengan gaya berbeda.
-   Gunakan ikon yang konsisten secara visual dan jangan mengganti label
    penting dengan ikon tanpa penjelasan.
-   Hindari penggunaan gradient, glassmorphism, shadow, dan blur secara
    berlebihan.

## 10. Aksesibilitas dan reduced motion

-   Semua fungsi utama harus dapat diakses menggunakan keyboard.
-   Pastikan urutan tab logis dan focus indicator terlihat.
-   Gunakan semantic HTML, label form, dan nama aksesibel untuk kontrol.
-   Jangan menyampaikan informasi hanya melalui warna atau animasi.
-   Pastikan dialog dan menu mengelola fokus dengan benar.
-   Hormati `prefers-reduced-motion` untuk Lenis, Motion, shimmer, dan
    animasi lainnya.
-   Hindari flashing atau gerakan berulang yang tidak diperlukan.
-   Pastikan konten tetap dapat dipahami ketika animasi dinonaktifkan.

## 11. Performa dan kualitas implementasi

-   Hindari render ulang yang tidak perlu dan efek samping yang tidak
    dibersihkan.
-   Bersihkan event listener, observer, timer, dan instance library
    ketika komponen dilepas.
-   Gunakan `IntersectionObserver` untuk kebutuhan lazy loading atau
    reveal yang sesuai.
-   Hindari memuat font, ikon, gambar, dan library yang tidak digunakan.
-   Jangan mengorbankan performa demi efek visual.
-   Periksa layout shift, ukuran bundle, waktu pemuatan, dan respons
    interaksi.
-   Gunakan fallback yang aman ketika resource eksternal gagal dimuat.
-   Jangan menambahkan dependency baru jika kemampuan yang sama sudah
    tersedia di proyek.

## 12. Aturan kerja untuk AI coding agent

Saat menerapkan standar ini ke sebuah proyek:

1.  Periksa struktur proyek, framework, dependency, design system, dan
    pola komponen yang sudah ada sebelum mengubah kode.
2.  Pertahankan arsitektur, konvensi, dan dependency proyek kecuali ada
    alasan teknis yang kuat untuk mengubahnya.
3.  Jangan mengganti library atau menambahkan dependency tanpa memeriksa
    kebutuhan dan kompatibilitasnya.
4.  Terapkan standar secara konsisten pada halaman dan komponen terkait,
    bukan hanya pada satu halaman contoh.
5.  Jangan membuat ulang komponen global jika komponen setara sudah
    tersedia.
6.  Jangan menghapus fitur, alur autentikasi, validasi, atau perilaku
    yang sudah berjalan demi perubahan visual.
7.  Pisahkan perubahan visual dari perubahan logika bisnis sejauh
    memungkinkan.
8.  Periksa responsive layout, accessibility, loading state, error
    state, dan reduced motion.
9.  Jalankan build, lint, type-check, dan test yang tersedia serta
    relevan. Jangan mengklaim pengujian berhasil jika tidak benar-benar
    dijalankan.
10. Jangan mengarang hasil pengujian atau menganggap integrasi runtime
    telah terverifikasi hanya berdasarkan pemeriksaan statis.
11. Laporkan file yang diubah, ringkasan implementasi, perintah
    pengujian yang dijalankan, hasil aktual, dan hal yang belum dapat
    diverifikasi.
12. Jika suatu persyaratan bertentangan dengan arsitektur atau kemampuan
    proyek, jelaskan konflik dan usulkan implementasi yang paling aman.

## 13. Checklist review sebelum dianggap selesai

-   [ ] Lenis terintegrasi satu kali dan scroll tetap responsif.
-   [ ] Anchor, touch scroll, keyboard scroll, modal, dan drawer tidak
    terganggu.
-   [ ] Motion digunakan secara selektif dan konsisten.
-   [ ] Micro-interactions memberi feedback yang jelas.
-   [ ] Skeleton sesuai bentuk konten dan tidak menyebabkan layout
    shift.
-   [ ] Loading, empty, error, dan success state tersedia sesuai
    kebutuhan.
-   [ ] Lazy loading diterapkan pada resource yang tepat.
-   [ ] Resource penting pada initial viewport tidak terlambat dimuat.
-   [ ] Aksen utama menggunakan `#0a84ff` secara konsisten.
-   [ ] Layout mudah dipahami, responsif, dan tidak penuh dekorasi.
-   [ ] Keyboard navigation, focus-visible, semantic HTML, dan reduced
    motion diperhatikan.
-   [ ] Tidak ada console error, broken asset, atau overflow yang tidak
    disengaja.
-   [ ] Build dan test yang relevan dijalankan dan hasilnya dilaporkan
    dengan jujur.

------------------------------------------------------------------------

## Instruksi ringkas yang dapat ditempel ke prompt proyek

Jadikan dokumen **Standarisasi Skills Pribadi --- UI/UX & Frontend** ini
sebagai pedoman implementasi. Terapkan Lenis untuk smooth scrolling yang
responsif, Motion untuk animasi yang terukur, micro-interactions untuk
feedback, skeleton loading untuk proses pemuatan, dan lazy loading untuk
resource non-kritis. Gunakan `#0a84ff` sebagai aksen biru utama. Rancang
layout yang intuitif, konsisten, responsif, aksesibel, dan berorientasi
pada alur pengguna. Prioritaskan performa, reduced-motion support, dan
kestabilan layout. Audit implementasi yang sudah ada sebelum mengubah
kode; pertahankan arsitektur serta fitur yang berjalan. Verifikasi
dengan build dan test yang tersedia, lalu laporkan perubahan dan hasil
aktual secara transparan.
