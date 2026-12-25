"use client";

import { useSyncExternalStore } from "react";

export type EngineState = "idle" | "loading" | "ready" | "working" | "error";

export interface SpeechEngineStatus {
  ttsEngine: "edge" | "piper" | "browser";
  ttsState: EngineState;
  ttsProgress: number | null;
  ttsError: string | null;
  asrEngine: "webspeech" | "whisper" | "gemini";
  asrState: EngineState;
  asrProgress: number | null;
  asrPreferOffline: boolean;
}

let state: SpeechEngineStatus = {
  ttsEngine: "edge",
  ttsState: "idle",
  ttsProgress: null,
  ttsError: null,
  asrEngine: "webspeech",
  asrState: "idle",
  asrProgress: null,
  asrPreferOffline: false,
};

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function getSpeechStatus(): SpeechEngineStatus {
  return state;
}

export function setSpeechStatus(patch: Partial<SpeechEngineStatus>) {
  state = { ...state, ...patch };
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSpeechStatus(): SpeechEngineStatus {
  return useSyncExternalStore(subscribe, getSpeechStatus, getSpeechStatus);
}
