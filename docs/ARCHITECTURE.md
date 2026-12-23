# Doodledo — Arsitektur Sistem, Skema Database & Kontrak API

Dokumen teknis untuk implementasi **Doodledo** (Next.js App Router + TypeScript + Tailwind CSS + Framer Motion + Supabase + Google Gemini API `gemini-2.5-flash`).

---

## 1. Arsitektur Tingkat Tinggi

```mermaid
flowchart LR
    subgraph ChildPWA["Versi Anak — Mobile PWA (/play)"]
        C1["Pairing 6 Digit"]
        C2["Scan Karakter + Canvas Crop/BG"]
        C3["AR Overlay / 2D Fallback"]
        C4["Cerita + TTS + STT Duolingo"]
        C5["Treasure Hunt + EXIF Strip"]
        C6["Halaman Kata Perlu Latihan"]
    end

    subgraph NextServer["Next.js App Router (Vercel)"]
        API_CHILD["/api/child/* (Verified Child Cookie)"]
        API_AI["/api/ai/* (Gemini 2.5 Flash)"]
        API_PARENT["/api/parent/* (Supabase SSR Auth)"]
    end

    subgraph External["Layanan Eksternal"]
        GEMINI["Google Gemini API\n(Vision, Story JSON, Audio STT Fallback)"]
        SUPA_DB[("Supabase PostgreSQL\n+ RLS + Realtime")]
        SUPA_ST[("Supabase Storage\n(Private Bucket, EXIF-Free)")]
        SUPA_AUTH["Supabase Auth\n(Akun Orang Tua)"]
    end

    subgraph ParentPortal["Versi Orang Tua — Web Portal (/parent)"]
        P1["Login & Profil Anak + Kode Pairing"]
        P2["Galeri Cerita + Realtime Sync"]
        P3["Detail Cerita & Foto Temuan"]
        P4["Progres Baca & Pengaturan Privasi"]
    end

    ChildPWA --> API_CHILD
    ChildPWA --> API_AI
    API_AI --> GEMINI
    API_CHILD --> SUPA_DB
    API_CHILD --> SUPA_ST
    API_AI --> SUPA_DB
    API_AI --> SUPA_ST

    ParentPortal --> SUPA_AUTH
    ParentPortal --> API_PARENT
    SUPA_DB -. "Realtime Sync" .-> ParentPortal
    API_PARENT --> SUPA_DB
    API_PARENT --> SUPA_ST
```

### Prinsip Keamanan & Privasi Inti
1. **Anak Tanpa Akun Pribadi, Tapi Tetap Aman (No Open `anon` DB Access):**
   - Seluruh tabel `public.*` menerapkan **Row Level Security (RLS)** ketat untuk peran `authenticated` (orang tua pemilik data) dan **tidak memberi akses `anon`**.
   - Saat anak memasukkan kode pairing 6 digit di `/api/child/pair`, server memverifikasi kode dan menerbitkan cookie **`doodledo_child_session`** bertanda tangan HMAC (`HttpOnly`, `SameSite=Lax`, `Secure` di produksi) berisi `{ childId, parentId, issuedAt }`.
   - Seluruh aksi PWA Anak dikirim lewat `/api/child/*` dan `/api/ai/*` yang memverifikasi cookie di server, termasuk mengecek `session_revoked_before` agar orang tua dapat memutus sesi anak kapan saja (mis. saat membuat kode baru atau menghapus data).
2. **Privasi Foto di Perangkat Anak (Opsi A):**
   - Sebelum dikirim ke server, HTML5 Canvas me-re-encode foto ke **WebP/JPEG**, sehingga **metadata EXIF & GPS otomatis terhapus** di browser anak.
   - Foto mentah scan kertas dan foto *treasure hunt* yang **gagal validasi** hanya diproses di memori untuk evaluasi AI Vision dan **tidak pernah disimpan ke Storage** saat `delete_raw_photos = true`.
   - Bucket Storage (`doodledo-media`) bersifat **private**; gambar diakses lewat *signed URL* berbatas waktu.
