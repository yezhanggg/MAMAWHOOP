import type { Dashboard, DayData, NapData, ScoreState, SleepData, WorkoutData } from "./types";
import type { Session } from "./session";

const AUTH_URL = "https://api.prod.whoop.com/oauth/oauth2/auth";
const TOKEN_URL = "https://api.prod.whoop.com/oauth/oauth2/token";
const API = "https://api.prod.whoop.com/developer/v2";

/** `offline` is what makes Whoop hand out a refresh token, so mom stays signed in. */
export const SCOPES = [
  "read:recovery",
  "read:cycles",
  "read:sleep",
  "read:workout",
  "read:profile",
  "offline",
];
/** Optional: only used for her personal max heart rate. Login falls back to SCOPES without it. */
export const BODY_SCOPE = "read:body_measurement";

export class WhoopError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function redirectUri(origin: string): string {
  return process.env.WHOOP_REDIRECT_URI || `${origin}/api/auth/callback`;
}

export function authorizeUrl(origin: string, state: string, withBody = true): string {
  const params = new URLSearchParams({
    client_id: process.env.WHOOP_CLIENT_ID!,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: (withBody ? [...SCOPES, BODY_SCOPE] : SCOPES).join(" "),
    state,
  });
  return `${AUTH_URL}?${params}`;
}

async function tokenRequest(body: Record<string, string>): Promise<Session> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      ...body,
      client_id: process.env.WHOOP_CLIENT_ID!,
      client_secret: process.env.WHOOP_CLIENT_SECRET!,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new WhoopError(res.status, `token request failed: ${await res.text()}`);
  const json = await res.json();
  if (!json.access_token || !json.refresh_token) {
    throw new WhoopError(500, "Whoop did not return a refresh token");
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
  };
}

export function exchangeCode(code: string, origin: string): Promise<Session> {
  return tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri(origin) });
}

/** Whoop issues a NEW refresh token every time; the old one stops working. */
export function refreshSession(session: Session): Promise<Session> {
  return tokenRequest({
    grant_type: "refresh_token",
    refresh_token: session.refreshToken,
    scope: "offline",
  });
}

