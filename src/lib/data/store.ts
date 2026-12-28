import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isSupabaseAdminConfigured, isTestMode } from "@/lib/supabase/env";
import { DEMO_PARENT_ID } from "@/lib/auth/parent-session";
import type {
  CharacterRig,
  ChildProfile,
  LiteracySummary,
  MotionArchetype,
  ParentSettings,
  PracticeWord,
  Story,
  StoryChapter,
  WordEvalResult,
} from "@/types/doodledo";

interface LocalDbState {
  seq: number;
  parentSettings: Record<string, ParentSettings>;
  children: ChildProfile[];
  stories: Story[];
  chapters: StoryChapter[];
  practiceWords: PracticeWord[];
}

const LOCAL_DB_PATH =
  process.env.DOODLEDO_LOCAL_DB_PATH ||
  path.join(
    process.cwd(),
    ".next",
    isTestMode() ? "doodledo-test-store.json" : "doodledo-dev-store.json",
  );

declare global {
  var __doodledoLocalDb: LocalDbState | undefined;
}

function generateSixDigitCode(existingCodes: Set<string>): string {
  for (let i = 0; i < 30; i++) {
    const code = String(crypto.randomInt(100000, 999999));
    if (!existingCodes.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

function createInitialLocalState(): LocalDbState {
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 30).toISOString();
  const yesterday = new Date(now.getTime() - 1000 * 60 * 60 * 20).toISOString();
  const nowIso = now.toISOString();

  return {
    seq: 100,
    parentSettings: {
      [DEMO_PARENT_ID]: {
        parentId: DEMO_PARENT_ID,
        stripGpsMetadata: true,
        deleteRawPhotos: true,
        updatedAt: nowIso,
      },
    },
    children: [
      {
        id: 1,
        parentId: DEMO_PARENT_ID,
        nickname: "Rafa",
        ageYears: 6,
        pairingCode: "123456",
        pairingCodeExpiresAt: expires,
        sessionRevokedBefore: new Date(0).toISOString(),
        createdAt: yesterday,
      },
    ],
    stories: [
      {
        id: 10,
        parentId: DEMO_PARENT_ID,
        childId: 1,
        title: "Drako Mencari Sendok Ajaib",
        characterName: "Drako",
        characterType: "naga",
        motionArchetype: "flyer",
        dominantColors: ["#18181b", "#71717a"],
        characterImageUrl: "/demo/dragon-doodle.svg",
        status: "completed",
        totalChapters: 3,
        completedChapters: 3,
        readingAccuracyAvg: 88,
        huntAccuracyAvg: 100,
        createdAt: yesterday,
        completedAt: yesterday,
      },
    ],
    chapters: [
      {
        id: 11,
        parentId: DEMO_PARENT_ID,
        storyId: 10,
        chapterNumber: 1,
        storyText: "Drako lapar pagi ini. Ia butuh sendok untuk makan sup hangat.",
        clueHighlight: "sendok",
        targetObjectName: "sendok",
        hints: [
          "Biasanya ada di dapur atau meja makan.",
          "Dipakai untuk mengambil nasi atau sup.",
        ],
        status: "completed",
        readAccuracy: 90,
        readWordResults: [
          { word: "Drako", normalized: "drako", status: "correct" },
          { word: "lapar", normalized: "lapar", status: "correct" },
          { word: "pagi", normalized: "pagi", status: "correct" },
          { word: "ini.", normalized: "ini", status: "correct" },
          { word: "Ia", normalized: "ia", status: "correct" },
          { word: "butuh", normalized: "butuh", status: "correct" },
          { word: "sendok", normalized: "sendok", status: "correct" },
          { word: "untuk", normalized: "untuk", status: "correct" },
          { word: "makan", normalized: "makan", status: "correct" },
          { word: "sup", normalized: "sup", status: "correct" },
          { word: "hangat.", normalized: "hangat", status: "missed" },
        ],
        readAttempts: 1,
        huntAttempts: 1,
        huntPassed: true,
        findingImageUrl: "/demo/spoon-finding.svg",
        completedAt: yesterday,
      },
      {
        id: 12,
        parentId: DEMO_PARENT_ID,
        storyId: 10,
        chapterNumber: 2,
        storyText: "Drako haus sekali. Ayo cari gelas bersih di dekat meja.",
        clueHighlight: "gelas",
        targetObjectName: "gelas",
        hints: [
          "Benda ini dipakai untuk minum air.",
          "Bentuknya bulat dan bisa dipegang.",
        ],
        status: "completed",
        readAccuracy: 82,
        readWordResults: [],
        readAttempts: 1,
        huntAttempts: 1,
        huntPassed: true,
        findingImageUrl: null,
        completedAt: yesterday,
      },
      {
        id: 13,
        parentId: DEMO_PARENT_ID,
        storyId: 10,
        chapterNumber: 3,
        storyText: "Drako mulai mengantuk. Ia ingin tidur di atas bantal empuk.",
        clueHighlight: "bantal",
        targetObjectName: "bantal",
        hints: [
          "Biasanya ada di tempat tidur.",
          "Rasanya lembut untuk kepala.",
        ],
        status: "completed",
        readAccuracy: 91,
        readWordResults: [],
        readAttempts: 1,
        huntAttempts: 1,
        huntPassed: true,
        findingImageUrl: null,
        completedAt: yesterday,
      },
    ],
    practiceWords: [
      {
        id: 21,
        parentId: DEMO_PARENT_ID,
        childId: 1,
        storyId: 10,
        chapterId: 11,
        word: "hangat",
        normalizedWord: "hangat",
        missCount: 2,
        mastered: false,
        masteredAt: null,
        lastPracticedAt: yesterday,
      },
      {
        id: 22,
        parentId: DEMO_PARENT_ID,
        childId: 1,
        storyId: 10,
        chapterId: 13,
        word: "mengantuk",
        normalizedWord: "mengantuk",
        missCount: 1,
        mastered: false,
        masteredAt: null,
        lastPracticedAt: yesterday,
      },
      {
        id: 23,
        parentId: DEMO_PARENT_ID,
        childId: 1,
        storyId: 10,
        chapterId: 13,
        word: "bantal",
        normalizedWord: "bantal",
        missCount: 1,
        mastered: true,
        masteredAt: yesterday,
        lastPracticedAt: yesterday,
      },
    ],
  };
}

function loadLocalDb(): LocalDbState {
  if (globalThis.__doodledoLocalDb) return globalThis.__doodledoLocalDb;
  try {
    if (fs.existsSync(/* turbopackIgnore: true */ LOCAL_DB_PATH)) {
      const raw = fs.readFileSync(/* turbopackIgnore: true */ LOCAL_DB_PATH, "utf8");
      const parsed = JSON.parse(raw) as LocalDbState;
      globalThis.__doodledoLocalDb = parsed;
      return parsed;
    }
  } catch {
    // ignore read error and recreate
  }
  const initial = createInitialLocalState();
  globalThis.__doodledoLocalDb = initial;
  persistLocalDb(initial);
  return initial;
}

function persistLocalDb(state: LocalDbState) {
  globalThis.__doodledoLocalDb = state;
  try {
    fs.mkdirSync(path.dirname(LOCAL_DB_PATH), { recursive: true });
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(state, null, 2), "utf8");
  } catch {
    // safe on read-only serverless fs
  }
}

function computeSummary(
  stories: Story[],
  chapters: StoryChapter[],
  practiceWords: PracticeWord[],
): LiteracySummary {
  const completedStories = stories.filter((s) => s.status === "completed").length;
  const completedChapters = chapters.filter((c) => c.status === "completed").length;

  const readScores = chapters
    .map((c) => c.readAccuracy)
    .filter((v): v is number => typeof v === "number");
  const readingAccuracyAvg = readScores.length
    ? Math.round(readScores.reduce((a, b) => a + b, 0) / readScores.length)
    : 0;

  const hunted = chapters.filter((c) => c.huntAttempts > 0);
  const huntPassed = hunted.filter((c) => c.huntPassed).length;
  const totalHuntAttempts = hunted.reduce((sum, c) => sum + c.huntAttempts, 0);
  const huntAccuracyAvg = totalHuntAttempts
    ? Math.round((huntPassed / totalHuntAttempts) * 100)
    : 0;

  return {
    totalStories: stories.length,
    completedStories,
    completedChapters,
    readingAccuracyAvg,
    huntAccuracyAvg,
    wordsNeedPractice: practiceWords.filter((w) => !w.mastered).length,
    wordsMastered: practiceWords.filter((w) => w.mastered).length,
  };
}

const ALLOWED_UPLOAD_MIMES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024;

function dataUrlToBuffer(dataUrl: string): { buffer: Buffer; mime: string; ext: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Format gambar tidak valid.");
  }
  const mime = match[1].trim().toLowerCase();
  const ext = ALLOWED_UPLOAD_MIMES[mime];
  if (!ext) {
    throw new Error("Tipe file gambar tidak didukung.");
  }
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.byteLength === 0 || buffer.byteLength > MAX_UPLOAD_IMAGE_BYTES) {
    throw new Error("Ukuran gambar melebihi batas maksimum 5 MB.");
  }
  return { buffer, mime, ext };
}

