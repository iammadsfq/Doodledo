"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { SoundToggleButton } from "@/components/play/PlaySoundController";

interface PlayHeaderProps {
  title: string;
  backHref?: string;
  onBack?: () => void;
  rightSlot?: ReactNode;
}

export function PlayHeader({
  title,
  backHref,
  onBack,
  rightSlot,
}: PlayHeaderProps) {
  const backButtonContent = (
    <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[14px] border-4 border-[#3a2316] bg-[#ffc83d] pb-1 shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#d99a12] transition-transform active:translate-y-[2px] active:shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#d99a12]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/kid/icon-back.svg"
        alt=""
        className="h-[27px] w-[27px] object-contain"
      />
    </span>
  );

  return (
    <header className="relative z-20 flex h-[83px] shrink-0 items-center justify-between border-b-[5px] border-[#3a2316] bg-[#6b3d22] px-[14px]">
      <div className="flex min-w-0 items-center gap-3">
        {onBack ? (
          <button type="button" onClick={onBack} aria-label="Kembali">
            {backButtonContent}
          </button>
        ) : backHref ? (
          <Link href={backHref} aria-label="Kembali">
            {backButtonContent}
          </Link>
        ) : null}
        <h1 className="truncate font-display text-[25px] leading-[1.1] text-[#fff7e3]">
          {title}
        </h1>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {rightSlot}
        <SoundToggleButton />
      </div>
    </header>
  );
}
