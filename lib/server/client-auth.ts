import { createHash, timingSafeEqual } from "node:crypto";

const AUTH_COOKIE = "tong_client_auth";
const DEFAULT_PASSPHRASE = "I dont even know";

export function getTongPassphrase() {
  return process.env.TONG_CLIENT_PASSWORD ?? DEFAULT_PASSPHRASE;
}

export function createTongAuthToken() {
  const secret = process.env.TONG_AUTH_SECRET ?? getTongPassphrase();
  return createHash("sha256").update(`${getTongPassphrase()}:${secret}`).digest("hex");
}

export function isTongPassphrase(value: string) {
  const expected = Buffer.from(getTongPassphrase());
  const actual = Buffer.from(value.trim());
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function isTongClientAuthorized(request: Request) {
  const token = readCookie(request, AUTH_COOKIE);
  return token === createTongAuthToken();
}

export function tongAuthCookie() {
  return {
    name: AUTH_COOKIE,
    value: createTongAuthToken(),
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14
  };
}

export function clearTongAuthCookie() {
  return {
    name: AUTH_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0
  };
}

function readCookie(request: Request, name: string) {
  const cookie = request.headers.get("cookie") ?? "";
  return cookie
    .split(";")
    .map((entry) => entry.trim())
    .find((entry) => entry.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}
