# Doodledo

Aplikasi web interaktif untuk membantu anak usia 5–7 tahun berlatih membaca lewat gambar karakter buatan sendiri, cerita bertahap, baca nyaring, dan misi mencari benda di sekitar rumah. Terdiri dari **Aplikasi Anak (Mobile PWA)** dan **Web Orang Tua (Dashboard)** yang saling terhubung.

## Fitur Utama & Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion
- **Speech On-Device & Hybrid:** Piper TTS (`id_ID-news_tts-medium`) + Whisper (`onnx-community/whisper-base` q8 via Web Worker) dengan fallback Web Speech API
- **Database & Realtime (Opsional):** Supabase (PostgreSQL + RLS, Auth, Private Storage, Realtime Sync)
- **AI Vision & Story (Opsional):** Google Gemini API (`gemini-3.5-flash-lite`)

---

## Prasyarat

- **Node.js** versi 20 atau lebih baru (`node -v`)
- **npm** (`npm -v`)
- Browser modern (Chrome / Edge / Safari) — disarankan memakai HTTPS atau `localhost` agar fitur **kamera** dan **mikrofon** dapat diakses

---

## Cara Menjalankan Secara Lokal (Step-by-Step)

Aplikasi bisa langsung dijalankan **dalam mode demo lokal** (tanpa `.env.local`) maupun **terhubung ke Supabase & Gemini** (dengan `.env.local`).

### 1. Buka terminal & masuk ke folder project

```powershell
cd Doodledo
```

### 2. Install dependencies (cukup sekali di awal)

**Windows (PowerShell):**
```powershell
$env:NODE_OPTIONS="--use-system-ca"; npm install
```

**macOS / Linux:**
```bash
npm install
```

### 3. Jalankan aplikasi (development server)

**Windows (PowerShell):**
```powershell
$env:NODE_OPTIONS="--use-system-ca"; npm run dev
```

**macOS / Linux:**
```bash
npm run dev
```

> **Kenapa ada `$env:NODE_OPTIONS="--use-system-ca"` di Windows?**
> Agar Node.js memakai daftar sertifikat TLS sistem Windows saat mengakses `npm` dan **Supabase** (mencegah error `UNABLE_TO_VERIFY_LEAF_SIGNATURE`).

### 4. Buka di browser

Buka **http://localhost:3000** di browser:
- Pilih **Aplikasi Anak** (`/play`) atau **Web Orang Tua** (`/parent`).
- Untuk menghentikan server di terminal, tekan `Ctrl + C`.

---

## Cara Mencoba Alur Lengkap (Anak ↔ Orang Tua)

1. **Masuk ke Web Orang Tua**
   - Dari `http://localhost:3000`, pilih **Web Orang Tua** (atau langsung buka `http://localhost:3000/parent/login`).
   - Klik **Coba Mode Demo**.
   - Di bagian atas dashboard, kamu akan melihat **Kode HP anak** (default mode demo: **`123456`**), tombol **Salin Kode**, **Salin Link Anak**, **Buat Kode Baru**, serta tombol **Profil Anak**.

2. **Masuk ke Aplikasi Anak**
   - Buka tab baru ke `http://localhost:3000/play` (atau klik **Aplikasi Anak** dari halaman awal).
   - Masukkan 6 digit kode dari Web Orang Tua (default: **`123456`**) lewat keypad di layar atau keyboard, lalu klik **Masuk**.

3. **Coba Alur Bermain & Belajar**
   - **Foto Gambar Baru (`/play/scan`):** foto gambar dari kamera, upload foto dari galeri, atau klik tombol **Contoh** untuk mencoba langsung tanpa kamera. Beri nama tokoh (suara, chip saran, atau ketik), lalu klik **Lanjut**.
   - **Kenalan dengan Tokoh (`/play/ar/[storyId]`):** sapa tokoh di mode Kamera AR atau klik **Latar Meja 2D**, lalu klik **Mulai Cerita**.
   - **Baca Cerita (`/play/story/[storyId]`):** ketuk kata untuk mendengar suara, klik **Dengar Cerita**, lalu klik **Baca Nyaring** (tersedia juga opsi **Ketik manual** di pojok bawah kartu cerita untuk uji coba tanpa mikrofon).
   - **Cari & Foto Benda (`/play/hunt/[storyId]/[chapterId]`):** foto benda sesuai petunjuk, upload foto, atau pakai tombol **Contoh**.
   - **Latihan Kata (`/play/practice`):** latih kata-kata yang masih sulit dengan tombol **Dengar Normal**, **Dengar Pelan**, dan **Ucapkan**.

4. **Pantau di Web Orang Tua**
   - Kembali ke tab **Web Orang Tua** (`/parent`): cerita baru, foto temuan di **Detail Cerita**, statistik & daftar kata di **Progres Baca** (`/parent/progress`), serta pengaturan **Privasi** (`/parent/privacy`) otomatis tersinkron dengan Aplikasi Anak.

---

## Menghubungkan ke Supabase & Google Gemini (Opsional / Produksi)

Jika ingin menggunakan database Supabase, Realtime Sync antar perangkat, dan AI Gemini sungguhan:

### 1. Salin file environment

```bash
cp .env.example .env.local
```

(Di PowerShell Windows: `Copy-Item .env.example .env.local`)

### 2. Isi variabel di `.env.local`

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<supabase-anon-or-publishable-key>
SUPABASE_SERVICE_ROLE_KEY=<supabase-service-role-key>
GEMINI_API_KEY=<google-gemini-api-key>
CHILD_SESSION_SECRET=<string-acak-minimal-32-karakter>
```

### 3. Jalankan migrasi SQL di Supabase

Buka **SQL Editor** di dashboard Supabase, lalu jalankan isi file:

- `supabase/migrations/20261223000000_init_doodledo.sql`

### 4. Restart server

```bash
npm run dev
```

Setelah `.env.local` terisi, aplikasi otomatis beralih dari mode demo lokal ke Supabase + Gemini AI.

---

## Perintah Penting Lainnya

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan server development (`http://localhost:3000`) |
| `npm run typecheck` | Mengecek error TypeScript (`tsc --noEmit`) |
| `npm run build` | Membangun versi produksi Next.js |
| `npm run start` | Menjalankan hasil build produksi |
| `npm run lint` | Menjalankan linter Next.js |

---

## Struktur Halaman Utama

- `/` — Pilih Peran (**Aplikasi Anak** / **Web Orang Tua**)
- `/play` — Masukkan Kode Orang Tua & Beranda Anak
- `/play/scan` — Foto & Beri Nama Gambar
- `/play/ar/[storyId]` — Kenalan dengan Tokoh (AR & Latar Meja 2D)
- `/play/story/[storyId]` — Baca Cerita per Bab
- `/play/hunt/[storyId]/[chapterId]` — Cari & Foto Benda
- `/play/practice` — Latihan Kata Sulit
- `/parent/login` — Masuk / Daftar Orang Tua (+ Mode Demo)
- `/parent` — Galeri Cerita Anak (+ Modal Profil Anak)
- `/parent/stories/[storyId]` — Detail Cerita & Foto Temuan
- `/parent/progress` — Progres Baca Anak
- `/parent/privacy` — Pengaturan Privasi

## Dokumentasi Tambahan

- [docs/PROJECT_CONTEXT.md](docs/PROJECT_CONTEXT.md)
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/COMPETITION_GUIDE.md](docs/COMPETITION_GUIDE.md)
