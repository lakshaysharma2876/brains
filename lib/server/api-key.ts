import crypto from "crypto";

const ENCRYPTION_KEY = "156782901600e7946a9f86dd8ab1b9ace591978ee3c9be4181997166881dd5a9";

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
