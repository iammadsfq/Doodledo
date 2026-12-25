"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Lock } from "lucide-react";
import { ParentalGateModal } from "@/components/shared/ParentalGateModal";

interface HomeRoleCardsProps {
  hasActiveChildSession: boolean;
}

export function HomeRoleCards({ hasActiveChildSession }: HomeRoleCardsProps) {
  const router = useRouter();
  const [gateOpen, setGateOpen] = useState(false);

  return (
    <>
      <div className="mt-6 flex w-full flex-col gap-6">
        {/* Child App Card */}
        <Link
          href="/play"
          className="group relative flex min-h-[156px] w-full items-center gap-4 rounded-[20px] border-4 border-[#3a2316] bg-[#fff7e3] p-[14px] shadow-[0_7px_0_#3a2316] transition-transform active:translate-y-[3px] active:shadow-[0_4px_0_#3a2316]"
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
              Gambar tokohmu, lalu baca ceritanya.
            </p>
          </div>
        </Link>

        {/* Parent Portal Card (gated when a child session is active on this device) */}
        {hasActiveChildSession ? (
          <button
            type="button"
            onClick={() => setGateOpen(true)}
            className="group relative flex min-h-[156px] w-full items-center gap-4 rounded-[20px] border-4 border-[#3a2316] bg-[#fff7e3] p-[14px] text-left shadow-[0_7px_0_#3a2316] transition-transform active:translate-y-[3px] active:shadow-[0_4px_0_#3a2316]"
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
              <div className="flex items-center gap-2">
                <h2 className="font-display text-[26px] leading-[1.1] text-[#3a2316]">
                  Web Orang Tua
                </h2>
                <Lock className="h-5 w-5 shrink-0 stroke-[2.5] text-[#6b5138]" />
              </div>
              <p className="mt-1.5 font-kid text-[17px] leading-[1.35] text-[#3a2316]">
                Lihat cerita dan progres baca anak.
              </p>
            </div>
          </button>
        ) : (
          <Link
            href="/parent"
            className="group relative flex min-h-[156px] w-full items-center gap-4 rounded-[20px] border-4 border-[#3a2316] bg-[#fff7e3] p-[14px] shadow-[0_7px_0_#3a2316] transition-transform active:translate-y-[3px] active:shadow-[0_4px_0_#3a2316]"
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
                Lihat cerita dan progres baca anak.
              </p>
            </div>
          </Link>
        )}
      </div>

      <ParentalGateModal
        open={gateOpen}
        title="Masuk Web Orang Tua"
        subtitle="Sesi anak sedang aktif di perangkat ini. Jawab hitungan untuk membuka ruang orang tua."
        onClose={() => setGateOpen(false)}
        onUnlocked={() => {
          setGateOpen(false);
          router.push("/parent");
        }}
      />
    </>
  );
}