async function uploadMediaIfSupabase(
  parentId: string,
  childId: number,
  folder: "characters" | "findings" | "failed-findings",
  fileKey: string,
  dataUrl: string,
): Promise<string> {
  if (!dataUrl.startsWith("data:")) {
    if (dataUrl.startsWith("/demo/") || dataUrl.startsWith("/assets/")) {
      return dataUrl;
    }
    throw new Error("Sumber gambar tidak diizinkan.");
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return dataUrl;

  const { buffer, mime, ext } = dataUrlToBuffer(dataUrl);
  const objectPath = `${parentId}/${childId}/${folder}/${fileKey}.${ext}`;
  const { error } = await admin.storage
    .from("doodledo-media")
    .upload(objectPath, buffer, { contentType: mime, upsert: true });

  if (error) {
    throw new Error(`Storage upload failed: ${error.message}`);
  }
  return objectPath;
}

async function resolveMediaUrl(storagePath: string | null): Promise<string | null> {
  if (!storagePath) return null;
  if (
    storagePath.startsWith("data:") ||
    storagePath.startsWith("/") ||
    storagePath.startsWith("http")
  ) {
    return storagePath;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return storagePath;
  const { data } = await admin.storage
    .from("doodledo-media")
    .createSignedUrl(storagePath, 60 * 60);
  return data?.signedUrl ?? null;
}

async function listFailedFindingUrls(
  parentId: string,
  childId: number,
  chapterId: number,
): Promise<string[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const prefix = `${parentId}/${childId}/failed-findings`;
  const { data: files } = await admin.storage.from("doodledo-media").list(prefix, {
    limit: 20,
    search: `ch-${chapterId}-`,
  });
  if (!files || files.length === 0) return [];
  const matching = files
    .filter((f) => f.name.startsWith(`ch-${chapterId}-`))
    .sort((a, b) => b.name.localeCompare(a.name))
    .slice(0, 5);
  const urls = await Promise.all(
    matching.map((f) => resolveMediaUrl(`${prefix}/${f.name}`)),
  );
  return urls.filter((u): u is string => Boolean(u));
}

// ============================================================
// PUBLIC REPOSITORY API
// ============================================================

export async function getOrInitParentWorkspace(parentId: string): Promise<{
  settings: ParentSettings;
  children: ChildProfile[];
  stories: Story[];
  practiceWords: PracticeWord[];
  summary: LiteracySummary;
}> {
  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;

    const { data: settingsRow } = await admin
      .from("parent_settings")
      .select("*")
      .eq("parent_id", parentId)
      .maybeSingle();

    let settings: ParentSettings;
    if (!settingsRow) {
      const { data: inserted } = await admin
        .from("parent_settings")
        .insert({ parent_id: parentId })
        .select("*")
        .single();
      settings = {
        parentId,
        stripGpsMetadata: inserted?.strip_gps_metadata ?? true,
        deleteRawPhotos: inserted?.delete_raw_photos ?? true,
        updatedAt: inserted?.updated_at ?? new Date().toISOString(),
      };
    } else {
      settings = {
        parentId: settingsRow.parent_id,
        stripGpsMetadata: settingsRow.strip_gps_metadata,
        deleteRawPhotos: settingsRow.delete_raw_photos,
        updatedAt: settingsRow.updated_at,
      };
    }

    const { data: childRows } = await admin
      .from("children")
      .select("*")
      .eq("parent_id", parentId)
      .order("created_at", { ascending: true });

    let children: ChildProfile[] = (childRows ?? []).map((r) => ({
      id: r.id,
      parentId: r.parent_id,
      nickname: r.nickname,
      ageYears: r.age_years,
      pairingCode: r.pairing_code,
      pairingCodeExpiresAt: r.pairing_code_expires_at,
      sessionRevokedBefore: r.session_revoked_before,
      createdAt: r.created_at,
    }));

    if (children.length === 0) {
      const created = await upsertChildProfile(parentId, {
        nickname: "Anak",
        ageYears: 6,
      });
      children = [created];
    }

    const [{ data: storyRows }, { data: chapterRows }, { data: wordRows }] =
      await Promise.all([
        admin
          .from("stories")
          .select("*")
          .eq("parent_id", parentId)
          .order("created_at", { ascending: false }),
        admin
          .from("story_chapters")
          .select("*")
          .eq("parent_id", parentId)
          .order("chapter_number", { ascending: true }),
        admin
          .from("practice_words")
          .select("*")
          .eq("parent_id", parentId)
          .order("mastered", { ascending: true })
          .order("miss_count", { ascending: false }),
      ]);

    const storyChildMap = new Map<number, number>(
      (storyRows ?? []).map((st) => [st.id, st.child_id]),
    );

    const chapters: StoryChapter[] = await Promise.all(
      (chapterRows ?? []).map(async (c) => {
        const failedCount = Math.max(
          0,
          (c.hunt_attempts ?? 0) - (c.hunt_passed ? 1 : 0),
        );
        const childIdForStory = storyChildMap.get(c.story_id);
        return {
          id: c.id,
          parentId: c.parent_id,
          storyId: c.story_id,
          chapterNumber: c.chapter_number,
          storyText: c.story_text,
          clueHighlight: c.clue_highlight,
          targetObjectName: c.target_object_name,
          hints: (c.hints as string[]) ?? [],
          status: c.status,
          readAccuracy: c.read_accuracy !== null ? Number(c.read_accuracy) : null,
          readWordResults: (c.read_word_results as WordEvalResult[]) ?? [],
          readAttempts: c.read_attempts,
          huntAttempts: c.hunt_attempts,
          huntPassed: c.hunt_passed,
          findingImageUrl: await resolveMediaUrl(c.finding_image_path),
          failedFindingImageUrls:
            failedCount > 0 && childIdForStory !== undefined
              ? await listFailedFindingUrls(c.parent_id, childIdForStory, c.id)
              : [],
          completedAt: c.completed_at,
        };
      }),
    );

    const stories: Story[] = await Promise.all(
      (storyRows ?? []).map(async (s) => ({
        id: s.id,
        parentId: s.parent_id,
        childId: s.child_id,
        title: s.title,
        characterName: s.character_name,
        characterType: s.character_type,
        motionArchetype: s.motion_archetype,
        dominantColors: (s.dominant_colors as string[]) ?? [],
        characterImageUrl:
          (await resolveMediaUrl(s.character_image_path)) ??
          "/demo/dragon-doodle.svg",
        status: s.status,
        totalChapters: s.total_chapters,
        completedChapters: s.completed_chapters,
        readingAccuracyAvg:
          s.reading_accuracy_avg !== null ? Number(s.reading_accuracy_avg) : null,
        huntAccuracyAvg:
          s.hunt_accuracy_avg !== null ? Number(s.hunt_accuracy_avg) : null,
        createdAt: s.created_at,
        completedAt: s.completed_at,
        chapters: chapters.filter((c) => c.storyId === s.id),
      })),
    );

    const practiceWords: PracticeWord[] = (wordRows ?? []).map((w) => ({
      id: w.id,
      parentId: w.parent_id,
      childId: w.child_id,
      storyId: w.story_id,
      chapterId: w.chapter_id,
      word: w.word,
      normalizedWord: w.normalized_word,
      missCount: w.miss_count,
      mastered: w.mastered,
      masteredAt: w.mastered_at,
      lastPracticedAt: w.last_practiced_at,
    }));

    return {
      settings,
      children,
      stories,
      practiceWords,
      summary: computeSummary(stories, chapters, practiceWords),
    };
  }

  // Local fallback store
  const db = loadLocalDb();
  if (!db.parentSettings[parentId]) {
    db.parentSettings[parentId] = {
      parentId,
      stripGpsMetadata: true,
      deleteRawPhotos: true,
      updatedAt: new Date().toISOString(),
    };
    persistLocalDb(db);
  }
  let children = db.children.filter((c) => c.parentId === parentId);
  if (children.length === 0) {
    const created = await upsertChildProfile(parentId, {
      nickname: "Anak",
      ageYears: 6,
    });
    children = [created];
  }
  const chapters = db.chapters.filter((c) => c.parentId === parentId);
  const stories = db.stories
    .filter((s) => s.parentId === parentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((s) => ({
      ...s,
      chapters: chapters
        .filter((c) => c.storyId === s.id)
        .sort((a, b) => a.chapterNumber - b.chapterNumber),
    }));
  const practiceWords = db.practiceWords
    .filter((w) => w.parentId === parentId)
    .sort((a, b) => Number(a.mastered) - Number(b.mastered) || b.missCount - a.missCount);

  return {
    settings: db.parentSettings[parentId],
    children,
    stories,
    practiceWords,
    summary: computeSummary(stories, chapters, practiceWords),
  };
}

export async function upsertChildProfile(
  parentId: string,
  input: {
    childId?: number;
    nickname?: string;
    ageYears?: number;
    regenerateCode?: boolean;
  },
): Promise<ChildProfile> {
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 7).toISOString();

  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    if (input.childId) {
      const patch: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (input.nickname !== undefined) patch.nickname = input.nickname.trim();
      if (input.ageYears !== undefined) patch.age_years = input.ageYears;
      if (input.regenerateCode) {
        patch.pairing_code = generateSixDigitCode(new Set());
        patch.pairing_code_expires_at = expiresAt;
        patch.session_revoked_before = new Date().toISOString();
      }
      const { data, error } = await admin
        .from("children")
        .update(patch)
        .eq("id", input.childId)
        .eq("parent_id", parentId)
        .select("*")
        .single();
      if (error || !data) throw new Error(error?.message ?? "Child not found");
      return {
        id: data.id,
        parentId: data.parent_id,
        nickname: data.nickname,
        ageYears: data.age_years,
        pairingCode: data.pairing_code,
        pairingCodeExpiresAt: data.pairing_code_expires_at,
        sessionRevokedBefore: data.session_revoked_before,
        createdAt: data.created_at,
      };
    }

    const code = generateSixDigitCode(new Set());
    const { data, error } = await admin
      .from("children")
      .insert({
        parent_id: parentId,
        nickname: input.nickname?.trim() || "Anak",
        age_years: input.ageYears ?? 6,
        pairing_code: code,
        pairing_code_expires_at: expiresAt,
      })
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Failed to create child");
    return {
      id: data.id,
      parentId: data.parent_id,
      nickname: data.nickname,
      ageYears: data.age_years,
      pairingCode: data.pairing_code,
      pairingCodeExpiresAt: data.pairing_code_expires_at,
      sessionRevokedBefore: data.session_revoked_before,
      createdAt: data.created_at,
    };
  }

  const db = loadLocalDb();
  const existingCodes = new Set(db.children.map((c) => c.pairingCode));

  if (input.childId) {
    const child = db.children.find(
      (c) => c.id === input.childId && c.parentId === parentId,
    );
    if (!child) throw new Error("Child not found");
    if (input.nickname !== undefined) child.nickname = input.nickname.trim();
    if (input.ageYears !== undefined) child.ageYears = input.ageYears;
    if (input.regenerateCode) {
      child.pairingCode = generateSixDigitCode(existingCodes);
      child.pairingCodeExpiresAt = expiresAt;
      child.sessionRevokedBefore = new Date().toISOString();
    }
    persistLocalDb(db);
    return child;
  }

  const created: ChildProfile = {
    id: ++db.seq,
    parentId,
    nickname: input.nickname?.trim() || "Anak",
    ageYears: input.ageYears ?? 6,
    pairingCode: generateSixDigitCode(existingCodes),
    pairingCodeExpiresAt: expiresAt,
    sessionRevokedBefore: new Date(0).toISOString(),
    createdAt: new Date().toISOString(),
  };
  db.children.push(created);
  persistLocalDb(db);
  return created;
}

