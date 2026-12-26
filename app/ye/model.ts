/**
 * Body Log: the data model behind the /ye page.
 * One definition per reading (name, unit, digits, good direction, note) so the
 * cards, the inspector and the charts all agree.
 */
import type { DayData } from "@/lib/types";

/* ---------- colour (mirrors the tokens in bodylog.css, for SVG) ---------- */

export const C = {
  bg: "#070908",
  surface: "#0d100f",
  raised: "#141817",
  grid: "#1b201f",
  axis: "#2b3130",
  ink: "#f2f1ea",
  ink2: "#b7b6ab",
  ink3: "#7f7e76",
  green: "#00c47f",
  greenHi: "#61e8a8",
  yellow: "#f3c530",
  yellowHi: "#f9dd73",
  red: "#ed4042",
  redHi: "#ff7a73",
  violet: "#7970d5",
  violetHi: "#afacff",
  cyan: "#0ca3be",
  cyanHi: "#5cd0ea",
} as const;

/** Sleep stages share the violet hue; brighter means deeper. */
export const STAGES = [
  { id: "deep", name: "Deep", color: "#a9a5ff" },
  { id: "rem", name: "REM", color: "#7970d5" },
  { id: "light", name: "Light", color: "#534a9c" },
  { id: "awake", name: "Awake", color: "#4a514f" },
] as const;

/** Heart-rate zones 1-5 are the cyan ramp; zone 0 (below zone 1) stays neutral. */
export const HR_ZONES = ["#39403e", "#095d6c", "#0b7f94", "#0ca3be", "#51c6e0", "#94e6fb"];

export type Zone = "green" | "yellow" | "red";
export const ZONES: Record<Zone, { name: string; range: string; base: string; hi: string; advice: string }> = {
  green: {
    name: "Primed",
    range: "67–100",
    base: C.green,
    hi: C.greenHi,
    advice: "Ready to push",
  },
  yellow: {
    name: "Steady",
    range: "34–66",
    base: C.yellow,
    hi: C.yellowHi,
    advice: "Train as usual",
  },
  red: {
    name: "Run down",
    range: "0–33",
    base: C.red,
    hi: C.redHi,
    advice: "Take it easy",
  },
};
export const zoneOf = (recovery: number): Zone => (recovery >= 67 ? "green" : recovery >= 34 ? "yellow" : "red");

export const STRAIN_BANDS = [
  { name: "Light", from: 0, color: "#0b7f94" },
  { name: "Moderate", from: 10, color: "#0ca3be" },
  { name: "Strenuous", from: 14, color: "#51c6e0" },
  { name: "All out", from: 18, color: "#94e6fb" },
];
export const strainBand = (strain: number) => [...STRAIN_BANDS].reverse().find((b) => strain >= b.from) ?? STRAIN_BANDS[0];

/** Sleep performance in three violet steps. */
export const sleepStep = (performance: number) =>
  performance >= 85
    ? { name: "85 or more", color: "#a9a5ff" }
    : performance >= 70
      ? { name: "70–84", color: "#7970d5" }
      : { name: "Under 70", color: "#534a9c" };

/* ---------- time ---------- */

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** One slot on the timeline. A day with no recording still holds its slot (`d` is null). */
export interface Day {
  /** position on the timeline, oldest first */
  i: number;
  /** YYYY-MM-DD */
  key: string;
  /** that calendar date at 00:00 UTC, so nothing shifts with the browser's zone */
  t: number;
  d: DayData | null;
}

const DAY_MS = 86400000;
const keyTime = (key: string) => Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));

/** History arrives newest first with gaps; the timeline is continuous and oldest first. */
export function buildTimeline(history: DayData[]): Day[] {
  const byKey = new Map<string, DayData>();
  for (const h of history) if (h.day && !byKey.has(h.day)) byKey.set(h.day, h);
  const keys = [...byKey.keys()].sort();
  if (keys.length === 0) return [];
  const out: Day[] = [];
  for (let t = keyTime(keys[0]), i = 0; t <= keyTime(keys[keys.length - 1]); t += DAY_MS, i++) {
    const key = new Date(t).toISOString().slice(0, 10);
    out.push({ i, key, t, d: byKey.get(key) ?? null });
  }
  return out;
}