3. **Kunci API Aman:** `GEMINI_API_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` hanya berada di server (tanpa prefix `NEXT_PUBLIC_`).

---

## 2. Skema Database PostgreSQL (Supabase)

Mengikuti *Supabase Postgres Best Practices*:
- Primary key `bigint generated always as identity` (lokalitas indeks B-tree optimal), kecuali `parent_settings.parent_id` yang merujuk `auth.users(id)` (`uuid`).
- Tipe data standar: `text`, `timestamptz`, `boolean`, `smallint`, `numeric(5,2)`, `jsonb`.
- Indeks eksplisit pada seluruh kolom *foreign key* dan kolom predikat RLS (`parent_id`).
- RLS aktif di setiap tabel `public.*` dengan `TO authenticated`, `(select auth.uid()) = parent_id`, serta `USING` + `WITH CHECK` pada kebijakan `UPDATE`.

### Ringkasan Tabel

| Tabel | Fungsi Utama | Relasi Kunci |
| --- | --- | --- |
| `parent_settings` | Preferensi privasi orang tua (`strip_gps_metadata`, `delete_raw_photos`) | PK/FK `parent_id → auth.users(id)` |
| `children` | Profil anak (usia 5–7), kode pairing 6 digit & masa berlaku, pencabutan sesi | FK `parent_id → auth.users(id)` |
| `stories` | Cerita dinamis + metadata karakter (`character_type`, `motion_archetype`, `dominant_colors`, path stiker karakter) + ringkasan akurasi | FK `parent_id`, `child_id → children(id)` |
| `story_chapters` | Bab cerita (Bab 1–3+), teks cerita, sorotan petunjuk, target benda, *hint* bertingkat, hasil baca nyaring per kata, foto temuan tervalidasi | FK `parent_id`, `story_id → stories(id)` |
| `practice_words` | Daftar kata yang sempat salah dibaca anak untuk **Halaman Perbaikan** & tab **Progres Baca** orang tua (unik per anak + kata) | FK `parent_id`, `child_id`, `story_id`, `chapter_id` |

### Definisi SQL Acuan (`supabase/migrations/`)