export async function verifyPairingCode(code: string): Promise<ChildProfile | null> {
  const cleaned = code.replace(/\D/g, "");
  if (cleaned.length !== 6) return null;

  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    const { data } = await admin
      .from("children")
      .select("*")
      .eq("pairing_code", cleaned)
      .maybeSingle();
    if (!data) return null;
    if (new Date(data.pairing_code_expires_at).getTime() < Date.now()) {
      return null;
    }
    return {
      id: data.id,
      parentId: data.parent_id,
      nickname: data.nickname,
      ageYears: data.age_years,
      pairingCode: data.pairing_code,
      pairingCodeExpiresAt: data.pairing_code_expires_at,
      sessionRevokedBefore: data.session_revoked_before,
      createdAt: data.created_at,
    };
  }

  const db = loadLocalDb();
  const match = db.children.find((c) => c.pairingCode === cleaned);
  if (!match) return null;
  if (new Date(match.pairingCodeExpiresAt).getTime() < Date.now()) return null;
  return match;
}

export async function getActiveChild(
  childId: number,
  issuedAtMs: number,
): Promise<ChildProfile | null> {
  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    const { data } = await admin
      .from("children")
      .select("*")
      .eq("id", childId)
      .maybeSingle();
    if (!data) return null;
    if (new Date(data.session_revoked_before).getTime() > issuedAtMs) {
      return null;
    }
    return {
      id: data.id,
      parentId: data.parent_id,
      nickname: data.nickname,
      ageYears: data.age_years,
      pairingCode: data.pairing_code,
      pairingCodeExpiresAt: data.pairing_code_expires_at,
      sessionRevokedBefore: data.session_revoked_before,
      createdAt: data.created_at,
    };
  }

  const db = loadLocalDb();
  const child = db.children.find((c) => c.id === childId);
  if (!child) return null;
  if (new Date(child.sessionRevokedBefore).getTime() > issuedAtMs) return null;
  return child;
}

