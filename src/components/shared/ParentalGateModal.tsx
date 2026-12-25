"use client";

import { useState } from "react";
import { Lock, X } from "lucide-react";

interface MathChallenge {
  prompt: string;
  answer: number;
  choices: number[];
}

function generateChallenge(): MathChallenge {
  const mode = Math.floor(Math.random() * 2);
  let prompt = "";
  let answer = 0;

  if (mode === 0) {
    // Simple multiplication easy for adults, hard for ages 5-7
    const a = 4 + Math.floor(Math.random() * 6); // 4..9
    const b = 3 + Math.floor(Math.random() * 6); // 3..8
    prompt = `${a} × ${b} = ?`;
    answer = a * b;
  } else {
    // Two-digit addition with carry
    const a = 14 + Math.floor(Math.random() * 15); // 14..28
    const b = 7 + Math.floor(Math.random() * 12); // 7..18
    prompt = `${a} + ${b} = ?`;
    answer = a + b;
  }

  const distractors = new Set<number>([answer]);
  const offsets = [-6, -4, -3, -2, -1, 1, 2, 3, 4, 6, 8];
  while (distractors.size < 4) {
    const offset = offsets[Math.floor(Math.random() * offsets.length)];
    const candidate = answer + offset;
    if (candidate > 0) distractors.add(candidate);
  }

  const choices = Array.from(distractors).sort((x, y) => x - y);
  return { prompt, answer, choices };
}

interface ParentalGateModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  onClose: () => void;
  onUnlocked?: () => void;
  children?: React.ReactNode;
}

export function ParentalGateModal(props: ParentalGateModalProps) {
  if (!props.open) return null;
  return <ParentalGateDialog {...props} />;
}

function ParentalGateDialog({
  title = "Khusus Orang Tua",
  subtitle = "Jawab hitungan ini untuk melanjutkan.",
  onClose,
  onUnlocked,
  children,
}: ParentalGateModalProps) {
  const [challenge, setChallenge] = useState<MathChallenge>(() =>
    generateChallenge(),
  );
  const [unlocked, setUnlocked] = useState(false);
  const [wrongMsg, setWrongMsg] = useState<string | null>(null);

  const handlePick = (choice: number) => {
    if (choice === challenge.answer) {
      setWrongMsg(null);
      if (children) {
        setUnlocked(true);
      } else {
        onUnlocked?.();
      }
      return;
    }

    setWrongMsg("Belum tepat. Coba soal baru, ya.");
    setChallenge(generateChallenge());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="parental-gate-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3a2316]/60 p-4"
    >
      <div className="relative w-full max-w-[390px] rounded-[20px] border-4 border-[#3a2316] bg-[#fff7e3] p-6 shadow-[0_8px_0_#3a2316]">
        {/* Red Push-pin */}
        <span
          aria-hidden="true"
          className="absolute -top-3 left-1/2 h-6 w-6 -translate-x-1/2 rounded-full border-4 border-[#3a2316] bg-[#c93a28]"
        />

        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border-[3px] border-[#3a2316] bg-[#ffc83d]">
              <Lock className="h-5 w-5 stroke-[2.5] text-[#3a2316]" />
            </span>
            <h2
              id="parental-gate-title"
              className="font-display text-[26px] leading-tight text-[#3a2316]"
            >
              {unlocked ? "Menu Orang Tua" : title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[12px] border-[3px] border-[#3a2316] bg-[#fff7e3] pb-0.5 text-[#3a2316] shadow-[0_3px_0_#3a2316,inset_0_-4px_0_0_#e3cb96]"
          >
            <X className="h-5 w-5 stroke-[2.5]" />
          </button>
        </div>

        {!unlocked ? (
          <div className="mt-4">
            <p className="font-kid text-[16px] leading-[1.4] text-[#6b5138]">
              {subtitle}
            </p>

            <div className="mt-4 rounded-[14px] border-[3px] border-[#3a2316] bg-white px-4 py-4 text-center font-display text-[34px] text-[#3a2316]">
              {challenge.prompt}
            </div>

            {wrongMsg && (
              <p className="mt-2.5 text-center font-kid text-[15px] font-bold text-[#97380b]">
                {wrongMsg}
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3">
              {challenge.choices.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  onClick={() => handlePick(choice)}
                  className="flex h-[56px] items-center justify-center rounded-[14px] border-[3px] border-[#3a2316] bg-[#ffc83d] pb-0.5 font-display text-[26px] text-[#3a2316] shadow-[0_4px_0_#3a2316,inset_0_-5px_0_0_#d99a12] transition-transform active:translate-y-[2px]"
                >
                  {choice}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-3">{children}</div>
        )}
      </div>
    </div>
  );
}
