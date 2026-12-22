"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ColumnChart, LineChart, Meter, SplitBar, StackedColumnChart, ZoneBar, type Point, type Stack } from "./charts";
import { sportName } from "@/lib/sports";
import type { ApiResponse, Dashboard, DayData, SleepData, WorkoutData } from "@/lib/types";

const AUTO_REFRESH_MS = 3 * 60 * 1000;

export type Lang = "zh" | "en";
const LangContext = createContext<Lang>("zh");
/** `t("中文", "English")` picks the text for the page's language. */
function useL() {
  const en = useContext(LangContext) === "en";
  return { en, t: (zh: string, english: string) => (en ? english : zh), dur: (min: number | null) => duration(min, en) };
}
const WEEK_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/* ---------- formatting ---------- */

function offsetMinutes(tz: string): number {
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(tz);
  if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]));
}
/** Clock time where she was wearing the band, e.g. 22:41 */
function clock(iso: string, tz: string): string {
  const d = new Date(new Date(iso).getTime() + offsetMinutes(tz) * 60000);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
function localClock(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function duration(min: number | null, en = false): string {
  if (min === null) return "—";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (en) return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
  if (h === 0) return `${m}分钟`;
  return m === 0 ? `${h}小时` : `${h}小时${m}分`;
}
function shortDuration(min: number): string {
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
}
const show = (n: number | null, digits = 0) => (n === null ? "—" : n.toFixed(digits));
function todayText(en: boolean): string {
  const d = new Date();
  if (en) return `${WEEK_EN[d.getDay()]}, ${MONTH_EN[d.getMonth()]} ${d.getDate()}`;
  const week = "日一二三四五六"[d.getDay()];
  return `${d.getMonth() + 1}月${d.getDate()}日 星期${week}`;
}

/* ---------- plain-language readings ---------- */

type Level = "good" | "ok" | "low";
function recoveryLevel(score: number): Level {
  return score >= 67 ? "good" : score >= 34 ? "ok" : "low";
}
const RECOVERY_TEXT: Record<Level, { label: [string, string]; advice: [string, string] }> = {
  good: { label: ["恢复得很好", "Well recovered"], advice: ["身体状态不错，今天可以多活动活动。", "Your body is ready for a harder day."] },
  ok: { label: ["恢复一般", "Moderate"], advice: ["可以正常活动，但别太累，注意休息。", "Fine for a normal day. Don't overdo it."] },
  low: { label: ["恢复不足", "Low"], advice: ["身体需要休息，今天多休息，早点睡。", "Your body needs rest. Take it easy and sleep early."] },
};
function strainText(strain: number, en: boolean): string {
  if (strain < 10) return en ? "Light" : "活动量较轻";
  if (strain < 14) return en ? "Moderate" : "活动量适中";
  if (strain < 18) return en ? "High" : "活动量较大";
  return en ? "All out" : "活动量很大";
}
function sleepText(s: SleepData, en: boolean): string | null {
  if (s.totalMin === null || s.neededMin === null || s.neededMin === 0) return null;
  const ratio = s.totalMin / s.neededMin;
  if (ratio >= 0.85) return en ? "Enough sleep." : "昨晚睡得够，很好。";
  if (ratio >= 0.7) return en ? "A little short." : "昨晚睡得稍微少了一点。";
  return en ? "Not enough sleep. Nap if you can and sleep early." : "昨晚睡得不够，今天找时间补个觉，晚上早点睡。";
}

/* ---------- small pieces ---------- */

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">
        {value}
        {unit && value !== "—" && <span className="stat-unit">{unit}</span>}
      </div>
    </div>
  );
}

function Ring({
  onClick,
  href,
  label,
  text,
  unit,
  fraction,
  kind,
}: {
  onClick?: () => void;
  href: string;
  label: string;
  text: string;
  unit?: string;
  fraction: number;
  kind: string;
}) {
  const r = 56;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, fraction));
  return (
    <a
      className="ring-link"
      href={href}
      aria-label={`${label} ${text}${unit ?? ""}`}
      onClick={
        onClick &&
        ((e) => {
          e.preventDefault();
          onClick();
        })
      }
    >
      <div className="ring">
        <svg viewBox="0 0 128 128" aria-hidden="true">
          <circle cx="64" cy="64" r={r} className="ring-track" />
          {f > 0 && (
            <circle
              cx="64"
              cy="64"
              r={r}
              className={`ring-value ${kind}`}
              strokeDasharray={`${f * c} ${c}`}
              transform="rotate(-90 64 64)"
            />
          )}
        </svg>
        <div className="ring-number">
          {text}
          {unit && text !== "—" && <span>{unit}</span>}
        </div>
      </div>
      <div className="ring-label">{label} ›</div>
    </a>
  );
}

