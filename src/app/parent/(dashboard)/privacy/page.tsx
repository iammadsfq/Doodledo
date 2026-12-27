"use client";

import { useState } from "react";
import { useParentWorkspace } from "@/components/parent/ParentWorkspaceContext";
import { useHoldAction } from "@/components/shared/useHoldAction";

export default function ParentPrivacyPage() {
  const { data, refresh } = useParentWorkspace();
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletedBanner, setDeletedBanner] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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
    }
  };

  const { holdProgress, holdButtonProps } = useHoldAction({
    durationMs: 3000,
    disabled: deleting,
    onStart: () => setDeleteError(null),
    onComplete: handleDeleteAll,
  });

  if (!data) return null;
  const { settings } = data;

  const toggleSetting = async (
    key: "stripGpsMetadata" | "deleteRawPhotos",
    nextVal: boolean,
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

  return (
    <div className="space-y-7">
      <div>
        <h1 className="font-display text-[36px] leading-none text-[#3a2316]">
          Privasi
        </h1>
        <p className="mt-2 font-kid text-[16px] text-[#3a2316]">
          Foto anak aman sejak awal. Foto mentah selalu dihapus setelah
          diperiksa.
        </p>
      </div>

      {/* Settings Card */}
      <section className="divide-y-2 divide-[#e5d5b5] rounded-[20px] border-4 border-[#3a2316] bg-white shadow-[0_6px_0_#3a2316]">
        {/* Toggle: Hapus Lokasi GPS Otomatis */}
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

        {/* Toggle: Simpan Foto Gagal */}
        <div className="flex items-center justify-between gap-6 p-7">
          <div>
            <h2 className="font-display text-[23px] leading-tight text-[#3a2316]">
              Simpan Foto Gagal
            </h2>
            <p className="mt-1 font-kid text-[16px] text-[#6b5138]">
              Hanya 5 foto gagal terbaru tiap bab yang disimpan, dan hanya orang
              tua yang bisa melihatnya. Jika dimatikan, semua foto gagal
              langsung dihapus.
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
          {...holdButtonProps}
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
