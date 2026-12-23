# Doodledo — Konteks Proyek & Spesifikasi Fitur (PRD Ringkas)

Dokumen ini menjadi acuan bersama untuk perancangan UI/UX Hi-Fi, arsitektur sistem, dan implementasi **Doodledo** (Cabang **Web Development — IT Competition 2026**, Subtema **Pendidikan dan Literasi**).

---

## 1. Gambaran Umum Produk

- **Nama Proyek:** Doodledo
- **Target Pengguna Utama:**
  - **Anak usia 5–7 tahun** (TK B – Kelas 1/2 SD, tahap awal belajar membaca; Bahasa Indonesia).
  - **Orang tua / pendamping** (pemantau progres literasi & pengelola privasi).
- **Konsep Inti (*Phygital Active Literacy*):**
  Mengubah gambar karakter buatan tangan anak di atas kertas menjadi teman cerita interaktif yang melatih **baca nyaring** (STT + TTS) dan **pemahaman bacaan** melalui misi *treasure hunt* benda nyata di rumah (AI Vision), lalu menyinkronkan cerita, foto temuan, dan progres literasi ke portal orang tua dengan prinsip *privacy-by-design*.
- **Platform:**
  1. **Versi Anak — Mobile PWA** (dioptimalkan untuk layar sentuh HP, font besar & ramah anak usia 5–7 tahun, tombol besar, dominan panduan visual & suara).
  2. **Versi Orang Tua — Web Portal** (responsif desktop/mobile untuk galeri cerita, kontrol privasi, dan ringkasan progres literasi).

---

## 2. Keputusan Desain & Aturan Bisnis Final

1. **Privasi Foto (Opsi A — Bersih EXIF & Hapus Foto Mentah):**
   - Saat *toggle* *"Hapus foto mentah setelah validasi"* aktif, seluruh foto mentah ber-EXIF/GPS, hasil scan awal sebelum *crop*, dan foto percobaan *treasure hunt* yang gagal validasi langsung dihapus (tidak disimpan ke server/storage).
   - Hanya foto benda temuan yang **lolos validasi**, sudah **dibersihkan metadata GPS/EXIF**, dan **dikompresi** yang disimpan untuk tampil di Galeri & Detail Cerita Orang Tua.
2. **Pemisahan Perangkat & Parental Gate:**
   - Perangkat anak (`/play`, installable sebagai PWA) dan perangkat orang tua (`/parent`) dibedakan lewat rute masuk & sesi masing-masing (ditambah 1 layar pemilih peran awal di `/` dan tombol *Salin Link Mode Anak* di Portal Orang Tua).
   - Di PWA Anak tidak ada *toggle* pindah ke Portal Orang Tua; untuk memutus sesi perangkat anak, orang tua cukup menekan **Buat Kode Baru** di Portal Orang Tua.
   - **Parental Gate** memakai mekanisme **Tahan Tombol (2–3 detik) / Slide-to-Unlock** pada aksi sensitif di Portal Orang Tua (hapus cerita & hapus seluruh data anak).
3. **Verifikasi Baca Nyaring ala Duolingo + TTS Tap-per-Kata + Threshold:**
   - **Tap kata → Text-to-Speech (TTS):** Setiap kata pada kartu cerita bisa diketuk anak untuk memutar contoh pelafalan kata tersebut.
   - **Evaluasi Per Kata (ala Duolingo):** Setelah anak membaca nyaring, tiap kata diberi sorotan warna (*highlight*) **benar** (hijau) vs. **salah / terlewat** (oranye/merah).
   - **Threshold Kelulusan:** Tombol *Lanjut* tidak mengunci mutlak pada akurasi 100%; cukup melewati ambang batas (*threshold*, mis. ≥70%–75% kata terbaca benar) agar anak tidak frustrasi dan alur tetap berjalan lancar.
   - **Halaman Perbaikan / "Kata Perlu Latihan":** Kata-kata yang masih salah/terlewat otomatis dikumpulkan ke **1 halaman khusus latihan** di Versi Anak agar anak dapat menekan *Play* (TTS) untuk mendengar contoh pengucapan lalu mencoba mengucapkannya ulang (STT) hingga berhasil. Status latihan ini tersinkron ke tab **Progres Baca** di Portal Orang Tua.