/** The three circles at the top: sleep, recovery, strain. */
function Rings({ data, onSleep }: { data: Dashboard; onSleep: () => void }) {
  const { en, t, dur } = useL();
  const sleep = data.sleep?.state === "scored" ? data.sleep.performance : null;
  const rec = data.recovery.state === "scored" ? data.recovery.score : null;
  const strain = data.strain.state === "scored" ? data.strain.strain : null;
  return (
    <section className="rings" aria-label={t("今日概览", "Today at a glance")}>
      <Ring
        href="#sleep"
        onClick={onSleep}
        label={t("睡眠", "Sleep")}
        text={sleep === null ? "—" : String(Math.round(sleep))}
        unit="%"
        fraction={(sleep ?? 0) / 100}
        kind="sleep"
      />
      <Ring
        href="#recovery"
        label={t("恢复", "Recovery")}
        text={rec === null ? "—" : String(rec)}
        unit="%"
        fraction={(rec ?? 0) / 100}
        kind={rec === null ? "sleep" : `level-${recoveryLevel(rec)}`}
      />
      <Ring
        href="#strain"
        label={t("活动量", "Strain")}
        text={strain === null ? "—" : strain.toFixed(1)}
        fraction={(strain ?? 0) / 21}
        kind="strain"
      />
    </section>
  );
}

function Pending({ children }: { children: React.ReactNode }) {
  return <p className="pending">{children}</p>;
}

/* ---------- cards ---------- */

function RecoveryCard({ data }: { data: Dashboard }) {
  const { en, t, dur } = useL();
  const r = data.recovery;
  const scored = r.state === "scored" && r.score !== null;
  const level = scored ? recoveryLevel(r.score!) : null;
  return (
    <section className="card" id="recovery">
      <h2>{t("今日恢复", "Recovery")}</h2>
      {scored && level ? (
        <>
          {!r.isToday && <p className="note">{t("今天的恢复还没算出来，下面是上一次的结果。", "Today's recovery isn't scored yet. This is the previous one.")}</p>}
          <div className="big-row">
            <div className="big-number">
              {r.score}
              <span> %</span>
            </div>
            <div className={`badge level-${level}`}>{t(...RECOVERY_TEXT[level].label)}</div>
          </div>
          <p className="verdict">{t(...RECOVERY_TEXT[level].advice)}</p>
          {r.calibrating && <p className="note">{t("手环还在熟悉您的身体，头几天的数字仅供参考。", "The band is still calibrating, so early numbers are rough.")}</p>}
          <div className="stats">
            <Stat label={t("静息心率", "Resting HR")} value={show(r.restingHeartRate)} unit={t("次/分", "bpm")} />
            <Stat label={t("心率变异", "HRV")} value={show(r.hrv)} unit={t("毫秒", "ms")} />
            <Stat label={t("血氧", "Blood oxygen")} value={show(r.spo2, 1)} unit="%" />
            <Stat label={t("皮肤温度", "Skin temp")} value={show(r.skinTemp, 1)} unit="°C" />
          </div>
        </>
      ) : r.state === "pending" ? (
        <Pending>{t("正在计算中，过一会儿再点「刷新」看看。", "Still being scored. Refresh in a few minutes.")}</Pending>
      ) : r.state === "unscorable" ? (
        <Pending>{t("昨晚的数据不够，没办法算出恢复分数。睡觉时请把手环戴紧一点。", "Not enough data last night to score recovery. Wear the band snugly when you sleep.")}</Pending>
      ) : (
        <Pending>{t("还没有恢复数据。戴着手环睡一晚，第二天早上就有了。", "No recovery yet. Sleep with the band on and it appears in the morning.")}</Pending>
      )}
    </section>
  );
}

