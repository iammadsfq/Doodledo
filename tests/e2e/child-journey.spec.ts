import { expect, test, type Page } from "@playwright/test";

// Minimal valid 1x1 PNG buffer for photo upload tests
const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function installMockSpeechRecognition(page: Page) {
  await page.addInitScript(() => {
    class MockSpeechRecognition {
      lang = "id-ID";
      continuous = true;
      interimResults = true;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;

      start() {
        const spoken =
          (window as unknown as { __MOCK_SPOKEN_TEXT__?: string })
            .__MOCK_SPOKEN_TEXT__ || "";
        window.setTimeout(() => {
          if (this.onresult && spoken) {
            this.onresult({
              results: {
                length: 1,
                0: { isFinal: true, 0: { transcript: spoken } },
              },
            });
          }
        }, 60);
      }

      stop() {
        window.setTimeout(() => {
          this.onend?.();
        }, 40);
      }

      abort() {
        this.onend?.();
      }
    }

    (window as unknown as Record<string, unknown>).SpeechRecognition =
      MockSpeechRecognition;
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition =
      MockSpeechRecognition;
  });
}

async function enterPairingCode(page: Page, code: string) {
  for (const digit of code) {
    await page.getByRole("button", { name: digit, exact: true }).click();
  }
}

async function solveParentalGate(page: Page) {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const promptText = await dialog
    .locator("text=/\\d+\\s*[×+]\\s*\\d+\\s*=\\s*\\?/")
    .innerText();

  const mul = promptText.match(/(\d+)\s*×\s*(\d+)/);
  const add = promptText.match(/(\d+)\s*\+\s*(\d+)/);
  const answer = mul
    ? Number(mul[1]) * Number(mul[2])
    : add
      ? Number(add[1]) + Number(add[2])
      : -1;
  expect(answer).toBeGreaterThan(0);

  await dialog.getByRole("button", { name: String(answer), exact: true }).click();
}

async function pairAsDemoChild(page: Page) {
  await page.goto("/play");
  const isAlreadyPaired = await page
    .getByRole("heading", { name: /Halo,/i })
    .isVisible()
    .catch(() => false);
  if (isAlreadyPaired) return;

  await enterPairingCode(page, "123456");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page.getByRole("heading", { name: /Halo,/i })).toBeVisible({
    timeout: 10_000,
  });
}