4. **Input Karakter Ramah Anak 5–7 Tahun & Sistem Animasi Tokoh (*Motion Archetype*):**
   - **Jenis Tokoh** dideteksi otomatis oleh AI Vision dari gambar kertas (mis. *kucing, naga, robot, astronot, dinosaurus, kelinci, pahlawan*) beserta warna dominan dan **pola gerak (*motionArchetype*)** tanpa perlu *auto-rigging* tulang/sendi.
   - **Nama Tokoh** mengutamakan **input suara (Voice Input)** + pilihan *chip* nama saran instan dari AI (dengan opsi ketik kecil sebagai cadangan) agar anak 5–7 tahun tidak terbebani mengetik.
   - **5 Preset Gerakan (*Motion Archetype*):**
     - `flyer` (*naga, burung, kupu-kupu, roket, peri*) — melayang naik-turun (*hover*), miring kiri-kanan, partikel kilau.
     - `bouncy` (*kucing, kelinci, katak, monster lucu*) — pantulan elastis *squash-and-stretch*.
     - `walker` (*manusia, astronot, pahlawan, dinosaurus*) — goyang langkah (*waddle*) + animasi napas lembut.
     - `roller` (*mobil, kereta, robot beroda*) — getar halus + gerak meluncur maju-mundur + efek debu/kilau.
     - `floater` (*awan, bintang, ubur-ubur, bentuk abstrak*) — mengapung santai + rotasi lembut + *glow* warna dominan.
   - **4 *State* Emosi & Efek Visual AR:** `idle`, `talking` (saat TTS aktif), `celebrate` (lompat + konfeti), dan `curious` (miring + ikon tanda tanya saat analisis/belum cocok); dipadukan dengan efek *die-cut sticker* (tepi putih tipis + *drop shadow*), bayangan elips dinamis di permukaan meja (mengecil saat melompat/terbang), serta kemiringan 2.5D ringan mengikuti *gyroscope*/sentuhan.
5. **Stabilitas Fallback AR & Kamera (3 Lapis *Progressive Enhancement*):**
   - **Lapis 1 (Utama):** *Live Camera AR Overlay* (`getUserMedia`) + karakter melayang interaktif (stabil di Android, iOS, dan Laptop).
   - **Lapis 2 (Tanpa Kamera):** Latar meja ilustrasi 2D interaktif jika izin kamera ditolak atau perangkat tidak memiliki kamera.
   - **Lapis 3 (Fallback Foto & Demo):** Tombol *Unggah Foto* cadangan di Scan Karakter & Treasure Hunt + *seeded demo data* di Portal Orang Tua untuk kelancaran uji juri.
6. **Prinsip UI Fondasi (Lo-Fi & Minim Copywriting):**
   - Implementasi awal berfokus pada **Lo-Fi fungsional** yang bersih, terstruktur, tanpa *visual noise* (estetika Hi-Fi dikerjakan terpisah oleh tim UI/UX).
   - Hindari teks panjang atau *copywriting* berlebihan; gunakan label pendek, natural, dan gunakan istilah Bahasa Inggris yang lebih umum dipakai (mis. *Scan, Preview, Retry, Upload, Hint, Pairing Code, Sync, Privacy*).

---

## 3. Daftar Fitur Aktif & Konsekuensi UI Hi-Fi

### A. Versi Anak — Mobile PWA (HP)