function StrainCard({ data }: { data: Dashboard }) {
  const { en, t, dur } = useL();
  const s = data.strain;
  const scored = s.state === "scored" && s.strain !== null;
  return (
    <section className="card" id="strain">
      <h2>{t("今日活动量", "Day strain")}</h2>
      {scored ? (
        <>
          <div className="big-row">
            <div className="big-number">
              {s.strain!.toFixed(1)}
              <span> / 21</span>
            </div>
            <div className="badge neutral">{strainText(s.strain!, en)}</div>
          </div>
          <Meter value={s.strain!} target={21} kind="strain" />
          <div className="stats">
            <Stat label={t("消耗热量", "Energy")} value={show(s.kcal)} unit={t("千卡", "kcal")} />
            <Stat label={t("平均心率", "Average HR")} value={show(s.avgHeartRate)} unit={t("次/分", "bpm")} />
            <Stat label={t("今日最高心率", "Max HR today")} value={show(s.maxHeartRate)} unit={t("次/分", "bpm")} />
            {s.personalMaxHeartRate !== null && (
              <Stat label={t("个人最高心率", "Personal max HR")} value={show(s.personalMaxHeartRate)} unit={t("次/分", "bpm")} />
            )}
          </div>
          {s.dayStart && <p className="note">{en ? `This day started when you fell asleep at ${clock(s.dayStart, s.tz)}.` : `这一天从昨晚 ${clock(s.dayStart, s.tz)} 入睡算起。`}</p>}
        </>
      ) : s.state === "pending" ? (
        <Pending>{t("正在计算中，过一会儿再点「刷新」看看。", "Still being scored. Refresh in a few minutes.")}</Pending>
      ) : (
        <Pending>{t("今天还没有活动数据。", "No strain data yet today.")}</Pending>
      )}
    </section>
  );
}

function SleepCard({ data }: { data: Dashboard }) {
  const { en, t, dur } = useL();
  const s = data.sleep;
  const scored = s && s.state === "scored" && s.totalMin !== null;
  const verdict = s ? sleepText(s, en) : null;
  return (
    <section className="card" id="sleep">
      <h2>{t("昨晚睡眠", "Last night")}</h2>
      {s && scored ? (
        <>
          <div className="big-row">
            <div className="big-number">{dur(s.totalMin)}</div>
          </div>
          <p className="times">
            {clock(s.start, s.tz)} {t("上床", "in bed")} → {clock(s.end, s.tz)} {t("起床", "up")}
          </p>
          {s.neededMin !== null && s.neededMin > 0 && (
            <div className="goal">
              <Meter value={s.totalMin ?? 0} target={s.neededMin} kind="sleep" />
              <div className="goal-text">
                <span>{verdict}</span>
                <span>{t("需要", "Need")} {dur(s.neededMin)}</span>
              </div>
            </div>
          )}
          <h3>{t("睡眠阶段", "Sleep stages")}</h3>
          <SplitBar
            name={t("睡眠阶段", "Sleep stages")}
            parts={[
              { name: t("浅睡", "Light"), value: s.lightMin ?? 0, display: dur(s.lightMin), kind: "light" },
              { name: t("深睡", "Deep"), value: s.deepMin ?? 0, display: dur(s.deepMin), kind: "deep" },
              { name: t("做梦期", "REM"), value: s.remMin ?? 0, display: dur(s.remMin), kind: "rem" },
              { name: t("醒着", "Awake"), value: s.awakeMin ?? 0, display: dur(s.awakeMin), kind: "awake" },
            ]}
          />
          <div className="stats">
            <Stat label={t("睡眠达标", "Performance")} value={show(s.performance)} unit="%" />
            <Stat label={t("睡眠效率", "Efficiency")} value={show(s.efficiency)} unit="%" />
            <Stat label={t("呼吸频率", "Respiratory rate")} value={show(s.respiratoryRate, 1)} unit={t("次/分", "/min")} />
            <Stat label={t("夜里醒动", "Disturbances")} value={show(s.disturbances)} unit={t("次", "")} />
            <Stat label={t("睡眠规律", "Consistency")} value={show(s.consistency)} unit="%" />
            <Stat label={t("睡眠周期", "Sleep cycles")} value={show(s.sleepCycles)} unit={t("个", "")} />
          </div>
          <p className="note">
            {en ? `${dur(s.inBedMin)} in bed.` : `在床上一共 ${dur(s.inBedMin)}。`}
            {s.noDataMin !== null &&
              s.noDataMin > 0 &&
              (en ? ` No data for ${dur(s.noDataMin)} of it.` : `其中 ${dur(s.noDataMin)} 手环没有记录到数据。`)}
          </p>
          {s.needBaselineMin !== null && <h3>{t("身体需要的睡眠", "Sleep need")}</h3>}
          {s.needBaselineMin !== null && (
            <ul className="rows" aria-label={t("身体需要的睡眠是怎么算的", "How sleep need is worked out")}>
              <li>
                <span>{t("平时需要", "Baseline")}</span>
                <b>{dur(s.needBaselineMin)}</b>
              </li>
              <li>
                <span>{t("补前几天欠的觉", "Sleep debt")}</span>
                <b>+{dur(s.needDebtMin ?? 0)}</b>
              </li>
              <li>
                <span>{t("因为最近的活动量", "Recent strain")}</span>
                <b>+{dur(s.needStrainMin ?? 0)}</b>
              </li>
              <li>
                <span>{t("午睡抵掉", "Naps")}</span>
                <b>−{dur(Math.abs(s.needNapMin ?? 0))}</b>
              </li>
              <li className="total">
                <span>{t("身体需要睡", "Total need")}</span>
                <b>{dur(s.neededMin)}</b>
              </li>
            </ul>
          )}
        </>
      ) : s && s.state === "pending" ? (
        <Pending>
          {clock(s.start, s.tz)} → {clock(s.end, s.tz)}. {t("睡眠分析还在计算，过一会儿再点「刷新」。", "Still being scored. Refresh in a few minutes.")}
        </Pending>
      ) : (
        <Pending>{t("还没有睡眠数据。戴着手环睡觉，起床后打开 Whoop 应用同步一下。", "No sleep data yet. Open the Whoop app after waking so the band syncs.")}</Pending>
      )}
      {data.naps.length > 0 && (
        <p className="note">
          {t("今天午睡：", "Naps today: ")}
          {data.naps.map((n) => (en ? `${clock(n.start, n.tz)} for ${dur(n.totalMin)}` : `${clock(n.start, n.tz)} 睡了 ${dur(n.totalMin)}`)).join(t("，", ", "))}
        </p>
      )}
    </section>
  );
}

