import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { BASIC_COOKIE, NEXT_COOKIE, STATE_COOKIE, isConfigured, safeHome } from "@/lib/session";
import { authorizeUrl } from "@/lib/whoop";

export const dynamic = "force-dynamic";

const shortLived = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 600,
};

export function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  // ?basic=1 is the automatic retry without the optional body-measurement permission (see the callback route)
  const basic = params.get("basic") === "1";
  // Which page to come back to. It rides in a cookie across the trip to Whoop; only the retry reads it back.
  const home = safeHome(params.get("next") ?? (basic ? req.cookies.get(NEXT_COOKIE)?.value : null));
  if (!isConfigured()) return NextResponse.redirect(new URL(home, req.nextUrl.origin));

  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(authorizeUrl(req.nextUrl.origin, state, !basic));
  res.cookies.set(STATE_COOKIE, state, shortLived);
  res.cookies.set(NEXT_COOKIE, home, shortLived);
  if (basic) res.cookies.set(BASIC_COOKIE, "1", shortLived);
  else res.cookies.delete(BASIC_COOKIE);
  return res;
}
