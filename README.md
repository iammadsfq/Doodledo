# Doodledo

**Live Demo:** [https://doodledo-gamma.vercel.app/](https://doodledo-gamma.vercel.app/)

**Doodledo** adalah aplikasi web interaktif untuk membantu anak usia 5–7 tahun berlatih membaca dan mengenal benda di sekitar rumah lewat gambar karakter buatan sendiri, cerita bersambung 5 bab yang dipersonalisasi oleh AI, baca nyaring (*speech-to-text* & *text-to-speech*), serta misi *Treasure Hunt* memfoto benda nyata. Aplikasi ini terdiri dari **Aplikasi Anak (Mobile-first PWA)** dan **Web Orang Tua (Dashboard)** yang saling terhubung secara *real-time*.

---

## Fitur Utama

### Aplikasi Anak (`/play`)
- **Login Kode 6 Digit:** Anak masuk menggunakan kode pairing dari Web Orang Tua (terdapat tombol kembali untuk berganti peran).
- **Scan & Beri Nama Karakter (`/play/scan`):** Memfoto atau mengunggah gambar karakter buatan anak, dianalisis AI untuk mengenali jenis tokoh, warna dominan, dan ciri visualnya, lalu anak memberi nama tokohnya.
- **Kenalan dengan Tokoh (`/play/ar/[storyId]`):** Menyapa karakter dalam mode Kamera AR maupun Latar Meja 2D interaktif dengan musik latar yang bisa dinyalakan/dimatikan.
- **Baca Cerita 5 Bab (`/play/story/[storyId]`):** Cerita unik per karakter sesuai usia anak (BSKAP) yang dihasilkan AI, dilengkapi fitur **Dengar Cerita** (suara natural dengan *pre-fetch* latar belakang) dan **Baca Nyaring** (*manual-stop* sehingga anak bebas mengeja tanpa terpotong otomatis, disertai deteksi suara aktif agar kondisi hening tidak terhitung lulus).
- **Misi Cari Benda / Treasure Hunt (`/play/hunt/[storyId]/[chapterId]`):** Anak memfoto benda nyata di rumah (benda umum maupun kategori ciri terbuka seperti *benda berbentuk bulat* atau *benda yang mengkilap*). Sebelum dikirim ke AI untuk validasi, wajah manusia pada foto **otomatis di-blur secara *on-device*** memakai MediaPipe BlazeFace agar wajah anak tidak pernah dikirim ke AI, sementara foto bersih (tanpa EXIF/GPS) tetap ditampilkan di album anak dan orang tua.
- **Ringkasan Cerita Selesai (`/play/story/[storyId]/completed`):** Menampilkan polaroid tokoh selesai beserta 5 foto benda temuan Bab 1–5 yang dapat diketuk untuk membaca ulang tiap bab, tombol **Baca Lagi**, dan **Dengar Cerita** penuh.
- **Latihan Kata Sulit (`/play/practice`):** Latihan mengucapkan kata yang belum dikuasai dengan pilihan kecepatan suara normal/pelan.

### Web Orang Tua (`/parent`)
- **Masuk & Daftar Orang Tua (`/parent/login`):** Autentikasi akun orang tua disertai validasi konfirmasi kata sandi.
- **Pairing Anak & Manajemen Profil (`/parent`):** Membuat kode pairing 6 digit, menyalin link anak, membuat ulang kode baru, serta mengelola profil anak.
- **Galeri & Detail Cerita (`/parent/stories/[storyId]`):** Melihat seluruh cerita yang dibuat anak beserta foto hasil *Treasure Hunt* (termasuk modal riwayat foto percobaan salah jika diizinkan).
- **Progres Baca (`/parent/progress`):** Memantau ringkasan bacaan, pencarian cerita, serta daftar kata yang sudah dikuasai dan masih perlu dilatih.
- **Pengaturan Privasi (`/parent/privacy`):** Kontrol penyimpanan foto gagal (*Simpan Foto Gagal*), penghapusan metadata EXIF/GPS, serta hapus seluruh data anak.

---

## Arsitektur & Teknologi yang Digunakan

Semua *library* dan *framework* pihak ketiga berikut digunakan sesuai lisensi masing-masing:

| Komponen | Teknologi / Library | Lisensi |
| --- | --- | --- |
| Framework & UI | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide React | MIT / ISC |
| AI Vision, Story & Validasi Foto | Google Gemini API (`@google/genai` — `gemini-3.5-flash-lite`) | Apache-2.0 |
| Privasi Wajah untuk AI (*Face Blur On-Device*) | MediaPipe Tasks Vision (`@mediapipe/tasks-vision` + model lokal `blaze_face_short_range.tflite`) — mem-blur wajah pada salinan foto yang dikirim ke AI Vision | Apache-2.0 |
| Text-to-Speech (TTS) | Microsoft Edge Neural TTS (`msedge-tts` — `id-ID-GadisNeural`, warm socket) dengan fallback Web Speech API | MIT |
| Speech-to-Text (STT) | Web Speech API (`id-ID`) dengan fallback Gemini Audio Transcription (*blind verbatim*) | Native Browser API / Apache-2.0 |
| Audio Latar & Efek Suara | Web Audio API (`sound-engine`) dengan *auto-ducking* saat narasi | Native Browser API |
| Database, Auth & Storage | Supabase (`@supabase/supabase-js`, `@supabase/ssr` — PostgreSQL + RLS + Private Storage) | MIT |
| Validasi Skema | Zod | MIT |

---

## Prasyarat Instalasi Lokal

- **Node.js** versi 20 atau lebih baru (`node -v`)
- **npm** (`npm -v`)
- Browser modern (**Google Chrome**, **Microsoft Edge**, atau **Safari**) — gunakan `localhost` atau **HTTPS** agar izin **Kamera** dan **Mikrofon** dapat berjalan.

---

## Petunjuk Instalasi & Menjalankan Secara Lokal

Aplikasi mendukung **Mode Demo Lokal** (tanpa perlu konfigurasi `.env.local`) maupun **Mode Produksi Penuh** (terhubung ke database Supabase dan Gemini AI).

### 1. Clone Repositori & Masuk ke Folder Project

```bash
git clone https://github.com/iammadsfq/Doodledo.git
cd Doodledo
```

### 2. Install Dependencies

**Windows (PowerShell):**
```powershell
$env:NODE_OPTIONS="--use-system-ca"; npm install
```

**macOS / Linux:**
```bash
npm install
```

> **Catatan Windows:** `$env:NODE_OPTIONS="--use-system-ca"` membuat Node.js menggunakan sertifikat TLS sistem Windows saat terhubung ke registry npm, Supabase, dan API eksternal.

### 3. Konfigurasi Database & Environment (Untuk Mode Penuh / Supabase + Gemini)

Jika hanya ingin mencoba **Mode Demo Lokal**, lewati langkah ini dan langsung lanjut ke Langkah 4.

1. Salin file contoh environment:
   - **Windows (PowerShell):**
     ```powershell
     Copy-Item .env.example .env.local
     ```
   - **macOS / Linux:**
     ```bash
     cp .env.example .env.local
     ```

2. Isi variabel berikut di `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<supabase-anon-atau-publishable-key>
   SUPABASE_SERVICE_ROLE_KEY=<supabase-service-role-key>
   GEMINI_API_KEY=<google-gemini-api-key>
   CHILD_SESSION_SECRET=<string-acak-minimal-32-karakter>
   ```

3. **Setup Database Supabase:**
   - Buka **SQL Editor** pada dashboard proyek Supabase Anda.
   - Salin dan jalankan seluruh isi skrip migrasi database dari berkas:
     ```
     supabase/migrations/20261223000000_init_doodledo.sql
     ```
   - Skrip ini akan membuat tabel (`parents`, `children`, `pairing_codes`, `stories`, `story_chapters`, `reading_attempts`, `word_mastery`, `hunt_attempts`), relasi, *index*, serta aturan *Row Level Security (RLS)*.

### 4. Jalankan Server Development

**Windows (PowerShell):**
```powershell
$env:NODE_OPTIONS="--use-system-ca"; npm run dev
```

**macOS / Linux:**
```bash
npm run dev
```

### 5. Buka Aplikasi di Browser

Akses **`http://localhost:3000`** di browser:
- Pilih **Web Orang Tua** (`/parent/login`) atau **Aplikasi Anak** (`/play`).
- Tekan `Ctrl + C` di terminal untuk menghentikan server.

---

## Cara Menguji Alur Lengkap (Orang Tua ↔ Anak)

1. **Masuk ke Web Orang Tua (`/parent/login`)**
   - Daftar atau masuk menggunakan email & kata sandi akun orang tua.
   - Pada bagian atas dashboard (`/parent`), lihat **Kode HP Anak** 6 digit (atau klik **Buat Kode Baru**).

2. **Masuk ke Aplikasi Anak (`/play`)**
   - Buka tab baru atau kunjungi `/play` (bisa juga lewat link dari dashboard orang tua).
   - Masukkan **6 digit kode** dari Web Orang Tua, lalu klik **Masuk**.

3. **Bermain & Belajar Bersama Karakter**
   - **Scan Karakter (`/play/scan`):** Foto atau upload gambar karakter, beri nama tokoh, lalu klik **Lanjut**.
   - **Kenalan AR (`/play/ar/[storyId]`):** Sapa karakter lewat kamera AR atau mode Latar Meja 2D, lalu klik **Mulai Cerita**.
   - **Baca Cerita (`/play/story/[storyId]`):** Ketuk **Dengar Cerita** untuk mendengarkan narasi, lalu ketuk **Baca Nyaring**, bacakan teksnya dengan suara, dan ketuk **Stop** jika sudah selesai.
   - **Cari Benda (`/play/hunt/[storyId]/[chapterId]`):** Foto benda di sekitar rumah sesuai ajakan di akhir bab untuk membuka bab berikutnya.
   - **Cerita Selesai (`/play/story/[storyId]/completed`):** Setelah Bab 5 selesai, anak dapat melihat 5 foto temuannya, membaca ulang bab tertentu, atau mendengarkan seluruh cerita.
   - **Latihan Kata (`/play/practice`):** Latih kata yang masih sulit dengan tombol **Dengar Normal**, **Dengar Pelan**, dan **Ucapkan**.

4. **Pantau Progres di Web Orang Tua (`/parent`)**
   - Buka kembali tab Web Orang Tua untuk melihat cerita baru, foto temuan pada **Detail Cerita**, statistik pada **Progres Baca**, serta pengaturan pada **Privasi**.

---

## Struktur Halaman Utama

- `/` — Halaman Pilih Peran (**Aplikasi Anak** / **Web Orang Tua**)
- `/play` — Input Kode Pairing & Beranda Anak
- `/play/scan` — Foto/Upload & Penamaan Karakter
- `/play/ar/[storyId]` — Perkenalan Tokoh (AR & Latar Meja 2D)
- `/play/story/[storyId]` — Cerita Interaktif & Baca Nyaring 5 Bab
- `/play/story/[storyId]/completed` — Ringkasan Cerita Selesai & Album 5 Foto Temuan
- `/play/hunt/[storyId]/[chapterId]` — Misi Foto Benda (*Treasure Hunt*)
- `/play/practice` — Latihan Kata Sulit
- `/parent/login` — Masuk / Daftar Orang Tua
- `/parent` — Dashboard Galeri Cerita & Manajemen Kode/Profil Anak
- `/parent/stories/[storyId]` — Detail Cerita & Riwayat Foto Temuan
- `/parent/progress` — Progres Membaca & Penguasaan Kata
- `/parent/privacy` — Pengaturan Privasi Data Anak

---

## Perintah Pengembangan Lainnya

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan server development (`http://localhost:3000`) |
| `npm run build` | Membangun aplikasi untuk produksi |
| `npm run start` | Menjalankan hasil build produksi |
| `npm run typecheck` | Mengecek tipe TypeScript (`tsc --noEmit`) |
| `npm run lint` | Menjalankan linter ESLint |
| `npm run test` | Menjalankan unit test (Vitest) |
