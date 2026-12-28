import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { isGeminiConfigured } from "@/lib/supabase/env";
import {
  buildReadingLevelPrompt,
  getReadingLevelForAge,
} from "@/lib/story/reading-levels";
import { sanitizeMismatchFeedback } from "@/lib/story/clue-highlight";
import { GENERAL_RIG, sanitizeCharacterRig } from "@/lib/motion/rig";
import type {
  CharacterAnalysis,
  HuntValidationResult,
  MotionArchetype,
} from "@/types/doodledo";

const MAX_SUGGESTED_NAME_LEN = 9;
const FALLBACK_SHORT_NAMES = ["Kiko", "Bobo", "Milo", "Gigo", "Lulu", "Piko"];

function sanitizeSuggestedNames(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of names) {
    const firstWord = raw
      .trim()
      .split(/\s+/)[0]
      ?.replace(/[^a-zA-Z0-9]/g, "") ?? "";
    if (!firstWord || firstWord.length > MAX_SUGGESTED_NAME_LEN) continue;
    const formatted =
      firstWord.charAt(0).toUpperCase() + firstWord.slice(1).toLowerCase();
    const key = formatted.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(formatted);
    }
    if (out.length === 3) break;
  }

  for (const fb of FALLBACK_SHORT_NAMES) {
    if (out.length === 3) break;
    if (!seen.has(fb.toLowerCase())) {
      seen.add(fb.toLowerCase());
      out.push(fb);
    }
  }
  return out;
}

const MODEL_NAME = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

const characterAnalysisSchema = z.object({
  characterType: z.string().min(1),
  motionArchetype: z.enum(["flyer", "bouncy", "walker", "roller", "floater"]),
  dominantColors: z.array(z.string()).default(["#18181b"]),
  suggestedNames: z.array(z.string()).min(1).max(4),
  visualTraits: z.array(z.string()).default([]),
  mood: z.string().default("ceria"),
  rig: z.unknown().optional(),
});

const generatedStorySchema = z.object({
  title: z.string().min(1),
  chapters: z
    .array(
      z.object({
        chapterNumber: z.coerce.number().int().positive(),
        storyText: z.string().min(1),
        clueHighlight: z.string().min(1),
        targetObjectName: z.string().min(1),
        hints: z
          .array(z.string().min(1))
          .min(1)
          .transform((arr) => arr.slice(0, 3)),
      }),
    )
    .min(1)
    .transform((arr) => arr.slice(0, 5)),
});

const huntValidationSchema = z.object({
  matched: z.preprocess((v) => {
    if (typeof v === "string") return v.trim().toLowerCase() === "true";
    return Boolean(v);
  }, z.boolean()),
  confidence: z.coerce
    .number()
    .catch(0.8)
    .transform((n) => (n > 1 ? Math.min(1, n / 100) : Math.max(0, Math.min(1, n)))),
  detectedObject: z.string().catch("benda"),
  feedback: z.string().catch("Ayo coba lihat lagi ya!"),
});

function getClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } {
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return { mimeType: "image/png", data: dataUrl };
  return { mimeType: m[1], data: m[2] };
}

function extractJson(text: string): unknown {
  const cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .replace(/,\s*([}\]])/g, "$1")
    .trim();
  const parsed = JSON.parse(cleaned);
  return Array.isArray(parsed) && parsed.length > 0 ? parsed[0] : parsed;
}