export async function createStoryWithChapters(input: {
  parentId: string;
  childId: number;
  title: string;
  characterName: string;
  characterType: string;
  motionArchetype: MotionArchetype;
  dominantColors: string[];
  characterImageDataUrl: string;
  characterRig?: CharacterRig;
  chapters: Array<{
    chapterNumber: number;
    storyText: string;
    clueHighlight: string;
    targetObjectName: string;
    hints: string[];
  }>;
}): Promise<Story> {
  const fileKey = `char-${Date.now()}`;
  const storedPath = await uploadMediaIfSupabase(
    input.parentId,
    input.childId,
    "characters",
    fileKey,
    input.characterImageDataUrl,
  );

  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    const { data: storyRow, error } = await admin
      .from("stories")
      .insert({
        parent_id: input.parentId,
        child_id: input.childId,
        title: input.title,
        character_name: input.characterName,
        character_type: input.characterType,
        motion_archetype: input.motionArchetype,
        dominant_colors: input.dominantColors,
        character_image_path: storedPath,
        total_chapters: input.chapters.length,
      })
      .select("*")
      .single();

    if (error || !storyRow) {
      throw new Error(error?.message ?? "Failed to create story");
    }

    const chapterInserts = input.chapters.map((ch, idx) => ({
      parent_id: input.parentId,
      story_id: storyRow.id,
      chapter_number: ch.chapterNumber,
      story_text: ch.storyText,
      clue_highlight: ch.clueHighlight,
      target_object_name: ch.targetObjectName,
      hints: ch.hints,
      status: idx === 0 ? "active" : "locked",
    }));

    const { data: insertedChapters, error: chErr } = await admin
      .from("story_chapters")
      .insert(chapterInserts)
      .select("*")
      .order("chapter_number", { ascending: true });

    if (chErr) throw new Error(chErr.message);

    return {
      id: storyRow.id,
      parentId: storyRow.parent_id,
      childId: storyRow.child_id,
      title: storyRow.title,
      characterName: storyRow.character_name,
      characterType: storyRow.character_type,
      motionArchetype: storyRow.motion_archetype,
      dominantColors: storyRow.dominant_colors,
      characterImageUrl:
        (await resolveMediaUrl(storyRow.character_image_path)) ??
        input.characterImageDataUrl,
      characterRig: input.characterRig,
      status: storyRow.status,
      totalChapters: storyRow.total_chapters,
      completedChapters: storyRow.completed_chapters,
      readingAccuracyAvg: null,
      huntAccuracyAvg: null,
      createdAt: storyRow.created_at,
      completedAt: null,
      chapters: (insertedChapters ?? []).map((c) => ({
        id: c.id,
        parentId: c.parent_id,
        storyId: c.story_id,
        chapterNumber: c.chapter_number,
        storyText: c.story_text,
        clueHighlight: c.clue_highlight,
        targetObjectName: c.target_object_name,
        hints: c.hints,
        status: c.status,
        readAccuracy: null,
        readWordResults: [],
        readAttempts: 0,
        huntAttempts: 0,
        huntPassed: false,
        findingImageUrl: null,
        completedAt: null,
      })),
    };
  }

  const db = loadLocalDb();
  const storyId = ++db.seq;
  const createdAt = new Date().toISOString();

  const story: Story = {
    id: storyId,
    parentId: input.parentId,
    childId: input.childId,
    title: input.title,
    characterName: input.characterName,
    characterType: input.characterType,
    motionArchetype: input.motionArchetype,
    dominantColors: input.dominantColors,
    characterImageUrl: storedPath,
    characterRig: input.characterRig,
    status: "in_progress",
    totalChapters: input.chapters.length,
    completedChapters: 0,
    readingAccuracyAvg: null,
    huntAccuracyAvg: null,
    createdAt,
    completedAt: null,
  };

  const chapters: StoryChapter[] = input.chapters.map((ch, idx) => ({
    id: ++db.seq,
    parentId: input.parentId,
    storyId,
    chapterNumber: ch.chapterNumber,
    storyText: ch.storyText,
    clueHighlight: ch.clueHighlight,
    targetObjectName: ch.targetObjectName,
    hints: ch.hints,
    status: idx === 0 ? "active" : "locked",
    readAccuracy: null,
    readWordResults: [],
    readAttempts: 0,
    huntAttempts: 0,
    huntPassed: false,
    findingImageUrl: null,
    completedAt: null,
  }));

  db.stories.push(story);
  db.chapters.push(...chapters);
  persistLocalDb(db);

  return { ...story, chapters };
}