export const weekday = (day: Day) => new Date(day.t).getUTCDay();
export const dayOfMonth = (day: Day) => new Date(day.t).getUTCDate();
export const monthName = (day: Day) => MONTH[new Date(day.t).getUTCMonth()];
/** "Mon 21 Dec" */
export const dayLabel = (day: Day) => `${WEEK[weekday(day)]} ${dayOfMonth(day)} ${monthName(day)}`;
export const WEEKDAYS_MON_FIRST = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function offsetMinutes(tz: string): number {
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(tz);
  if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}
/** Minutes after midnight on the wearer's own clock. */
export function clockMinutes(iso: string, tz: string): number {
  const d = new Date(new Date(iso).getTime() + offsetMinutes(tz) * 60000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}
export function fmtClockMinutes(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
export const fmtClock = (iso: string, tz: string) => fmtClockMinutes(clockMinutes(iso, tz));
export function fmtDuration(min: number | null): string {
  if (min === null) return "—";
  const m = Math.round(min);
  const h = Math.floor(m / 60);
  return h === 0 ? `${m % 60}m` : `${h}h ${String(m % 60).padStart(2, "0")}m`;
}

/* ---------- readings ---------- */

export type Organ = "brain" | "heart" | "lungs" | "metabolism" | "skin" | "muscle";
export type MetricId =
  | "sleep"
  | "recovery"
  | "respiration"
  | "hrv"
  | "spo2"
  | "rhr"
  | "energy"
  | "skin"
  | "workouts"
  | "strain";
export type SheetTab = "recovery" | "sleep" | "training" | "vitals";

export interface Metric {
  id: MetricId;
  name: string;
  organ: Organ;
  side: "left" | "right";
  unit: string;
  digits: number;
  /** which way is good news; null when neither is */
  good: "up" | "down" | null;
  /** a ring fills against this maximum; without it the card draws a 14-day spark */
  ringMax?: number;
  note: string;
  tab: SheetTab;
  get: (d: DayData) => number | null;
}

/** Card order: five down the left, five down the right. */
export const METRICS: Metric[] = [
  {
    id: "sleep",
    name: "Sleep",
    organ: "brain",
    side: "left",
    unit: "%",
    digits: 0,
    good: "up",
    ringMax: 100,
    note: "Sleep performance: the sleep you got as a share of the sleep your body needed that night.",
    tab: "sleep",
    get: (d) => d.sleepPerformance,
  },
  {
    id: "respiration",
    name: "Respiration",
    organ: "lungs",
    side: "left",
    unit: "rpm",
    digits: 1,
    good: null,
    note: "Breaths a minute while asleep. It barely moves from night to night, so a jump is worth noticing.",
    tab: "vitals",
    get: (d) => d.respiratoryRate,
  },
  {
    id: "spo2",
    name: "Blood oxygen",
    organ: "lungs",
    side: "left",
    unit: "%",
    digits: 1,
    good: "up",
    note: "Oxygen saturation measured during sleep. Most healthy nights sit at 95% or above.",
    tab: "vitals",
    get: (d) => d.spo2,
  },
  {
    id: "energy",
    name: "Energy",
    organ: "metabolism",
    side: "left",
    unit: "kcal",
    digits: 0,
    good: null,
    note: "Everything you burned that day, resting included. Today's figure keeps climbing until you sleep.",
    tab: "training",
    get: (d) => d.kcal,
  },
  {
    id: "workouts",
    name: "Workouts",
    organ: "muscle",
    side: "left",
    unit: "min",
    digits: 0,
    good: null,
    note: "Minutes of recorded activity that day, across every session.",
    tab: "training",
    get: (d) => d.workouts.reduce((sum, w) => sum + w.durationMin, 0),
  },
  {
    id: "recovery",
    name: "Recovery",
    organ: "heart",
    side: "right",
    unit: "%",
    digits: 0,
    good: "up",
    ringMax: 100,
    note: "How ready your body is, scored each morning from HRV, resting heart rate, sleep and breathing.",
    tab: "recovery",
    get: (d) => d.recovery,
  },
  {
    id: "hrv",
    name: "HRV",
    organ: "heart",
    side: "right",
    unit: "ms",
    digits: 0,
    good: "up",
    note: "Heart rate variability during sleep. Higher than your own usual means more recovered.",
    tab: "vitals",
    get: (d) => d.hrv,
  },
  {
    id: "rhr",
    name: "Resting HR",
    organ: "heart",
    side: "right",
    unit: "bpm",
    digits: 0,
    good: "down",
    note: "Heart rate at rest during sleep. Lower than your own usual is a good sign.",
    tab: "vitals",
    get: (d) => d.restingHeartRate,
  },
  {
    id: "skin",
    name: "Skin temp",
    organ: "skin",
    side: "right",
    unit: "°C",
    digits: 1,
    good: null,
    note: "Skin temperature at the wrist during sleep. Watch for a rise against your own usual, not the number itself.",
    tab: "vitals",
    get: (d) => d.skinTemp,
  },
  {
    id: "strain",
    name: "Strain",
    organ: "muscle",
    side: "right",
    unit: "",
    digits: 1,
    good: null,
    ringMax: 21,
    note: "Cardiovascular load for the day on a 0–21 scale. It only goes up as the day goes on.",
    tab: "training",
    get: (d) => d.strain,
  },
];
export const metricById = (id: MetricId) => METRICS.find((m) => m.id === id)!;

export const ORGAN_NAMES: Record<Organ, string> = {
  brain: "Brain",
  heart: "Heart",
  lungs: "Lungs",
  metabolism: "Metabolism",
  skin: "Skin",
  muscle: "Muscle",
};

export const fmtValue = (m: Metric, v: number | null) =>
  v === null ? "—" : v.toLocaleString("en-US", { minimumFractionDigits: m.digits, maximumFractionDigits: m.digits });

/** Readings without a zone or data colour of their own each get a steady accent. */
const ACCENT: Partial<Record<MetricId, { base: string; hi: string }>> = {
  respiration: { base: "#4aa3ff", hi: "#8cc6ff" },
  spo2: { base: "#2cc6b8", hi: "#7fe6dc" },
  hrv: { base: "#ff6fa5", hi: "#ff9cc0" },
  rhr: { base: "#ff7a59", hi: "#ffa58c" },
  energy: { base: "#ff9f43", hi: "#ffc37a" },
  skin: { base: "#d9b08c", hi: "#f0d2b6" },
};

/** The colour a reading wears everywhere it appears. */
export function metricColor(m: Metric, d: DayData | null): { base: string; hi: string } {
  if (m.id === "recovery") {
    if (d?.recovery == null) return { base: C.ink2, hi: C.ink };
    const z = ZONES[zoneOf(d.recovery)];
    return { base: z.base, hi: z.hi };
  }
  if (m.id === "sleep") return { base: C.violet, hi: C.violetHi };
  if (m.id === "strain" || m.id === "workouts") return { base: C.cyan, hi: C.cyanHi };
  return ACCENT[m.id] ?? { base: C.ink2, hi: C.ink };
}

/* ---------- statistics ---------- */

export interface Stats {
  n: number;
  mean: number;
  sd: number;
  min: number;
  max: number;
}
export function stats(values: (number | null)[]): Stats | null {
  const v = values.filter((x): x is number => x !== null && Number.isFinite(x));
  if (v.length === 0) return null;
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
  return { n: v.length, mean, sd, min: Math.min(...v), max: Math.max(...v) };
}
export const valuesOf = (days: Day[], m: Metric) => days.map((day) => (day.d ? m.get(day.d) : null));

/** "14-day high" or "14-day low" when the selected day is the extreme of the fortnight ending on it. */
export function fortnightBadge(days: Day[], selected: number, m: Metric): "high" | "low" | null {
  if (m.id === "workouts") return null;
  const window = valuesOf(days.slice(Math.max(0, selected - 13), selected + 1), m);
  const today = window[window.length - 1];
  const known = window.filter((x): x is number => x !== null);
  if (today == null || known.length < 7) return null;
  if (known.filter((x) => x >= today).length === 1) return "high";
  if (known.filter((x) => x <= today).length === 1) return "low";
  return null;
}

/** Is a move away from the average good news, bad news, or neither? */
export function deltaTone(m: Metric, delta: number): "good" | "bad" | "flat" {
  const threshold = m.digits === 0 ? 0.5 : 0.05;
  if (m.good === null || Math.abs(delta) < threshold) return "flat";
  return (delta > 0) === (m.good === "up") ? "good" : "bad";
}