export async function analyzeCharacterImage(
  imageDataUrl: string,
): Promise<CharacterAnalysis> {
  const ai = getClient();
  if (!ai) {
    return {
      characterType: "naga",
      motionArchetype: "flyer",
      dominantColors: ["#18181b", "#71717a"],
      suggestedNames: ["Kiko", "Bobo", "Milo"],
      visualTraits: ["sayap mungil", "ekspresi ceria"],
      mood: "ceria",
      rig: GENERAL_RIG,
    };
  }

  try {
    if (!imageDataUrl.startsWith("data:")) {
      throw new Error("Non-data URL character image");
    }
    const { mimeType, data } = parseDataUrl(imageDataUrl);
    if (mimeType.includes("svg")) {
      throw new Error("SVG image cannot be sent as inlineData to Gemini");
    }
    const res = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType, data } },
            {
              text: [
                "Analisa gambar karakter buatan tangan anak usia 5-7 tahun ini.",
                "Aturan suggestedNames: berikan tepat 3 nama panggilan lucu, 1 kata, MAKSIMAL 9 huruf, mudah dibaca anak 5-7 tahun (contoh: Kiko, Momo, Gigo, Piko, Meong, Boni). DILARANG nama lebih dari 9 huruf atau gabungan 2 kata.",
                "AUTO-RIGGING 2D (opsional): Periksa apakah karakter punya bagian tubuh yang JELAS terpisah dan bisa digerakkan, menggunakan koordinat normalisasi 0.0–1.0 (0,0 = pojok kiri atas gambar, 1,1 = pojok kanan bawah):",
                "- rigType 'humanoid' (orang, robot, monster bertangan/berkaki jelas): isi head {cx,cy,r}, leftArm/rightArm/leftLeg/rightLeg {pivotX,pivotY,tipX,tipY} (pivot di bahu/pinggul, tip di ujung tangan/kaki).",
                "- rigType 'winged' (burung, naga, kupu-kupu, lebah, peri bersayap jelas): isi leftWing/rightWing {pivotX,pivotY,tipX,tipY} (pivot menempel badan, tip di ujung sayap) dan opsional head/tail.",
                "- rigType 'quadruped' (kucing, anjing, kelinci, kuda): isi head {cx,cy,r} dan/atau tail {pivotX,pivotY,tipX,tipY} (pivot di pangkal ekor, tip di ujung ekor).",
                "- rigType 'wheeled' (mobil, bus, truk, sepeda): isi leftWheel/rightWheel {cx,cy,r}.",
                "- rigType 'general' (FALLBACK): jika bentuknya bulat menyatu tanpa anggota gerak menonjol (mis. awan, bintang, bola, hantu bulat, gambar abstrak) atau kamu kurang yakin (confidence < 0.6), pilih rigType 'general' dengan confidence 0.",
                "Hanya isi bagian tubuh yang benar-benar terlihat jelas di gambar; jangan mengarang koordinat.",
                "Balas HANYA JSON valid dengan format:",
                `{"characterType":"kata benda singkat bahasa Indonesia (mis. kucing/naga/robot/kelinci/mobil/monster)","motionArchetype":"flyer|bouncy|walker|roller|floater","dominantColors":["#hex"],"suggestedNames":["Nama1","Nama2","Nama3"],"visualTraits":["ciri visual 1","ciri visual 2"],"mood":"ceria|penasaran|jahil|ramah|pemberani","rig":{"rigType":"humanoid|winged|quadruped|wheeled|general","confidence":0.0}}`,
              ].join(" "),
            },
          ],
        },
      ],
      config: { responseMimeType: "application/json" },
    });

    const parsed = characterAnalysisSchema.parse(extractJson(res.text ?? "{}"));
    return {
      ...parsed,
      suggestedNames: sanitizeSuggestedNames(parsed.suggestedNames),
      rig: sanitizeCharacterRig(parsed.rig),
    };
  } catch (err) {
    console.error("[gemini:analyzeCharacterImage] fallback triggered:", err);
    return {
      characterType: "monster",
      motionArchetype: "bouncy",
      dominantColors: ["#18181b"],
      suggestedNames: ["Kiko", "Bobo", "Lulu"],
      visualTraits: ["tubuh lucu", "senyum lebar"],
      mood: "ceria",
      rig: GENERAL_RIG,
    };
  }
}