```sql
-- 1. Pengaturan Privasi Orang Tua
create table public.parent_settings (
  parent_id uuid primary key references auth.users(id) on delete cascade,
  strip_gps_metadata boolean not null default true,
  delete_raw_photos boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 2. Profil Anak & Kode Pairing 6 Digit
create table public.children (
  id bigint generated always as identity primary key,
  parent_id uuid not null references auth.users(id) on delete cascade,
  nickname text not null,
  age_years smallint not null default 6 check (age_years between 4 and 10),
  pairing_code text not null unique check (pairing_code ~ '^[0-9]{6}$'),
  pairing_code_expires_at timestamptz not null,
  session_revoked_before timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index children_parent_id_idx on public.children (parent_id);

-- 3. Cerita & Profil Tokoh
create table public.stories (
  id bigint generated always as identity primary key,
  parent_id uuid not null references auth.users(id) on delete cascade,
  child_id bigint not null references public.children(id) on delete cascade,
  title text not null,
  character_name text not null,
  character_type text not null,
  motion_archetype text not null
    check (motion_archetype in ('flyer', 'bouncy', 'walker', 'roller', 'floater')),
  dominant_colors jsonb not null default '[]'::jsonb,
  character_image_path text not null,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'completed')),
  total_chapters smallint not null default 3 check (total_chapters > 0),
  completed_chapters smallint not null default 0 check (completed_chapters >= 0),
  reading_accuracy_avg numeric(5,2),
  hunt_accuracy_avg numeric(5,2),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index stories_parent_id_created_at_idx on public.stories (parent_id, created_at desc);
create index stories_child_id_idx on public.stories (child_id);

-- 4. Bab Cerita, Hasil Baca Nyaring & Foto Temuan
create table public.story_chapters (
  id bigint generated always as identity primary key,
  parent_id uuid not null references auth.users(id) on delete cascade,
  story_id bigint not null references public.stories(id) on delete cascade,
  chapter_number smallint not null check (chapter_number > 0),
  story_text text not null,
  clue_highlight text not null,
  target_object_name text not null,
  hints jsonb not null default '[]'::jsonb,
  status text not null default 'locked'
    check (status in ('locked', 'active', 'read_passed', 'completed')),
  read_accuracy numeric(5,2),
  read_word_results jsonb not null default '[]'::jsonb,
  read_attempts smallint not null default 0,
  hunt_attempts smallint not null default 0,
  hunt_passed boolean not null default false,
  finding_image_path text,
  completed_at timestamptz,
  unique (story_id, chapter_number)
);

create index story_chapters_parent_id_idx on public.story_chapters (parent_id);
create index story_chapters_story_id_idx on public.story_chapters (story_id);

-- 5. Kata Perlu Latihan (Tersinkron: Halaman Perbaikan Anak <-> Progres Baca Orang Tua)
create table public.practice_words (
  id bigint generated always as identity primary key,
  parent_id uuid not null references auth.users(id) on delete cascade,
  child_id bigint not null references public.children(id) on delete cascade,
  story_id bigint references public.stories(id) on delete set null,
  chapter_id bigint references public.story_chapters(id) on delete set null,
  word text not null,
  normalized_word text not null,
  miss_count smallint not null default 1 check (miss_count > 0),
  mastered boolean not null default false,
  mastered_at timestamptz,
  last_practiced_at timestamptz not null default now(),
  unique (child_id, normalized_word)
);

create index practice_words_parent_id_idx on public.practice_words (parent_id);
create index practice_words_child_id_mastered_idx on public.practice_words (child_id, mastered);
create index practice_words_story_id_idx on public.practice_words (story_id);
create index practice_words_chapter_id_idx on public.practice_words (chapter_id);
```

### Kebijakan RLS (Orang Tua `authenticated` Saja)
Setiap tabel di atas diaktifkan dengan `alter table ... enable row level security;` dan kebijakan kepemilikan berbasis `(select auth.uid()) = parent_id`:
- `SELECT`, `DELETE`: `to authenticated using ((select auth.uid()) = parent_id)`
- `INSERT`: `to authenticated with check ((select auth.uid()) = parent_id)`
- `UPDATE`: `to authenticated using ((select auth.uid()) = parent_id) with check ((select auth.uid()) = parent_id)`

---

## 3. Peta Rute Halaman (Next.js App Router)

```text
src/app/
├── page.tsx                         # Landing page + pemilih peran (Mode Anak / Portal Orang Tua / Mode Demo Juri)
├── manifest.ts                      # Web App Manifest (Mobile PWA installable)
│
├── play/                            # === VERSI ANAK (Mobile PWA) ===
│   ├── layout.tsx                   # Shell ramah anak 5–7 thn, font besar, tombol Parental Gate (tahan/slide)
│   ├── page.tsx                     # Onboarding Pairing Kode 6 Digit (atau redirect jika sudah paired)
│   ├── scan/page.tsx                # Kamera Scan Karakter + Pratinjau Auto-Crop/Hapus BG + Nama Suara + Jenis Tokoh AI
│   ├── ar/[storyId]/page.tsx        # AR Karakter di Atas Meja (Live Camera Overlay + Fallback Meja 2D)
│   ├── story/[storyId]/page.tsx     # Cerita Bersambung (Bab 1–3+) + TTS tap kata + STT Duolingo + Threshold
│   ├── hunt/[storyId]/[chapterId]/page.tsx # Kamera Treasure Hunt + AI Vision + Hint Bertingkat
│   └── practice/page.tsx            # Halaman Perbaikan / "Kata Perlu Latihan" (Play TTS + Ucapkan Ulang STT)
│
└── parent/                          # === VERSI ORANG TUA (Web Portal) ===
    ├── login/page.tsx               # Login / Daftar Orang Tua (+ tombol 1-klik Akun Demo)
    ├── (dashboard)/
    │   ├── layout.tsx               # Header persisten: Profil Anak, Kode Pairing 6 Digit (Salin/Baru), Indikator Sync
    │   ├── page.tsx                 # Galeri Cerita Keluarga + Strip 3 Metrik + Empty State
    │   ├── stories/[storyId]/page.tsx # Detail Cerita + Foto Temuan Tervalidasi + Status Baca per Bab
    │   ├── progress/page.tsx        # Tab Progres Baca (Akurasi baca, kata perlu latihan/sudah bisa, akurasi hunt)
    │   └── privacy/page.tsx         # Pengaturan Privasi (GPS, Hapus Foto Mentah Opsi A, Hapus Cerita/Semua + Gate)
```

