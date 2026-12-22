import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, safeHome } from "@/lib/session";

export const dynamic = "force-dynamic";

export function POST(req: NextRequest) {
  const home = safeHome(req.nextUrl.searchParams.get("next"));
  const res = NextResponse.redirect(new URL(home, req.nextUrl.origin), 303);
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
