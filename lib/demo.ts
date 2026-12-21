import type { Dashboard, WorkoutData } from "./types";

/** Sample numbers for /?demo=1, so the page can be previewed without a Whoop login. */
export function demoDashboard(): Dashboard {
  const now = new Date();
  const at = (h: number, m: number, dayOffset = 0) => {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() + dayOffset);
    d.setUTCHours(h - 8, m, 0, 0); // times below are written in UTC+8
    return d.toISOString();
  };
  // small drift so the refresh button visibly changes something
  const drift = Math.floor(now.getTime() / 15000) % 5;
  const todayWorkouts: WorkoutData[] = [
    {
      id: "demo-1",
      sport: "walking",
      start: at(7, 10),
      end: at(7, 52),
      tz: "+08:00",
      durationMin: 42,
      state: "scored",
      strain: 5.1,
      kcal: 164,
      avgHeartRate: 98,
      maxHeartRate: 121,
      distanceMeter: 3120,
      altitudeGainMeter: 24,
      zonesMin: [4, 22, 14, 2, 0, 0],
    },
    {
      id: "demo-2",
      sport: "tai-chi",
      start: at(9, 30),
      end: at(10, 0),
      tz: "+08:00",
      durationMin: 30,
      state: "scored",
      strain: 3.2,
      kcal: 82,
      avgHeartRate: 84,
      maxHeartRate: 102,
      distanceMeter: null,
      altitudeGainMeter: null,
      zonesMin: [9, 19, 2, 0, 0, 0],
    },
  ];
  const walk = (dayOffset: number, minutes: number): WorkoutData => ({
    id: `demo-walk-${dayOffset}`,
    sport: "walking",
    start: at(7, 5, dayOffset),
    end: at(7, 5 + minutes, dayOffset),
    tz: "+08:00",
    durationMin: minutes,
    state: "scored",
    strain: 3.8 + minutes / 30,
    kcal: minutes * 4,
    avgHeartRate: 96,
    maxHeartRate: 118,
    distanceMeter: minutes * 72,
    altitudeGainMeter: 12,
    zonesMin: [3, Math.round(minutes * 0.55), Math.round(minutes * 0.35), 0, 0, 0],
  });
  return {
    name: "妈妈",
    profile: {
      firstName: "妈妈",
      lastName: "张",
      email: "mama@example.com",
      heightMeter: 1.6,
      weightKg: 56.5,
      maxHeartRate: 162,
    },
    fetchedAt: now.toISOString(),
    recovery: {
      state: "scored",
      isToday: true,
      calibrating: false,
      score: 72,
      restingHeartRate: 58,
      hrv: 46,
      spo2: 96.8,
      skinTemp: 33.4,
    },
    strain: {
      state: "scored",
      strain: 7.4 + drift / 10,
      kcal: 1380 + drift * 12,
      avgHeartRate: 71,
      maxHeartRate: 128,
      personalMaxHeartRate: 162,
      dayStart: at(22, 41, -1),
      tz: "+08:00",
    },
    sleep: {
      state: "scored",
      start: at(22, 41, -1),
      end: at(6, 18),
      tz: "+08:00",
      totalMin: 412,
      inBedMin: 457,
      noDataMin: 0,
      awakeMin: 45,
      lightMin: 221,
      deepMin: 88,
      remMin: 103,
      neededMin: 468,
      performance: 88,
      efficiency: 90,
      consistency: 76,
      sleepCycles: 4,
      needBaselineMin: 456,
      needDebtMin: 14,
      needStrainMin: 6,
      needNapMin: -8,
      respiratoryRate: 15.2,
      disturbances: 9,
    },
    naps: [{ start: at(13, 5), end: at(13, 40), tz: "+08:00", totalMin: 28 }],
    workouts: todayWorkouts,
    history: [
      [72, 412, 88, 7.4 + drift / 10, 58, 46],
      [45, 365, 74, 9.8, 61, 38],
      [81, 448, 93, 6.1, 56, 52],
      [66, 401, 85, 11.2, 59, 44],
      [28, 322, 65, 5.3, 64, 31],
      [58, 395, 82, 8.7, 60, 41],
      [77, 436, 91, 7.9, 57, 49],
    ].map(([recovery, sleepMin, sleepPerformance, strain, restingHeartRate, hrv], i) => ({
      date: at(6, 18, -i),
      tz: "+08:00",
      recovery,
      sleepMin,
      sleepPerformance,
      strain,
      restingHeartRate,
      hrv,
      stages: {
        light: Math.round(sleepMin * 0.54),
        deep: Math.round(sleepMin * 0.21),
        rem: sleepMin - Math.round(sleepMin * 0.54) - Math.round(sleepMin * 0.21),
        awake: 30 + ((i * 7) % 25),
      },
      workouts: i === 0 ? todayWorkouts : i % 3 === 2 ? [] : [walk(-i, 30 + i * 4)],
    })),
  };
}