export async function getStoryWithChapters(
  storyId: number,
  owner: { parentId?: string; childId?: number },
  options?: { includeFindingMedia?: boolean },
): Promise<Story | null> {
  const includeFindingMedia = options?.includeFindingMedia ?? true;

  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    let query = admin.from("stories").select("*").eq("id", storyId);
    if (owner.parentId) query = query.eq("parent_id", owner.parentId);
    if (owner.childId) query = query.eq("child_id", owner.childId);

    // Fetch story metadata and chapters in parallel to halve Supabase latency
    const [{ data: s }, { data: chapterRows }] = await Promise.all([
      query.maybeSingle(),
      admin
        .from("story_chapters")
        .select("*")
        .eq("story_id", storyId)
        .order("chapter_number", { ascending: true }),
    ]);
    if (!s) return null;

    const [characterImageUrl, chapters] = await Promise.all([
      resolveMediaUrl(s.character_image_path),
      Promise.all(
        (chapterRows ?? []).map(async (c): Promise<StoryChapter> => {
          const failedCount = Math.max(
            0,
            (c.hunt_attempts ?? 0) - (c.hunt_passed ? 1 : 0),
          );
          const [findingImageUrl, failedFindingImageUrls] = includeFindingMedia
            ? await Promise.all([
                resolveMediaUrl(c.finding_image_path),
                failedCount > 0
                  ? listFailedFindingUrls(c.parent_id, s.child_id, c.id)
                  : Promise.resolve([] as string[]),
              ])
            : [null, [] as string[]];
          return {
            id: c.id,
            parentId: c.parent_id,
            storyId: c.story_id,
            chapterNumber: c.chapter_number,
            storyText: c.story_text,
            clueHighlight: c.clue_highlight,
            targetObjectName: c.target_object_name,
            hints: (c.hints as string[]) ?? [],
            status: c.status,
            readAccuracy: c.read_accuracy !== null ? Number(c.read_accuracy) : null,
            readWordResults: (c.read_word_results as WordEvalResult[]) ?? [],
            readAttempts: c.read_attempts,
            huntAttempts: c.hunt_attempts,
            huntPassed: c.hunt_passed,
            findingImageUrl,
            failedFindingImageUrls,
            completedAt: c.completed_at,
          };
        }),
      ),
    ]);

    return {
      id: s.id,
      parentId: s.parent_id,
      childId: s.child_id,
      title: s.title,
      characterName: s.character_name,
      characterType: s.character_type,
      motionArchetype: s.motion_archetype,
      dominantColors: (s.dominant_colors as string[]) ?? [],
      characterImageUrl: characterImageUrl ?? "/demo/dragon-doodle.svg",
      status: s.status,
      totalChapters: s.total_chapters,
      completedChapters: s.completed_chapters,
      readingAccuracyAvg:
        s.reading_accuracy_avg !== null ? Number(s.reading_accuracy_avg) : null,
      huntAccuracyAvg:
        s.hunt_accuracy_avg !== null ? Number(s.hunt_accuracy_avg) : null,
      createdAt: s.created_at,
      completedAt: s.completed_at,
      chapters,
    };
  }

  const db = loadLocalDb();
  const s = db.stories.find(
    (item) =>
      item.id === storyId &&
      (!owner.parentId || item.parentId === owner.parentId) &&
      (!owner.childId || item.childId === owner.childId),
  );
  if (!s) return null;
  const chapters = db.chapters
    .filter((c) => c.storyId === s.id)
    .sort((a, b) => a.chapterNumber - b.chapterNumber);
  return { ...s, chapters };
}

export async function listStoriesForChild(childId: number): Promise<Story[]> {
  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    const { data: rows } = await admin
      .from("stories")
      .select("*")
      .eq("child_id", childId)
      .order("created_at", { ascending: false });

    return Promise.all(
      (rows ?? []).map(async (s) => ({
        id: s.id,
        parentId: s.parent_id,
        childId: s.child_id,
        title: s.title,
        characterName: s.character_name,
        characterType: s.character_type,
        motionArchetype: s.motion_archetype,
        dominantColors: (s.dominant_colors as string[]) ?? [],
        characterImageUrl:
          (await resolveMediaUrl(s.character_image_path)) ??
          "/demo/dragon-doodle.svg",
        status: s.status,
        totalChapters: s.total_chapters,
        completedChapters: s.completed_chapters,
        readingAccuracyAvg:
          s.reading_accuracy_avg !== null ? Number(s.reading_accuracy_avg) : null,
        huntAccuracyAvg:
          s.hunt_accuracy_avg !== null ? Number(s.hunt_accuracy_avg) : null,
        createdAt: s.created_at,
        completedAt: s.completed_at,
      })),
    );
  }

  const db = loadLocalDb();
  return db.stories
    .filter((s) => s.childId === childId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getRecentStoryContextForChild(
  childId: number,
  limit = 5,
): Promise<{ recentTitles: string[]; recentTargets: string[] }> {
  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    const { data: storyRows } = await admin
      .from("stories")
      .select("id, title")
      .eq("child_id", childId)
      .order("created_at", { ascending: false })
      .limit(limit);

    const stories = storyRows ?? [];
    if (stories.length === 0) {
      return { recentTitles: [], recentTargets: [] };
    }

    const latestIds = stories.slice(0, 2).map((s) => s.id);
    const { data: chapterRows } = await admin
      .from("story_chapters")
      .select("clue_highlight")
      .in("story_id", latestIds);

    return {
      recentTitles: stories.map((s) => s.title).filter(Boolean),
      recentTargets: Array.from(
        new Set(
          (chapterRows ?? [])
            .map((c) => c.clue_highlight?.trim())
            .filter((v): v is string => Boolean(v)),
        ),
      ),
    };
  }

  const db = loadLocalDb();
  const recentStories = db.stories
    .filter((s) => s.childId === childId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);

  const latestIds = new Set(recentStories.slice(0, 2).map((s) => s.id));
  const recentTargets = Array.from(
    new Set(
      db.chapters
        .filter((c) => latestIds.has(c.storyId))
        .map((c) => c.clueHighlight.trim())
        .filter(Boolean),
    ),
  );

  return {
    recentTitles: recentStories.map((s) => s.title).filter(Boolean),
    recentTargets,
  };
}

