import { PlaySoundController } from "@/components/play/PlaySoundController";

export default function PlayLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-[#2a1c14] sm:py-4">
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-[#8fd3c8] font-kid text-[#3a2316] sm:min-h-[844px] sm:rounded-[28px] sm:border-4 sm:border-[#3a2316] sm:shadow-2xl">
        <PlaySoundController />
        {children}
      </div>
    </div>
  );
}