async function get<T>(token: string, path: string, query?: Record<string, string>): Promise<T> {
  const qs = query ? `?${new URLSearchParams(query)}` : "";
  const ask = () => fetch(`${API}${path}${qs}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  let res = await ask();
  // Whoop asked us to slow down, or hiccuped: wait a moment and try once more
  if (res.status === 429 || res.status >= 500) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    res = await ask();
  }
  if (!res.ok) throw new WhoopError(res.status, `${path} -> ${res.status}`);
  return res.json() as Promise<T>;
}

/** Whoop returns at most 25 records a page; this follows `next_token` until `want` are in hand. */
async function getAll<T>(
  token: string,
  path: string,
  query: Record<string, string>,
  want: number,
  // 12 pages of 25 is 300 records: room for 180 days of sleeps with naps, or of workouts
  maxPages = 12,
): Promise<T[]> {
  const limit = String(Math.min(25, want));
  const out: T[] = [];
  let nextToken: string | null | undefined;
  for (let page = 0; page < maxPages && out.length < want; page++) {
    const res = await get<Page<T>>(token, path, { ...query, limit, ...(nextToken ? { nextToken } : {}) });
    out.push(...res.records);
    nextToken = res.next_token;
    if (!nextToken || res.records.length === 0) break;
  }
  return out.slice(0, want === Infinity ? undefined : want);
}

function offsetMs(tz: string): number {
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(tz);
  if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60000;
}
/** Calendar date (YYYY-MM-DD) on the wearer's own clock. */
function localDay(iso: string, tz: string, shiftHours = 0): string {
  return new Date(new Date(iso).getTime() + offsetMs(tz) + shiftHours * 3600000).toISOString().slice(0, 10);
}

/* ---- Raw Whoop API v2 shapes (only the fields we use) ---- */

interface Page<T> {
  records: T[];
  next_token?: string | null;
}
interface RawCycle {
  id: number;
  start: string;
  end: string | null;
  timezone_offset: string;
  score_state: string;
  score: { strain: number; kilojoule: number; average_heart_rate: number; max_heart_rate: number } | null;
}
interface RawRecovery {
  cycle_id: number;
  score_state: string;
  score: {
    user_calibrating: boolean;
    recovery_score: number;
    resting_heart_rate: number;
    hrv_rmssd_milli: number;
    spo2_percentage?: number | null;
    skin_temp_celsius?: number | null;
  } | null;
}
interface RawSleep {
  id: string;
  cycle_id?: number;
  start: string;
  end: string;
  timezone_offset: string;
  nap: boolean;
  score_state: string;
  score: {
    stage_summary: {
      total_in_bed_time_milli: number;
      total_awake_time_milli: number;
      total_no_data_time_milli?: number;
      total_light_sleep_time_milli: number;
      total_slow_wave_sleep_time_milli: number;
      total_rem_sleep_time_milli: number;
      sleep_cycle_count?: number;
      disturbance_count: number;
    };
    sleep_needed: {
      baseline_milli: number;
      need_from_sleep_debt_milli: number;
      need_from_recent_strain_milli: number;
      need_from_recent_nap_milli: number;
    };
    respiratory_rate?: number | null;
    sleep_performance_percentage?: number | null;
    sleep_efficiency_percentage?: number | null;
    sleep_consistency_percentage?: number | null;
  } | null;
}
interface RawWorkout {
  id: string;
  start: string;
  end: string;
  timezone_offset: string;
  sport_name?: string;
  score_state: string;
  score: {
    strain: number;
    average_heart_rate: number;
    max_heart_rate: number;
    kilojoule: number;
    distance_meter?: number | null;
    altitude_gain_meter?: number | null;
    zone_durations?: {
      zone_zero_milli?: number | null;
      zone_one_milli?: number | null;
      zone_two_milli?: number | null;
      zone_three_milli?: number | null;
      zone_four_milli?: number | null;
      zone_five_milli?: number | null;
    } | null;
  } | null;
}

const state = (s: string): ScoreState =>
  s === "SCORED" ? "scored" : s === "PENDING_SCORE" ? "pending" : "unscorable";
const mins = (milli: number) => Math.round(milli / 60000);
const kcal = (kilojoule: number) => Math.round(kilojoule / 4.184);
const num = (n: number | null | undefined) => (typeof n === "number" ? n : null);

function toSleepMinutes(s: RawSleep): number | null {
  const st = s.score?.stage_summary;
  if (!st) return null;
  return mins(
    st.total_light_sleep_time_milli + st.total_slow_wave_sleep_time_milli + st.total_rem_sleep_time_milli,
  );
}

function toSleep(s: RawSleep): SleepData {
  const st = s.score?.stage_summary;
  const need = s.score?.sleep_needed;
  return {
    state: state(s.score_state),
    start: s.start,
    end: s.end,
    tz: s.timezone_offset,
    totalMin: toSleepMinutes(s),
    inBedMin: st ? mins(st.total_in_bed_time_milli) : null,
    noDataMin: st ? mins(st.total_no_data_time_milli ?? 0) : null,
    awakeMin: st ? mins(st.total_awake_time_milli) : null,
    lightMin: st ? mins(st.total_light_sleep_time_milli) : null,
    deepMin: st ? mins(st.total_slow_wave_sleep_time_milli) : null,
    remMin: st ? mins(st.total_rem_sleep_time_milli) : null,
    neededMin: need
      ? mins(
          need.baseline_milli +
            need.need_from_sleep_debt_milli +
            need.need_from_recent_strain_milli +
            need.need_from_recent_nap_milli,
        )
      : null,
    performance: num(s.score?.sleep_performance_percentage),
    efficiency: num(s.score?.sleep_efficiency_percentage),
    consistency: num(s.score?.sleep_consistency_percentage),
    sleepCycles: num(st?.sleep_cycle_count),
    needBaselineMin: need ? mins(need.baseline_milli) : null,
    needDebtMin: need ? mins(need.need_from_sleep_debt_milli) : null,
    needStrainMin: need ? mins(need.need_from_recent_strain_milli) : null,
    needNapMin: need ? mins(need.need_from_recent_nap_milli) : null,
    respiratoryRate: num(s.score?.respiratory_rate),
    disturbances: st ? st.disturbance_count : null,
  };
}

function toWorkout(w: RawWorkout): WorkoutData {
  const z = w.score?.zone_durations;
  return {
    id: w.id,
    sport: w.sport_name || "activity",
    start: w.start,
    end: w.end,
    tz: w.timezone_offset,
    durationMin: mins(new Date(w.end).getTime() - new Date(w.start).getTime()),
    state: state(w.score_state),
    strain: num(w.score?.strain),
    kcal: w.score ? kcal(w.score.kilojoule) : null,
    avgHeartRate: num(w.score?.average_heart_rate),
    maxHeartRate: num(w.score?.max_heart_rate),
    distanceMeter: num(w.score?.distance_meter),
    altitudeGainMeter: num(w.score?.altitude_gain_meter),
    zonesMin: z
      ? [
          z.zone_zero_milli,
          z.zone_one_milli,
          z.zone_two_milli,
          z.zone_three_milli,
          z.zone_four_milli,
          z.zone_five_milli,
        ].map((m) => mins(m ?? 0))
      : null,
  };
}

/**
 * Everything the pages show, in one go.
 * 7 days (mom's page) costs 6 Whoop requests. More days means more pages of 25:
 * 120 days is about 25 requests, 180 about 35. Whoop's limit is 100 a minute.
 */
export async function loadDashboard(token: string, days = 7): Promise<Dashboard> {
  const deep = days > 7;
  const since = new Date(Date.now() - (days + 2) * 24 * 3600 * 1000).toISOString();
  const [profile, body, cycleList, recoveryList, sleepList, deepWorkouts] = await Promise.all([
    get<{ first_name?: string; last_name?: string; email?: string }>(token, "/user/profile/basic").catch(() => null),
    // fails harmlessly when the body-measurement permission was not granted
    get<{ max_heart_rate?: number; height_meter?: number; weight_kilogram?: number }>(token, "/user/measurement/body").catch(() => null),
    // past 7 days, everything is asked for over the same window, so the oldest days are complete too
    getAll<RawCycle>(token, "/cycle", deep ? { start: since } : {}, days),
    getAll<RawRecovery>(token, "/recovery", deep ? { start: since } : {}, days),
    deep
      ? getAll<RawSleep>(token, "/activity/sleep", { start: since }, Infinity)
      : getAll<RawSleep>(token, "/activity/sleep", {}, 20),
    deep ? getAll<RawWorkout>(token, "/activity/workout", { start: since }, Infinity) : null,
  ]);
  const cycles = { records: cycleList };
  const recoveries = { records: recoveryList };
  const sleeps = { records: sleepList };

  // A "cycle" is Whoop's day: it starts when she falls asleep and runs until the next sleep.
  const cycle = cycles.records[0] ?? null;
  const recovery = recoveries.records[0] ?? null;

  // For 7 days, one request covers every workout since the oldest day (25 is the API's page limit).
  const oldest = cycles.records[cycles.records.length - 1] ?? null;
  const allWorkouts =
    deepWorkouts ??
    (oldest
      ? (await get<Page<RawWorkout>>(token, "/activity/workout", { limit: "25", start: oldest.start })).records
      : []);
  const startedAt = (w: RawWorkout) => new Date(w.start).getTime();
  const workouts = { records: cycle ? allWorkouts.filter((w) => startedAt(w) >= new Date(cycle.start).getTime()) : [] };

  const mainSleep = sleeps.records.find((s) => !s.nap) ?? null;
  const dayStart = cycle ? new Date(cycle.start).getTime() : Date.now() - 24 * 3600 * 1000;
  const naps: NapData[] = sleeps.records
    .filter((s) => s.nap && new Date(s.start).getTime() >= dayStart)
    .map((s) => ({ start: s.start, end: s.end, tz: s.timezone_offset, totalMin: toSleepMinutes(s) }))
    .reverse();

  // Day by day, matched up by Whoop's cycle id.
  const history: DayData[] = cycles.records.map((c, index) => {
    const rec = recoveries.records.find((r) => r.cycle_id === c.id);
    const night = sleeps.records.find((s) => !s.nap && s.cycle_id === c.id);
    const st = night?.score?.stage_summary;
    // a day runs from its own start until the next (newer) day starts
    const from = new Date(c.start).getTime();
    const until = index === 0 ? Infinity : new Date(cycles.records[index - 1].start).getTime();
    const napMilli = sleeps.records
      .filter((s) => s.nap && new Date(s.start).getTime() >= from && new Date(s.start).getTime() < until)
      .reduce((sum, s) => sum + (toSleepMinutes(s) ?? 0), 0);
    const need = night?.score?.sleep_needed;
    return {
      date: night?.end ?? c.start,
      tz: c.timezone_offset,
      // a day belongs to the date of waking up; with no sleep on record, six hours after it began
      day: night ? localDay(night.end, night.timezone_offset) : localDay(c.start, c.timezone_offset, 6),
      spo2: num(rec?.score?.spo2_percentage),
      skinTemp: num(rec?.score?.skin_temp_celsius),
      kcal: c.score ? kcal(c.score.kilojoule) : null,
      avgHeartRate: num(c.score?.average_heart_rate),
      maxHeartRate: num(c.score?.max_heart_rate),
      respiratoryRate: num(night?.score?.respiratory_rate),
      sleepEfficiency: num(night?.score?.sleep_efficiency_percentage),
      sleepConsistency: num(night?.score?.sleep_consistency_percentage),
      sleepStart: night?.start ?? null,
      sleepEnd: night?.end ?? null,
      sleepNeededMin: need
        ? mins(
            need.baseline_milli +
              need.need_from_sleep_debt_milli +
              need.need_from_recent_strain_milli +
              need.need_from_recent_nap_milli,
          )
        : null,
      inBedMin: st ? mins(st.total_in_bed_time_milli) : null,
      disturbances: st ? st.disturbance_count : null,
      napMin: napMilli > 0 ? napMilli : null,
      recovery: rec?.score ? Math.round(rec.score.recovery_score) : null,
      sleepMin: night ? toSleepMinutes(night) : null,
      sleepPerformance: num(night?.score?.sleep_performance_percentage),
      strain: num(c.score?.strain),
      restingHeartRate: rec?.score ? Math.round(rec.score.resting_heart_rate) : null,
      hrv: rec?.score ? Math.round(rec.score.hrv_rmssd_milli) : null,
      stages: st
        ? {
            light: mins(st.total_light_sleep_time_milli),
            deep: mins(st.total_slow_wave_sleep_time_milli),
            rem: mins(st.total_rem_sleep_time_milli),
            awake: mins(st.total_awake_time_milli),
          }
        : null,
      workouts: allWorkouts
        .filter((w) => startedAt(w) >= from && startedAt(w) < until)
        .map(toWorkout)
        .reverse(),
    };
  });

  const rs = recovery?.score ?? null;
  const cs = cycle?.score ?? null;

  return {
    name: profile?.first_name ?? null,
    profile: {
      firstName: profile?.first_name ?? null,
      lastName: profile?.last_name ?? null,
      email: profile?.email ?? null,
      heightMeter: num(body?.height_meter),
      weightKg: num(body?.weight_kilogram),
      maxHeartRate: num(body?.max_heart_rate),
    },
    fetchedAt: new Date().toISOString(),
    recovery: {
      state: recovery ? state(recovery.score_state) : "none",
      isToday: Boolean(recovery && cycle && recovery.cycle_id === cycle.id),
      calibrating: Boolean(rs?.user_calibrating),
      score: rs ? Math.round(rs.recovery_score) : null,
      restingHeartRate: rs ? Math.round(rs.resting_heart_rate) : null,
      hrv: rs ? Math.round(rs.hrv_rmssd_milli) : null,
      spo2: num(rs?.spo2_percentage),
      skinTemp: num(rs?.skin_temp_celsius),
    },
    strain: {
      state: cycle ? state(cycle.score_state) : "none",
      strain: num(cs?.strain),
      kcal: cs ? kcal(cs.kilojoule) : null,
      avgHeartRate: num(cs?.average_heart_rate),
      maxHeartRate: num(cs?.max_heart_rate),
      personalMaxHeartRate: num(body?.max_heart_rate),
      dayStart: cycle?.start ?? null,
      tz: cycle?.timezone_offset ?? "+00:00",
    },
    sleep: mainSleep ? toSleep(mainSleep) : null,
    naps,
    workouts: workouts.records.map(toWorkout).reverse(),
    history,
  };
}
