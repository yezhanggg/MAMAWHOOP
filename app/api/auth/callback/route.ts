import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, STATE_COOKIE, isConfigured, seal, sessionCookieOptions } from "@/lib/session";
import { exchangeCode } from "@/lib/whoop";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const fail = (reason: string) => {
    const res = NextResponse.redirect(new URL(`/?error=${reason}`, origin));
    res.cookies.delete(STATE_COOKIE);
    return res;
  };
  if (!isConfigured()) return fail("setup");

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const expected = req.cookies.get(STATE_COOKIE)?.value;
  if (req.nextUrl.searchParams.get("error")) return fail("denied");
  if (!code || !state || !expected || state !== expected) return fail("state");

  try {
    const session = await exchangeCode(code, origin);
    const res = NextResponse.redirect(new URL("/", origin));
    res.cookies.set(SESSION_COOKIE, seal(session), sessionCookieOptions());
    res.cookies.delete(STATE_COOKIE);
    return res;
  } catch (e) {
    console.error("Whoop login failed:", e);
    return fail("token");
  }
}
