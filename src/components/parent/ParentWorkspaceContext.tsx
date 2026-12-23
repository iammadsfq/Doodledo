"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  ChildProfile,
  LiteracySummary,
  ParentSettings,
  PracticeWord,
  Story,
} from "@/types/doodledo";

export interface ParentWorkspaceData {
  parent: { id: string; email: string; isDemo: boolean };
  settings: ParentSettings;
  children: ChildProfile[];
  stories: Story[];
  practiceWords: PracticeWord[];
  summary: LiteracySummary;
  mode: { supabase: boolean; gemini: boolean };
  syncedAt: string;
}

interface WorkspaceContextValue {
  data: ParentWorkspaceData | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

const ParentWorkspaceContext = createContext<WorkspaceContextValue>({
  data: null,
  loading: true,
  refresh: async () => {},
});

export function ParentWorkspaceProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [data, setData] = useState<ParentWorkspaceData | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/parent/workspace", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/parent/login");
        return;
      }
      if (res.ok) {
        const json = (await res.json()) as ParentWorkspaceData;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Realtime sync via Supabase when configured, plus window focus refresh
  useEffect(() => {
    const onFocus = () => {
      refresh();
    };
    window.addEventListener("focus", onFocus);

    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      ?.channel("doodledo-parent-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "stories" },
        () => refresh(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "story_chapters" },
        () => refresh(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "practice_words" },
        () => refresh(),
      )
      .subscribe();

    return () => {
      window.removeEventListener("focus", onFocus);
      if (supabase && channel) supabase.removeChannel(channel);
    };
  }, [refresh]);

  return (
    <ParentWorkspaceContext.Provider value={{ data, loading, refresh }}>
      {children}
    </ParentWorkspaceContext.Provider>
  );
}

export function useParentWorkspace() {
  return useContext(ParentWorkspaceContext);
}