const ZONE_NAMES = ["很轻松", "轻松", "中等", "有点累", "很累", "极限"];
const ZONE_NAMES_EN = ["Z0", "Z1", "Z2", "Z3", "Z4", "Z5"];

function WorkoutRow({ w }: { w: WorkoutData }) {
  const { en, t, dur } = useL();
  const extra: string[] = [];
  if (w.maxHeartRate !== null) extra.push(`${t("最高心率", "Max HR")} ${w.maxHeartRate}`);
  if (w.distanceMeter !== null && w.distanceMeter >= 100) extra.push(`${(w.distanceMeter / 1000).toFixed(1)} ${t("公里", "km")}`);
  if (w.altitudeGainMeter !== null && w.altitudeGainMeter >= 5) extra.push(en ? `${Math.round(w.altitudeGainMeter)} m climb` : `爬升 ${Math.round(w.altitudeGainMeter)} 米`);
  return (
    <li className="workout">
      <div className="workout-head">
        <span className="workout-name">{sportName(w.sport, en)}</span>
        <span className="workout-time">
          {clock(w.start, w.tz)}–{clock(w.end, w.tz)}
        </span>
      </div>
      <div className="mini-stats">
        <div>
          <b>{dur(w.durationMin)}</b>
          <span>{t("时长", "Duration")}</span>
        </div>
        <div>
          <b>{show(w.kcal)}</b>
          <span>{t("千卡", "kcal")}</span>
        </div>
        <div>
          <b>{show(w.avgHeartRate)}</b>
          <span>{t("平均心率", "Avg HR")}</span>
        </div>
        <div>
          <b>{w.strain === null ? "—" : w.strain.toFixed(1)}</b>
          <span>{t("活动量", "Strain")}</span>
        </div>
      </div>
      {extra.length > 0 && <div className="workout-detail">{extra.join(" · ")}</div>}
      {w.zonesMin && <ZoneBar zones={w.zonesMin} names={en ? ZONE_NAMES_EN : ZONE_NAMES} minute={t("分", "m")} />}
    </li>
  );
}

function WorkoutCard({ data }: { data: Dashboard }) {
  const { en, t, dur } = useL();
  return (
    <section className="card" id="workouts">
      <h2>{t("今天的运动", "Workouts today")}</h2>
      {data.workouts.length > 0 ? (
        <ul className="workouts">
          {data.workouts.map((w) => (
            <WorkoutRow key={w.id} w={w} />
          ))}
        </ul>
      ) : (
        <Pending>{t("今天还没有记录到运动。出去走一走吧。", "No workouts recorded today.")}</Pending>
      )}
    </section>
  );
}

function dayLabel(d: DayData, index: number, en: boolean): string {
  if (index === 0) return en ? "Today" : "今天";
  if (index === 1) return en ? "Yesterday" : "昨天";
  const t = new Date(new Date(d.date).getTime() + offsetMinutes(d.tz) * 60000);
  if (en) return `${WEEK_EN[t.getUTCDay()]} ${t.getUTCMonth() + 1}/${t.getUTCDate()}`;
  return `周${"日一二三四五六"[t.getUTCDay()]} ${t.getUTCMonth() + 1}/${t.getUTCDate()}`;
}
/** Short label for a chart axis: 周二 … 昨天 今天 */
function axisLabel(d: DayData, index: number, en: boolean): string {
  if (index === 0) return en ? "Today" : "今天";
  if (index === 1 && !en) return "昨天";
  const t = new Date(new Date(d.date).getTime() + offsetMinutes(d.tz) * 60000);
  return en ? WEEK_EN[t.getUTCDay()] : `周${"日一二三四五六"[t.getUTCDay()]}`;
}

