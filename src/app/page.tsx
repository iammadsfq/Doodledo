import { requireActiveChild } from "@/lib/auth/require-child";
import { HomeRoleCards } from "@/components/shared/HomeRoleCards";

export default async function HomePage() {
  const activeChild = await requireActiveChild();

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
          <HomeRoleCards hasActiveChildSession={Boolean(activeChild)} />
        </div>
      </main>
    </div>
  );
}
