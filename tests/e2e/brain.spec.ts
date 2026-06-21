import { expect, test } from "@playwright/test";
import { PNG } from "pngjs";

test.describe.configure({ mode: "serial" });

test("renders a nonblank graph and activates nodes from an imported source", async ({ page }) => {
  await page.request.post("/api/brain/import", {
    data: {
      name: "client-beta-note.txt",
      content:
        "Client Beta asked Krishna to prepare a pricing proposal, legal summary, project scope, and operations handoff. ".repeat(35),
      sourceType: "text"
    }
  });

  await page.goto("/");

  await expect(page.getByText("Second Brain").first()).toBeVisible();
  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => screenshotHasLitPixels(canvas), { timeout: 30_000 }).toBe(true);

  await page.getByPlaceholder("Ask about indexed email memory...").fill("What did Client Beta ask Krishna to prepare?");
  await page.getByLabel("Send query").click();

  await expect(page.getByText("Client Beta").last()).toBeVisible();
  await expect(page.getByText("Estimated total").last()).toBeVisible();
});

test("client share view exposes chat, sources, datasets, cost, filters, and new chat", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Top navigation controls are desktop-only in this layout.");
  await page.goto("/client/tong");

  await expect(page.getByText("Tong Guan AI").first()).toBeVisible();
  await expect(page.getByText("Tong Guan Gmail Export").first()).toBeVisible();
  await expect(page.getByPlaceholder("Ask about indexed email memory...")).toBeVisible();
  await expect(page.getByRole("button", { name: /All clusters/ })).toBeVisible();

  await page.getByRole("button", { name: "Datasets" }).click();
  await expect(page.getByText("Real source files, visual sample, and cluster labels.")).toBeVisible();
  await expect(page.getByText("Embedded chunks", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Cost" }).click();
  await expect(page.getByText("Estimated query usage and model pricing.")).toBeVisible();
  await expect(page.getByText("Latest estimate")).toBeVisible();
  await expect(page.getByText(/markup/i)).toHaveCount(0);
  await expect(page.getByText(/30%/)).toHaveCount(0);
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
