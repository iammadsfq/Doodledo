# Doodledo

Interactive drawing, read-aloud, and treasure hunt web app (Mobile PWA for kids 5–7 + Parent Web Portal).

## Stack
- **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion**
- **Offline On-Device Speech:** Piper TTS (`id_ID-news_tts-medium`, ONNX WASM) + Whisper (`onnx-community/whisper-base` q8 via Transformers.js Web Worker) with Web Speech API hybrid mode
- **Supabase** (PostgreSQL + RLS, Auth, Private Storage, Realtime)
- **Google Gemini API** (`gemini-2.5-flash`) — Vision, Dynamic Story, Audio STT fallback

## Quick Start (Local)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

Without `.env.local`, the app runs in local fallback mode with seeded demo data:
- **Child App (`/play`)** Demo Pairing Code: `123456`
- **Parent Portal (`/parent/login`)**: click **Demo Mode**

## Connect Supabase & Gemini

1. Copy `.env.example` to `.env.local` and fill:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - `CHILD_SESSION_SECRET`
2. Run SQL migration in `supabase/migrations/20261223000000_init_doodledo.sql`.

## Docs
- `docs/PROJECT_CONTEXT.md`
- `docs/ARCHITECTURE.md`
- `docs/COMPETITION_GUIDE.md`
