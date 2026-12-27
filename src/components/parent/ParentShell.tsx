"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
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
  { href: "/parent", label: "Galeri" },
  { href: "/parent/progress", label: "Progres Baca" },
  { href: "/parent/privacy", label: "Setelan" },
];

const AGE_WORD_HINTS: Record<number, string> = {
  5: "Tiap bab akan berisi 20–30 kata.",
  6: "Tiap bab akan berisi 30–45 kata.",
  7: "Tiap bab akan berisi 45–60 kata.",
};

export function ParentShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data, loading, refresh } = useParentWorkspace();

  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [manualProfileOpen, setManualProfileOpen] = useState(false);
  const [dismissedChildId, setDismissedChildId] = useState<number | null>(null);

  const activeChild = data?.children[0];
  const [draftNickname, setDraftNickname] = useState<string | null>(null);
  const [draftAgeYears, setDraftAgeYears] = useState<number | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const fromSignupQuery =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("onboarding") === "profile";

  const isDefaultUntouched = Boolean(
    activeChild &&
      activeChild.nickname.trim().toLowerCase() === "anak" &&
      (typeof window === "undefined" ||
        !window.sessionStorage.getItem(
          `doodledo_profile_prompted_${activeChild.id}`,
        )),
  );

  const isOnboardingProfile = Boolean(
    activeChild &&
      dismissedChildId !== activeChild.id &&
      (fromSignupQuery || isDefaultUntouched),
  );

  const profileOpen = manualProfileOpen || isOnboardingProfile;

  const nickname =
    draftNickname !== null
      ? draftNickname
      : isOnboardingProfile &&
          activeChild?.nickname.trim().toLowerCase() === "anak"
        ? ""
        : (activeChild?.nickname ?? "");

  const ageYears =
    draftAgeYears !== null ? draftAgeYears : (activeChild?.ageYears ?? 6);

  const closeProfileModal = useCallback(() => {
    if (activeChild && typeof window !== "undefined") {
      window.sessionStorage.setItem(
        `doodledo_profile_prompted_${activeChild.id}`,
        "1"
      );
      if (window.location.search.includes("onboarding=profile")) {
        router.replace(pathname);
      }
      setDismissedChildId(activeChild.id);
    }
    setManualProfileOpen(false);
    setDraftNickname(null);
    setDraftAgeYears(null);
  }, [activeChild, pathname, router]);

  useEffect(() => {
    if (!profileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeProfileModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeProfileModal, profileOpen]);

  const openProfileModal = () => {
    if (activeChild) {
      setDraftNickname(activeChild.nickname);
      setDraftAgeYears(activeChild.ageYears);
    }
    setManualProfileOpen(true);
  };

  const handleCopyCode = async () => {
    if (!activeChild) return;
    await navigator.clipboard?.writeText(activeChild.pairingCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyChildLink = async () => {
    const url = `${window.location.origin}/play`;
    await navigator.clipboard?.writeText(url);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 1800);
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
      closeProfileModal();
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/parent/auth", { method: "DELETE" });
    router.push("/parent/login");
  };

  const handleManualSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      await refresh();
    } finally {
      window.setTimeout(() => setSyncing(false), 400);
    }
  };

  if (loading || !data) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#ddf0ea] font-kid text-[#3a2316]">
        <div className="rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] px-7 py-5 font-display text-[24px] shadow-[0_6px_0_#3a2316]">
          Memuat ruang orang tua...
        </div>
      </div>
    );
  }

  const codeDigits = (activeChild?.pairingCode ?? "000000")
    .padEnd(6, "0")
    .slice(0, 6)
    .split("");

  return (
    <div className="min-h-dvh bg-[#ddf0ea] font-kid text-[#3a2316]">
      {/* Top Wood Header */}
      <header className="border-b-[5px] border-[#3a2316] bg-[#6b3d22]">
        <div className="mx-auto flex min-h-[88px] max-w-[1280px] flex-wrap items-center justify-between gap-4 px-5 py-3 lg:px-10">
          <div className="flex flex-wrap items-center gap-6">
            <Link
              href="/parent"
              className="kid-heading-stroke font-display text-[34px] leading-none text-[#ffc83d] sm:text-[36px]"
            >
              Doodledo
            </Link>

            <nav aria-label="Menu utama" className="flex items-center gap-2.5">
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
                    className={`flex h-[52px] items-center rounded-[13px] border-[3px] border-[#3a2316] px-4 font-display text-[20px] transition-colors ${
                      isActive
                        ? "bg-[#fff7e3] text-[#3a2316]"
                        : "bg-[#a8663a] text-[#fff7e3] hover:bg-[#b87344]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            {activeChild && (
              <button
                type="button"
                onClick={openProfileModal}
                className="flex h-[46px] items-center gap-2 rounded-[13px] border-[3px] border-[#3a2316] bg-[#ffc83d] px-4 pb-0.5 font-display text-[17px] text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#d99a12] transition-transform active:translate-y-[2px]"
              >
                <User className="h-5 w-5 stroke-[2.5]" />
                <span>
                  Profil Anak: {activeChild.nickname}, {activeChild.ageYears} th
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              title="Keluar"
              aria-label="Keluar"
              className="flex h-[46px] w-[46px] items-center justify-center rounded-[13px] border-[3px] border-[#3a2316] bg-[#fff7e3] pb-0.5 text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#e3cb96] transition-transform active:translate-y-[2px]"
            >
              <LogOut className="h-5 w-5 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </header>

      {/* Pairing Code Sub-bar */}
      {activeChild && (
        <div className="border-b-[3px] border-[#3a2316] bg-[#f2ddb0]">
          <div className="mx-auto flex min-h-[75px] max-w-[1280px] flex-wrap items-center justify-between gap-3 px-5 py-3 lg:px-10">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-kid text-[17px] font-bold text-[#3a2316]">
                Kode HP anak
              </span>

              {/* 6 Individual Digit Boxes */}
              <div className="flex items-center gap-[5px]">
                {codeDigits.map((digit, idx) => (
                  <span
                    key={idx}
                    className="flex h-[40px] w-[32px] items-center justify-center rounded-[8px] border-[3px] border-[#3a2316] bg-white font-display text-[21px] text-[#3a2316]"
                  >
                    {digit}
                  </span>
                ))}
              </div>

              {/* Action Buttons */}
              <button
                type="button"
                onClick={handleCopyCode}
                className="flex h-[46px] items-center gap-2 rounded-[13px] border-[3px] border-[#3a2316] bg-[#fff7e3] px-3.5 pb-0.5 font-display text-[17px] text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#e3cb96] transition-transform active:translate-y-[2px]"
              >
                {copied ? (
                  <Check className="h-5 w-5 stroke-[2.5] text-[#23641a]" />
                ) : (
                  <Copy className="h-5 w-5 stroke-[2.2]" />
                )}
                <span>{copied ? "Tersalin!" : "Salin Kode"}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyChildLink}
                className="flex h-[46px] items-center gap-2 rounded-[13px] border-[3px] border-[#3a2316] bg-[#fff7e3] px-3.5 pb-0.5 font-display text-[17px] text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#e3cb96] transition-transform active:translate-y-[2px]"
              >
                {copiedLink ? (
                  <Check className="h-5 w-5 stroke-[2.5] text-[#23641a]" />
                ) : (
                  <Link2 className="h-5 w-5 stroke-[2.2]" />
                )}
                <span>{copiedLink ? "Link Tersalin!" : "Salin Link Anak"}</span>
              </button>

              <button
                type="button"
                onClick={handleRegenerateCode}
                disabled={regenerating}
                className="flex h-[46px] items-center gap-2 rounded-[13px] border-[3px] border-[#3a2316] bg-[#fff7e3] px-3.5 pb-0.5 font-display text-[17px] text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#e3cb96] transition-transform active:translate-y-[2px] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-5 w-5 stroke-[2.2] ${regenerating ? "animate-spin" : ""}`}
                />
                <span>Buat Kode Baru</span>
              </button>
            </div>

            {/* Sync Status Pill */}
            <button
              type="button"
              onClick={() => void handleManualSync()}
              disabled={syncing}
              title="Klik untuk sinkron ulang"
              className="flex items-center gap-2 font-kid text-[16px] font-bold text-[#3a2316] hover:opacity-80 disabled:opacity-70"
            >
              <span>{syncing ? "Menyinkronkan..." : "Tersinkron"}</span>
              <span
                className={`h-3.5 w-3.5 rounded-full border-2 border-[#3a2316] ${
                  syncing
                    ? "animate-pulse bg-[#ffc83d]"
                    : "bg-[#74c947]"
                }`}
              />
            </button>
          </div>
        </div>
      )}

      {/* Page Body */}
      <main className="mx-auto max-w-[1280px] px-5 py-8 lg:px-10">
        {children}
      </main>

      {/* 2c. Modal Profil Anak */}
      {profileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="profil-anak-title"
          onClick={closeProfileModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3a2316]/55 p-4"
        >
          <form
            onSubmit={handleSaveProfile}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[460px] rounded-[20px] border-4 border-[#3a2316] bg-[#fff7e3] p-7 shadow-[0_8px_0_#3a2316]"
          >
            {/* Red Push-pin */}
            <span
              aria-hidden="true"
              className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
            />

            <div className="flex items-center justify-between">
              <h2
                id="profil-anak-title"
                className="font-display text-[30px] leading-none text-[#3a2316]"
              >
                {isOnboardingProfile ? "Atur profil anak" : "Profil anak"}
              </h2>
              <button
                type="button"
                onClick={closeProfileModal}
                aria-label="Tutup"
                className="flex h-[44px] w-[44px] items-center justify-center rounded-[12px] border-[3px] border-[#3a2316] bg-[#fff7e3] pb-0.5 text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#e3cb96]"
              >
                <X className="h-5 w-5 stroke-[2.5]" />
              </button>
            </div>

            {isOnboardingProfile && (
              <p className="mt-2 font-kid text-[15px] leading-[1.4] text-[#6b5138]">
                Isi nama panggilan dan usia anak dulu supaya cerita langsung pas.
              </p>
            )}

            <div className="mt-5">
              <label
                htmlFor="child-nickname-input"
                className="block font-kid text-[16px] font-bold text-[#3a2316]"
              >
                Nama panggilan
              </label>
              <input
                id="child-nickname-input"
                type="text"
                maxLength={16}
                value={nickname}
                onChange={(e) => setDraftNickname(e.target.value.slice(0, 16))}
                placeholder="Contoh: Bima atau Nara"
                autoFocus={isOnboardingProfile}
                required
                className="mt-1.5 h-[52px] w-full rounded-[12px] border-[3px] border-[#3a2316] bg-white px-3.5 font-kid text-[18px] text-[#3a2316] placeholder:text-[#9c8770] outline-none focus:border-[#2e4a7d]"
              />
            </div>

            <div className="mt-5">
              <span className="block font-kid text-[16px] font-bold text-[#3a2316]">
                Usia
              </span>
              <div className="mt-2 grid grid-cols-3 gap-2.5">
                {[5, 6, 7].map((age) => {
                  const selected = ageYears === age;
                  return (
                    <button
                      key={age}
                      type="button"
                      onClick={() => setDraftAgeYears(age)}
                      className={`flex h-[54px] items-center justify-center rounded-[14px] border-[3px] border-[#3a2316] font-display text-[22px] text-[#3a2316] transition-colors ${
                        selected
                          ? "bg-[#ffc83d] shadow-[inset_0_-4px_0_0_#d99a12]"
                          : "bg-white hover:bg-[#f2ddb0]/40"
                      }`}
                    >
                      {age} th
                    </button>
                  );
                })}
              </div>
              <p className="mt-2.5 font-kid text-[15px] text-[#6b5138]">
                {AGE_WORD_HINTS[ageYears] ?? "Tiap bab akan berisi 30–45 kata."}
              </p>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="mt-6 flex h-[60px] w-full items-center justify-center rounded-[16px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[24px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-6px_0_0_#4e9c2b] transition-transform active:translate-y-[2px] disabled:opacity-50"
            >
              {savingProfile ? "Menyimpan..." : "Simpan"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
