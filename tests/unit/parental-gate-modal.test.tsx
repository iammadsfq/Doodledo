import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ParentalGateModal } from "@/components/shared/ParentalGateModal";

afterEach(() => {
  cleanup();
});

function solveMathPrompt(promptText: string): number {
  const mul = promptText.match(/(\d+)\s*×\s*(\d+)/);
  if (mul) return Number(mul[1]) * Number(mul[2]);
  const add = promptText.match(/(\d+)\s*\+\s*(\d+)/);
  if (add) return Number(add[1]) + Number(add[2]);
  throw new Error(`Unexpected math prompt: ${promptText}`);
}

describe("ParentalGateModal", () => {
  it("stays locked on a wrong answer and unlocks on the right answer", () => {
    const onUnlocked = vi.fn();
    render(
      <ParentalGateModal
        open={true}
        onClose={() => {}}
        onUnlocked={onUnlocked}
      />,
    );

    const promptEl = screen.getByText(/\d+\s*[×+]\s*\d+\s*=\s*\?/);
    const answer = solveMathPrompt(promptEl.textContent ?? "");

    // Pick a wrong button first
    const choiceButtons = screen
      .getAllByRole("button")
      .filter((btn) => /^\d+$/.test((btn.textContent ?? "").trim()));
    expect(choiceButtons).toHaveLength(4);

    const wrongBtn = choiceButtons.find(
      (btn) => Number((btn.textContent ?? "").trim()) !== answer,
    );
    expect(wrongBtn).toBeDefined();
    fireEvent.click(wrongBtn!);

    expect(screen.getByText(/Belum tepat/i)).toBeDefined();
    expect(onUnlocked).not.toHaveBeenCalled();

    // Now solve the newly regenerated prompt
    const nextPromptEl = screen.getByText(/\d+\s*[×+]\s*\d+\s*=\s*\?/);
    const nextAnswer = solveMathPrompt(nextPromptEl.textContent ?? "");
    fireEvent.click(screen.getByRole("button", { name: String(nextAnswer) }));

    expect(onUnlocked).toHaveBeenCalledTimes(1);
  });

  it("reveals child menu actions after unlocking when children are passed", () => {
    render(
      <ParentalGateModal open={true} onClose={() => {}}>
        <button type="button">Keluar Akun Anak</button>
      </ParentalGateModal>,
    );

    expect(screen.queryByRole("button", { name: "Keluar Akun Anak" })).toBeNull();

    const promptEl = screen.getByText(/\d+\s*[×+]\s*\d+\s*=\s*\?/);
    const answer = solveMathPrompt(promptEl.textContent ?? "");
    fireEvent.click(screen.getByRole("button", { name: String(answer) }));

    expect(
      screen.getByRole("button", { name: "Keluar Akun Anak" }),
    ).toBeDefined();
  });
});