| Fitur | Prioritas | Konsekuensi UI (Halaman / Komponen / State) |
| --- | --- | --- |
| **Pairing Kode 6 Digit** | P0 | **1 halaman tersendiri (*Onboarding*).** Dibuka lewat link Mode Anak / PWA; berisi 1 input kode 6 digit numerik besar, pesan error jika kode salah/kedaluwarsa, dan 1 tombol utama *Masuk*. Setelah terhubung, aplikasi langsung membuka Mode Anak tanpa tombol pindah ke Portal Orang Tua. |
| **Scan Karakter Kertas** | P0 | **1 halaman kamera + state pratinjau.** Bingkai panduan sudut kertas, tombol jepret (+ unggah foto cadangan), lalu pratinjau hasil *auto-crop* & hapus *background* kertas dengan tombol *Foto Ulang* / *Lanjut*. |
| **AR Karakter di Atas Meja** | P0 | **1 halaman kamera penuh (*fullscreen*).** Karakter hasil scan melayang interaktif di atas kamera (Live AR Overlay) dengan gelembung sapaan singkat + TTS, *fallback* latar meja 2D ringan jika kamera/AR tidak tersedia, dan tombol *Mulai Cerita*. |
| **Cerita Bersambung Interaktif** | P0 | **1 halaman per bab (*reusable template* untuk Bab 1–3+).** *Progress bar* bab, avatar karakter kecil, kartu teks cerita berkalimat pendek (ramah usia 5–7 tahun) dengan sorotan petunjuk benda, **setiap kata bisa di-tap untuk mendengar TTS**, dan tombol aksi utama ke misi berikutnya. |
| **Verifikasi Baca Nyaring (STT + TTS)** | P0 | **Komponen/state di halaman Cerita.** Tombol **Mikrofon besar** (*Tahan / Ketuk untuk Baca*), indikator gelombang suara, **highlight per kata ala Duolingo** (hijau = benar, oranye/merah = salah/terlewat), *permission prompt* mikrofon, dan tombol *Lanjut* aktif otomatis setelah melampaui **threshold kelulusan** (tidak harus 100%). |
| **Halaman Perbaikan / Kata Perlu Latihan** | P0/P1 | **1 halaman tersendiri di Versi Anak** (dapat diakses setelah bab/cerita atau dari tombol latihan). Menampilkan kartu kata-kata yang sempat salah dibaca dalam ukuran besar; setiap kata punya tombol **Play (TTS)** untuk mendengar pengucapan dan tombol **Mikrofon (STT)** untuk mencoba ulang hingga mendapat lencana *"Sudah Bisa!"*. |
| **Kamera Treasure Hunt & Validasi Foto** | P0 | **1 halaman kamera + state hasil AI Vision.** Kartu mini petunjuk bab di bagian atas (bisa di-tap untuk dibacakan TTS), *live viewfinder* kamera + tombol jepret (+ tombol unggah foto cadangan), *loading state* analisis AI, dan *sheet/banner* hasil verifikasi. |
| **Umpan Balik Ramah & Hint Bertingkat** | P0 | **Komponen *bottom sheet* / kartu umpan balik** di halaman Baca Nyaring dan Treasure Hunt. State **Berhasil** (animasi perayaan + buka bab baru) dan **Belum Cocok** (pesan penyemangat + tombol *Lihat Petunjuk* bertingkat). |
| **Cerita Dinamis (Mengikuti Tokoh)** | P1 | **Tidak menambah halaman baru.** Perubahan di 3 titik: (1) Pratinjau Scan Karakter: input Nama Tokoh (tombol Mikrofon, 3 pilihan nama cepat, kolom ketik), (2) Transisi ke Bab 1: *loading* singkat (*"Menyiapkan cerita untuk [Nama]..."*), (3) Halaman Cerita: kotak teks fleksibel mengikuti panjang kalimat. |

### B. Versi Orang Tua — Web Portal (Galeri Cerita)

| Fitur | Prioritas | Konsekuensi UI (Halaman / Komponen / State) |
| --- | --- | --- |
| **Akun, Profil Anak & Kode Pairing** | P0 | **1 halaman Login/Daftar** + **1 panel/modal Profil Anak** (nama panggilan, rentang usia 5–7). **Kode pairing 6 digit** selalu tampil di *header* / kartu profil lengkap dengan tombol *Salin Kode*, *Buat Kode Baru* (otomatis memutus sesi perangkat anak lama), dan *Salin Link Mode Anak*. |
| **Galeri Cerita Keluarga** | P0 | **1 halaman utama (*Grid Galeri*).** Setiap kartu menampilkan *thumbnail* karakter gambar tangan, judul cerita, tanggal, jumlah bab, dan indikator progres baca. |
| **Detail Cerita & Foto Temuan** | P0 | **1 halaman detail** (atau modal besar). Gambar karakter utama + daftar kronologis per bab yang memasangkan **teks cerita + status/akurasi baca nyaring + foto temuan tervalidasi** (bebas EXIF/GPS). |
| **Sinkronisasi Otomatis** | P0 | **Indikator status** kecil di *header* (mis. *"Tersinkron baru saja"*) dan *empty state* ramah jika anak belum menyelesaikan cerita pertama. |
| **Kontrol Privasi & Parental Gate** | P0 | **1 halaman/tab Pengaturan Privasi.** *Toggle* hapus metadata GPS otomatis, *toggle* hapus foto mentah setelah validasi (Opsi A), serta tombol hapus per cerita dan hapus seluruh data anak dengan **konfirmasi tahan tombol / slide (*Parental Gate*)**. |
| **Ringkasan Progres Literasi (Fokus Baca)** | P1 | **1 halaman/tab sendiri ("Progres Baca")** + **strip ringkasan 3 metrik** di atas Galeri: jumlah cerita & bab selesai, **tingkat akurasi baca nyaring (%)**, **jumlah & daftar kata yang perlu latihan** (tersinkron dengan Halaman Perbaikan di PWA Anak, termasuk kata yang sudah berhasil diperbaiki), serta **akurasi pemahaman petunjuk *treasure hunt***. |

---

## 4. Ringkasan Inventaris Layar (Screen Map)