---

## 4. Kontrak API Routes (`src/app/api/`)

| Endpoint | Metode | Aktor | Fungsi |
| --- | --- | --- | --- |
| `/api/child/pair` | `POST` | Anak | Validasi kode 6 digit → terbitkan `HttpOnly` cookie sesi anak |
| `/api/child/session` | `GET` / `DELETE` | Anak | Ambil profil anak + cerita aktif / keluar sesi (setelah Parental Gate) |
| `/api/ai/analyze-character` | `POST` | Anak | Terima gambar karakter (sudah *crop* & tanpa BG) → Gemini Vision return `{ characterType, motionArchetype, dominantColors, suggestedNames }` |
| `/api/ai/generate-story` | `POST` | Anak | Simpan stiker karakter ke Storage + generate 3 bab cerita dinamis ramah usia 5–7 via Gemini JSON → simpan `stories` & `story_chapters` |
| `/api/ai/validate-finding` | `POST` | Anak | Validasi foto benda (EXIF-free) terhadap `target_object_name` via Gemini Vision → jika cocok, simpan foto terkompresi (Opsi A) & buka bab berikutnya; jika belum, foto dibuang & kembalikan semangat + *hint* berikutnya |
| `/api/ai/transcribe-audio` | `POST` | Anak | *Smart fallback* STT: kirim rekaman audio singkat ke Gemini Flash Audio untuk transkrip Bahasa Indonesia |
| `/api/child/chapters/[chapterId]/reading` | `POST` | Anak | Simpan hasil evaluasi baca nyaring per kata (skor %, status lolos threshold ≥70%, dan *upsert* kata salah ke `practice_words`) |
| `/api/child/practice-words` | `GET` / `PATCH` | Anak | Ambil daftar kata belum dikuasai (`mastered = false`) dan tandai `mastered = true` saat anak berhasil mengucapkan ulang |
| `/api/parent/children` | `GET` / `POST` / `PATCH` | Orang Tua | Buat/ubah profil anak & regenerasi kode pairing 6 digit (otomatis memperbarui masa berlaku) |
| `/api/parent/stories/[storyId]` | `GET` / `DELETE` | Orang Tua | Ambil detail cerita (dengan *signed URLs* gambar) / hapus cerita beserta aset Storage-nya |
| `/api/parent/privacy` | `PATCH` / `DELETE` | Orang Tua | Perbarui *toggle* privasi (`strip_gps_metadata`, `delete_raw_photos`) / hapus seluruh data anak |
| `/api/demo/seed` | `POST` | Demo/Juri | Sediakan 1 akun demo lengkap (profil anak, kode pairing aktif, 1 cerita selesai dengan foto temuan & kata latihan) agar juri langsung bisa menguji seluruh fitur |

---

## 5. Algoritma Inti di Klien (`src/lib/`)