export async function generateDynamicStory(input: {
  characterName: string;
  characterType: string;
  motionArchetype: MotionArchetype;
  dominantColors?: string[];
  visualTraits?: string[];
  mood?: string;
  localHour?: number;
  characterImageDataUrl?: string;
  ageYears?: number;
  recentStoryTitles?: string[];
  recentTargets?: string[];
}): Promise<{
  title: string;
  chapters: Array<{
    chapterNumber: number;
    storyText: string;
    clueHighlight: string;
    targetObjectName: string;
    hints: string[];
  }>;
}> {
  const name = input.characterName.trim() || "Kiko";
  const type = input.characterType.trim() || "teman";
  const age = input.ageYears ?? 6;
  const readingLevel = getReadingLevelForAge(age);
  const hour = typeof input.localHour === "number" ? input.localHour : 10;
  const timeOfDay =
    hour >= 5 && hour < 11
      ? "pagi"
      : hour >= 11 && hour < 15
        ? "siang"
        : hour >= 15 && hour < 18
          ? "sore"
          : "malam";
  const ai = getClient();

  const timeOpening =
    timeOfDay === "pagi"
      ? "Pagi ini rumah terasa cerah dan segar."
      : timeOfDay === "siang"
        ? "Siang ini ruang bermain terasa hangat dan terang."
        : timeOfDay === "sore"
          ? "Sore ini langit mulai berwarna jingga."
          : "Malam ini kamar terasa tenang dan nyaman.";

  const timeClosing =
    timeOfDay === "malam"
      ? "Malam makin larut, waktunya tidur nyenyak."
      : `Hari ${timeOfDay} ini terasa makin ceria.`;

  const fallback = {
    title: `Petualangan ${name} si ${type}`,
    chapters: [
      {
        chapterNumber: 1,
        storyText: `${timeOpening} ${name} si ${type} datang bermain ke dekatmu. Ia ingin melihat bayangan lucunya di dinding. Ayo bantu ${name} mencari lampu agar ruangan jadi terang.`,
        clueHighlight: "lampu",
        targetObjectName: "lampu",
        hints: [
          "Benda ini membuat ruangan jadi terang.",
          "Bisa lampu kamar, lampu meja, atau senter.",
        ],
      },
      {
        chapterNumber: 2,
        storyText: `Wah, bayangan ${name} tiba-tiba lari dan sembunyi! ${name} ingin memberi contoh bentuk mainan kesukaannya agar bayangan itu mau keluar. Ayo cari benda berbentuk bulat di dekatmu.`,
        clueHighlight: "benda berbentuk bulat",
        targetObjectName: "benda berbentuk bulat (bola, piring, jam, tutup botol)",
        hints: [
          "Bentuknya melingkar tanpa sudut tajam.",
          "Bisa bola, piring, jam dinding, atau tutup botol.",
        ],
      },
      {
        chapterNumber: 3,
        storyText: `Hore, bayangan ${name} mulai mengintip sedikit! Namun bayangan itu masih malu melihat senyum ${name}. ${name} ingin melihat wajahnya dulu. Tolong temukan benda yang mengkilap untuk ${name}.`,
        clueHighlight: "benda yang mengkilap",
        targetObjectName: "benda yang mengkilap (cermin, sendok, botol)",
        hints: [
          "Benda ini bisa memantulkan bayangan atau cahaya.",
          "Bisa cermin di kamar atau sendok di dapur.",
        ],
      },
      {
        chapterNumber: 4,
        storyText: `Bayangan ${name} tertawa senang melihat wajah lucu itu! Tinggal satu langkah lagi agar mereka bisa main bersama lagi. ${name} ingat ada cerita seru di halaman kertas. Ayo cari buku di dekatmu!`,
        clueHighlight: "buku",
        targetObjectName: "buku",
        hints: [
          "Di dalamnya ada banyak halaman kertas dan gambar.",
          "Biasanya ada di meja belajar, tas, atau rak.",
        ],
      },
      {
        chapterNumber: 5,
        storyText: `Berhasil! ${name} dan bayangannya kini main bersama dengan gembira. Terima kasih sudah rajin membaca hari ini. ${timeClosing} Ayo cari benda yang empuk agar ${name} bisa istirahat nyaman.`,
        clueHighlight: "benda yang empuk",
        targetObjectName: "benda yang empuk (bantal, selimut, boneka)",
        hints: [
          "Rasanya lembut saat dipeluk atau dipakai tidur.",
          "Bisa bantal, guling, selimut, atau boneka.",
        ],
      },
    ],
  };

  if (!ai) return fallback;

  try {
    const parts: Array<
      { inlineData: { mimeType: string; data: string } } | { text: string }
    > = [];

    if (input.characterImageDataUrl?.startsWith("data:")) {
      const { mimeType, data } = parseDataUrl(input.characterImageDataUrl);
      if (!mimeType.includes("svg")) {
        parts.push({ inlineData: { mimeType, data } });
      }
    }

    const traitsText = input.visualTraits?.length
      ? `Ciri visual tokoh: ${input.visualTraits.join(", ")}.`
      : "";
    const moodText = input.mood ? `Ekspresi/sifat tokoh: ${input.mood}.` : "";
    const recentTitles = (input.recentStoryTitles ?? [])
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 5);
    const recentTargets = (input.recentTargets ?? [])
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 10);

    const historyText = recentTitles.length
      ? `RIWAYAT CERITA SEBELUMNYA (WAJIB BERBEDA): Anak sudah pernah memainkan cerita berjudul: ${recentTitles.map((t) => `"${t}"`).join(", ")}. Buat premis, konflik, dan judul yang benar-benar BARU dan tidak mengulang tema cerita-cerita tersebut.`
      : "";
    const recentTargetsText = recentTargets.length
      ? `Target yang baru saja dicari di cerita terakhir: ${recentTargets.join(", ")}. Utamakan memilih benda atau kategori ciri yang BERBEDA agar permainan tetap segar dan tidak berulang.`
      : "";

    parts.push({
      text: [
        `Buat cerita petualangan bersambung 5 bab dalam Bahasa Indonesia hangat, seru, dan sangat mudah dibaca nyaring oleh anak usia ${age} tahun sesuai ${readingLevel.label}.`,
        `Tokoh utama: ${name}, seekor/sebuah ${type} (gaya gerak: ${input.motionArchetype}).`,
        traitsText,
        moodText,
        `Suasana waktu saat ini: ${timeOfDay} (jam ${hour}:00). WAJIB hadirkan latar suasana ${timeOfDay} secara alami di Bab 1 dan penutup Bab 5.`,
        `Rancang premis dan konflik petualangan yang ORIGINAL dan benar-benar lahir dari jati diri ${name} si ${type} (bentuk/warna/ekspresi, kebiasaan alaminya, gaya gerak ${input.motionArchetype}) serta suasana ${timeOfDay}. HINDARI cerita generik atau klise yang tidak nyambung dengan sifat tokoh.`,
        historyText,
        recentTargetsText,
        input.characterImageDataUrl?.startsWith("data:") &&
        !input.characterImageDataUrl.includes("svg")
          ? "Lihat gambar tokoh terlampir dan masukkan ciri khas visualnya (warna, bentuk tubuh, telinga/sayap/mata/ekspresi) secara alami ke dalam cerita!"
          : `Sesuaikan alur cerita dengan sifat unik seekor/sebuah ${type}.`,
        buildReadingLevelPrompt(readingLevel),
        "ATURAN KOHERENSI ALUR CERPEN 5 BAB (SEBAB-AKIBAT NYATA):",
        "- Bab 1 (Orientasi): Latar waktu sekarang + perkenalkan ciri visual tokoh + mulai rasa ingin tahu/kegiatan khas tokoh yang secara logis membutuhkan target #1.",
        "- Bab 2 (Komplikasi): Sambung langsung dari hasil target #1, muncul masalah seru sesuai sifat tokoh, dan masalah itu secara logis membutuhkan target #2.",
        "- Bab 3 (Eskalasi): Rintangan makin seru sesuai gaya gerak tokoh; sebut kemajuan dari bab sebelumnya dan alasan logis mengapa tokoh butuh target #3.",
        "- Bab 4 (Klimaks): Puncak cerita yang menegangkan tapi ramah anak; target #4 adalah kunci untuk menyelesaikan masalah utama.",
        "- Bab 5 (Resolusi): Masalah selesai dengan bahagia, tokoh berterima kasih pada anak, lalu suasana penutup secara alami mengarah ke target #5 (mis. saat malam ingin istirahat nyaman → butuh benda yang empuk; saat pagi mau jalan-jalan → butuh sepatu/topi). DILARANG KERAS menempelkan benda yang tidak ada hubungannya dengan cerita!",
        "ATURAN CLUE & KALIMAT PENUTUP BAB (NATURAL, BUKAN PAKSAAN 'AYO FOTO...'):",
        `- WAJIB akhiri SETIAP bab (Bab 1 sampai Bab 5) dengan 1 kalimat ajakan hangat kepada anak (diawali "Ayo ..." atau "Tolong ...") yang menyebut target benda/ciri bab itu dan menyatu dengan alasan di cerita (contoh: "Ayo bantu ${name} mencari lampu agar ruangan jadi terang.", "Ayo cari benda berbentuk bulat di dekatmu.", "Tolong temukan benda yang mengkilap untuk ${name}.", "Ayo cari benda yang empuk agar ${name} bisa istirahat nyaman."). JANGAN menulis kalimat kaku seperti "Ayo foto ... untuk menutup petualangan".`,
        "- Campurkan benda spesifik (2–3 bab, 1 kata umum tanpa embel-embel ukuran/bahan/lokasi seperti `lampu`, `buku`, `sendok`, `gelas`, `topi`, `sepatu`, `tas`) DAN target deskriptif terbuka (MINIMAL 2–3 bab, seperti `benda berbentuk bulat`, `benda yang mengkilap`, `benda yang empuk`, `benda berwarna biru`, `benda berbentuk kotak`).",
        "- Untuk target deskriptif: di `storyText` dan `clueHighlight` tulis frasa alaminya tanpa tanda kurung (mis. `benda yang mengkilap`), sedangkan di `targetObjectName` sertakan contoh dalam kurung (mis. `benda yang mengkilap (cermin, sendok, botol)`).",
        "- DILARANG benda khayalan yang tidak bisa ditemukan di rumah (seperti awan ajaib, tongkat sihir, embun bintang).",
        "- Pastikan ke-5 `targetObjectName` dari Bab 1 sampai Bab 5 semuanya BERBEDA satu sama lain.",
        "Pastikan `clueHighlight` adalah kata/frasa persis (case-insensitive) yang tertulis di dalam `storyText`, dan `hints` berisi 2 petunjuk bertingkat (petunjuk 1 tentang ciri/fungsi, petunjuk 2 tentang contoh benda atau lokasinya).",
        "Balas HANYA JSON valid dengan format:",
        `{"title":"Judul singkat dan seru tentang ${name}","chapters":[{"chapterNumber":1,"storyText":"...","clueHighlight":"kata/frasa target persis di storyText","targetObjectName":"nama benda atau kategori (contoh)","hints":["petunjuk 1","petunjuk 2"]}]}`,
      ]
        .filter(Boolean)
        .join(" "),
    });

    let parsed: z.infer<typeof generatedStorySchema> | null = null;
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await ai.models.generateContent({
          model: MODEL_NAME,
          contents: [{ role: "user", parts }],
          config: {
            responseMimeType: "application/json",
            temperature: attempt === 0 ? 0.85 : 0.7,
          },
        });
        const candidate = generatedStorySchema.parse(
          extractJson(res.text ?? "{}"),
        );
        if (candidate.chapters.length < 5) {
          throw new Error(`Expected 5 chapters, got ${candidate.chapters.length}`);
        }
        parsed = candidate;
        break;
      } catch (err) {
        lastError = err;
      }
    }
    if (!parsed) {
      throw lastError instanceof Error
        ? lastError
        : new Error("Failed to generate story JSON");
    }

    // Ensure every chapterNumber is 1..5, strip any parenthetical object spoilers
    // from storyText/clueHighlight, ensure clueHighlight exists inside storyText,
    // and ensure every chapter ends with a warm call-to-action mentioning the target.
    const normalizedChapters = parsed.chapters.slice(0, 5).map((ch, idx) => {
      let storyText = ch.storyText
        .replace(/\s*\([^)]*\)/g, "")
        .replace(/\s+([.,!?])/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
      let clue = ch.clueHighlight
        .replace(/\s*\([^)]*\)/g, "")
        .replace(/\s+/g, " ")
        .trim();
      const plainTarget = ch.targetObjectName.replace(/\s*\([^)]*\)/g, "").trim();

      if (!storyText.toLowerCase().includes(clue.toLowerCase())) {
        if (plainTarget && storyText.toLowerCase().includes(plainTarget.toLowerCase())) {
          clue = plainTarget;
        } else {
          clue = plainTarget || clue;
        }
      }

      const sentences = storyText
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const lastSentence = sentences[sentences.length - 1] ?? "";
      const hasInvitation = /\b(ayo|tolong|yuk|mari)\b/i.test(lastSentence);
      const mentionsTarget =
        clue.length > 0 && storyText.toLowerCase().includes(clue.toLowerCase());

      if (!hasInvitation || !mentionsTarget) {
        const targetLabel = clue || plainTarget;
        const cta =
          idx === 4
            ? `Ayo cari ${targetLabel} di dekatmu agar ${name} makin senang.`
            : idx % 2 === 0
              ? `Ayo bantu ${name} mencari ${targetLabel} di dekatmu.`
              : `Tolong temukan ${targetLabel} untuk ${name}.`;
        storyText = /[.!?]$/.test(storyText)
          ? `${storyText} ${cta}`
          : `${storyText}. ${cta}`;
      }

      return {
        ...ch,
        chapterNumber: idx + 1,
        storyText,
        clueHighlight: clue,
      };
    });

    return {
      title: parsed.title,
      chapters: normalizedChapters,
    };
  } catch (err) {
    console.error("[gemini:generateDynamicStory] fallback triggered:", err);
    return fallback;
  }
}

