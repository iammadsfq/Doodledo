import { expect, test } from "@playwright/test";

test.describe("Parent Web Portal", () => {
  test("signup automatically opens Profil Anak modal and saves child profile", async ({
    page,
  }) => {
    const uniqueEmail = `parent-${Date.now()}@doodledo.test`;

    await page.goto("/parent/login");
    await expect(page.getByRole("link", { name: /Pilih Peran/i })).toBeVisible();
    await page.getByRole("tab", { name: "Daftar" }).click();

    await page.getByLabel("Email").fill(uniqueEmail);
    await page.getByLabel("Kata sandi", { exact: true }).fill("rahasia123");
    await page.getByLabel("Ulangi kata sandi").fill("rahasia123");
    await page.getByRole("button", { name: "Daftar" }).click();

    await page.waitForURL(/\/parent/);

    // Onboarding modal must open automatically after signup
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("heading", { name: /Atur profil anak/i }),
    ).toBeVisible();

    await dialog.getByLabel("Nama panggilan").fill("Nara");
    await dialog.getByRole("button", { name: "5 th" }).click();
    await dialog.getByRole("button", { name: "Simpan" }).click();

    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("button", { name: /Profil Anak: Nara, 5 th/i }),
    ).toBeVisible();

    // Regenerate pairing code on this isolated account
    const regenBtn = page.getByRole("button", { name: "Buat Kode Baru" });
    await regenBtn.click();
    await expect(regenBtn).toBeEnabled();
  });

  test("seeded portal shows gallery, story detail, and literacy progress with search", async ({
    page,
  }) => {
    await page.goto("/parent/login");
    await page.getByLabel("Email").fill("parent@doodledo.demo");
    await page.getByLabel("Kata sandi", { exact: true }).fill("demo1234");
    await page.getByRole("button", { name: "Masuk" }).click();
    await page.waitForURL(/\/parent$/);

    await expect(page.getByText("Kode HP anak")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Profil Anak: Rafa, 6 th/i }),
    ).toBeVisible();

    // Open seeded story detail
    await page.locator('a[href^="/parent/stories/"]').first().click();
    await page.waitForURL(/\/parent\/stories\/\d+/);
    await expect(page.getByText(/Bab 1: Orientasi/i)).toBeVisible();

    // Visit Progres Baca & verify search input works
    await page.getByRole("link", { name: "Progres Baca" }).click();
    await page.waitForURL(/\/parent\/progress/);
    await expect(
      page.getByRole("heading", { name: /Progres baca Rafa/i }),
    ).toBeVisible();

    const searchInput = page.getByPlaceholder("Cari kata perlu latihan...");
    if (await searchInput.isVisible()) {
      await searchInput.fill("tidak-ada-kata-ini");
      await expect(
        page.getByText(/Tidak ada kata yang cocok dengan/i),
      ).toBeVisible();
    }
  });

  test("privacy 3-second hold requires full hold and deletes all child data", async ({
    page,
  }) => {
    const uniqueEmail = `privacy-${Date.now()}@doodledo.test`;

    // Use an isolated parent account so we don't wipe the seeded demo account for other tests
    await page.goto("/parent/login");
    await page.getByRole("tab", { name: "Daftar" }).click();
    await page.getByLabel("Email").fill(uniqueEmail);
    await page.getByLabel("Kata sandi", { exact: true }).fill("rahasia123");
    await page.getByLabel("Ulangi kata sandi").fill("rahasia123");
    await page.getByRole("button", { name: "Daftar" }).click();
    await page.waitForURL(/\/parent/);

    // Save onboarding modal
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Nama panggilan").fill("Bima");
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(dialog).toBeHidden();

    // Navigate to Settings page
    await page.getByRole("link", { name: "Setelan" }).click();
    await page.waitForURL(/\/parent\/privacy/);

    const deleteBtn = page.getByRole("button", {
      name: /Tahan 3 detik untuk menghapus/i,
    });
    await expect(deleteBtn).toBeVisible();

    // Short hold (400ms) must NOT trigger deletion
    const box = await deleteBtn.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(400);
    await page.mouse.up();

    await expect(
      page.getByText(/Seluruh data anak telah dihapus/i),
    ).toBeHidden();

    // Full 3.3s hold MUST trigger deletion (even with tiny pointer drift)
    await page.mouse.down();
    await page.waitForTimeout(1000);
    await page.mouse.move(
      box!.x + box!.width / 2 + 8,
      box!.y + box!.height / 2 + 4,
    );
    await page.waitForTimeout(2400);
    await page.mouse.up();

    await expect(
      page.getByText(/Seluruh data anak telah dihapus/i),
    ).toBeVisible({ timeout: 5000 });
  });
});
