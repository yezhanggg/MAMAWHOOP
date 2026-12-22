import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * The Whoop tokens live in an encrypted, httpOnly cookie on mom's phone.
 * No database is needed, and the tokens are never readable by page scripts.
 */
export const SESSION_COOKIE = "mw_session";
export const STATE_COOKIE = "mw_oauth_state";
export const BASIC_COOKIE = "mw_oauth_basic";
export const NEXT_COOKIE = "mw_oauth_next";

/** Pages a login or logout may return to. Anything else falls back to "/". */
const HOMES = ["/", "/ye"];
export function safeHome(path: string | null | undefined): string {
  return path && HOMES.includes(path) ? path : "/";
}
const ONE_YEAR = 60 * 60 * 24 * 365;

export interface Session {
  accessToken: string;
  refreshToken: string;
  /** epoch milliseconds */
  expiresAt: number;
}

function key(): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return createHash("sha256").update(secret).digest();
}

export function seal(session: Session): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(session), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function unseal(value: string | undefined): Session | null {
  if (!value) return null;
  try {
    const raw = Buffer.from(value, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const text = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    const s = JSON.parse(text) as Session;
    if (!s.accessToken || !s.refreshToken) return null;
    return s;
  } catch {
    return null;
  }
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: ONE_YEAR,
  };
}

export function isConfigured(): boolean {
  return Boolean(
    process.env.WHOOP_CLIENT_ID && process.env.WHOOP_CLIENT_SECRET && process.env.SESSION_SECRET,
  );
}
