import crypto from "crypto";

const ENCRYPTION_KEY = process.env.API_KEY_ENCRYPTION_SECRET!;

const KEY = crypto
  .createHash("sha256")
  .update(ENCRYPTION_KEY)
  .digest();

const IV_LENGTH = 16;

export function encryptApiKey(apiKey: string) {
  const iv = crypto.randomBytes(IV_LENGTH);

  const cipher = crypto.createCipheriv(
    "aes-256-cbc",
    KEY,
    iv
  );

  const encrypted =
    cipher.update(apiKey, "utf8", "hex") +
    cipher.final("hex");

  return `${iv.toString("hex")}:${encrypted}`;
}

export function decryptApiKey(value: string) {
  const [ivHex, encrypted] = value.split(":");

  const decipher = crypto.createDecipheriv(
    "aes-256-cbc",
    KEY,
    Buffer.from(ivHex, "hex")
  );

  return (
    decipher.update(encrypted, "hex", "utf8") +
    decipher.final("utf8")
  );
}
