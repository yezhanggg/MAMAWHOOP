import type { Dashboard, WorkoutData } from "./types";

/** Small repeatable random source, so sample days look the same on every refresh. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Sample numbers for /?demo=1, so the page can be previewed without a Whoop login. */
export function demoDashboard(days = 7): Dashboard {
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
  // The first seven days are fixed (mom's sample page); older days are generated.
  const fixed = [
    [72, 412, 88, 7.4 + drift / 10, 58, 46],
    [45, 365, 74, 9.8, 61, 38],
    [81, 448, 93, 6.1, 56, 52],
    [66, 401, 85, 11.2, 59, 44],
    [28, 322, 65, 5.3, 64, 31],
    [58, 395, 82, 8.7, 60, 41],
    [77, 436, 91, 7.9, 57, 49],
  ];
  const SPORTS = ["running", "weightlifting", "cycling", "walking", "yoga", "hiking/rucking", "swimming"];
  const session = (i: number, n: number, sport: string, startHour: number, minutes: number, effort: number): WorkoutData => {
    const hard = Math.round(minutes * effort);
    return {
      id: `demo-${i}-${n}`,
      sport,
      start: at(startHour, 10, -i),
      end: at(startHour, 10 + minutes, -i),
      tz: "+08:00",
      durationMin: minutes,
      state: "scored",
      strain: Math.round((3 + minutes / 14 + effort * 7) * 10) / 10,
      kcal: Math.round(minutes * (5 + effort * 7)),
      avgHeartRate: Math.round(104 + effort * 48),
      maxHeartRate: Math.round(132 + effort * 50),
      distanceMeter: sport === "running" ? minutes * 165 : sport === "cycling" ? minutes * 410 : sport === "walking" ? minutes * 78 : null,
      altitudeGainMeter: sport === "hiking/rucking" ? minutes * 4 : sport === "running" ? 28 : null,
      zonesMin: [
        2,
        Math.round((minutes - hard) * 0.55),
        Math.round((minutes - hard) * 0.45) - 2,
        Math.round(hard * 0.6),
        Math.round(hard * 0.3),
        Math.round(hard * 0.1),
      ].map((m) => Math.max(0, m)),
    };
  };
  const rows: number[][] = [];
  const dayWorkouts: WorkoutData[][] = [];
  for (let i = 0; i < days; i++) {
    if (i < fixed.length && days <= 7) {
      rows.push(fixed[i]);
      continue;
    }
    const rnd = seeded(9173 + i * 131);
    const weekday = new Date(now.getTime() - i * 86400000).getUTCDay();
    const recovery = Math.round(clamp(61 + 21 * Math.sin(i / 4.7) + 9 * Math.sin(i / 1.9) + (rnd() - 0.5) * 30, 9, 98));
    const sleepMin = Math.round(clamp(338 + recovery * 1.15 + (rnd() - 0.5) * 70, 250, 535));
    const strain = Math.round(clamp(5 + (weekday === 0 ? -1.5 : weekday === 6 ? 4 : 1.5) + (rnd() - 0.35) * 9, 2.2, 19.4) * 10) / 10;
    rows.push([
      recovery,
      sleepMin,
      Math.round(clamp((sleepMin / 470) * 100, 40, 100)),
      strain,
      Math.round(65.5 - recovery * 0.11 + (rnd() - 0.5) * 4),
      Math.round(31 + recovery * 0.27 + (rnd() - 0.5) * 9),
    ]);
    const list: WorkoutData[] = [];
    if (strain > 8.5) list.push(session(i, 1, SPORTS[(i * 3 + weekday) % 3], 7, 28 + Math.round(rnd() * 40), 0.25 + rnd() * 0.45));
    if (strain > 13.5) list.push(session(i, 2, SPORTS[3 + ((i + weekday) % 4)], 18, 24 + Math.round(rnd() * 30), 0.1 + rnd() * 0.3));
    if (strain <= 8.5 && rnd() > 0.6) list.push(session(i, 1, rnd() > 0.5 ? "walking" : "yoga", 12, 22 + Math.round(rnd() * 25), 0.05 + rnd() * 0.12));
    dayWorkouts[i] = list;
  }
  // a couple of days with the band off, so the gaps show
  const missing = days > 7 ? new Set([19, 20, 47]) : new Set<number>();

  return {
    name: days > 7 ? "Ye" : "妈妈",
    profile: {
      firstName: days > 7 ? "Ye" : "妈妈",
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
    history: rows
      .map(([recovery, sleepMin, sleepPerformance, strain, restingHeartRate, hrv], i) => {
        const rnd = seeded(40961 + i * 17);
        const light = Math.round(sleepMin * 0.54);
        const deep = Math.round(sleepMin * (days > 7 ? 0.17 + rnd() * 0.08 : 0.21));
        const awake = 30 + ((i * 7) % 25);
        const wake = new Date(new Date(at(6, 18, -i)).getTime() + (days > 7 ? Math.round((rnd() - 0.5) * 70) : 0) * 60000);
        const bed = new Date(wake.getTime() - (sleepMin + awake) * 60000);
        return {
          date: wake.toISOString(),
          tz: "+08:00",
          day: new Date(wake.getTime() + 8 * 3600000).toISOString().slice(0, 10),
          recovery,
          sleepMin,
          sleepPerformance,
          strain,
          restingHeartRate,
          hrv,
          stages: { light, deep, rem: sleepMin - light - deep, awake },
          workouts:
            days > 7 ? dayWorkouts[i] : i === 0 ? todayWorkouts : i % 3 === 2 ? [] : [walk(-i, 30 + i * 4)],
          spo2: Math.round((96.6 + (rnd() - 0.5) * 1.6) * 10) / 10,
          skinTemp: Math.round((33.4 + (rnd() - 0.5) * 0.9 + (recovery < 34 ? 0.5 : 0)) * 10) / 10,
          kcal: Math.round(1480 + strain * 74 + (rnd() - 0.5) * 120),
          avgHeartRate: Math.round(62 + strain * 1.1),
          maxHeartRate: Math.round(118 + strain * 3.4),
          respiratoryRate: Math.round((15.1 + (rnd() - 0.5) * 1.1 + (recovery < 34 ? 0.6 : 0)) * 10) / 10,
          sleepEfficiency: Math.round((sleepMin / (sleepMin + awake)) * 100),
          sleepConsistency: Math.round(clamp(70 + (rnd() - 0.5) * 30, 40, 96)),
          sleepStart: bed.toISOString(),
          sleepEnd: wake.toISOString(),
          sleepNeededMin: Math.round(456 + (strain - 8) * 3 + (rnd() - 0.5) * 20),
          inBedMin: sleepMin + awake,
          disturbances: 6 + Math.round(rnd() * 9),
          napMin: i % 9 === 0 ? 28 : null,
        };
      })
      .filter((_, i) => !missing.has(i)),
  };
}
