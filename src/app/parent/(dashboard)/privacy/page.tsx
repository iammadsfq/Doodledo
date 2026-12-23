"use client";

import { useState } from "react";
import { useParentWorkspace } from "@/components/parent/ParentWorkspaceContext";
import { ParentalGate } from "@/components/shared/ParentalGate";

export default function ParentPrivacyPage() {
  const { data, refresh } = useParentWorkspace();
  const [updating, setUpdating] = useState(false);
  const [deletedBanner, setDeletedBanner] = useState(false);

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

  const handleDeleteAll = async () => {
    await fetch("/api/parent/privacy", { method: "DELETE" });
    setDeletedBanner(true);
    await refresh();
  };

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-base font-semibold text-zinc-900">Privacy</h1>

      <section className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white">
        <label className="flex cursor-pointer items-center justify-between gap-4 p-4">
          <div>
            <div className="text-sm font-medium text-zinc-900">
              Hapus Metadata GPS Otomatis
            </div>
            <div className="text-xs text-zinc-500">
              EXIF & lokasi dibuang di perangkat sebelum upload.
            </div>
          </div>
          <input
            type="checkbox"
            disabled={updating}
            checked={settings.stripGpsMetadata}
            onChange={(e) => toggleSetting("stripGpsMetadata", e.target.checked)}
            className="h-4 w-4 accent-zinc-900"
          />
        </label>

        <label className="flex cursor-pointer items-center justify-between gap-4 p-4">
          <div>
            <div className="text-sm font-medium text-zinc-900">
              Hapus Foto Mentah Setelah Validasi
            </div>
            <div className="text-xs text-zinc-500">
              Foto mentah & gagal langsung dihapus; hanya foto valid tersimpan.
            </div>
          </div>
          <input
            type="checkbox"
            disabled={updating}
            checked={settings.deleteRawPhotos}
            onChange={(e) => toggleSetting("deleteRawPhotos", e.target.checked)}
            className="h-4 w-4 accent-zinc-900"
          />
        </label>
      </section>

      <section className="space-y-3 rounded-xl border border-red-200 bg-white p-5">
        <div>
          <h2 className="text-sm font-semibold text-red-700">
            Hapus Semua Data Anak
          </h2>
          <p className="text-xs text-zinc-500">
            Menghapus seluruh cerita, foto temuan, daftar latihan, dan sesi aktif.
          </p>
        </div>

        <ParentalGate
          label="Geser untuk Hapus Semua Data"
          mode="slide"
          variant="danger"
          onUnlock={handleDeleteAll}
        />

        {deletedBanner && (
          <p className="text-xs text-green-700">Seluruh data anak dihapus.</p>
        )}
      </section>
    </div>
  );
}