test.describe("Child Mobile PWA Journey", () => {
  test("pairing validation, parental gate protection, and full child logout", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Aplikasi Anak/i }).click();
    await page.waitForURL(/\/play$/);

    // Invalid 6-digit code shows friendly error
    await enterPairingCode(page, "999999");
    await page.getByRole("button", { name: "Masuk" }).click();
    await expect(page.getByText(/Kodenya belum cocok/i)).toBeVisible();

    // Clear 6 digits and enter valid demo code 123456
    for (let i = 0; i < 6; i++) {
      await page.getByRole("button", { name: "Hapus satu angka" }).click();
    }
    await enterPairingCode(page, "123456");
    await page.getByRole("button", { name: "Masuk" }).click();
    await expect(page.getByRole("heading", { name: /Halo, Rafa!/i })).toBeVisible();

    // Clicking Web Orang Tua from `/` clears parent auth and always lands on /parent/login
    await page.goto("/");
    await page.getByRole("button", { name: /Web Orang Tua/i }).click();
    await page.waitForURL(/\/parent\/login$/);

    // Back in `/play`, opening `Ortu` opens Parental Gate and allows full Child Logout
    await page.goto("/play");
    await page.getByRole("button", { name: "Menu Orang Tua" }).click();
    await solveParentalGate(page);

    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("button", { name: /Keluar Akun Anak/i }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: /Keluar Akun Anak/i }).click();

    // Child is returned to 6-digit pairing screen and stays logged out on reload
    await expect(
      page.getByRole("heading", { name: /Minta kode ke Ayah/i }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: /Minta kode ke Ayah/i }),
    ).toBeVisible();
  });

  test("scan drawing upload -> preview -> generate 5-chapter story -> AR -> voice reading -> treasure hunt", async ({
    page,
  }) => {
    await installMockSpeechRecognition(page);
    await pairAsDemoChild(page);

    // 1. Scan Character via Upload Foto
    await page.getByRole("link", { name: /Foto Gambar/i }).click();
    await page.waitForURL(/\/play\/scan/);

    await page.locator('input[type="file"]').setInputFiles({
      name: "jumbo-doodle.png",
      mimeType: "image/png",
      buffer: TINY_PNG_BUFFER,
    });

    await expect(
      page.getByRole("heading", { name: /Siapa namanya\?/i }),
    ).toBeVisible({ timeout: 10_000 });

    const nameInput = page.getByPlaceholder("Nama tokoh");
    await nameInput.fill("Jumbo");
    await page.getByRole("button", { name: /Lanjut/i }).click();

    // 2. AR Character screen
    await page.waitForURL(/\/play\/ar\/\d+/, { timeout: 15_000 });
    await expect(page.getByText(/Hai, aku Jumbo!/i)).toBeVisible();
    await page.getByRole("link", { name: /Mulai Cerita/i }).click();

    // 3. Story Chapter 1 Reading using real Baca Nyaring -> Stop flow (mocked Web Speech)
    await page.waitForURL(/\/play\/story\/\d+/);
    await expect(
      page.getByRole("heading", { name: /Bab 1: Orientasi/i }),
    ).toBeVisible();

    const storyTokens = await page
      .locator("section")
      .first()
      .locator("button")
      .allInnerTexts();
    const sentence = storyTokens.join(" ").trim();
    expect(sentence.length).toBeGreaterThan(10);

    await page.evaluate((text) => {
      (window as unknown as { __MOCK_SPOKEN_TEXT__?: string }).__MOCK_SPOKEN_TEXT__ =
        text;
    }, sentence);

    await page.getByRole("button", { name: /Baca Nyaring/i }).click();
    await expect(page.getByText(/Aku mendengarkan/i)).toBeVisible();
    await page.getByRole("button", { name: /Stop/i }).click();

    const huntLink = page.getByRole("link", { name: /Lanjut Cari Benda/i });
    await expect(huntLink).toBeVisible({ timeout: 10_000 });
    await huntLink.click();

    // 4. Treasure Hunt page & photo upload validation
    await page.waitForURL(/\/play\/hunt\/\d+\/\d+/);
    await expect(page.getByText(/Ayo bantu Jumbo mencari/i)).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles({
      name: "found-item.png",
      mimeType: "image/png",
      buffer: TINY_PNG_BUFFER,
    });

    await expect(
      page.getByRole("heading", { name: "Ketemu!" }),
    ).toBeVisible({ timeout: 10_000 });
    await expect(
      page.getByRole("link", { name: /Bab Berikutnya/i }),
    ).toBeVisible();
  });

  test("draw character directly in-app -> preview -> generate story -> interactive 3D AR mode", async ({
    page,
  }) => {
    await pairAsDemoChild(page);

    await page.getByRole("link", { name: /Foto Gambar/i }).click();
    await page.waitForURL(/\/play\/scan/);

    // Switch to in-app drawing canvas
    await page.getByRole("button", { name: /Gambar di Layar/i }).click();
    const canvas = page.getByLabel("Kanvas gambar karakter");
    await expect(canvas).toBeVisible();

    // Draw a simple character stroke on the canvas
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    const cx = box!.x + box!.width / 2;
    const cy = box!.y + box!.height / 2;
    await page.mouse.move(cx - 40, cy - 30);
    await page.mouse.down();
    await page.mouse.move(cx + 40, cy - 30, { steps: 5 });
    await page.mouse.move(cx + 40, cy + 40, { steps: 5 });
    await page.mouse.move(cx - 40, cy + 40, { steps: 5 });
    await page.mouse.move(cx - 40, cy - 30, { steps: 5 });
    await page.mouse.up();

    // Finish drawing -> goes straight to preview & naming
    await page.getByRole("button", { name: "Selesai Gambar" }).click();
    await expect(
      page.getByRole("heading", { name: /Siapa namanya\?/i }),
    ).toBeVisible({ timeout: 10_000 });

    await page.getByPlaceholder("Nama tokoh").fill("Piko");
    await page.getByRole("button", { name: /Lanjut/i }).click();

    // Lands on AR page with interactive 3D character active by default
    await page.waitForURL(/\/play\/ar\/\d+/, { timeout: 15_000 });
    await expect(page.getByText(/Hai, aku Piko!/i)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Karakter 3D Piko/i }),
    ).toBeVisible();

    // Toggle 3D -> 2D cleanly
    const toggle3d = page.getByRole("button", { name: "3D", exact: true });
    await toggle3d.click();
    await expect(
      page.getByRole("button", { name: "2D", exact: true }),
    ).toBeVisible();
  });
});
