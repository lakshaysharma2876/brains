import { expect, test } from "@playwright/test";
import { PNG } from "pngjs";

test.describe.configure({ mode: "serial" });

test("renders a nonblank graph and activates nodes from an imported source", async ({ page }) => {
  await unlockTong(page);
  await page.request.post("/api/brain/import", {
    data: {
      name: "client-beta-note.txt",
      content:
        "Client Beta asked Krishna to prepare a pricing proposal, legal summary, project scope, and operations handoff. ".repeat(35),
      sourceType: "text"
    }
  });

  await page.goto("/");

  await expect(page.getByText("Tony G").first()).toBeVisible();
  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => screenshotHasLitPixels(canvas), { timeout: 30_000 }).toBe(true);

  await page.getByPlaceholder("Ask about indexed email memory...").fill("What did Client Beta ask Krishna to prepare?");
  await page.getByLabel("Send query").click();

  await expect(page.getByText("Client Beta").last()).toBeVisible();
  await expect(page.getByText("Estimated total")).toHaveCount(0);
});

test("client share view exposes chat, sources, datasets, filters, and new chat without cost UI", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Top navigation controls are desktop-only in this layout.");
  await unlockTong(page);
  await page.goto("/client/tong");

  await expect(page.getByText("Tony G").first()).toBeVisible();
  await expect(page.getByText("Gmail Export").first()).toBeVisible();
  await expect(page.getByPlaceholder("Ask about indexed email memory...")).toBeVisible();
  await expect(page.getByRole("button", { name: /All clusters/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Cost" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Client link" })).toHaveCount(0);
  await expect(page.getByText("Estimated total")).toHaveCount(0);
  await expect(page.getByText(/Drop or import/i)).toHaveCount(0);

  await page.getByLabel("Hide sources").click();
  await expect(page.getByText("Gmail Export").first()).toBeHidden();
  await page.getByLabel("Show sources").click();
  await expect(page.getByText("Gmail Export").first()).toBeVisible();

  await expect(page.locator(".brain-shell")).toHaveAttribute("data-theme", "light");
  await page.getByLabel("Switch to dark theme").click();
  await expect(page.locator(".brain-shell")).toHaveAttribute("data-theme", "dark");
  await page.getByLabel("Switch to light theme").click();
  await expect(page.locator(".brain-shell")).toHaveAttribute("data-theme", "light");

  await page.getByLabel("Expand chat").click();
  await expect(page.getByLabel("Collapse chat")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
    .toBe(true);

  await page.getByRole("button", { name: "Datasets" }).click();
  await expect(page.getByText("Real source files, visual sample, and cluster labels.")).toBeVisible();
  await expect(page.getByText("Embedded chunks", { exact: true })).toBeVisible();
  await expect(page.getByText(/markup/i)).toHaveCount(0);
  await expect(page.getByText(/30%/)).toHaveCount(0);
  await expect(page.getByText(/Cost:/)).toHaveCount(0);
  await expect(page.getByText("Want to train your own Second Brain?")).toBeVisible();

  await page.getByRole("button", { name: "Graph" }).click();
  await expect(page.getByText("Dataset view")).toBeHidden();

  await page.getByLabel("Search sources").click();
  await page.getByPlaceholder("Search sources, titles, tags...").fill("set3");
  await expect(page.getByText("set3.mbox")).toBeVisible();

  await page.getByPlaceholder("Ask about indexed email memory...").fill("What is Do What U Luv?");
  await page.getByRole("button", { name: "New" }).click();
  await expect(page.getByPlaceholder("Ask about indexed email memory...")).toHaveValue("");
});

test("buy page shows packages and prepares an intake request", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Landing page smoke test only needs one viewport.");
  await page.goto("/buy");

  await expect(page.getByRole("heading", { name: /Train a private AI brain/i })).toBeVisible();
  await expect(page.getByText("Packages by data size")).toBeVisible();
  await expect(page.getByText("Growth Brain")).toBeVisible();

  await page.getByLabel("Your name").fill("Test Client");
  await page.getByLabel("Email").fill("client@example.com");
  await page.getByLabel("What should the brain learn?").fill("Gmail and Outlook archive for a private team brain.");
  await page.getByRole("button", { name: "Send request" }).click();

  await expect(page.getByText("Request prepared")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open email draft" })).toHaveAttribute("href", /mailto:krishna@themisty\.com/);
});

test("admin portal lists Tong and prepares pipeline command", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Admin portal smoke test only needs one viewport.");
  await page.goto("/admin");

  await expect(page.getByText("Misty Second Brain Admin")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tong Guan" })).toBeVisible();
  await expect(page.getByText("Training pipeline")).toBeVisible();
  await expect(page.getByText("Owner-only costs")).toBeVisible();

  await page.getByRole("button", { name: "Start pipeline" }).click();
  await expect(page.getByText("Pipeline prepared")).toBeVisible();
  await expect(page.getByText(/npm run ingest:tong-guan/)).toBeVisible();
});

test("client guide renders simple instructions", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Guide smoke test only needs one viewport.");
  await unlockTong(page);
  await page.goto("/client/tong/guide");

  await expect(page.getByRole("heading", { name: "How to use Tony G" })).toBeVisible();
  await expect(page.getByText("Ask a question")).toBeVisible();
  await expect(page.getByText("Request new training")).toBeVisible();
  await expect(page.getByText("krishna@themisty.com")).toBeVisible();
});

test("Tong client route requires the passphrase before loading memory", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Auth smoke test only needs one viewport.");
  await page.goto("/client/tong");

  await expect(page.getByText("Tong's second brain")).toBeVisible();
  await page.getByPlaceholder("Passphrase").fill("I dont even know");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("Gmail Export").first()).toBeVisible();
});

async function screenshotHasLitPixels(locator: import("@playwright/test").Locator) {
  const dataUrl = await locator.evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL("image/png"));
  const png = PNG.sync.read(Buffer.from(dataUrl.split(",")[1] ?? "", "base64"));
  let lit = 0;
  for (let index = 0; index < png.data.length; index += 4) {
    const red = png.data[index];
    const green = png.data[index + 1];
    const blue = png.data[index + 2];
    const alpha = png.data[index + 3];
    if (alpha > 0 && red + green + blue > 35) {
      lit += 1;
    }
    if (lit > 120) {
      return true;
    }
  }
  return false;
}

async function unlockTong(page: import("@playwright/test").Page) {
  const response = await page.request.post("/api/client-auth", {
    data: { passphrase: "I dont even know" }
  });
  expect(response.ok()).toBe(true);
}
