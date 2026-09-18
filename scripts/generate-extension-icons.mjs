import fs from "node:fs";
import path from "node:path";
import { PNG } from "pngjs";

const SIZES = [16, 32, 48, 128];
const ICONS_DIR = path.resolve("extension/icons");

if (!fs.existsSync(ICONS_DIR)) {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
}

function drawIcon(size) {
  const png = new PNG({ width: size, height: size });

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.44;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (size * y + x) << 2;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Background rounded square or circle
      const cornerR = size * 0.22;
      const inX = Math.abs(x - cx) - (cx - cornerR);
      const inY = Math.abs(y - cy) - (cy - cornerR);
      const cornerDist = Math.hypot(Math.max(0, inX), Math.max(0, inY));

      if (cornerDist > cornerR) {
        // Outside rounded icon plate
        png.data[idx] = 0;
        png.data[idx + 1] = 0;
        png.data[idx + 2] = 0;
        png.data[idx + 3] = 0;
        continue;
      }

      // Dark background gradient
      const t = (x + y) / (size * 2);
      const bgR = Math.round(11 + t * 4);
      const bgG = Math.round(15 + t * 4);
      const bgB = Math.round(25 + t * 15);

      // Brain synaptic glow and nodes
      // Nodes normalized locations in [-1, 1]
      const nodes = [
        { nx: 0, ny: -0.6, col: [56, 189, 248] },     // top cyan
        { nx: -0.4, ny: -0.3, col: [96, 165, 250] },  // left upper blue
        { nx: 0.4, ny: -0.3, col: [129, 140, 248] },  // right upper indigo
        { nx: -0.6, ny: 0, col: [56, 189, 248] },     // left mid cyan
        { nx: 0.6, ny: 0, col: [168, 85, 247] },     // right mid purple
        { nx: 0, ny: 0.1, col: [255, 255, 255] },     // center white core
        { nx: -0.3, ny: 0.4, col: [129, 140, 248] },  // left lower
        { nx: 0.3, ny: 0.4, col: [192, 132, 252] },  // right lower
        { nx: 0, ny: 0.65, col: [232, 121, 249] }     // bottom pink
      ];

      let rCol = bgR;
      let gCol = bgG;
      let bCol = bgB;
      let alpha = 255;

      // Draw subtle glow
      if (dist < r) {
        const glowFactor = (1 - dist / r) * 0.4;
        rCol += Math.round(120 * glowFactor);
        gCol += Math.round(100 * glowFactor);
        bCol += Math.round(240 * glowFactor);
      }

      // Check node points
      for (const node of nodes) {
        const nxPx = cx + node.nx * (size * 0.38);
        const nyPx = cy + node.ny * (size * 0.38);
        const ndist = Math.hypot(x - nxPx, y - nyPx);
        const nodeRadius = Math.max(1.2, size * 0.05);

        if (ndist <= nodeRadius) {
          const frac = Math.cos((ndist / nodeRadius) * (Math.PI / 2));
          rCol = Math.round(rCol * (1 - frac) + node.col[0] * frac);
          gCol = Math.round(gCol * (1 - frac) + node.col[1] * frac);
          bCol = Math.round(bCol * (1 - frac) + node.col[2] * frac);
        } else if (ndist < nodeRadius * 2.2) {
          const glow = Math.max(0, 1 - ndist / (nodeRadius * 2.2)) * 0.6;
          rCol = Math.min(255, Math.round(rCol + node.col[0] * glow));
          gCol = Math.min(255, Math.round(gCol + node.col[1] * glow));
          bCol = Math.min(255, Math.round(bCol + node.col[2] * glow));
        }
      }

      // Border outline
      if (cornerDist > cornerR - 1) {
        const bGrad = (cornerDist - (cornerR - 1));
        rCol = Math.round(rCol * (1 - bGrad) + 50 * bGrad);
        gCol = Math.round(gCol * (1 - bGrad) + 70 * bGrad);
        bCol = Math.round(bCol * (1 - bGrad) + 120 * bGrad);
      }

      png.data[idx] = Math.min(255, Math.max(0, rCol));
      png.data[idx + 1] = Math.min(255, Math.max(0, gCol));
      png.data[idx + 2] = Math.min(255, Math.max(0, bCol));
      png.data[idx + 3] = alpha;
    }
  }

  const outPath = path.join(ICONS_DIR, `icon${size}.png`);
  fs.writeFileSync(outPath, PNG.sync.write(png));
  console.log(`Generated ${outPath}`);
}

for (const size of SIZES) {
  drawIcon(size);
}