export async function getChapterStoryContextForChild(input: {
  chapterId: number;
  childId: number;
  parentId: string;
}): Promise<{ storyText: string; characterName?: string } | null> {
  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    const { data: chapter } = await admin
      .from("story_chapters")
      .select("story_text, story_id")
      .eq("id", input.chapterId)
      .eq("parent_id", input.parentId)
      .maybeSingle();

    if (!chapter) return null;

    const { data: story } = await admin
      .from("stories")
      .select("child_id, character_name")
      .eq("id", chapter.story_id)
      .eq("parent_id", input.parentId)
      .maybeSingle();

    if (!story || Number(story.child_id) !== input.childId) return null;

    return {
      storyText: String(chapter.story_text ?? ""),
      characterName:
        typeof story.character_name === "string"
          ? story.character_name
          : undefined,
    };
  }

  const db = loadLocalDb();
  const chapter = db.chapters.find(
    (c) => c.id === input.chapterId && c.parentId === input.parentId,
  );
  if (!chapter) return null;
  const story = db.stories.find(
    (s) =>
      s.id === chapter.storyId &&
      s.parentId === input.parentId &&
      s.childId === input.childId,
  );
  if (!story) return null;
  return {
    storyText: chapter.storyText,
    characterName: story.characterName,
  };
}

export async function recordChapterReading(input: {
  chapterId: number;
  childId: number;
  parentId: string;
  accuracy: number;
  passed: boolean;
  wordResults: WordEvalResult[];
  missedWords: Array<{ word: string; normalized: string }>;
}): Promise<StoryChapter> {
  const now = new Date().toISOString();

  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    const { data: chapter } = await admin
      .from("story_chapters")
      .select("*")
      .eq("id", input.chapterId)
      .eq("parent_id", input.parentId)
      .single();

    if (!chapter) throw new Error("Chapter not found");

    const nextStatus =
      chapter.status === "completed"
        ? "completed"
        : input.passed
          ? "read_passed"
          : "active";

    const { data: updated, error } = await admin
      .from("story_chapters")
      .update({
        status: nextStatus,
        read_accuracy: input.accuracy,
        read_word_results: input.wordResults,
        read_attempts: (chapter.read_attempts ?? 0) + 1,
      })
      .eq("id", input.chapterId)
      .select("*")
      .single();

    if (error || !updated) throw new Error(error?.message ?? "Update failed");

    if (input.missedWords.length > 0) {
      const uniqueMissed = new Map<string, string>();
      for (const item of input.missedWords) {
        if (item.normalized && !uniqueMissed.has(item.normalized)) {
          uniqueMissed.set(item.normalized, item.word);
        }
      }
      const normalizedList = Array.from(uniqueMissed.keys());
      const { data: existingRows } = await admin
        .from("practice_words")
        .select("id, normalized_word, miss_count")
        .eq("child_id", input.childId)
        .in("normalized_word", normalizedList);

      const existingMap = new Map(
        (existingRows ?? []).map((r) => [r.normalized_word as string, r]),
      );

      const toInsert: Array<Record<string, unknown>> = [];
      const updateOps: Array<PromiseLike<unknown>> = [];

      for (const [normalized, word] of uniqueMissed.entries()) {
        const existing = existingMap.get(normalized);
        if (existing) {
          updateOps.push(
            admin
              .from("practice_words")
              .update({
                miss_count: (existing.miss_count as number) + 1,
                mastered: false,
                last_practiced_at: now,
              })
              .eq("id", existing.id),
          );
        } else {
          toInsert.push({
            parent_id: input.parentId,
            child_id: input.childId,
            story_id: chapter.story_id,
            chapter_id: chapter.id,
            word,
            normalized_word: normalized,
            miss_count: 1,
            mastered: false,
            last_practiced_at: now,
          });
        }
      }

      if (toInsert.length > 0) {
        updateOps.push(admin.from("practice_words").insert(toInsert));
      }
      if (updateOps.length > 0) {
        await Promise.all(updateOps);
      }
    }

    const { data: allCh } = await admin
      .from("story_chapters")
      .select("read_accuracy")
      .eq("story_id", chapter.story_id);
    const scores = (allCh ?? [])
      .map((c) => c.read_accuracy)
      .filter((v): v is number => v !== null)
      .map(Number);
    if (scores.length > 0) {
      const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      await admin
        .from("stories")
        .update({ reading_accuracy_avg: avg })
        .eq("id", chapter.story_id);
    }

    return {
      id: updated.id,
      parentId: updated.parent_id,
      storyId: updated.story_id,
      chapterNumber: updated.chapter_number,
      storyText: updated.story_text,
      clueHighlight: updated.clue_highlight,
      targetObjectName: updated.target_object_name,
      hints: updated.hints,
      status: updated.status,
      readAccuracy: Number(updated.read_accuracy),
      readWordResults: updated.read_word_results,
      readAttempts: updated.read_attempts,
      huntAttempts: updated.hunt_attempts,
      huntPassed: updated.hunt_passed,
      findingImageUrl: null,
      completedAt: updated.completed_at,
    };
  }

  const db = loadLocalDb();
  const chapter = db.chapters.find(
    (c) => c.id === input.chapterId && c.parentId === input.parentId,
  );
  if (!chapter) throw new Error("Chapter not found");

  chapter.readAccuracy = input.accuracy;
  chapter.readWordResults = input.wordResults;
  chapter.readAttempts += 1;
  if (chapter.status !== "completed") {
    chapter.status = input.passed ? "read_passed" : "active";
  }

  for (const item of input.missedWords) {
    const existing = db.practiceWords.find(
      (w) => w.childId === input.childId && w.normalizedWord === item.normalized,
    );
    if (existing) {
      existing.missCount += 1;
      existing.mastered = false;
      existing.lastPracticedAt = now;
    } else {
      db.practiceWords.push({
        id: ++db.seq,
        parentId: input.parentId,
        childId: input.childId,
        storyId: chapter.storyId,
        chapterId: chapter.id,
        word: item.word,
        normalizedWord: item.normalized,
        missCount: 1,
        mastered: false,
        masteredAt: null,
        lastPracticedAt: now,
      });
    }
  }

  const storyChapters = db.chapters.filter((c) => c.storyId === chapter.storyId);
  const scores = storyChapters
    .map((c) => c.readAccuracy)
    .filter((v): v is number => typeof v === "number");
  const story = db.stories.find((s) => s.id === chapter.storyId);
  if (story && scores.length > 0) {
    story.readingAccuracyAvg = Math.round(
      scores.reduce((a, b) => a + b, 0) / scores.length,
    );
  }

  persistLocalDb(db);
  return chapter;
}

