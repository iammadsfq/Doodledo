"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronLeft } from "lucide-react";

export default function ParentLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (overrideMode?: "demo") => {
    setError(null);
    if (overrideMode !== "demo" && mode === "signup") {
      if (password.length < 6) {
        setError("Kata sandi minimal 6 karakter.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Kata sandi tidak cocok. Coba periksa lagi.");
        return;
      }
    }
    setLoading(true);
    try {
      const res = await fetch("/api/parent/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          overrideMode === "demo"
            ? { mode: "demo" }
            : { mode, email, password }
        ),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(
          data.error ?? "Email atau kata sandi salah. Coba periksa lagi."
        );
        return;
      }
      router.push(
        overrideMode !== "demo" && mode === "signup"
          ? "/parent?onboarding=profile"
          : "/parent"
      );
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh flex-col justify-between overflow-hidden bg-[#8fd3c8] font-kid text-[#3a2316]">
      {/* Top-Left Back to Role Picker */}
      <div className="relative z-20 mx-auto w-full max-w-[1280px] px-6 pt-5">
        <Link
          href="/"
          className="inline-flex h-[44px] items-center gap-1.5 rounded-[13px] border-[3px] border-[#3a2316] bg-[#fff7e3] px-3.5 pb-0.5 font-display text-[17px] text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#e3cb96] transition-transform active:translate-y-[2px]"
        >
          <ChevronLeft className="h-4 w-4 stroke-[3]" />
          <span>Pilih Peran</span>
        </Link>
      </div>

      {/* Main 2-Column Content */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1120px] flex-1 flex-col items-center justify-center gap-10 px-6 py-12 lg:flex-row lg:gap-16">
        {/* Left Brand & Sticker Showcase */}
        <div className="flex max-w-[440px] flex-col items-center text-center">
          <Link
            href="/"
            className="kid-title-stroke font-display text-[72px] leading-none text-[#ffc83d] sm:text-[84px]"
          >
            Doodledo
          </Link>

          <p className="mt-5 font-kid text-[20px] font-bold leading-[1.45] text-[#3a2316] sm:text-[21px]">
            Simpan cerita, foto temuan, dan
            <br />
            progres baca anak di satu tempat.
          </p>

          <div className="mt-8 flex items-end justify-center gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/parent/oli-boat.svg"
              alt="Oli perahu"
              className="h-[116px] w-[116px] object-contain sm:h-[140px] sm:w-[140px]"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/gigo-mascot.svg"
              alt="Gigo monster ungu"
              className="-mx-3 mb-2 h-[170px] w-[170px] object-contain sm:h-[210px] sm:w-[210px]"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/parent/zuzu-rocket.svg"
              alt="Zuzu roket"
              className="h-[116px] w-[116px] object-contain sm:h-[140px] sm:w-[140px]"
            />
          </div>
        </div>

        {/* Right Folder-Tabbed Auth Card */}
        <div className="w-full max-w-[440px]">
          {/* Folder Tabs */}
          <div role="tablist" className="flex gap-2 px-5">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => {
                setMode("login");
                setConfirmPassword("");
                setError(null);
              }}
              className={`h-[54px] flex-1 rounded-t-[16px] border-x-4 border-t-4 border-[#3a2316] font-display text-[22px] text-[#3a2316] transition-colors ${
                mode === "login"
                  ? "relative z-10 -mb-[4px] bg-[#fff7e3] pb-1"
                  : "bg-[#f2ddb0] hover:bg-[#f7e7c4]"
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              onClick={() => {
                setMode("signup");
                setConfirmPassword("");
                setError(null);
              }}
              className={`h-[54px] flex-1 rounded-t-[16px] border-x-4 border-t-4 border-[#3a2316] font-display text-[22px] text-[#3a2316] transition-colors ${
                mode === "signup"
                  ? "relative z-10 -mb-[4px] bg-[#fff7e3] pb-1"
                  : "bg-[#f2ddb0] hover:bg-[#f7e7c4]"
              }`}
            >
              Daftar
            </button>
          </div>

          {/* Card Body */}
          <section className="relative rounded-[18px] border-4 border-[#3a2316] bg-[#fff7e3] p-7 shadow-[0_6px_0_#3a2316]">
            <h1 className="font-display text-[30px] leading-[1.15] text-[#3a2316]">
              {mode === "login" ? "Selamat datang kembali" : "Buat akun baru"}
            </h1>

            {/* 1b. Email atau sandi salah */}
            {error && (
              <div
                role="alert"
                className="mt-4 rounded-[12px] border-[3px] border-[#97380b] bg-[#ffe0c2] px-4 py-3 font-kid text-[16px] font-bold leading-[1.35] text-[#97380b]"
              >
                {error}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
              className="mt-5 space-y-4"
            >
              <label className="block">
                <span className="font-kid text-[16px] font-bold text-[#3a2316]">
                  Email
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className={`mt-1.5 h-[54px] w-full rounded-[12px] border-[3px] bg-white px-3.5 font-kid text-[18px] text-[#3a2316] placeholder:text-[#757575] outline-none transition-colors ${
                    error
                      ? "border-[#c75f1b] focus:border-[#97380b]"
                      : "border-[#3a2316] focus:border-[#2e4a7d]"
                  }`}
                />
              </label>

              <label className="block">
                <span className="font-kid text-[16px] font-bold text-[#3a2316]">
                  Kata sandi
                </span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className={`mt-1.5 h-[54px] w-full rounded-[12px] border-[3px] bg-white px-3.5 font-kid text-[18px] text-[#3a2316] placeholder:text-[#757575] outline-none transition-colors ${
                    error
                      ? "border-[#c75f1b] focus:border-[#97380b]"
                      : "border-[#3a2316] focus:border-[#2e4a7d]"
                  }`}
                />
              </label>

              {mode === "signup" && (
                <label className="block">
                  <span className="font-kid text-[16px] font-bold text-[#3a2316]">
                    Ulangi kata sandi
                  </span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ketik ulang kata sandi"
                    className={`mt-1.5 h-[54px] w-full rounded-[12px] border-[3px] bg-white px-3.5 font-kid text-[18px] text-[#3a2316] placeholder:text-[#757575] outline-none transition-colors ${
                      error || (confirmPassword && password !== confirmPassword)
                        ? "border-[#c75f1b] focus:border-[#97380b]"
                        : "border-[#3a2316] focus:border-[#2e4a7d]"
                    }`}
                  />
                </label>
              )}

              <button
                type="submit"
                disabled={loading}
                className="mt-2 flex h-[64px] w-full items-center justify-center rounded-[18px] border-4 border-[#3a2316] bg-[#74c947] pb-1 font-display text-[25px] text-[#3a2316] shadow-[0_5px_0_#3a2316,inset_0_-7px_0_0_#4e9c2b] transition-transform active:translate-y-[2px] disabled:opacity-60"
              >
                {loading
                  ? "Memproses..."
                  : mode === "login"
                    ? "Masuk"
                    : "Daftar"}
              </button>
            </form>

            {/* Quick Demo Mode Trigger */}
            <div className="mt-4 flex items-center justify-between pt-1 text-sm">
              <button
                type="button"
                disabled={loading}
                onClick={() => void submit("demo")}
                className="font-kid font-bold text-[#6b3d22] underline hover:text-[#3a2316]"
              >
                Coba Mode Demo
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await fetch("/api/child/session", { method: "DELETE" });
                  } catch {
                    // ignore
                  }
                  router.push("/play");
                }}
                className="font-kid text-[#6b5138] underline hover:text-[#3a2316]"
              >
                Ke Aplikasi Anak →
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Bottom Wooden Floor Strip */}
      <div
        aria-hidden="true"
        className="h-[110px] w-full shrink-0 border-t-[6px] border-[#3a2316] bg-[#a8663a]"
      />
    </div>
  );
}
