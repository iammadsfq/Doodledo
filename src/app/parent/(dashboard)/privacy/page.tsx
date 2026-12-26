"use client";

import { useEffect, useRef, useState } from "react";
import { useParentWorkspace } from "@/components/parent/ParentWorkspaceContext";

const HOLD_DURATION_MS = 3000;

export default function ParentPrivacyPage() {
  const { data, refresh } = useParentWorkspace();
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [deletedBanner, setDeletedBanner] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const holdRafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current);
    };
  }, []);

  if (!data) return null;
  const { settings } = data;

  const toggleSetting = async (
    key: "stripGpsMetadata" | "deleteRawPhotos",
    nextVal: boolean
  ) => {
    setUpdating(true);
    try {
      await fetch("/api/parent/privacy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: nextVal }),
      });
      await refresh();
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteAll = async () => {
    if (deleting) return;
    setDeleting(true);
    setDeleteError(null);
    setDeletedBanner(false);
    try {
      const res = await fetch("/api/parent/privacy", { method: "DELETE" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setDeleteError(body.error ?? "Gagal menghapus data anak. Coba lagi.");
        return;
      }
      setDeletedBanner(true);
      await refresh();
    } catch {
      setDeleteError("Koneksi terputus saat menghapus data. Coba lagi.");
    } finally {
      setDeleting(false);
      setHoldProgress(0);
    }
  };

  const startHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (deleting) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    activePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    setDeleteError(null);
    if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current);
    holdStartRef.current = performance.now();
    const tick = (now: number) => {
      if (holdStartRef.current === null) return;
      const pct = Math.min(
        100,
        ((now - holdStartRef.current) / HOLD_DURATION_MS) * 100
      );
      setHoldProgress(pct);
      if (pct >= 100) {
        holdStartRef.current = null;
        holdRafRef.current = null;
        activePointerIdRef.current = null;
        void handleDeleteAll();
      } else {
        holdRafRef.current = requestAnimationFrame(tick);
      }
    };
    holdRafRef.current = requestAnimationFrame(tick);
  };

  const cancelHold = (e?: React.PointerEvent<HTMLButtonElement>) => {
    if (
      e &&
      activePointerIdRef.current !== null &&
      e.pointerId !== activePointerIdRef.current
    ) {
      return;
    }
    activePointerIdRef.current = null;
    holdStartRef.current = null;
    if (holdRafRef.current) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    setHoldProgress(0);
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="font-display text-[36px] leading-none text-[#3a2316]">
          Privasi
        </h1>
        <p className="mt-2 font-kid text-[17px] text-[#3a2316]">
          Foto anak aman sejak awal. Pengaman lokasi GPS menyala secara bawaan.
        </p>
      </div>

      {/* Privacy Switches Card */}
      <section className="divide-y-2 divide-[#e9dcb8] rounded-[20px] border-4 border-[#3a2316] bg-white shadow-[0_6px_0_#3a2316]">
        {/* Toggle 1: Hapus Lokasi GPS Otomatis */}
        <div className="flex items-center justify-between gap-6 p-7">
          <div>
            <h2 className="font-display text-[23px] leading-tight text-[#3a2316]">
              Hapus Lokasi GPS Otomatis
            </h2>
            <p className="mt-1 font-kid text-[16px] text-[#6b5138]">
              Lokasi dibuang di HP anak, sebelum foto dikirim.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.stripGpsMetadata}
            disabled={updating}
            onClick={() =>
              void toggleSetting("stripGpsMetadata", !settings.stripGpsMetadata)
            }
            className={`relative flex h-[44px] w-[82px] shrink-0 items-center rounded-full border-[3.5px] border-[#3a2316] p-1 transition-colors disabled:opacity-60 ${
              settings.stripGpsMetadata ? "bg-[#74c947]" : "bg-[#e5d5b5]"
            }`}
          >
            <span
              className={`h-[30px] w-[30px] rounded-full border-[3px] border-[#3a2316] bg-white transition-transform ${
                settings.stripGpsMetadata ? "translate-x-[36px]" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Toggle 2: Simpan Foto Gagal */}
        <div className="flex items-center justify-between gap-6 p-7">
          <div>
            <h2 className="font-display text-[23px] leading-tight text-[#3a2316]">
              Simpan Foto Gagal
            </h2>
            <p className="mt-1 font-kid text-[16px] text-[#6b5138]">
              Jika menyala, maksimal 5 foto percobaan gagal terbaru disimpan di
              detail cerita.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={!settings.deleteRawPhotos}
            disabled={updating}
            onClick={() =>
              void toggleSetting("deleteRawPhotos", !settings.deleteRawPhotos)
            }
            className={`relative flex h-[44px] w-[82px] shrink-0 items-center rounded-full border-[3.5px] border-[#3a2316] p-1 transition-colors disabled:opacity-60 ${
              !settings.deleteRawPhotos ? "bg-[#74c947]" : "bg-[#e5d5b5]"
            }`}
          >
            <span
              className={`h-[30px] w-[30px] rounded-full border-[3px] border-[#3a2316] bg-white transition-transform ${
                !settings.deleteRawPhotos ? "translate-x-[36px]" : "translate-x-0"
              }`}
            />
          </button>
        </div>
      </section>

      {/* Danger Zone: Hapus Semua Data Anak */}
      <section className="flex flex-col justify-between gap-6 rounded-[20px] border-[3.5px] border-[#c93a28] bg-[#ffeae4] p-7 md:flex-row md:items-center">
        <div className="max-w-[600px]">
          <h2 className="font-display text-[24px] leading-tight text-[#a62819]">
            Hapus Semua Data Anak
          </h2>
          <p className="mt-1.5 font-kid text-[16px] leading-[1.45] text-[#3a2316]">
            Semua cerita, foto temuan, dan progres baca hilang. HP anak juga
            langsung terputus. Ini tidak bisa dibatalkan.
          </p>
          {deletedBanner && (
            <p className="mt-2 font-kid text-[15px] font-bold text-[#23641a]">
              ✓ Seluruh data anak telah dihapus.
            </p>
          )}
          {deleteError && (
            <p className="mt-2 font-kid text-[15px] font-bold text-[#a62819]">
              {deleteError}
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={deleting}
          onPointerDown={startHold}
          onPointerUp={cancelHold}
          onPointerCancel={cancelHold}
          onLostPointerCapture={cancelHold}
          onContextMenu={(e) => e.preventDefault()}
          style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
          className="relative flex h-[56px] shrink-0 touch-none select-none items-center justify-center overflow-hidden rounded-[14px] border-[3px] border-[#3a2316] bg-[#c93a28] px-7 pb-0.5 font-display text-[20px] text-white shadow-[0_4px_0_#3a2316,inset_0_-5px_0_0_#8f2418] disabled:opacity-60"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 bg-[#7a1d12]/60 transition-[width] duration-75"
            style={{ width: `${holdProgress}%` }}
          />
          <span className="relative z-10">
            {deleting
              ? "Menghapus..."
              : holdProgress > 0
                ? `Menahan... ${Math.ceil(((100 - holdProgress) / 100) * 3)} dtk`
                : "Tahan 3 detik untuk menghapus"}
          </span>
        </button>
      </section>
    </div>
  );
}
