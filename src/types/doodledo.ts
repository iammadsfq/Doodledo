export type MotionArchetype =
  | "flyer"
  | "bouncy"
  | "walker"
  | "roller"
  | "floater";

export type CharacterAnimState =
  | "idle"
  | "listening"
  | "talking"
  | "celebrate"
  | "curious";

export type RigType =
  | "humanoid"
  | "winged"
  | "quadruped"
  | "wheeled"
  | "general";

export interface RigBone {
  /** Normalized [0..1] joint anchor inside the cropped character image */
  pivotX: number;
  pivotY: number;
  /** Normalized [0..1] distal end (hand, wingtip, tailtip, foot) */
  tipX: number;
  tipY: number;
}

export interface RigCircle {
  /** Normalized [0..1] center and radius */
  cx: number;
  cy: number;
  r: number;
}

export interface CharacterRig {
  rigType: RigType;
  confidence: number;
  head?: RigCircle;
  leftArm?: RigBone;
  rightArm?: RigBone;
  leftWing?: RigBone;
  rightWing?: RigBone;
  tail?: RigBone;
  leftLeg?: RigBone;
  rightLeg?: RigBone;
  leftWheel?: RigCircle;
  rightWheel?: RigCircle;
}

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
  rig?: CharacterRig;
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
  characterRig?: CharacterRig;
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