export async function recordChapterHunt(input: {
  chapterId: number;
  childId: number;
  parentId: string;
  passed: boolean;
  findingImageDataUrl?: string;
  failedImageDataUrl?: string;
}): Promise<{ chapter: StoryChapter; nextChapterId: number | null; storyCompleted: boolean }> {
  const now = new Date().toISOString();

  let storedFindingPath: string | null = null;
  if (input.passed && input.findingImageDataUrl) {
    storedFindingPath = await uploadMediaIfSupabase(
      input.parentId,
      input.childId,
      "findings",
      `finding-ch-${input.chapterId}-${Date.now()}`,
      input.findingImageDataUrl,
    );
  }

  let storedFailedPath: string | null = null;
  if (!input.passed && input.failedImageDataUrl) {
    storedFailedPath = await uploadMediaIfSupabase(
      input.parentId,
      input.childId,
      "failed-findings",
      `ch-${input.chapterId}-${Date.now()}`,
      input.failedImageDataUrl,
    );
  }

  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    const { data: chapter } = await admin
      .from("story_chapters")
      .select("*")
      .eq("id", input.chapterId)
      .eq("parent_id", input.parentId)
      .single();
    if (!chapter) throw new Error("Chapter not found");

    const patch: Record<string, unknown> = {
      hunt_attempts: (chapter.hunt_attempts ?? 0) + 1,
    };
    if (input.passed) {
      patch.hunt_passed = true;
      patch.status = "completed";
      patch.completed_at = now;
      if (storedFindingPath) patch.finding_image_path = storedFindingPath;
    }

    const { data: updated } = await admin
      .from("story_chapters")
      .update(patch)
      .eq("id", input.chapterId)
      .select("*")
      .single();

    let nextChapterId: number | null = null;
    let storyCompleted = false;

    if (input.passed) {
      const { data: allCh } = await admin
        .from("story_chapters")
        .select("*")
        .eq("story_id", chapter.story_id)
        .order("chapter_number", { ascending: true });

      const nextCh = (allCh ?? []).find(
        (c) => c.chapter_number === chapter.chapter_number + 1,
      );
      if (nextCh && nextCh.status === "locked") {
        await admin
          .from("story_chapters")
          .update({ status: "active" })
          .eq("id", nextCh.id);
        nextChapterId = nextCh.id;
      } else if (nextCh) {
        nextChapterId = nextCh.id;
      }

      const completedCount = (allCh ?? []).filter(
        (c) => c.status === "completed" || c.id === input.chapterId,
      ).length;
      const totalAttempts = (allCh ?? []).reduce(
        (acc, c) =>
          acc + (c.id === input.chapterId ? (c.hunt_attempts ?? 0) + 1 : c.hunt_attempts ?? 0),
        0,
      );
      storyCompleted = completedCount >= (allCh?.length ?? 1);
      await admin
        .from("stories")
        .update({
          completed_chapters: completedCount,
          status: storyCompleted ? "completed" : "in_progress",
          completed_at: storyCompleted ? now : null,
          hunt_accuracy_avg: totalAttempts
            ? Math.round((completedCount / totalAttempts) * 100)
            : 100,
        })
        .eq("id", chapter.story_id);
    }

    return {
      chapter: {
        id: updated!.id,
        parentId: updated!.parent_id,
        storyId: updated!.story_id,
        chapterNumber: updated!.chapter_number,
        storyText: updated!.story_text,
        clueHighlight: updated!.clue_highlight,
        targetObjectName: updated!.target_object_name,
        hints: updated!.hints,
        status: updated!.status,
        readAccuracy:
          updated!.read_accuracy !== null ? Number(updated!.read_accuracy) : null,
        readWordResults: updated!.read_word_results,
        readAttempts: updated!.read_attempts,
        huntAttempts: updated!.hunt_attempts,
        huntPassed: updated!.hunt_passed,
        findingImageUrl: await resolveMediaUrl(updated!.finding_image_path),
        completedAt: updated!.completed_at,
      },
      nextChapterId,
      storyCompleted,
    };
  }

  const db = loadLocalDb();
  const chapter = db.chapters.find(
    (c) => c.id === input.chapterId && c.parentId === input.parentId,
  );
  if (!chapter) throw new Error("Chapter not found");

  chapter.huntAttempts += 1;
  let nextChapterId: number | null = null;
  let storyCompleted = false;

  if (input.passed) {
    chapter.huntPassed = true;
    chapter.status = "completed";
    chapter.completedAt = now;
    if (storedFindingPath) chapter.findingImageUrl = storedFindingPath;
  } else if (storedFailedPath) {
    chapter.failedFindingImageUrls = [
      storedFailedPath,
      ...(chapter.failedFindingImageUrls ?? []),
    ].slice(0, 5);
  }

  if (input.passed) {

    const storyChapters = db.chapters
      .filter((c) => c.storyId === chapter.storyId)
      .sort((a, b) => a.chapterNumber - b.chapterNumber);
    const nextCh = storyChapters.find(
      (c) => c.chapterNumber === chapter.chapterNumber + 1,
    );
    if (nextCh) {
      if (nextCh.status === "locked") nextCh.status = "active";
      nextChapterId = nextCh.id;
    }

    const completedCount = storyChapters.filter(
      (c) => c.status === "completed",
    ).length;
    const totalAttempts = storyChapters.reduce((sum, c) => sum + c.huntAttempts, 0);
    storyCompleted = completedCount >= storyChapters.length;

    const story = db.stories.find((s) => s.id === chapter.storyId);
    if (story) {
      story.completedChapters = completedCount;
      story.status = storyCompleted ? "completed" : "in_progress";
      story.completedAt = storyCompleted ? now : null;
      story.huntAccuracyAvg = totalAttempts
        ? Math.round((completedCount / totalAttempts) * 100)
        : 100;
    }
  }

  persistLocalDb(db);
  return { chapter, nextChapterId, storyCompleted };
}

export async function listPracticeWordsForChild(
  childId: number,
  onlyUnmastered = false,
): Promise<PracticeWord[]> {
  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    let query = admin
      .from("practice_words")
      .select("*")
      .eq("child_id", childId)
      .order("mastered", { ascending: true })
      .order("miss_count", { ascending: false });
    if (onlyUnmastered) query = query.eq("mastered", false);
    const { data } = await query;
    return (data ?? []).map((w) => ({
      id: w.id,
      parentId: w.parent_id,
      childId: w.child_id,
      storyId: w.story_id,
      chapterId: w.chapter_id,
      word: w.word,
      normalizedWord: w.normalized_word,
      missCount: w.miss_count,
      mastered: w.mastered,
      masteredAt: w.mastered_at,
      lastPracticedAt: w.last_practiced_at,
    }));
  }

  const db = loadLocalDb();
  return db.practiceWords
    .filter((w) => w.childId === childId && (!onlyUnmastered || !w.mastered))
    .sort((a, b) => Number(a.mastered) - Number(b.mastered) || b.missCount - a.missCount);
}

export async function markPracticeWordMastered(
  wordId: number,
  childId: number,
): Promise<PracticeWord | null> {
  const now = new Date().toISOString();
  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    const { data } = await admin
      .from("practice_words")
      .update({
        mastered: true,
        mastered_at: now,
        last_practiced_at: now,
      })
      .eq("id", wordId)
      .eq("child_id", childId)
      .select("*")
      .maybeSingle();
    if (!data) return null;
    return {
      id: data.id,
      parentId: data.parent_id,
      childId: data.child_id,
      storyId: data.story_id,
      chapterId: data.chapter_id,
      word: data.word,
      normalizedWord: data.normalized_word,
      missCount: data.miss_count,
      mastered: data.mastered,
      masteredAt: data.mastered_at,
      lastPracticedAt: data.last_practiced_at,
    };
  }

  const db = loadLocalDb();
  const word = db.practiceWords.find((w) => w.id === wordId && w.childId === childId);
  if (!word) return null;
  word.mastered = true;
  word.masteredAt = now;
  word.lastPracticedAt = now;
  persistLocalDb(db);
  return word;
}