1. **`image-processor.ts` (HTML5 Canvas — Privasi & Auto-Crop):**
   - **Auto-Crop & White-Paper Removal:** Memindai piksel foto gambar kertas; piksel latar kertas terang (luminansi tinggi + saturasi rendah, terhubung dari tepi via *flood-fill* agar warna putih di dalam gambar karakter seperti mata tidak ikut bolong!) diubah menjadi transparan, lalu dipotong mengikuti *bounding box* objek + *padding* tipis, dan diekspor ke PNG/WebP.
   - **EXIF/GPS Stripper:** Menggambar ulang foto *treasure hunt* ke `<canvas>` (maks. lebar 1080px) dan mengekspor sebagai `image/webp` kualitas 0.82. Proses ini menjamin 100% metadata EXIF/GPS hilang di sisi perangkat.
2. **`speech-evaluator.ts` & Hybrid Offline Speech (`tts.ts`, `whisper-worker.ts`):**
   - **TTS Offline:** Piper TTS WASM (`id_ID-news_tts-medium`) di browser dengan cache OPFS + cache Blob URL per kata di memori (mendukung `playbackRate` 0.6x–1.0x untuk latihan pelan), fallback otomatis ke `speechSynthesis`.
   - **ASR Hybrid:** Mencoba Web Speech API (`id-ID`) jika tersedia; bila gagal (`network` / `service-not-allowed` / browser tidak mendukung), otomatis berpindah ke rekaman 16kHz mono PCM (`OfflineAudioContext`) yang diproses **Whisper (`onnx-community/whisper-base`)** di Web Worker (WebGPU → WASM) tanpa keluar dari perangkat.
   - **Evaluator Duolingo:** Normalisasi teks Bahasa Indonesia, pencocokan toleran anak 5–7 tahun (*fuzzy Levenshtein* + variasi ringan `r`/`l`), menghasilkan array `{ word, status: 'correct' | 'missed' }[]`, dan membuka tombol *Lanjut* saat **akurasi ≥ 70%**. Kata berstatus `'missed'` otomatis didaftarkan ke `practice_words`.
3. **`character-motion.ts` (Preset 5 *Motion Archetype*):**
   - Varian animasi Framer Motion untuk `flyer`, `bouncy`, `walker`, `roller`, `floater` × 4 state (`idle`, `talking`, `celebrate`, `curious`), ditambah efek stiker *die-cut* (`drop-shadow` berlapis) dan bayangan elips meja yang tersinkron dengan animasi sumbu Y.

---

## 6. Roadmap Implementasi Bertahap

1. **Fase 1 — Fondasi Proyek & Design System:** Inisialisasi Next.js + TypeScript + Tailwind + Framer Motion + PWA manifest, konfigurasi tipografi ramah anak (`Fredoka` / `Nunito`) vs. portal orang tua (`Plus Jakarta Sans`), komponen dasar (termasuk *Parental Gate* tahan/slide & `CharacterSprite` 5 *archetype*).
2. **Fase 2 — Database & Auth (Supabase):** Terapkan migrasi SQL, kebijakan RLS, bucket private `doodledo-media`, helper Supabase SSR + cookie sesi anak.
3. **Fase 3 — Mesin AI & Media Klien:** Integrasi Gemini 2.5 Flash (`/api/ai/*`), utilitas Canvas (hapus kertas & strip EXIF), TTS tap-per-kata + evaluator STT ala Duolingo + fallback audio.
4. **Fase 4 — Alur Lengkap PWA Anak (`/play/*`):** Pairing 6 digit → Scan Karakter (nama suara + jenis tokoh AI) → AR Overlay & Fallback 2D → Cerita + Baca Nyaring → Treasure Hunt + Hint Bertingkat → Halaman Kata Perlu Latihan.
5. **Fase 5 — Portal Orang Tua (`/parent/*`) & Realtime Sync:** Login/Daftar, Profil & Kode Pairing persisten, Galeri + 3 Metrik + Realtime Sync, Detail Cerita & Foto Temuan, Tab Progres Baca, Pengaturan Privasi (Opsi A).
6. **Fase 6 — Mode Demo Juri, Pengujian End-to-End & Deploy:** Seed demo data, verifikasi alur penuh di browser & mobile viewport, `README.md`, deploy Vercel, dan materi Proposal Singkat 6 bab.
