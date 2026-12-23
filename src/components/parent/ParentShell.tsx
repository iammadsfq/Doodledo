"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Check,
  Copy,
  Link2,
  LogOut,
  RefreshCw,
  User,
  X,
} from "lucide-react";
import { useParentWorkspace } from "./ParentWorkspaceContext";

const NAV_ITEMS = [
  { href: "/parent", label: "Gallery" },
  { href: "/parent/progress", label: "Progress" },
  { href: "/parent/privacy", label: "Privacy" },
];

export function ParentShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data, loading, refresh } = useParentWorkspace();

  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const activeChild = data?.children[0];
  const [nickname, setNickname] = useState("");
  const [ageYears, setAgeYears] = useState(6);
  const [savingProfile, setSavingProfile] = useState(false);

  const openProfileModal = () => {
    if (activeChild) {
      setNickname(activeChild.nickname);
      setAgeYears(activeChild.ageYears);
    }
    setProfileOpen(true);
  };

  const handleCopyCode = async () => {
    if (!activeChild) return;
    await navigator.clipboard?.writeText(activeChild.pairingCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleCopyChildLink = async () => {
    const url = `${window.location.origin}/play`;
    await navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1500);
  };

  const handleRegenerateCode = async () => {
    if (!activeChild) return;
    setRegenerating(true);
    try {
      await fetch("/api/parent/children", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          childId: activeChild.id,
          regenerateCode: true,
        }),
      });
      await refresh();
    } finally {
      setRegenerating(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChild || !nickname.trim()) return;
    setSavingProfile(true);
    try {
      await fetch("/api/parent/children", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          childId: activeChild.id,
          nickname: nickname.trim(),
          ageYears,
        }),
      });
      await refresh();
      setProfileOpen(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/parent/auth", { method: "DELETE" });
    router.push("/parent/login");
  };

  if (loading || !data) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm text-zinc-500">
        Loading...
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[var(--bg)]">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-6">
            <Link href="/" className="text-base font-semibold text-zinc-900">
              Doodledo
            </Link>

            <nav className="flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive =
                  item.href === "/parent"
                    ? pathname === "/parent" ||
                      pathname.startsWith("/parent/stories")
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
                      isActive
                        ? "bg-zinc-900 text-white"
                        : "text-zinc-600 hover:bg-zinc-100"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Persistent Child Profile & 6-Digit Pairing Code */}
            {activeChild && (
              <div className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs">
                <button
                  type="button"
                  onClick={openProfileModal}
                  className="flex items-center gap-1 font-medium text-zinc-800 hover:underline"
                >
                  <User className="h-3.5 w-3.5" />
                  <span>
                    {activeChild.nickname} ({activeChild.ageYears} th)
                  </span>
                </button>
                <span className="text-zinc-300">|</span>
                <span className="font-mono text-sm font-semibold tracking-wider text-zinc-900">
                  {activeChild.pairingCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="rounded p-1 text-zinc-600 hover:bg-zinc-200"
                  title="Copy Pairing Code"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-green-700" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleRegenerateCode}
                  disabled={regenerating}
                  className="rounded p-1 text-zinc-600 hover:bg-zinc-200 disabled:opacity-40"
                  title="Buat Kode Baru (putus perangkat lama)"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`}
                  />
                </button>
                <span className="text-zinc-300">|</span>
                <button
                  type="button"
                  onClick={handleCopyChildLink}
                  className="flex items-center gap-1 rounded px-1.5 py-0.5 text-zinc-600 hover:bg-zinc-200"
                  title="Salin Link Mode Anak (/play)"
                >
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5 text-green-700" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  <span>Link Anak</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => refresh()}
              className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-500 hover:bg-zinc-50"
              title="Refresh sync"
            >
              Synced
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
              aria-label="Logout"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>

      {/* Child Profile Modal */}
      {profileOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleSaveProfile}
            className="w-full max-w-sm space-y-4 rounded-xl border border-zinc-200 bg-white p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Profil Anak</h2>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="rounded p-1 text-zinc-500 hover:bg-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-600">
                Nama Panggilan
              </label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                required
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-zinc-600">Usia</label>
              <select
                value={ageYears}
                onChange={(e) => setAgeYears(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-zinc-900"
              >
                {[5, 6, 7].map((age) => (
                  <option key={age} value={age}>
                    {age} tahun
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white disabled:opacity-40"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