export async function validateTreasureHuntPhoto(input: {
  imageDataUrl: string;
  targetObjectName: string;
  hints: string[];
  attemptNumber: number;
}): Promise<HuntValidationResult> {
  const ai = getClient();
  if (!ai) {
    const cleanTarget = input.targetObjectName
      .replace(/\s*\([^)]*\)\s*/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return {
      matched: true,
      confidence: 0.9,
      detectedObject: cleanTarget,
      feedback: `Ketemu! Itu ${cleanTarget}.`,
    };
  }

  try {
    const { mimeType, data } = parseDataUrl(input.imageDataUrl);
    const res = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType, data } },
            {
              text: [
                `Periksa apakah foto ini menampilkan "${input.targetObjectName}".`,
                `ATURAN PENCOCOKAN FLEKSIBEL: Terima SEMUA benda yang benar-benar sesuai dengan target (tidak perlu benda khusus anak — benda dewasa, barang rumah tangga biasa, ukuran besar/kecil, bahan, warna, merek, atau bentuk apa pun tetap COCOK / matched: true). Fokus pada benda utamanya saja dan JANGAN kaku dengan kata sifat ukuran, bahan, warna tambahan, atau lokasi. Contohnya: jika targetnya "gelas", gelas apa saja (kecil/besar/plastik/kaca/mug) tetap COCOK; jika targetnya "sepatu", sepatu anak maupun dewasa tetap COCOK; jika targetnya "lampu", lampu apa saja tetap COCOK.`,
                `Jika target berupa kategori/ciri (misalnya "benda berbentuk bulat", "benda yang mengkilap", "benda yang empuk", atau "benda berwarna ..."), anggap cocok (matched: true) untuk benda apa pun di foto yang memenuhi ciri/kategori tersebut, tidak terbatas pada contoh di dalam kurung.`,
                `ATURAN FEEDBACK (AKAN DIBACAKAN SUARA): Jika matched=true, puji anak secara hangat. Jika matched=false, berikan 1 kalimat penyemangat singkat (boleh sebut benda di foto yang belum cocok) dan DILARANG KERAS membocorkan contoh jawaban benda (JANGAN sebut kata "seperti...", "misalnya...", atau daftar benda di dalam tanda kurung) karena anak akan membuka petunjuk bertingkat sendiri.`,
                "Balas HANYA JSON valid:",
                `{"matched":true|false,"confidence":0.0-1.0,"detectedObject":"nama benda yang terlihat","feedback":"1 kalimat pendek ramah anak dalam Bahasa Indonesia"}`,
              ].join(" "),
            },
          ],
        },
      ],
      config: { responseMimeType: "application/json" },
    });

    const parsed = huntValidationSchema.parse(extractJson(res.text ?? "{}"));
    const safeFeedback = parsed.matched
      ? parsed.feedback
      : sanitizeMismatchFeedback(parsed.feedback, input.targetObjectName);
    const hintIdx = Math.min(
      Math.max(0, input.attemptNumber - 1),
      Math.max(0, input.hints.length - 1),
    );
    return {
      ...parsed,
      feedback: safeFeedback,
      nextHint: parsed.matched ? undefined : input.hints[hintIdx],
    };
  } catch (err) {
    console.error("[gemini:validateTreasureHuntPhoto] error:", err);
    return {
      matched: false,
      confidence: 0,
      detectedObject: "tidak jelas",
      feedback: "Coba foto lebih jelas ya.",
      nextHint: input.hints[0],
    };
  }
}

