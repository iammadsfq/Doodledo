"use client";

import { useEffect } from "react";

/**
 * Listens for clipboard image paste (Ctrl+V / Cmd+V) while active.
 */
export function useImagePaste(
  enabled: boolean,
  onImageFile: (file: File) => void,
) {
  useEffect(() => {
    if (!enabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            onImageFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [enabled, onImageFile]);
}
