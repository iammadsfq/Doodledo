/**
 * Acuan keterbacaan cerita anak berdasarkan Pedoman Perjenjangan Buku
 * Kemendikbudristek (BSKAP): Jenjang A (Pembaca Dini), Jenjang B1
 * (Pembaca Awal 1), dan Jenjang B2 (Pembaca Awal 2).
 */

export type ReadingLevelCode = "A" | "B1" | "B2";

export interface ReadingLevelSpec {
  code: ReadingLevelCode;
  label: string;
  ageRange: string;
  wordCountRange: string;
  sentenceCountRange: string;
  maxWordsPerSentence: number;
  morphologyRule: string;
  sentenceStructureRule: string;
  vocabularyRule: string;
  styleExamples: string[];
}

export const READING_LEVELS: Record<ReadingLevelCode, ReadingLevelSpec> = {
  A: {
    code: "A",
    label: "Jenjang A (Pembaca Dini)",
    ageRange: "≤ 5 tahun (PAUD/TK)",
    wordCountRange: "20–30 kata",
    sentenceCountRange: "4–5 kalimat",
    maxWordsPerSentence: 5,
    morphologyRule:
      "Utamakan kata dasar 2 suku kata yang mudah dieja (pola KV-KV / KVK sederhana). HINDARI imbuhan ganda (me-...-kan, ke-...-an, pe-...-an, ber-...-an) dan kata 4+ suku kata.",
    sentenceStructureRule:
      "Gunakan HANYA kalimat tunggal aktif sangat pendek (maksimal 5 kata per kalimat), tanpa anak kalimat rumit.",
    vocabularyRule:
      "Gunakan kata benda, kata kerja, dan kata sifat konkret sehari-hari (mis. main, lari, duduk, lihat, cari, terang, lembut, biru).",
    styleExamples: [
      "Pagi ini langit cerah. Lala pakai topi biru. Ia mau main di teras. Ayo cari benda berwarna biru.",
      "Hujan mulai turun pelan. Kiki duduk dekat jendela. Kaki Kiki terasa dingin. Ayo cari selimut di kamar.",
    ],
  },
  B1: {
    code: "B1",
    label: "Jenjang B1 (Pembaca Awal 1)",
    ageRange: "6 tahun (TK B – Kelas 1 SD)",
    wordCountRange: "30–45 kata",
    sentenceCountRange: "5–6 kalimat",
    maxWordsPerSentence: 7,
    morphologyRule:
      "Utamakan kata sehari-hari 2–3 suku kata. Boleh memakai imbuhan tunggal sederhana (di-, ber-, me-, ter-). HINDARI imbuhan ganda berat (me-...-kan, ke-...-an, per-...-an) dan kata sastra/formal seperti 'mengibaskan', 'menyatu', 'menyelidiki', 'bertransformasi', 'mengungkit', 'berkilauan'.",
    sentenceStructureRule:
      "Gunakan kalimat tunggal aktif dan kalimat majemuk setara ringan dengan kata hubung sederhana (dan, lalu, tapi, agar), maksimal 7 kata per kalimat.",
    vocabularyRule:
      "Gunakan kosakata akrab lingkungan rumah dan bermain yang mudah diucapkan nyaring.",
    styleExamples: [
      "Sore ini angin bertiup sejuk di teras. Bola kecil Roni jatuh ke balik kursi. Roni melompat pelan sambil melihat ke bawah. Kolong kursi itu tampak cukup gelap. Ayo bantu Roni mencari lampu agar terang.",
    ],
  },
  B2: {
    code: "B2",
    label: "Jenjang B2 (Pembaca Awal 2)",
    ageRange: "7 tahun (Kelas 1–2 SD)",
    wordCountRange: "45–60 kata",
    sentenceCountRange: "6–7 kalimat",
    maxWordsPerSentence: 9,
    morphologyRule:
      "Boleh memakai variasi kata kerja dan kata sifat konkret sehari-hari (2–3 suku kata, sesekali 4 suku kata yang sangat akrab seperti 'matahari' atau 'kacamata'). Tetap HINDARI bahasa sastra, baku, atau abstrak seperti 'mengibaskan', 'bertransformasi', 'mengungkit', 'fenomena', 'strategi'.",
    sentenceStructureRule:
      "Gunakan kalimat tunggal dan kalimat majemuk setara/bertingkat sederhana (karena, supaya, saat, lalu, tetapi), maksimal 9 kata per kalimat.",
    vocabularyRule:
      "Perkaya diksi deskriptif konkret (warna, bentuk, tekstur, suara) agar melatih pemahaman bacaan anak.",
    styleExamples: [
      "Siang ini ruang tengah terasa hangat dan ramai. Kertas gambar Pipi tertiup angin ke dekat meja. Ia ingin membuat kartu lucu untuk teman barunya. Pipi butuh wadah agar kertasnya tidak terbang lagi. Ayo cari benda berbentuk kotak supaya kertasnya aman.",
    ],
  },
};

export function getReadingLevelForAge(ageYears: number): ReadingLevelSpec {
  if (ageYears <= 5) return READING_LEVELS.A;
  if (ageYears === 6) return READING_LEVELS.B1;
  return READING_LEVELS.B2;
}

export function buildReadingLevelPrompt(spec: ReadingLevelSpec): string {
  const examples = spec.styleExamples.map((ex) => `"${ex}"`).join(" | ");
  return [
    `ACUAN PERJENJANGAN BUKU KEMENDIKBUDRISTEK — ${spec.label} (${spec.ageRange}):`,
    `- Panjang tiap bab: sekitar ${spec.wordCountRange} (${spec.sentenceCountRange}).`,
    `- Batas panjang kalimat: MAKSIMAL ${spec.maxWordsPerSentence} kata per kalimat.`,
    `- Struktur kalimat: ${spec.sentenceStructureRule}`,
    `- Kosakata & imbuhan: ${spec.morphologyRule} ${spec.vocabularyRule}`,
    `- Murni Bahasa Indonesia, tanpa kata Inggris, tanpa emoji, dan tanpa markdown/tanda bintang.`,
    `- Contoh ritme kalimat & diksi ${spec.label} (HANYA tiru tingkat kesederhanaan & ritmenya, JANGAN tiru plot/nama tokohnya): ${examples}`,
  ].join(" ");
}
