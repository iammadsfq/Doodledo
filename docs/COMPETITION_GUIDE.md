# Panduan Lomba — IT Competition 2026 (Cabang Web Development)

Ringkasan syarat, jadwal, deliverable, dan bobot penilaian dari `Guidebook - IT Competition 2026.pdf` (HIMATIF Politeknik Negeri Indramayu) sebagai acuan pengerjaan **Doodledo**.

---

## 1. Informasi Umum

- **Penyelenggara:** HIMATIF Politeknik Negeri Indramayu
- **Tema Utama:** *Empowering Innovation Through Technology*
- **Subtema Dipilih:** **Pendidikan dan Literasi** (#1)
- **Cabang Lomba:** **Web Development** (Mahasiswa aktif D3/D4/S1, tim 1–3 orang dari kampus yang sama)
- **Format Penamaan File:** `CABANGLOMBA_NAMAKELOMPOK_ASALKAMPUS/SEKOLAH`
  *(Huruf kapital kecuali nama tim sesuai pendaftaran, pemisah underscore `_`, tanpa spasi)*

---

## 2. Jadwal Penting

| Tahap | Tanggal |
| --- | --- |
| Pendaftaran Batch 2 & Batas Pengumpulan Karya | **28 Desember 2026** |
| Penilaian Tahap I (Penyisihan) | 29 Desember 2026 – 4 Januari 2027 |
| Pengumuman Finalis | 5 Januari 2027 |
| Technical Meeting (TM) Finalis | 9 Januari 2027 |
| Babak Final (Zoom: 10 menit presentasi & demo + 5 menit Q&A) | 10 Januari 2027 |

---

## 3. Deliverable Wajib (Cabang Web Development)

1. **Proposal Singkat (PDF)** memuat 6 bagian utama:
   - Pendahuluan
   - Solusi & Inovasi
   - Target & Fitur
   - Arsitektur & Tech Stack
   - Petunjuk Penggunaan & Hasil Implementasi
   - Potensi Pengembangan
2. **Live Demo Website** (hosting gratis, mis. Vercel) **atau** Video Demo YouTube *(prioritaskan live website yang stabil + siapkan video demo cadangan)*.
3. **Repository Publik (GitHub / GitLab):**
   - Mencakup source code & struktur database (migrasi/skema SQL) yang rapi.
   - Dilengkapi `README.md` jelas (cara menjalankan, tech stack, fitur, akun demo).
   - **Penting:** Tidak boleh ada perubahan/commit setelah batas pengumpulan karya.

---

## 4. Bobot Penilaian & Strategi Doodledo

### Tahap I — Penyisihan
| Kriteria | Bobot | Strategi Doodledo |
| --- | --- | --- |
| **Fungsionalitas Website** | **30%** | Pastikan seluruh loop P0 berjalan mulus *end-to-end* (Pairing → Scan → AR/Fallback → Baca Nyaring STT+TTS+Threshold → Treasure Hunt Vision → Sync Galeri & Privasi). Sediakan *fallback* unggah foto & mode demo agar juri di laptop tidak pernah macet. |
| **Tema & Problem Solving** | **20%** | Tekankan masalah nyata literasi awal anak usia 5–7 tahun & *screen time* pasif, lalu buktikan bagaimana loop *phygital* + halaman *Kata Perlu Latihan* menyelesaikannya. |
| **UI & UX** | **20%** | Pisahkan estetika & ergonomi secara tegas: PWA Anak serba besar, ceria, minim teks, ramah jari & suara; Web Portal Orang Tua bersih, informatif, dan tenang. |
| **Kualitas Kode & Implementasi Teknis** | **20%** | TypeScript rapi, pemisahan API route & validasi schema (mis. Zod), keamanan API key di server, hapus EXIF/GPS di klien sebelum upload, skema DB bersih + `README.md` lengkap. |
| **Kreativitas & Orisinalitas** | **10%** | Kombinasi gambar tangan fisik → karakter hidup → baca nyaring ala Duolingo → *treasure hunt* benda nyata dengan AI Vision & *privacy-by-design*. |

### Tahap II — Babak Final (Zoom: 10 Menit Presentasi & Live Demo + 5 Menit Q&A)
| Kriteria | Bobot | Fokus Persiapan |
| --- | --- | --- |
| **Fungsionalitas Website** | **30%** | Demo *live* alur nyata (termasuk sinkronisasi instan ke Portal Orang Tua) tanpa error; siapkan foto kertas & benda fisik di meja untuk demo kamera. |
| **UI & UX** | **20%** | Tunjukkan kontras pengalaman anak (usia 5–7) vs. orang tua, *highlight* Duolingo, TTS tap-per-kata, dan *Parental Gate* tahan/slide. |
| **Presentasi & Demo** | **20%** | Skenario demo ketat ≤10 menit (gunakan 1 tokoh contoh yang sudah siap + 1 demo scan/treasure hunt langsung). |
| **Q&A & Pemahaman Teknis** | **20%** | Kuasai penjelasan arsitektur AI Vision/STT, alasan *threshold* & *fallback* AR/kamera, serta mekanisme privasi anak (hapus EXIF/GPS & foto mentah). |
| **Kualitas Kode** | **10%** | Struktur repo modular, mudah diaudit juri, lengkap dengan dokumentasi dan skema DB. |
