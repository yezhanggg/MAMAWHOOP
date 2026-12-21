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
}

export interface SleepData {
  state: ScoreState;
  start: string;
  end: string;
  tz: string;
  totalMin: number | null;
  inBedMin: number | null;
  awakeMin: number | null;
  lightMin: number | null;
  deepMin: number | null;
  remMin: number | null;
  neededMin: number | null;
  performance: number | null;
  efficiency: number | null;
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
}

export interface Dashboard {
  name: string | null;
  fetchedAt: string;
  recovery: RecoveryData;
  strain: StrainData;
  sleep: SleepData | null;
  naps: NapData[];
  workouts: WorkoutData[];
}

export type ApiResponse =
  | { status: "ok"; demo?: boolean; data: Dashboard }
  | { status: "login" }
  | { status: "setup" }
  | { status: "error"; message: string };
