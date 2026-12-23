import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { isGeminiConfigured } from "@/lib/supabase/env";
import type {
  CharacterAnalysis,
  HuntValidationResult,
  MotionArchetype,
} from "@/types/doodledo";

const MODEL_NAME = "gemini-2.5-flash";

const characterAnalysisSchema = z.object({
  characterType: z.string().min(1),
  motionArchetype: z.enum(["flyer", "bouncy", "walker", "roller", "floater"]),
  dominantColors: z.array(z.string()).default(["#18181b"]),
  suggestedNames: z.array(z.string()).min(1).max(4),
});

const generatedStorySchema = z.object({
  title: z.string().min(1),
  chapters: z
    .array(
      z.object({
        chapterNumber: z.number().int().positive(),
        storyText: z.string().min(1),
        clueHighlight: z.string().min(1),
        targetObjectName: z.string().min(1),
        hints: z.array(z.string()).min(1).max(3),
      }),
    )
    .min(1)
    .max(5),
});

const huntValidationSchema = z.object({
  matched: z.boolean(),
  confidence: z.number().min(0).max(1),
  detectedObject: z.string(),
  feedback: z.string(),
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
    .trim();
  return JSON.parse(cleaned);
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
    };
  }

  try {
    const { mimeType, data } = parseDataUrl(imageDataUrl);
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
                `{"characterType":"kata benda singkat bahasa Indonesia (mis. kucing/naga/robot/kelinci/mobil/monster)","motionArchetype":"flyer|bouncy|walker|roller|floater","dominantColors":["#hex"],"suggestedNames":["Nama1","Nama2","Nama3"]}`,
              ].join(" "),
            },
          ],
        },
      ],
      config: { responseMimeType: "application/json" },
    });

    const parsed = characterAnalysisSchema.parse(extractJson(res.text ?? "{}"));
    return parsed;
  } catch {
    return {
      characterType: "monster",
      motionArchetype: "bouncy",
      dominantColors: ["#18181b"],
      suggestedNames: ["Kiko", "Bobo", "Lulu"],
    };
  }
}

export async function generateDynamicStory(input: {
  characterName: string;
  characterType: string;
  motionArchetype: MotionArchetype;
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
  const ai = getClient();

  const fallback = {
    title: `Petualangan ${name}`,
    chapters: [
      {
        chapterNumber: 1,
        storyText: `${name} si ${type} mau makan sup. Ayo cari sendok di rumah.`,
        clueHighlight: "sendok",
        targetObjectName: "sendok",
        hints: ["Biasanya ada di meja makan atau dapur.", "Dipakai untuk makan nasi atau sup."],
      },
      {
        chapterNumber: 2,
        storyText: `${name} haus habis bermain. Tolong carikan gelas untuk minum.`,
        clueHighlight: "gelas",
        targetObjectName: "gelas",
        hints: ["Benda untuk tempat air minum.", "Biasanya ada di dapur."],
      },
      {
        chapterNumber: 3,
        storyText: `${name} suka membaca cerita. Ayo cari buku di dekatmu.`,
        clueHighlight: "buku",
        targetObjectName: "buku",
        hints: ["Ada banyak halaman kertas di dalamnya.", "Biasanya ada di meja belajar atau rak."],
      },
    ],
  };

  if (!ai) return fallback;

  try {
    const res = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        {
          role: "user",
          parts: [
            {
              text: [
                `Buat cerita bersambung 3 bab dalam Bahasa Indonesia sederhana untuk anak usia ${input.ageYears ?? 6} tahun.`,
                `Tokoh utama: ${name} (jenis: ${type}).`,
                "Aturan ketat: tiap bab maksimal 2 kalimat pendek (8-14 kata total), mudah dibaca nyaring anak 5-7 tahun.",
                "Setiap bab harus menyebut 1 benda nyata yang mudah ditemukan di rumah (contoh: sendok, gelas, buku, bantal, sepatu, botol, sisir).",
                "Balas HANYA JSON valid:",
                `{"title":"Judul pendek","chapters":[{"chapterNumber":1,"storyText":"...","clueHighlight":"kata benda persis di storyText","targetObjectName":"nama benda","hints":["petunjuk 1","petunjuk 2"]}]}`,
              ].join(" "),
            },
          ],
        },
      ],
      config: { responseMimeType: "application/json" },
    });

    return generatedStorySchema.parse(extractJson(res.text ?? "{}"));
  } catch {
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
                `Periksa apakah foto ini menampilkan benda "${input.targetObjectName}" (atau benda yang sejenis/relevan untuk anak usia 5-7 tahun).`,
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
  } catch {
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
): Promise<string> {
  const ai = getClient();
  if (!ai) return "";

  try {
    const res = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            {
              text: "Transkripsikan ucapan anak berbahasa Indonesia ini apa adanya tanpa komentar tambahan. Jika tidak terdengar ucapan, balas string kosong.",
            },
          ],
        },
      ],
    });
    return (res.text ?? "").trim();
  } catch {
    return "";
  }
}
