export type MotionArchetype =
  | "flyer"
  | "bouncy"
  | "walker"
  | "roller"
  | "floater";

export type CharacterAnimState = "idle" | "talking" | "celebrate" | "curious";

export type ChapterStatus = "locked" | "active" | "read_passed" | "completed";

export type StoryStatus = "in_progress" | "completed";

export interface WordEvalResult {
  word: string;
  normalized: string;
  status: "correct" | "missed";
}

export interface CharacterAnalysis {
  characterType: string;
  motionArchetype: MotionArchetype;
  dominantColors: string[];
  suggestedNames: string[];
  visualTraits?: string[];
  mood?: string;
}

export interface ParentSettings {
  parentId: string;
  stripGpsMetadata: boolean;
  deleteRawPhotos: boolean;
  updatedAt: string;
}

export interface ChildProfile {
  id: number;
  parentId: string;
  nickname: string;
  ageYears: number;
  pairingCode: string;
  pairingCodeExpiresAt: string;
  sessionRevokedBefore: string;
  createdAt: string;
}

export interface StoryChapter {
  id: number;
  parentId: string;
  storyId: number;
  chapterNumber: number;
  storyText: string;
  clueHighlight: string;
  targetObjectName: string;
  hints: string[];
  status: ChapterStatus;
  readAccuracy: number | null;
  readWordResults: WordEvalResult[];
  readAttempts: number;
  huntAttempts: number;
  huntPassed: boolean;
  findingImageUrl: string | null;
  failedFindingImageUrls?: string[];
  completedAt: string | null;
}

export interface Story {
  id: number;
  parentId: string;
  childId: number;
  title: string;
  characterName: string;
  characterType: string;
  motionArchetype: MotionArchetype;
  dominantColors: string[];
  characterImageUrl: string;
  status: StoryStatus;
  totalChapters: number;
  completedChapters: number;
  readingAccuracyAvg: number | null;
  huntAccuracyAvg: number | null;
  createdAt: string;
  completedAt: string | null;
  chapters?: StoryChapter[];
}

export interface PracticeWord {
  id: number;
  parentId: string;
  childId: number;
  storyId: number | null;
  chapterId: number | null;
  word: string;
  normalizedWord: string;
  missCount: number;
  mastered: boolean;
  masteredAt: string | null;
  lastPracticedAt: string;
}

export interface LiteracySummary {
  totalStories: number;
  completedStories: number;
  completedChapters: number;
  readingAccuracyAvg: number;
  huntAccuracyAvg: number;
  wordsNeedPractice: number;
  wordsMastered: number;
}

export interface HuntValidationResult {
  matched: boolean;
  confidence: number;
  detectedObject: string;
  feedback: string;
  nextHint?: string;
}
