import { NextRequest, NextResponse } from "next/server";
import { demoDashboard } from "@/lib/demo";
import { SESSION_COOKIE, isConfigured, seal, sessionCookieOptions, unseal, type Session } from "@/lib/session";
import type { ApiResponse } from "@/lib/types";
import { WhoopError, loadDashboard, refreshSession } from "@/lib/whoop";

export const dynamic = "force-dynamic";
// a long history is many Whoop requests in a row; give the function time to finish them
export const maxDuration = 60;

function json(body: ApiResponse, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(req: NextRequest) {
  // how many days of history: 7 for mom's page, up to 180 for the Body Log page
  const asked = Number(req.nextUrl.searchParams.get("days"));
  const days = Number.isFinite(asked) ? Math.min(180, Math.max(7, Math.round(asked))) : 7;

  if (req.nextUrl.searchParams.get("demo") === "1") {
    return json({ status: "ok", demo: true, data: demoDashboard(days) });
  }
  if (!isConfigured()) return json({ status: "setup" });

  let session = unseal(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return json({ status: "login" }, 401);

  let renewed: Session | null = null;
  const signedOut = () => {
    const res = json({ status: "login" }, 401);
    res.cookies.delete(SESSION_COOKIE);
    return res;
  };
  // Whoop replaces the refresh token on every renewal, so the new one must always be saved.
  const withCookie = (res: NextResponse) => {
    if (renewed) res.cookies.set(SESSION_COOKIE, seal(renewed), sessionCookieOptions());
    return res;
  };
  const renew = async () => {
    renewed = await refreshSession(session!);
    session = renewed;
  };

  try {
    if (Date.now() > session.expiresAt - 60_000) await renew();
  } catch (e) {
    if (e instanceof WhoopError && e.status >= 400 && e.status < 500) return signedOut();
    return json({ status: "error", message: "暂时连不上 Whoop，请稍后再试。" }, 502);
  }

  try {
    let data;
    try {
      data = await loadDashboard(session.accessToken, days);
    } catch (e) {
      if (!(e instanceof WhoopError && e.status === 401) || renewed) throw e;
      await renew();
      data = await loadDashboard(session.accessToken, days);
    }
    return withCookie(json({ status: "ok", data }));
  } catch (e) {
    console.error("Whoop data request failed:", e);
    const status = e instanceof WhoopError ? e.status : 0;
    if (status === 401 || status === 400) return signedOut();
    const message =
      status === 429 ? "刷新得太频繁了，请等一分钟再试。" : "暂时连不上 Whoop，请稍后再试。";
    return withCookie(json({ status: "error", message }, 502));
  }
}