export async function transcribeChildAudio(
  audioBase64: string,
  mimeType: string,
  context?: { characterName?: string },
): Promise<string> {
  const ai = getClient();
  if (!ai) return "";

  try {
    const promptParts = [
      "Transkripsikan secara verbatim (persis kata demi kata) ucapan Bahasa Indonesia yang terdengar di audio anak usia 5-7 tahun ini.",
      "ATURAN KETAT: Tuliskan HANYA kata-kata yang benar-benar jelas terdengar di audio. JANGAN mengarang, melengkapi, atau meneruskan kalimat yang tidak diucapkan. Jika audio hanya berisi hening, napas, ketukan, atau suara latar ruangan tanpa ucapan manusia yang jelas, set hasSpeech=false dan transcript=\"\".",
    ];

    if (context?.characterName?.trim()) {
      promptParts.push(
        `Catatan ejaan nama khusus: jika pembicara benar-benar mengucapkan bunyi yang merujuk ke nama "${context.characterName.trim()}", gunakan ejaan tersebut (JANGAN tuliskan jika tidak diucapkan).`,
      );
    }
    promptParts.push(
      'Balas HANYA JSON valid: {"hasSpeech":true|false,"transcript":"kata yang terdengar atau string kosong"}',
    );

    const res = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            { text: promptParts.join(" ") },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
        temperature: 0,
      },
    });
    const parsed = z
      .object({
        hasSpeech: z.boolean().optional(),
        transcript: z.string().optional(),
      })
      .parse(extractJson(res.text ?? "{}"));

    if (parsed.hasSpeech === false) return "";
    return (parsed.transcript ?? "").trim();
  } catch {
    return "";
  }
}
