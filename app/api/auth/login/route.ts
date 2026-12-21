import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { STATE_COOKIE, isConfigured } from "@/lib/session";
import { authorizeUrl } from "@/lib/whoop";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  if (!isConfigured()) return NextResponse.redirect(new URL("/", req.nextUrl.origin));
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(authorizeUrl(req.nextUrl.origin, state));
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
