import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { BASIC_COOKIE, STATE_COOKIE, isConfigured } from "@/lib/session";
import { authorizeUrl } from "@/lib/whoop";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  if (!isConfigured()) return NextResponse.redirect(new URL("/", req.nextUrl.origin));
  const state = randomBytes(16).toString("hex");
  // ?basic=1 leaves out the optional body-measurement permission (see the callback route)
  const basic = req.nextUrl.searchParams.get("basic") === "1";
  const res = NextResponse.redirect(authorizeUrl(req.nextUrl.origin, state, !basic));
  if (basic) res.cookies.set(BASIC_COOKIE, "1", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600 });
  else res.cookies.delete(BASIC_COOKIE);
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
