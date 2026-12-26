"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function HomePage() {
  const router = useRouter();
  const [navigating, setNavigating] = useState<"child" | "parent" | null>(null);

  const handleEnterChild = async () => {
    if (navigating) return;
    setNavigating("child");
    try {
      await fetch("/api/child/session", { method: "DELETE" });
    } catch {
      // ignore network error and still navigate
    }
    router.push("/play");
  };

  const handleEnterParent = async () => {
    if (navigating) return;
    setNavigating("parent");
    try {
      await fetch("/api/parent/auth", { method: "DELETE" });
    } catch {
      // ignore network error and still navigate
    }
    router.push("/parent/login");
  };

  return (
    <div className="min-h-dvh bg-[#2a1c14] sm:py-4">
      <main className="relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col items-center overflow-hidden bg-[#8fd3c8] px-6 pb-8 pt-14 font-kid text-[#3a2316] sm:min-h-[844px] sm:rounded-[28px] sm:border-4 sm:border-[#3a2316] sm:shadow-2xl">
        {/* Illustrated Room & Wooden Desk Background */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/kid/room-bg.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        />

        {/* Foreground Content */}
        <div className="relative z-10 flex w-full flex-1 flex-col items-center">
          {/* Logo Title */}
          <h1 className="kid-title-stroke font-display text-center text-[68px] leading-none tracking-tight text-[#ffc83d] sm:text-[74px]">
            Doodledo
          </h1>

          {/* Mascot Gigo */}
          <div className="mt-6 flex h-[188px] w-[188px] items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/kid/gigo-mascot.svg"
              alt="Gigo, monster ungu gambar anak"
              className="h-full w-full object-contain"
            />
          </div>

          {/* Prompt Pill */}
          <div className="mt-8 rounded-[14px] border-4 border-[#3a2316] bg-[#ffc83d] px-6 py-2">
            <p className="font-display text-center text-[26px] leading-tight text-[#3a2316] sm:text-[28px]">
              Siapa yang masuk?
            </p>
          </div>

          {/* Role Cards */}
          <div className="mt-6 flex w-full flex-col gap-6">
            {/* Child App Card */}
            <button
              type="button"
              disabled={navigating !== null}
              onClick={() => void handleEnterChild()}
              className="group relative flex min-h-[156px] w-full items-center gap-4 rounded-[20px] border-4 border-[#3a2316] bg-[#fff7e3] p-[14px] text-left shadow-[0_7px_0_#3a2316] transition-transform active:translate-y-[3px] active:shadow-[0_4px_0_#3a2316] disabled:opacity-75"
            >
              {/* Red Push-pin */}
              <span
                aria-hidden="true"
                className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
              />
              <div className="flex h-[120px] w-[112px] shrink-0 items-center justify-center rounded-[12px] border-4 border-[#3a2316] bg-[#ffc83d]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/kid/gigo-mascot.svg"
                  alt=""
                  className="h-[84px] w-[84px] object-contain"
                />
              </div>
              <div className="min-w-0 flex-1 pr-1">
                <h2 className="font-display text-[26px] leading-[1.1] text-[#3a2316]">
                  Aplikasi Anak
                </h2>
                <p className="mt-1.5 font-kid text-[17px] leading-[1.35] text-[#3a2316]">
                  {navigating === "child"
                    ? "Membuka..."
                    : "Gambar tokohmu, lalu baca ceritanya."}
                </p>
              </div>
            </button>

            {/* Parent Portal Card */}
            <button
              type="button"
              disabled={navigating !== null}
              onClick={() => void handleEnterParent()}
              className="group relative flex min-h-[156px] w-full items-center gap-4 rounded-[20px] border-4 border-[#3a2316] bg-[#fff7e3] p-[14px] text-left shadow-[0_7px_0_#3a2316] transition-transform active:translate-y-[3px] active:shadow-[0_4px_0_#3a2316] disabled:opacity-75"
            >
              {/* Red Push-pin */}
              <span
                aria-hidden="true"
                className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
              />
              <div className="flex h-[120px] w-[112px] shrink-0 items-center justify-center rounded-[12px] border-4 border-[#3a2316] bg-[#8fd3c8]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/kid/icon-parent-user.svg"
                  alt=""
                  className="h-[64px] w-[64px] object-contain"
                />
              </div>
              <div className="min-w-0 flex-1 pr-1">
                <h2 className="font-display text-[26px] leading-[1.1] text-[#3a2316]">
                  Web Orang Tua
                </h2>
                <p className="mt-1.5 font-kid text-[17px] leading-[1.35] text-[#3a2316]">
                  {navigating === "parent"
                    ? "Membuka..."
                    : "Lihat cerita dan progres baca anak."}
                </p>
              </div>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
