"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Music } from "lucide-react";
import { soundEngine } from "@/lib/audio/sound-engine";

function subscribe(cb: () => void) {
  return soundEngine.subscribe(cb);
}

function getSnapshot() {
  return soundEngine.isMuted();
}

function getServerSnapshot() {
  return false;
}

export function PlaySoundController() {
  useEffect(() => {
    soundEngine.setInChildArea(true);

    const onFirstGesture = () => {
      soundEngine.unlock();
    };

    const onClick = (e: MouseEvent) => {
      soundEngine.unlock();
      const target = e.target as HTMLElement | null;
      const interactive = target?.closest("button, a");
      if (!interactive) return;
      if (interactive.hasAttribute("data-no-tap-sfx")) return;
      soundEngine.playTap();
    };

    window.addEventListener("pointerdown", onFirstGesture, { passive: true });
    window.addEventListener("keydown", onFirstGesture, { passive: true });
    document.addEventListener("click", onClick, true);

    return () => {
      soundEngine.setInChildArea(false);
      window.removeEventListener("pointerdown", onFirstGesture);
      window.removeEventListener("keydown", onFirstGesture);
      document.removeEventListener("click", onClick, true);
    };
  }, []);

  return null;
}

export function SoundToggleButton({
  className = "",
}: {
  className?: string;
}) {
  const muted = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return (
    <button
      type="button"
      data-no-tap-sfx="1"
      onClick={() => soundEngine.toggleMute()}
      aria-pressed={!muted}
      aria-label={muted ? "Nyalakan lagu" : "Matikan lagu"}
      title={muted ? "Lagu mati (ketuk untuk nyalakan)" : "Lagu nyala (ketuk untuk matikan)"}
      className={`relative flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[14px] border-4 border-[#3a2316] pb-0.5 transition-transform active:translate-y-[2px] ${
        muted
          ? "bg-[#fff7e3] text-[#6b5138] shadow-[0_4px_0_#3a2316,inset_0_-5px_0_0_#e3cb96]"
          : "bg-[#ffc83d] text-[#3a2316] shadow-[0_4px_0_#3a2316,inset_0_-5px_0_0_#d99a12]"
      } ${className}`}
    >
      <Music className="h-5 w-5 stroke-[2.5]" />
      {muted && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute h-[3.5px] w-7 rotate-45 rounded-full bg-[#c93a28] ring-2 ring-[#fff7e3]"
        />
      )}
    </button>
  );
}
