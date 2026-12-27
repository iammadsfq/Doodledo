"use client";

import { useSyncExternalStore } from "react";
import type { Story, StoryChapter } from "@/types/doodledo";

const STORAGE_PREFIX = "doodledo_story_cache_v1:";
const memoryCache = new Map<number, Story>();
const inFlightPrefetch = new Map<number, Promise<Story | null>>();
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Referentially-stable snapshot lookup (RAM first, then sessionStorage once).
 */
export function getCachedStory(storyId: string | number): Story | null {
  const id = Number(storyId);
  if (!Number.isFinite(id)) return null;

  const inMem = memoryCache.get(id);
  if (inMem) return inMem;

  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${id}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Story;
    if (parsed && parsed.id === id && Array.isArray(parsed.chapters)) {
      memoryCache.set(id, parsed);
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

/**
 * Hydration-safe React hook backed by the client story cache.
 * Renders cached stories instantaneously on SPA transitions and tab reloads.
 */
export function useCachedStory(storyId: string | number): Story | null {
  return useSyncExternalStore(
    subscribe,
    () => getCachedStory(storyId),
    () => null,
  );
}

export function setCachedStory(story: Story): void {
  if (!story || !Number.isFinite(story.id) || !Array.isArray(story.chapters)) {
    return;
  }
  memoryCache.set(story.id, story);
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(
        `${STORAGE_PREFIX}${story.id}`,
        JSON.stringify(story),
      );
    } catch {
      // Ignore sessionStorage quota errors (RAM cache still holds the story).
    }
  }
  notify();
}

export function updateCachedStoryChapter(
  storyId: number,
  updatedChapter: StoryChapter,
  options?: { activateNextChapter?: boolean; storyCompleted?: boolean },
): Story | null {
  const existing = getCachedStory(storyId);
  if (!existing || !existing.chapters) return null;

  const nextChapters = existing.chapters.map((ch) => {
    if (ch.id === updatedChapter.id) return updatedChapter;
    if (
      options?.activateNextChapter &&
      ch.chapterNumber === updatedChapter.chapterNumber + 1 &&
      ch.status === "locked"
    ) {
      return { ...ch, status: "active" as const };
    }
    return ch;
  });

  const completedChapters = nextChapters.filter(
    (c) => c.status === "completed",
  ).length;

  const nextStory: Story = {
    ...existing,
    completedChapters,
    status: options?.storyCompleted ? "completed" : existing.status,
    chapters: nextChapters,
  };
  setCachedStory(nextStory);
  return nextStory;
}

export function prefetchStoryIntoCache(storyId: number): Promise<Story | null> {
  if (typeof window === "undefined" || !Number.isFinite(storyId)) {
    return Promise.resolve(null);
  }
  const existing = getCachedStory(storyId);
  if (existing) return Promise.resolve(existing);

  const pending = inFlightPrefetch.get(storyId);
  if (pending) return pending;

  const req = fetch(`/api/child/stories/${storyId}`)
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as { story?: Story };
      if (data.story) {
        setCachedStory(data.story);
        return data.story;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inFlightPrefetch.delete(storyId);
    });

  inFlightPrefetch.set(storyId, req);
  return req;
}

export function clearStoryCache(): void {
  memoryCache.clear();
  if (typeof window !== "undefined") {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (k?.startsWith(STORAGE_PREFIX)) toRemove.push(k);
      }
      toRemove.forEach((k) => window.sessionStorage.removeItem(k));
    } catch {
      // ignore
    }
  }
  notify();
}
