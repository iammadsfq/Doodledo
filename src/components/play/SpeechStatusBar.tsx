"use client";

import { setSpeechStatus, useSpeechStatus } from "@/lib/speech/status-store";

export function SpeechStatusBar({ showAsrToggle = true }: { showAsrToggle?: boolean }) {
  const status = useSpeechStatus();

  const ttsLabel =
    status.ttsState === "loading"
      ? `Voice ${status.ttsProgress ?? 0}%`
      : status.ttsState === "working"
        ? "Voice..."
        : null;

  const asrLabel =
    status.asrState === "loading"
      ? `Whisper ${status.asrProgress ?? 0}%`
      : status.asrState === "working"
        ? "Transcribing..."
        : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
      <div className="flex items-center gap-2">
        <span>
          TTS:{" "}
          {status.ttsEngine === "edge"
            ? "Neural ID"
            : status.ttsEngine === "piper"
              ? "Piper Offline"
              : "Browser"}
          {ttsLabel ? ` (${ttsLabel})` : ""}
        </span>
        {showAsrToggle && (
          <>
            <span>·</span>
            <span>
              STT:{" "}
              {status.asrPreferOffline || status.asrEngine === "whisper"
                ? "Whisper Offline"
                : "Auto"}
              {asrLabel ? ` (${asrLabel})` : ""}
            </span>
          </>
        )}
      </div>

      {showAsrToggle && (
        <label className="flex cursor-pointer items-center gap-1.5 select-none">
          <input
            type="checkbox"
            checked={status.asrPreferOffline}
            onChange={(e) =>
              setSpeechStatus({
                asrPreferOffline: e.target.checked,
                asrEngine: e.target.checked ? "whisper" : "webspeech",
              })
            }
            className="accent-zinc-900"
          />
          <span>Force Offline STT</span>
        </label>
      )}
    </div>
  );
}
