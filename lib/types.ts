export type ScoreState = "scored" | "pending" | "unscorable" | "none";

export interface RecoveryData {
  state: ScoreState;
  /** false when the newest recovery belongs to an earlier day */
  isToday: boolean;
  calibrating: boolean;
  score: number | null;
  restingHeartRate: number | null;
  hrv: number | null;
  spo2: number | null;
  skinTemp: number | null;
}

export interface StrainData {
  state: ScoreState;
  strain: number | null;
  kcal: number | null;
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  /** her personal maximum heart rate from Whoop's body measurements; null without that permission */
  personalMaxHeartRate: number | null;
  /** when Whoop started counting this day (she fell asleep the night before) */
  dayStart: string | null;
  tz: string;
}

export interface ProfileData {
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  /** null without the body-measurement permission */
  heightMeter: number | null;
  weightKg: number | null;
  maxHeartRate: number | null;
}

export interface SleepData {
  state: ScoreState;
  start: string;
  end: string;
  tz: string;
  totalMin: number | null;
  inBedMin: number | null;
  noDataMin: number | null;
  awakeMin: number | null;
  lightMin: number | null;
  deepMin: number | null;
  remMin: number | null;
  neededMin: number | null;
  performance: number | null;
  efficiency: number | null;
  consistency: number | null;
  sleepCycles: number | null;
  /** how Whoop arrived at the sleep need, in minutes */
  needBaselineMin: number | null;
  needDebtMin: number | null;
  needStrainMin: number | null;
  needNapMin: number | null;
  respiratoryRate: number | null;
  disturbances: number | null;
}

export interface NapData {
  start: string;
  end: string;
  tz: string;
  totalMin: number | null;
}

export interface WorkoutData {
  id: string;
  sport: string;
  start: string;
  end: string;
  tz: string;
  durationMin: number;
  state: ScoreState;
  strain: number | null;
  kcal: number | null;
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  distanceMeter: number | null;
  altitudeGainMeter: number | null;
  /** minutes in heart-rate zones 0-5, or null when Whoop sent none */
  zonesMin: number[] | null;
}

/** One past day. */
export interface DayData {
  /** when she woke up that day (or the day's start if no sleep was recorded) */
  date: string;
  tz: string;
  /** the calendar day this belongs to (the day of waking up), YYYY-MM-DD in the wearer's own time zone */
  day: string;
  recovery: number | null;
  sleepMin: number | null;
  sleepPerformance: number | null;
  strain: number | null;
  restingHeartRate: number | null;
  hrv: number | null;
  /** minutes per sleep stage that night; null when there was no scored sleep */
  stages: { light: number; deep: number; rem: number; awake: number } | null;
  workouts: WorkoutData[];
  spo2: number | null;
  skinTemp: number | null;
  kcal: number | null;
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  respiratoryRate: number | null;
  sleepEfficiency: number | null;
  sleepConsistency: number | null;
  sleepStart: string | null;
  sleepEnd: string | null;
  sleepNeededMin: number | null;
  inBedMin: number | null;
  disturbances: number | null;
  /** minutes napped during the day */
  napMin: number | null;
}

export interface Dashboard {
  name: string | null;
  profile: ProfileData;
  fetchedAt: string;
  recovery: RecoveryData;
  strain: StrainData;
  sleep: SleepData | null;
  naps: NapData[];
  workouts: WorkoutData[];
  /** newest first, today included */
  history: DayData[];
}

export type ApiResponse =
  | { status: "ok"; demo?: boolean; data: Dashboard }
  | { status: "login" }
  | { status: "setup" }
  | { status: "error"; message: string };
