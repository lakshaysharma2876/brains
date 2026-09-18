import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";

const ICONS_DIR = path.resolve("extension/icons");
if (!fs.existsSync(ICONS_DIR)) {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
}

// Read original apple-touch-icon.png
const srcBuffer = fs.readFileSync("app/apple-touch-icon.png");
const src = PNG.sync.read(srcBuffer);

/**
 * High-quality area-averaging downsampler with sub-pixel sampling
 */
function renderSmoothIcon(targetSize, mode = "dark-plate") {
  const dst = new PNG({ width: targetSize, height: targetSize });
  const scaleX = src.width / targetSize;
  const scaleY = src.height / targetSize;

  const cx = targetSize / 2;
  const cy = targetSize / 2;
  const cornerR = targetSize * 0.22;

  for (let y = 0; y < targetSize; y++) {
    for (let x = 0; x < targetSize; x++) {
      const dstIdx = (y * targetSize + x) << 2;

      // Check rounded corner plate clipping with antialiasing
      let plateAlpha = 1.0;
      if (mode === "dark-plate") {
        const inX = Math.abs(x + 0.5 - cx) - (cx - cornerR);
        const inY = Math.abs(y + 0.5 - cy) - (cy - cornerR);
        const cornerDist = Math.hypot(Math.max(0, inX), Math.max(0, inY));
        if (cornerDist > cornerR + 0.5) {
          dst.data[dstIdx] = 0;
          dst.data[dstIdx + 1] = 0;
          dst.data[dstIdx + 2] = 0;
          dst.data[dstIdx + 3] = 0;
          continue;
        } else if (cornerDist > cornerR - 0.5) {
          plateAlpha = Math.max(0, Math.min(1, cornerR + 0.5 - cornerDist));
        }
      }

      // Sample source pixel area with 3x3 grid
      let totalLuminance = 0;
      let samples = 0;

      for (let sy = 0; sy < 3; sy++) {
        for (let sx = 0; sx < 3; sx++) {
          const sampleSrcX = Math.min(src.width - 1, Math.max(0, (x + (sx + 0.5) / 3) * scaleX));
          const sampleSrcY = Math.min(src.height - 1, Math.max(0, (y + (sy + 0.5) / 3) * scaleY));

          const px = Math.floor(sampleSrcX);
          const py = Math.floor(sampleSrcY);
          const srcIdx = (py * src.width + px) << 2;

          const r = src.data[srcIdx];
          const g = src.data[srcIdx + 1];
          const b = src.data[srcIdx + 2];
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
          totalLuminance += lum;
          samples++;
        }
      }

      const avgLum = totalLuminance / samples; // 0 = dark pebble, 1 = light background

      if (mode === "dark-plate") {
        // Inverted: white pebbles on dark #0a0f1d background
        const shapeIntensity = Math.max(0, Math.min(1, (0.94 - avgLum) / 0.88));

        // Smooth color interpolation
        const bgR = 10, bgG = 15, bgB = 26;
        const fgR = 250, fgG = 250, fgB = 252;

        dst.data[dstIdx] = Math.round(bgR + (fgR - bgR) * shapeIntensity);
        dst.data[dstIdx + 1] = Math.round(bgG + (fgG - bgG) * shapeIntensity);
        dst.data[dstIdx + 2] = Math.round(bgB + (fgB - bgB) * shapeIntensity);
        dst.data[dstIdx + 3] = Math.round(255 * plateAlpha);
      } else if (mode === "transparent-dark") {
        // Dark pebbles on transparent background
        const shapeIntensity = Math.max(0, Math.min(1, (0.94 - avgLum) / 0.88));
        dst.data[dstIdx] = 16;
        dst.data[dstIdx + 1] = 22;
        dst.data[dstIdx + 2] = 20;
        dst.data[dstIdx + 3] = Math.round(255 * shapeIntensity);
      } else if (mode === "transparent-white") {
        // White pebbles on transparent background
        const shapeIntensity = Math.max(0, Math.min(1, (0.94 - avgLum) / 0.88));
        dst.data[dstIdx] = 248;
        dst.data[dstIdx + 1] = 250;
        dst.data[dstIdx + 2] = 252;
        dst.data[dstIdx + 3] = Math.round(255 * shapeIntensity);
      }
    }
  }

  return dst;
}

const sizes = [16, 32, 48, 128];
for (const size of sizes) {
  // 1. Dark plate icons for manifest/toolbar
  const darkPlate = renderSmoothIcon(size, "dark-plate");
  fs.writeFileSync(path.join(ICONS_DIR, `icon${size}.png`), PNG.sync.write(darkPlate));

  // 2. Transparent white pebble icons
  const transWhite = renderSmoothIcon(size, "transparent-white");
  fs.writeFileSync(path.join(ICONS_DIR, `icon${size}-white.png`), PNG.sync.write(transWhite));

  // 3. Transparent dark pebble icons
  const transDark = renderSmoothIcon(size, "transparent-dark");
  fs.writeFileSync(path.join(ICONS_DIR, `icon${size}-dark.png`), PNG.sync.write(transDark));
}

// Write high-res logo
const logo128 = renderSmoothIcon(128, "dark-plate");
fs.writeFileSync(path.join(ICONS_DIR, `brain-logo.png`), PNG.sync.write(logo128));

console.log("Generated supersampled smooth icons successfully!");
