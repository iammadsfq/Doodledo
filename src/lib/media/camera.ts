"use client";

/**
 * Opens the preferred rear camera on mobile devices and gracefully falls back
 * to any available camera (e.g. laptop webcam).
 */
export async function openBackCameraStream(): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });
  } catch {
    return await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: false,
    });
  }
}
