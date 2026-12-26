import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { isGeminiConfigured } from "@/lib/supabase/env";
import type {
  CharacterAnalysis,
  HuntValidationResult,
  MotionArchetype,
} from "@/types/doodledo";

const MODEL_NAME = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

const characterAnalysisSchema = z.object({
  characterType: z.string().min(1),
  motionArchetype: z.enum(["flyer", "bouncy", "walker", "roller", "floater"]),
  dominantColors: z.array(z.string()).default(["#18181b"]),
  suggestedNames: z.array(z.string()).min(1).max(4),
  visualTraits: z.array(z.string()).default([]),
  mood: z.string().default("ceria"),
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
                "Balas HANYA JSON valid dengan format:",
                `{"characterType":"kata benda singkat bahasa Indonesia (mis. kucing/naga/robot/kelinci/mobil/monster)","motionArchetype":"flyer|bouncy|walker|roller|floater","dominantColors":["#hex"],"suggestedNames":["Nama1","Nama2","Nama3"],"visualTraits":["ciri visual 1","ciri visual 2"],"mood":"ceria|penasaran|jahil|ramah|pemberani"}`,
              ].join(" "),
            },
          ],
        },
      ],
      config: { responseMimeType: "application/json" },
    });

    const parsed = characterAnalysisSchema.parse(extractJson(res.text ?? "{}"));
    return parsed;
  } catch (err) {
    console.error("[gemini:analyzeCharacterImage] fallback triggered:", err);
    return {
      characterType: "monster",
      motionArchetype: "bouncy",
      dominantColors: ["#18181b"],
      suggestedNames: ["Kiko", "Bobo", "Lulu"],
      visualTraits: ["tubuh lucu", "senyum lebar"],
      mood: "ceria",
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
  const wordTarget =
    age <= 5 ? "20-30 kata" : age === 6 ? "30-45 kata" : "45-60 kata";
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

  const fallback = {
    title: `Misi Rahasia ${name} si ${type}`,
    chapters: [
      {
        chapterNumber: 1,
        storyText: `${name} si ${type} yang ceria baru datang berkunjung ke rumahmu. Ia membawa peta rahasia yang terlipat di balik buku. Ayo bantu ${name} mencari buku dulu.`,
        clueHighlight: "buku",
        targetObjectName: "buku",
        hints: [
          "Ada banyak halaman kertas di dalamnya.",
          "Biasanya ada di meja belajar atau rak.",
        ],
      },
      {
        chapterNumber: 2,
        storyText: `Di peta dari buku tadi, tertulis kunci pertama bersembunyi di tempat terang. Tiba-tiba ruangan terasa redup! Ayo carikan lampu agar ${name} bisa melihat petunjuknya.`,
        clueHighlight: "lampu",
        targetObjectName: "lampu",
        hints: [
          "Benda ini menyala terang saat dinyalakan.",
          "Coba lihat di langit-langit atau meja belajar.",
        ],
      },
      {
        chapterNumber: 3,
        storyText: `Cahaya lampu membuka jalan menuju ruang makan, tetapi ${name} mulai haus setelah berkeliling. Ayo bantu ${name} mencari gelas supaya tenaganya penuh lagi.`,
        clueHighlight: "gelas",
        targetObjectName: "gelas",
        hints: ["Benda untuk tempat air minum.", "Biasanya ada di meja makan atau dapur."],
      },
      {
        chapterNumber: 4,
        storyText: `Sekarang ${name} siap membuka peti harta karun kecil! Peti itu macet dan perlu alat untuk mengungkitnya pelan. Ayo carikan sendok untuk membantu ${name}.`,
        clueHighlight: "sendok",
        targetObjectName: "sendok",
        hints: [
          "Biasanya dipakai untuk makan nasi atau sup.",
          "Coba cari di dapur atau meja makan.",
        ],
      },
      {
        chapterNumber: 5,
        storyText: `Hore, peti berhasil terbuka dan berisi bintang persahabatan untukmu! ${name} si ${type} senang sekali berpetualang bersamamu. Ayo foto bantal empuk tempat ${name} beristirahat.`,
        clueHighlight: "bantal",
        targetObjectName: "bantal",
        hints: [
          "Benda empuk untuk menyandarkan kepala.",
          "Biasanya ada di tempat tidur atau sofa.",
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

    const storyAngles = [
      "misteri kecil di sekitar rumah (seperti bayangan hilang, jejak lucu, atau suara aneh)",
      "persiapan pesta kejutan atau pertunjukan mini yang seru",
      "misi menyelamatkan mainan atau teman kecil yang tersesat",
      "petualangan mencari warna, cahaya, atau benda ajaib di rumah",
      "latihan bakat unik tokoh (terbang, melompat, berlayar, atau menyanyi)",
    ];
    const chosenAngle =
      storyAngles[Math.floor(Math.random() * storyAngles.length)];

    const traitsText = input.visualTraits?.length
      ? `Ciri visual tokoh: ${input.visualTraits.join(", ")}.`
      : "";
    const moodText = input.mood ? `Ekspresi/sifat tokoh: ${input.mood}.` : "";

    parts.push({
      text: [
        `Buat cerita petualangan bersambung 5 bab dalam Bahasa Indonesia hangat, imajinatif, dan unik untuk anak usia ${age} tahun.`,
        `Tokoh utama: ${name}, seekor/sebuah ${type} (gaya gerak: ${input.motionArchetype}).`,
        traitsText,
        moodText,
        `Suasana waktu saat ini: ${timeOfDay}.`,
        `Tema petualangan kali ini: ${chosenAngle}. Buat alur yang benar-benar khas untuk karakter ${name} si ${type}, BUKAN cerita generik makan sup/minum air.`,
        input.characterImageDataUrl?.startsWith("data:") &&
        !input.characterImageDataUrl.includes("svg")
          ? "Lihat gambar tokoh terlampir dan masukkan ciri khas visualnya (warna, bentuk tubuh, telinga/sayap/mata/ekspresi, atau sifat uniknya) secara alami ke dalam cerita!"
          : `Sesuaikan alur cerita dengan sifat unik seekor/sebuah ${type}.`,
        "ATURAN ALUR CERPEN 5 BAB (WAJIB BERSAMBUNG SEBAB-AKIBAT):",
        "- Bab 1 (Orientasi): Perkenalkan karakter beserta ciri visualnya, suasana saat ini, dan benda #1 yang memicu awal petualangan.",
        "- Bab 2 (Komplikasi): Sambung dari benda #1 tadi, muncul masalah/misteri utama yang sesuai sifat tokoh, dan tokoh butuh benda #2.",
        "- Bab 3 (Eskalasi): Tantangan makin seru sesuai gaya gerak tokoh; sebut keterkaitan bab sebelumnya dan minta anak cari benda #3.",
        "- Bab 4 (Klimaks): Puncak petualangan untuk memecahkan masalah utama dengan bantuan benda #4.",
        "- Bab 5 (Resolusi): Masalah terpecahkan dengan hangat, tokoh memuji/berterima kasih pada anak, lalu ditutup dengan benda #5.",
        "ATURAN KALIMAT AJAKAN (WAJIB DI AKHIR SETIAP BAB — TIDAK BOLEH HANYA NARASI):",
        `- Kalimat TERAKHIR pada Bab 1, Bab 2, Bab 3, Bab 4, dan Bab 5 WAJIB berupa kalimat ajakan langsung kepada anak untuk mencari/memfoto benda target bab itu, disesuaikan dengan alur dan karakter ${name}.`,
        `- Awali kalimat terakhir tiap bab dengan kata ajakan hangat seperti "Ayo bantu ${name} mencari ...", "Ayo cari ... di dekatmu.", "Tolong temukan ... untuk ${name}.", "Ayo cepat cari ... di sekitarmu!", atau "Ayo foto ... untuk menutup petualangan."`,
        `Panjang tiap bab: sekitar ${wordTarget}, kalimat pendek murni Bahasa Indonesia (tanpa kata bahasa Inggris, tanpa emoji, dan tanpa markdown/tanda bintang).`,
        "ATURAN BENDA TARGET (WAJIB BENDA NYATA DI RUMAH, JANGAN KHAYALAN):",
        "- Campurkan antara benda spesifik DAN benda deskriptif/kategori (MINIMAL 2 bab dari 5 bab wajib memakai target deskriptif terbuka agar anak bebas memilih benda di sekitarnya).",
        "- Untuk benda spesifik, WAJIB pakai nama benda UMUM saja (1 kata) TANPA embel-embel ukuran, bahan, atau lokasi! Contoh BENAR: `lampu`, `buku`, `cermin`, `sendok`, `gelas`, `bantal`, `topi`, `sepatu`, `tas`, `jam`, `senter`, `piring`. DILARANG menulis `gelas kecil`, `senter kecil`, `tas kecil`, `sendok logam`, `lampu meja`, `piring plastik`, dll.",
        "- Contoh target deskriptif terbuka: `benda berbentuk bulat (bola, piring, jam, tutup botol)`, `benda yang mengkilap (cermin, sendok, botol)`, `benda yang empuk (bantal, boneka, selimut)`, `benda berwarna biru (baju, botol, buku, mainan)`, `benda berbentuk kotak (buku, kotak tisu, kardus)`.",
        "- Untuk target deskriptif: di dalam `storyText` dan `clueHighlight` cukup tulis frasa alaminya tanpa tanda kurung (mis. `benda berbentuk bulat`), sedangkan di `targetObjectName` boleh sertakan contoh dalam kurung (mis. `benda berbentuk bulat (bola, piring, jam, tutup botol)`).",
        "- DILARANG KERAS memakai benda khayalan atau mustahil difoto anak di rumah (seperti awan ajaib, mikrofon awan, embun bintang, tongkat sihir, atau kue bulan).",
        "- Pastikan ke-5 `targetObjectName` dari Bab 1 sampai Bab 5 semuanya BERBEDA satu sama lain.",
        "Pastikan `clueHighlight` adalah kata/frasa persis (case-insensitive) yang benar-benar tertulis di dalam `storyText`, dan `hints` berisi 2 petunjuk bertingkat (petunjuk 1 umum tentang ciri/fungsi, petunjuk 2 lebih jelas tentang contoh benda atau lokasinya).",
        "Balas HANYA JSON valid dengan format:",
        `{"title":"Judul kreatif tentang ${name}","chapters":[{"chapterNumber":1,"storyText":"...","clueHighlight":"kata/frasa benda persis di storyText","targetObjectName":"nama benda atau deskripsi target","hints":["petunjuk 1","petunjuk 2"]}]}`,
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

    // Ensure every chapterNumber is 1..5, clueHighlight exists inside storyText,
    // and every chapter ends with a direct call-to-action ("kata ajakan").
    const normalizedChapters = parsed.chapters.slice(0, 5).map((ch, idx) => {
      let storyText = ch.storyText.trim();
      let clue = ch.clueHighlight.trim();

      if (!storyText.toLowerCase().includes(clue.toLowerCase())) {
        const plainTarget = ch.targetObjectName.replace(/\s*\([^)]*\)/g, "").trim();
        if (storyText.toLowerCase().includes(plainTarget.toLowerCase())) {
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
      const hasCallToAction =
        /\b(ayo|tolong|yuk|mari|bantu|temukan|cari|foto|ambilkan)\b/i.test(
          lastSentence,
        );

      if (!hasCallToAction) {
        const targetLabel =
          clue || ch.targetObjectName.replace(/\s*\([^)]*\)/g, "").trim();
        const cta =
          idx === 4
            ? `Ayo foto ${targetLabel} untuk menutup petualangan bersama ${name}.`
            : idx % 2 === 0
              ? `Ayo bantu ${name} mencari ${targetLabel} di dekatmu.`
              : `Tolong temukan ${targetLabel} untuk ${name}.`;
        storyText = storyText.endsWith(".") || storyText.endsWith("!") || storyText.endsWith("?")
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
    return {
      matched: true,
      confidence: 0.9,
      detectedObject: input.targetObjectName,
      feedback: `Ketemu! Itu ${input.targetObjectName}.`,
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
                `Periksa apakah foto ini menampilkan "${input.targetObjectName}" untuk anak usia 5-7 tahun.`,
                `ATURAN PENCOCOKAN RAMAH ANAK: Fokus pada benda utamanya saja dan JANGAN kaku dengan kata sifat ukuran, bahan, warna tambahan, atau lokasi. Contohnya: jika targetnya "gelas kecil", foto gelas ukuran apa saja (besar/sedang/kecil) tetap COCOK (matched: true); jika targetnya "sendok logam", sendok plastik/biasa tetap COCOK; jika targetnya "lampu meja", lampu apa saja tetap COCOK.`,
                `Jika target berupa kategori/ciri (misalnya "benda berbentuk bulat", "benda yang mengkilap", "benda yang empuk", atau "benda berwarna ..."), anggap cocok (matched: true) untuk benda nyata apa pun di foto yang memenuhi ciri/kategori tersebut, tidak terbatas pada contoh di dalam kurung.`,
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
    const hintIdx = Math.min(
      Math.max(0, input.attemptNumber - 1),
      Math.max(0, input.hints.length - 1),
    );
    return {
      ...parsed,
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
  context?: { expectedText?: string; characterName?: string },
): Promise<string> {
  const ai = getClient();
  if (!ai) return "";

  try {
    const promptParts = [
      "Dengarkan audio bacaan nyaring anak usia 5-7 tahun berbahasa Indonesia ini.",
      "Tugasmu: tentukan apakah anak benar-benar mengucapkan kata-kata, lalu transkripsikan HANYA kata yang benar-benar terdengar di audio.",
      "ATURAN KETAT: Jika audio hanya berisi hening, napas, ketukan, atau suara latar ruangan tanpa ucapan manusia yang jelas, set hasSpeech=false dan transcript=\"\". DILARANG KERAS menyalin atau mengarang kata dari teks referensi jika tidak benar-benar diucapkan di audio.",
    ];

    if (context?.characterName?.trim()) {
      promptParts.push(
        `Catatan nama tokoh dalam cerita: "${context.characterName.trim()}". Jika anak mengucapkan bunyi yang jelas merujuk ke nama tokoh ini, tuliskan ejaan nama tokoh tersebut.`,
      );
    }
    if (context?.expectedText?.trim()) {
      promptParts.push(
        `Teks referensi (HANYA untuk membantu ejaan kata yang memang terdengar diucapkan, JANGAN disalin kalau tidak diucapkan): "${context.expectedText.trim()}".`,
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
