import { createReadStream, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const input =
  process.argv[2] ??
  "/Volumes/External 1/Second Brain Clients/Tong Dats/set3.mbox";
const output = resolve(process.argv[3] ?? "data/sample-tong-dats.mbox");
const maxMessages = Number(process.argv[4] ?? 25);

if (!existsSync(input)) {
  console.error(`Input not found: ${input}`);
  process.exit(1);
}

mkdirSync(dirname(output), { recursive: true });

let buffer = "";
let messages = [];
let resolved = false;

const stream = createReadStream(input, { encoding: "utf8", highWaterMark: 512 * 1024 });

stream.on("data", (chunk) => {
  if (resolved) {
    return;
  }

  buffer += chunk;
  const parts = buffer.split(/\n(?=From [^\n]+\n)/g);
  buffer = parts.pop() ?? "";
  messages.push(...parts.filter(Boolean));

  if (messages.length >= maxMessages) {
    resolved = true;
    stream.destroy();
    writeSample();
  }
});

stream.on("end", () => {
  if (!resolved) {
    messages.push(buffer);
    writeSample();
  }
});

stream.on("error", (error) => {
  if (!resolved && error.name !== "AbortError") {
    console.error(error);
    process.exit(1);
  }
});

function writeSample() {
  const sample = messages.slice(0, maxMessages).join("\n");
  writeFileSync(output, sample, "utf8");
  console.log(`Wrote ${Math.min(messages.length, maxMessages)} messages to ${output}`);
}