- **Halaman Awal (`/`):** 1 layar pemilih pintu masuk sederhana (*Mode Anak* / *Portal Orang Tua*).
- **PWA Anak (6 layar utama + komponen/state):**
  1. Onboarding Pairing Kode 6 Digit (sekali saat pertama buka dari link/PWA)
  2. Scan Karakter Kertas (+ pratinjau *auto-crop*, hapus latar & input Nama Tokoh via suara/chip)
  3. AR Karakter di Atas Meja (+ *fallback* latar meja 2D)
  4. Cerita Bersambung Interaktif (*reusable* Bab 1–3+, TTS tap-per-kata, STT Duolingo highlight, threshold, *bottom sheet* umpan balik)
  5. Kamera Treasure Hunt & Validasi AI Vision (+ unggah foto cadangan, *bottom sheet* hasil & *hint* bertingkat)
  6. Halaman Perbaikan / "Kata Perlu Latihan" (daftar kartu kata salah → Play TTS → Coba Ucapkan STT)
  - *Komponen lintas layar:* *loading/skeleton* cerita dinamis, *permission prompt* kamera & mikrofon.

- **Web Portal Orang Tua (4 halaman utama + modal/panel):**
  1. Login / Daftar (+ modal/panel Profil Anak, Kode Pairing 6 Digit, *Buat Kode Baru*, & *Salin Link Mode Anak*)
  2. Galeri Cerita Keluarga (+ strip 3 metrik ringkasan, indikator sinkronisasi, *empty state*)
  3. Detail Cerita & Foto Temuan (+ *Parental Gate* tahan/geser untuk hapus cerita)
  4. Tab/Halaman Progres Baca (P1) & Pengaturan Privasi (+ *Parental Gate* tahan/geser untuk hapus semua data)

---

## 5. Arsitektur & Tech Stack (Disepakati)

> Status: **Disepakati** — siap digunakan untuk perancangan skema database, API, dan implementasi proyek.

- **Framework Web Fullstack + PWA:** **Next.js (App Router) + TypeScript + Tailwind CSS + Framer Motion** (+ PWA manifest & ikon agar dapat di-install di HP).
- **Database, Auth, Storage & Realtime Sync:** **Supabase** (PostgreSQL + RLS, Supabase Auth untuk orang tua, Supabase Storage untuk aset karakter & foto temuan bersih EXIF, Supabase Realtime untuk status sinkronisasi otomatis).
- **AI Multimodal Terpadu:** **Google Gemini API (`@google/genai`, model `gemini-2.5-flash`)** melalui Next.js API Routes (kunci API aman di sisi server):
  - Deteksi karakter (`characterType`, `motionArchetype`, `dominantColors`, `suggestedNames`) via Vision + Structured JSON
  - Generasi cerita 3 bab ramah usia 5–7 tahun + target benda rumah + *hint* bertingkat (JSON)
  - Validasi foto *Treasure Hunt* + umpan balik ramah anak (Vision + JSON)
  - *Smart fallback* STT audio via Gemini Multimodal Audio jika browser tidak mendukung Web Speech API
- **Suara (Hybrid Offline + Live STT & TTS):**
  - **TTS (Default Offline):** **Piper TTS WASM (`@mintplex-labs/piper-tts-web`, voice `id_ID-news_tts-medium`)** + cache audio per kata di memori (instan di ketukan berikutnya seperti Duolingo, konsisten di semua OS/browser, fallback ke `speechSynthesis`).
  - **STT / ASR (Hybrid):** Web Speech API (`id-ID`) untuk *live transcript* cepat di Chrome/Edge → otomatis beralih ke **Whisper Offline (`onnx-community/whisper-base` via `@huggingface/transformers` di Web Worker)** bila Web Speech error (`network`, Firefox, Brave, Safari) + opsi *Force Offline STT* (suara anak diproses 100% di perangkat) serta opsi server Gemini Audio bila `GEMINI_API_KEY` diisi.
- **Pemrosesan Gambar & Privasi di Klien (HTML5 Canvas):**
  - *Auto-crop* & hapus latar belakang kertas putih langsung di browser (<100ms, ringan, tanpa model WASM berat).
  - Re-encode foto temuan ke WebP/JPEG via Canvas sebelum unggah sehingga seluruh metadata **EXIF/GPS otomatis terhapus di sisi perangkat** sebelum menyentuh server.
- **Animasi & AR Stabil:**
  - *Motion Archetype* (`flyer`, `bouncy`, `walker`, `roller`, `floater`) + *state* (`idle`, `talking`, `celebrate`, `curious`) + efek stiker 2.5D & bayangan meja dinamis.
  - 3 lapis *fallback* AR & kamera (*Live Camera Overlay* → *2D Desk Fallback* → *Upload Foto + Demo Data*).
- **Hosting Gratis:** **Vercel** (Next.js) + **Supabase Free Tier**.