export async function getParentSettings(
  parentId: string,
): Promise<ParentSettings> {
  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    const { data } = await admin
      .from("parent_settings")
      .select("*")
      .eq("parent_id", parentId)
      .maybeSingle();
    if (data) {
      return {
        parentId: data.parent_id,
        stripGpsMetadata: Boolean(data.strip_gps_metadata),
        deleteRawPhotos: Boolean(data.delete_raw_photos),
        updatedAt: data.updated_at,
      };
    }
    return {
      parentId,
      stripGpsMetadata: true,
      deleteRawPhotos: true,
      updatedAt: new Date().toISOString(),
    };
  }

  const db = loadLocalDb();
  return (
    db.parentSettings[parentId] ?? {
      parentId,
      stripGpsMetadata: true,
      deleteRawPhotos: true,
      updatedAt: new Date().toISOString(),
    }
  );
}

export async function updatePrivacySettings(
  parentId: string,
  patch: Partial<Pick<ParentSettings, "stripGpsMetadata" | "deleteRawPhotos">>,
): Promise<ParentSettings> {
  const now = new Date().toISOString();
  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    const { data, error } = await admin
      .from("parent_settings")
      .upsert(
        {
          parent_id: parentId,
          ...(patch.stripGpsMetadata !== undefined
            ? { strip_gps_metadata: patch.stripGpsMetadata }
            : {}),
          ...(patch.deleteRawPhotos !== undefined
            ? { delete_raw_photos: patch.deleteRawPhotos }
            : {}),
          updated_at: now,
        },
        { onConflict: "parent_id" },
      )
      .select("*")
      .single();
    if (error || !data) throw new Error(error?.message ?? "Failed to update settings");
    return {
      parentId: data.parent_id,
      stripGpsMetadata: data.strip_gps_metadata,
      deleteRawPhotos: data.delete_raw_photos,
      updatedAt: data.updated_at,
    };
  }

  const db = loadLocalDb();
  const current = db.parentSettings[parentId] ?? {
    parentId,
    stripGpsMetadata: true,
    deleteRawPhotos: true,
    updatedAt: now,
  };
  db.parentSettings[parentId] = {
    ...current,
    ...patch,
    updatedAt: now,
  };
  persistLocalDb(db);
  return db.parentSettings[parentId];
}

export async function deleteStoryByParent(
  parentId: string,
  storyId: number,
): Promise<boolean> {
  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;
    const { data: story } = await admin
      .from("stories")
      .select("id, child_id, character_image_path")
      .eq("id", storyId)
      .eq("parent_id", parentId)
      .maybeSingle();
    if (!story) return false;

    const { data: chs } = await admin
      .from("story_chapters")
      .select("id, finding_image_path")
      .eq("story_id", storyId);

    const chapterIds = (chs ?? []).map((c) => Number(c.id));
    const failedPaths: string[] = [];
    if (story.child_id && chapterIds.length > 0) {
      const prefix = `${parentId}/${story.child_id}/failed-findings`;
      const { data: failedFiles } = await admin.storage
        .from("doodledo-media")
        .list(prefix, { limit: 1000 });
      for (const f of failedFiles ?? []) {
        if (chapterIds.some((cid) => f.name.startsWith(`ch-${cid}-`))) {
          failedPaths.push(`${prefix}/${f.name}`);
        }
      }
    }

    const paths = [
      story.character_image_path,
      ...(chs ?? []).map((c) => c.finding_image_path),
      ...failedPaths,
    ].filter((p): p is string => Boolean(p && !p.startsWith("/") && !p.startsWith("data:")));

    if (paths.length > 0) {
      await admin.storage.from("doodledo-media").remove(paths);
    }

    await admin
      .from("stories")
      .delete()
      .eq("id", storyId)
      .eq("parent_id", parentId);
    return true;
  }

  const db = loadLocalDb();
  const idx = db.stories.findIndex((s) => s.id === storyId && s.parentId === parentId);
  if (idx === -1) return false;
  db.stories.splice(idx, 1);
  db.chapters = db.chapters.filter((c) => c.storyId !== storyId);
  db.practiceWords = db.practiceWords.filter((w) => w.storyId !== storyId);
  persistLocalDb(db);
  return true;
}

export async function deleteAllChildDataByParent(parentId: string): Promise<void> {
  const now = new Date().toISOString();
  if (isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient()!;

    const [{ data: stories }, { data: chapters }, { data: children }] =
      await Promise.all([
        admin
          .from("stories")
          .select("character_image_path")
          .eq("parent_id", parentId),
        admin
          .from("story_chapters")
          .select("finding_image_path")
          .eq("parent_id", parentId),
        admin.from("children").select("id").eq("parent_id", parentId),
      ]);

    const failedPaths: string[] = [];
    for (const childRow of children ?? []) {
      const prefix = `${parentId}/${childRow.id}/failed-findings`;
      const { data: failedFiles } = await admin.storage
        .from("doodledo-media")
        .list(prefix, { limit: 1000 });
      for (const f of failedFiles ?? []) {
        if (f.name) failedPaths.push(`${prefix}/${f.name}`);
      }
    }

    const paths = [
      ...(stories ?? []).map((s) => s.character_image_path),
      ...(chapters ?? []).map((c) => c.finding_image_path),
      ...failedPaths,
    ].filter(
      (p): p is string =>
        Boolean(p && !p.startsWith("/") && !p.startsWith("data:")),
    );

    if (paths.length > 0) {
      await admin.storage.from("doodledo-media").remove(paths);
    }

    const { error: pwErr } = await admin
      .from("practice_words")
      .delete()
      .eq("parent_id", parentId);
    if (pwErr) throw new Error(pwErr.message);

    const { error: stErr } = await admin
      .from("stories")
      .delete()
      .eq("parent_id", parentId);
    if (stErr) throw new Error(stErr.message);

    const { error: chErr } = await admin
      .from("children")
      .update({ session_revoked_before: now })
      .eq("parent_id", parentId);
    if (chErr) throw new Error(chErr.message);
    return;
  }

  const db = loadLocalDb();
  db.stories = db.stories.filter((s) => s.parentId !== parentId);
  db.chapters = db.chapters.filter((c) => c.parentId !== parentId);
  db.practiceWords = db.practiceWords.filter((w) => w.parentId !== parentId);
  db.children.forEach((c) => {
    if (c.parentId === parentId) c.sessionRevokedBefore = now;
  });
  persistLocalDb(db);
}
