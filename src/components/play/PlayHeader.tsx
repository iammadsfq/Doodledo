"use client";

import Link from "next/link";
import { ArrowLeft, BookOpen } from "lucide-react";

interface PlayHeaderProps {
  title: string;
  backHref?: string;
  unmasteredCount?: number;
}

export function PlayHeader({
  title,
  backHref,
  unmasteredCount = 0,
}: PlayHeaderProps) {
  return (
    <header className="flex h-14 items-center justify-between border-b border-zinc-200 bg-white px-4">
      <div className="flex items-center gap-2">
        {backHref && (
          <Link
            href={backHref}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-50"
            aria-label="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
        )}
        <span className="text-sm font-semibold text-zinc-900">{title}</span>
      </div>

      <Link
        href="/play/practice"
        className="relative flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
      >
        <BookOpen className="h-3.5 w-3.5" />
        <span>Latihan</span>
        {unmasteredCount > 0 && (
          <span className="rounded-full bg-zinc-900 px-1.5 py-0.5 text-[10px] text-white">
            {unmasteredCount}
          </span>
        )}
      </Link>
    </header>
  );
}
