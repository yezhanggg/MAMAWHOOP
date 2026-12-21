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
  const res = await fetch(`${API}${path}${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!res.ok) throw new WhoopError(res.status, `${path} -> ${res.status}`);
  return res.json() as Promise<T>;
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

/** Everything the page shows, in one go (6 Whoop requests; the limit is 100 per minute). */
export async function loadDashboard(token: string): Promise<Dashboard> {
  const [profile, body, cycles, recoveries, sleeps] = await Promise.all([
    get<{ first_name?: string; last_name?: string; email?: string }>(token, "/user/profile/basic").catch(() => null),
    // fails harmlessly when the body-measurement permission was not granted
    get<{ max_heart_rate?: number; height_meter?: number; weight_kilogram?: number }>(token, "/user/measurement/body").catch(() => null),
    get<Page<RawCycle>>(token, "/cycle", { limit: "7" }),
    get<Page<RawRecovery>>(token, "/recovery", { limit: "7" }),
    get<Page<RawSleep>>(token, "/activity/sleep", { limit: "20" }),
  ]);

  // A "cycle" is Whoop's day: it starts when she falls asleep and runs until the next sleep.
  const cycle = cycles.records[0] ?? null;
  const recovery = recoveries.records[0] ?? null;

  // One request covers every workout since the oldest of the 7 days (25 is the API's page limit).
  const oldest = cycles.records[cycles.records.length - 1] ?? null;
  const allWorkouts = oldest
    ? (await get<Page<RawWorkout>>(token, "/activity/workout", { limit: "25", start: oldest.start })).records
    : [];
  const startedAt = (w: RawWorkout) => new Date(w.start).getTime();
  const workouts = { records: cycle ? allWorkouts.filter((w) => startedAt(w) >= new Date(cycle.start).getTime()) : [] };

  const mainSleep = sleeps.records.find((s) => !s.nap) ?? null;
  const dayStart = cycle ? new Date(cycle.start).getTime() : Date.now() - 24 * 3600 * 1000;
  const naps: NapData[] = sleeps.records
    .filter((s) => s.nap && new Date(s.start).getTime() >= dayStart)
    .map((s) => ({ start: s.start, end: s.end, tz: s.timezone_offset, totalMin: toSleepMinutes(s) }))
    .reverse();

  // The last 7 days, matched up by Whoop's cycle id.
  const history: DayData[] = cycles.records.map((c, index) => {
    const rec = recoveries.records.find((r) => r.cycle_id === c.id);
    const night = sleeps.records.find((s) => !s.nap && s.cycle_id === c.id);
    const st = night?.score?.stage_summary;
    // a day runs from its own start until the next (newer) day starts
    const from = new Date(c.start).getTime();
    const until = index === 0 ? Infinity : new Date(cycles.records[index - 1].start).getTime();
    return {
      date: night?.end ?? c.start,
      tz: c.timezone_offset,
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
