import { expect, test } from "@playwright/test";
import { PNG } from "pngjs";

test("renders a nonblank graph and activates nodes from chat", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByText("Second Brain").first()).toBeVisible();
  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible();
  await expect.poll(() => screenshotHasLitPixels(canvas)).toBe(true);

  await page.getByPlaceholder("Ask a follow up...").fill("What were Alpha Project decisions and action items?");
  await page.getByLabel("Send query").click();

  await expect(page.getByText("The strongest memory").last()).toBeVisible();
  await expect(page.getByText("Estimated total").last()).toBeVisible();
});

async function screenshotHasLitPixels(locator: import("@playwright/test").Locator) {
  const png = PNG.sync.read(await locator.screenshot());
  let lit = 0;
  for (let index = 0; index < png.data.length; index += 4) {
    const red = png.data[index];
    const green = png.data[index + 1];
    const blue = png.data[index + 2];
    const alpha = png.data[index + 3];
    if (alpha > 0 && red + green + blue > 55) {
      lit += 1;
    }
    if (lit > 500) {
      return true;
    }
  }
  return false;
}