function average(values: (number | null)[]): number | null {
  const v = values.filter((n): n is number => n !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

function TrendCard({
  title,
  headline,
  note,
  children,
}: {
  title: string;
  headline: string;
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useL();
  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="trend-head">
        <span className="trend-number">{headline}</span>
        <span className="trend-caption">{t("7 天平均", "7-day average")}</span>
      </div>
      {children}
      {note && <div className="chart-note">{note}</div>}
    </section>
  );
}

function HistoryCards({ data }: { data: Dashboard }) {
  const { en, t, dur } = useL();
  // oldest on the left, today on the right
  const days = data.history.map((d, i) => ({ d, label: axisLabel(d, i, en) })).reverse();
  if (days.length === 0) {
    return (
      <section className="card" id="history">
        <h2>{t("最近 7 天", "Last 7 days")}</h2>
        <Pending>{t("还没有过去几天的数据。", "No history yet.")}</Pending>
      </section>
    );
  }
  const series = (pick: (d: DayData) => number | null, fmt: (n: number) => string, tone?: (n: number) => Point["tone"]) =>
    days.map(({ d, label }): Point => {
      const value = pick(d);
      return { label, value, display: value === null ? "—" : fmt(value), tone: value !== null && tone ? tone(value) : undefined };
    });

  const recovery = series((d) => d.recovery, (n) => `${n}`, recoveryLevel);
  const sleep = series((d) => d.sleepMin, shortDuration);
  const strain = series((d) => d.strain, (n) => n.toFixed(1));
  const rhr = series((d) => d.restingHeartRate, (n) => `${n}`);
  const hrv = series((d) => d.hrv, (n) => `${n}`);

  const avgRecovery = average(recovery.map((p) => p.value));
  const avgSleep = average(sleep.map((p) => p.value));
  const avgStrain = average(strain.map((p) => p.value));
  const avgRhr = average(rhr.map((p) => p.value));
  const avgHrv = average(hrv.map((p) => p.value));
  const sleepStacks: Stack[] = days.map(({ d, label }) => ({
    label,
    display: d.sleepMin === null ? "—" : shortDuration(d.sleepMin),
    segments: d.stages
      ? [
          { kind: "deep", name: t("深睡", "Deep"), value: d.stages.deep },
          { kind: "rem", name: t("做梦期", "REM"), value: d.stages.rem },
          { kind: "light", name: t("浅睡", "Light"), value: d.stages.light },
        ]
      : null,
  }));
  const strainMax = Math.min(21, Math.max(10, ...strain.map((p) => p.value ?? 0)) * 1.1);
  const sleepMax = Math.max(8 * 60, ...sleep.map((p) => p.value ?? 0)) * 1.05;

  return (
    <div id="history">
      <TrendCard
        title={t("恢复", "Recovery")}
        headline={avgRecovery === null ? "—" : `${Math.round(avgRecovery)}%`}
        note={
          <div className="legend-row">
            <span><span className="swatch tone-good" aria-hidden="true" />{t("好 67+", "Good 67+")}</span>
            <span><span className="swatch tone-ok" aria-hidden="true" />{t("一般 34–66", "Moderate 34–66")}</span>
            <span><span className="swatch tone-low" aria-hidden="true" />{t("不足 0–33", "Low 0–33")}</span>
          </div>
        }
      >
        <ColumnChart name={t("每天的恢复分数", "Recovery by day")} points={recovery} max={100} kind="recovery" />
      </TrendCard>

      <TrendCard
        title={t("睡眠", "Sleep")}
        headline={avgSleep === null ? "—" : dur(Math.round(avgSleep))}
        note={
          <div className="legend-row">
            <span><span className="swatch light" aria-hidden="true" />{t("浅睡", "Light")}</span>
            <span><span className="swatch deep" aria-hidden="true" />{t("深睡", "Deep")}</span>
            <span><span className="swatch rem" aria-hidden="true" />{t("做梦期", "REM")}</span>
            <span><span className="ref-key" aria-hidden="true" />{t("7 天平均", "7-day average")}</span>
            <span>{t("数字是「小时:分钟」", "Labels are h:mm")}</span>
          </div>
        }
      >
        <StackedColumnChart name={t("每晚睡眠时间和睡眠阶段", "Sleep and stages by night")} stacks={sleepStacks} max={sleepMax} reference={avgSleep} />
      </TrendCard>

      <TrendCard title={t("活动量", "Strain")} headline={avgStrain === null ? "—" : avgStrain.toFixed(1)}>
        <ColumnChart name={t("每天的活动量", "Strain by day")} points={strain} max={strainMax} kind="strain" />
      </TrendCard>

      <TrendCard title={t("静息心率", "Resting heart rate")} headline={avgRhr === null ? "—" : `${Math.round(avgRhr)} ${t("次/分", "bpm")}`}>
        <LineChart name={t("每天的静息心率", "Resting heart rate by day")} points={rhr} kind="rhr" empty={t("数据还不够画出趋势。", "Not enough data for a trend yet.")} />
      </TrendCard>

      <TrendCard title={t("心率变异 HRV", "HRV")} headline={avgHrv === null ? "—" : `${Math.round(avgHrv)} ${t("毫秒", "ms")}`}>
        <LineChart name={t("每天的心率变异", "HRV by day")} points={hrv} kind="hrv" empty={t("数据还不够画出趋势。", "Not enough data for a trend yet.")} />
      </TrendCard>

      <section className="card">
        <h2>{t("每天明细", "Day by day")}</h2>
        <p className="note">{t("点开某一天，看那天的睡眠阶段和运动。", "Open a day to see its sleep stages and workouts.")}</p>
        {data.history.map((d, i) => (
          <details className="day-detail" key={d.date}>
            <summary>
              <span className="day-name">{dayLabel(d, i, en)}</span>
              <span className="day-sum">
                {d.sleepMin === null ? t("没有睡眠记录", "No sleep") : en ? `${dur(d.sleepMin)} sleep` : `睡了 ${dur(d.sleepMin)}`} ·{" "}
                {d.workouts.length === 0
                  ? t("没有运动", "no workouts")
                  : en
                    ? `${d.workouts.length} workout${d.workouts.length > 1 ? "s" : ""}`
                    : `${d.workouts.length} 次运动`}
              </span>
            </summary>
            {d.stages && (
              <SplitBar
                name={t("睡眠阶段", "Sleep stages")}
                parts={[
                  { name: t("浅睡", "Light"), value: d.stages.light, display: dur(d.stages.light), kind: "light" },
                  { name: t("深睡", "Deep"), value: d.stages.deep, display: dur(d.stages.deep), kind: "deep" },
                  { name: t("做梦期", "REM"), value: d.stages.rem, display: dur(d.stages.rem), kind: "rem" },
                  { name: t("醒着", "Awake"), value: d.stages.awake, display: dur(d.stages.awake), kind: "awake" },
                ]}
              />
            )}
            {d.workouts.length > 0 && (
              <ul className="workouts">
                {d.workouts.map((w) => (
                  <WorkoutRow key={w.id} w={w} />
                ))}
              </ul>
            )}
          </details>
        ))}
      </section>

      <section className="card">
        <details className="table-view">
          <summary>{t("查看全部数字", "All numbers")}</summary>
          <div className="day-table five" role="table">
            <div className="day-row day-head" role="row">
              <span role="columnheader">{t("日期", "Day")}</span>
              <span role="columnheader">{t("恢复", "Rec")}</span>
              <span role="columnheader">{t("睡眠", "Sleep")}</span>
              <span role="columnheader">{t("活动", "Strain")}</span>
              <span role="columnheader">{t("心率", "RHR")}</span>
              <span role="columnheader">HRV</span>
            </div>
            {data.history.map((d, i) => (
              <div className="day-row" role="row" key={d.date}>
                <span role="cell" className="day-name">
                  {dayLabel(d, i, en)}
                </span>
                <span role="cell">{d.recovery === null ? "—" : `${d.recovery}%`}</span>
                <span role="cell">{d.sleepMin === null ? "—" : shortDuration(d.sleepMin)}</span>
                <span role="cell">{d.strain === null ? "—" : d.strain.toFixed(1)}</span>
                <span role="cell">{show(d.restingHeartRate)}</span>
                <span role="cell">{show(d.hrv)}</span>
              </div>
            ))}
          </div>
        </details>
      </section>
    </div>
  );
}

function ProfileCard({ data }: { data: Dashboard }) {
  const { en, t, dur } = useL();
  const p = data.profile;
  const fullName = (en ? [p.firstName, p.lastName] : [p.lastName, p.firstName]).filter(Boolean).join(" ");
  const rows: [string, string][] = [];
  if (fullName) rows.push([t("姓名", "Name"), fullName]);
  if (p.email) rows.push([t("邮箱", "Email"), p.email]);
  if (p.heightMeter !== null) rows.push([t("身高", "Height"), `${Math.round(p.heightMeter * 100)} ${t("厘米", "cm")}`]);
  if (p.weightKg !== null) rows.push([t("体重", "Weight"), `${p.weightKg.toFixed(1)} ${t("公斤", "kg")}`]);
  if (p.maxHeartRate !== null) rows.push([t("个人最高心率", "Max heart rate"), `${p.maxHeartRate} ${t("次/分", "bpm")}`]);
  if (rows.length === 0) return null;
  return (
    <section className="card">
      <h2>{t("我的资料", "Profile")}</h2>
      <ul className="rows plain">
        {rows.map(([label, value]) => (
          <li key={label}>
            <span>{label}</span>
            <b>{value}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- page ---------- */

type Tab = "today" | "sleep" | "week";
const TABS: { id: Tab; label: [string, string]; icon: string }[] = [
  { id: "today", label: ["今天", "Today"], icon: "M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.400M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" },
  { id: "sleep", label: ["睡眠", "Sleep"], icon: "M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z" },
  { id: "week", label: ["7天", "Week"], icon: "M5 20v-6M12 20V5M19 20v-9" },
];

type View = "loading" | "ready" | "login" | "setup";

const LOGIN_ERRORS: Record<string, [string, string]> = {
  denied: ["没有完成授权。请再点一次「登录」，并在 Whoop 页面上点同意。", "Access wasn't granted. Sign in again and approve on the Whoop page."],
  state: ["登录超时了，请再试一次。", "The sign-in timed out. Please try again."],
  token: ["登录没有成功，请再试一次。如果一直不行，请让家人帮忙看一下。", "Sign-in failed. Please try again."],
  setup: ["网站还没有设置好，请让家人帮忙看一下。", "The site isn't configured yet."],
};

/**
 * The whole dashboard. `lang` picks the text, `home` is the path this copy lives at
 * (login and logout come back to it).
 */
export default function DashboardPage({ lang, home }: { lang: Lang; home: string }) {
  return (
    <LangContext.Provider value={lang}>
      <DashboardView home={home} />
    </LangContext.Provider>
  );
}

function DashboardView({ home }: { home: string }) {
  const { en, t } = useL();
  const [view, setView] = useState<View>("loading");
  const [data, setData] = useState<Dashboard | null>(null);
  const [demo, setDemo] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [justRefreshed, setJustRefreshed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  const [tab, setTab] = useState<Tab>("today");
  const busy = useRef(false);
  const lastLoad = useRef(0);

  const load = useCallback(
    async (manual: boolean) => {
      if (busy.current) return;
      busy.current = true;
      if (manual) setRefreshing(true);
      const started = Date.now();
      try {
        const isDemo = new URLSearchParams(window.location.search).get("demo") === "1";
        const res = await fetch(`/api/data${isDemo ? "?demo=1" : ""}`, { cache: "no-store" });
        const body = (await res.json()) as ApiResponse;
        if (body.status === "ok") {
          setData(body.data);
          setDemo(Boolean(body.demo));
          setError(null);
          setView("ready");
          lastLoad.current = Date.now();
          if (manual) {
            setJustRefreshed(true);
            setTimeout(() => setJustRefreshed(false), 2500);
          }
        } else if (body.status === "login") {
          setView("login");
        } else if (body.status === "setup") {
          setView("setup");
        } else {
          setError(en ? "Couldn't reach Whoop. Try again in a minute." : body.message);
          setView((v) => (v === "loading" ? "ready" : v));
        }
      } catch {
        setError(en ? "You seem to be offline. Check your connection and refresh." : "网络好像断了，请检查手机网络后再点「刷新」。");
        setView((v) => (v === "loading" ? "ready" : v));
      } finally {
        // keep the spinner up long enough that a tap visibly does something
        const wait = manual ? Math.max(0, 600 - (Date.now() - started)) : 0;
        setTimeout(() => {
          setRefreshing(false);
          busy.current = false;
        }, wait);
      }
    },
    [en],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    if (err) {
      setLoginError((LOGIN_ERRORS[err] ?? LOGIN_ERRORS.token)[en ? 1 : 0]);
      window.history.replaceState(null, "", window.location.pathname);
    }
    // the large-text switch is only offered on the Chinese page
    setBig(!en && window.localStorage.getItem("mw_big") === "1");
    load(false);

    // Refresh by itself every 3 minutes, and whenever the page comes back into view.
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load(false);
    }, AUTO_REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoad.current > 30_000) load(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, en]);

  useEffect(() => {
    document.documentElement.dataset.big = big ? "1" : "0";
  }, [big]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = en ? "log" : "";
    root.lang = en ? "en" : "zh-CN";
    return () => {
      root.dataset.theme = "";
    };
  }, [en]);

  const switchTab = (next: Tab) => {
    setTab(next);
    window.scrollTo({ top: 0 });
  };

  const toggleBig = () => {
    setBig((b) => {
      window.localStorage.setItem("mw_big", b ? "0" : "1");
      return !b;
    });
  };

  const nextParam = `next=${encodeURIComponent(home)}`;

  if (view === "loading") {
    return (
      <main className="center">
        <div className="spinner large" />
        <p>{t("正在读取数据…", "Loading…")}</p>
      </main>
    );
  }

  if (view === "setup") {
    return (
      <main className="center">
        <h1>{t("还差一步设置", "One more setup step")}</h1>
        <p>
          {t(
            "网站还没有填写 Whoop 的密钥（WHOOP_CLIENT_ID、WHOOP_CLIENT_SECRET、SESSION_SECRET）。请按照 README 里的步骤设置。",
            "The Whoop keys (WHOOP_CLIENT_ID, WHOOP_CLIENT_SECRET, SESSION_SECRET) aren't set. Follow the steps in the README.",
          )}
        </p>
        <a className="button secondary" href={`${home}?demo=1`}>
          {t("先看看示例页面", "See a demo")}
        </a>
      </main>
    );
  }

  if (view === "login") {
    return (
      <main className="center">
        <div className="logo" aria-hidden="true">
          {en ? (
            <svg viewBox="0 0 32 32">
              <circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeDasharray="40 57" transform="rotate(-90 16 16)" />
            </svg>
          ) : (
            "♥"
          )}
        </div>
        <h1>{t("妈妈的健康", "Body Log")}</h1>
        <p>{t("用 Whoop 账号登录一次，以后打开就能直接看到每天的数据。", "Sign in with Whoop once. After that your data is here whenever you open the page.")}</p>
        {loginError && <p className="error">{loginError}</p>}
        <a className="button" href={`/api/auth/login?${nextParam}`}>
          {t("登录", "Sign in with Whoop")}
        </a>
      </main>
    );
  }

  const updated = data
    ? justRefreshed
      ? t("✓ 已更新", "✓ Updated")
      : `${t("更新于", "Updated")} ${localClock(new Date(data.fetchedAt))}`
    : "";

  return (
    <main className="page">
      <header className="top">
        <div>
          <h1>{en ? (data?.name ? `Hi, ${data.name}` : "Body Log") : data?.name ? `${data.name}，您好` : "您好"}</h1>
          <p className="date">
            {todayText(en)}
            {data && <span aria-live="polite"> · {updated}</span>}
          </p>
        </div>
        {!en && (
          <button className="chip" onClick={toggleBig} aria-pressed={big}>
            {big ? "标准字" : "大字"}
          </button>
        )}
      </header>

      {demo && <p className="banner">{t("这是示例数据，不是真实数据。", "Sample data, not real data.")}</p>}
      {error && <p className="banner error">{error}</p>}

      {data && (
        <>
          {tab === "today" && (
            <>
              <Rings data={data} onSleep={() => switchTab("sleep")} />
              <RecoveryCard data={data} />
              <StrainCard data={data} />
              <WorkoutCard data={data} />
            </>
          )}
          {tab === "sleep" && <SleepCard data={data} />}
          {tab === "week" && (
            <>
              <HistoryCards data={data} />
              <ProfileCard data={data} />
            </>
          )}
        </>
      )}

      <footer className="foot">
        {!demo && (
          <form action={`/api/auth/logout?${nextParam}`} method="post">
            <button className="link" type="submit">
              {t("退出登录", "Sign out")}
            </button>
          </form>
        )}
      </footer>
      <div className="dock">
        <nav className="seg" aria-label={t("页面", "Sections")}>
          {TABS.map((item) => (
            <button
              key={item.id}
              className={`seg-item${tab === item.id ? " active" : ""}`}
              aria-current={tab === item.id ? "page" : undefined}
              onClick={() => switchTab(item.id)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={item.icon} />
              </svg>
              {t(...item.label)}
            </button>
          ))}
        </nav>
        <button className="seg seg-refresh" onClick={() => load(true)} disabled={refreshing} aria-label={t("刷新数据", "Refresh data")}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className={refreshing ? "spin" : ""}>
            <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5" />
          </svg>
          {t("刷新", "Refresh")}
        </button>
      </div>
    </main>
  );
}
