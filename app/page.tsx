"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ColumnChart, LineChart, Meter, SplitBar, StackedColumnChart, ZoneBar, type Point, type Stack } from "./charts";
import { sportName } from "@/lib/sports";
import type { ApiResponse, Dashboard, DayData, SleepData, WorkoutData } from "@/lib/types";

const AUTO_REFRESH_MS = 3 * 60 * 1000;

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
function duration(min: number | null): string {
  if (min === null) return "—";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}分钟`;
  return m === 0 ? `${h}小时` : `${h}小时${m}分`;
}
function shortDuration(min: number): string {
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
}
const show = (n: number | null, digits = 0) => (n === null ? "—" : n.toFixed(digits));
function todayText(): string {
  const d = new Date();
  const week = "日一二三四五六"[d.getDay()];
  return `${d.getMonth() + 1}月${d.getDate()}日 星期${week}`;
}

/* ---------- plain-language readings ---------- */

type Level = "good" | "ok" | "low";
function recoveryLevel(score: number): Level {
  return score >= 67 ? "good" : score >= 34 ? "ok" : "low";
}
const RECOVERY_TEXT: Record<Level, { label: string; advice: string }> = {
  good: { label: "恢复得很好", advice: "身体状态不错，今天可以多活动活动。" },
  ok: { label: "恢复一般", advice: "可以正常活动，但别太累，注意休息。" },
  low: { label: "恢复不足", advice: "身体需要休息，今天多休息，早点睡。" },
};
function strainText(strain: number): string {
  if (strain < 10) return "活动量较轻";
  if (strain < 14) return "活动量适中";
  if (strain < 18) return "活动量较大";
  return "活动量很大";
}
function sleepText(s: SleepData): string | null {
  if (s.totalMin === null || s.neededMin === null || s.neededMin === 0) return null;
  const ratio = s.totalMin / s.neededMin;
  if (ratio >= 0.85) return "昨晚睡得够，很好。";
  if (ratio >= 0.7) return "昨晚睡得稍微少了一点。";
  return "昨晚睡得不够，今天找时间补个觉，晚上早点睡。";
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
  const sleep = data.sleep?.state === "scored" ? data.sleep.performance : null;
  const rec = data.recovery.state === "scored" ? data.recovery.score : null;
  const strain = data.strain.state === "scored" ? data.strain.strain : null;
  return (
    <section className="rings" aria-label="今日概览">
      <Ring
        href="#sleep"
        onClick={onSleep}
        label="睡眠"
        text={sleep === null ? "—" : String(Math.round(sleep))}
        unit="%"
        fraction={(sleep ?? 0) / 100}
        kind="sleep"
      />
      <Ring
        href="#recovery"
        label="恢复"
        text={rec === null ? "—" : String(rec)}
        unit="%"
        fraction={(rec ?? 0) / 100}
        kind={rec === null ? "sleep" : `level-${recoveryLevel(rec)}`}
      />
      <Ring
        href="#strain"
        label="活动量"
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
  const r = data.recovery;
  const scored = r.state === "scored" && r.score !== null;
  const level = scored ? recoveryLevel(r.score!) : null;
  return (
    <section className="card" id="recovery">
      <h2>今日恢复</h2>
      {scored && level ? (
        <>
          {!r.isToday && <p className="note">今天的恢复还没算出来，下面是上一次的结果。</p>}
          <div className="big-row">
            <div className="big-number">
              {r.score}
              <span> %</span>
            </div>
            <div className={`badge level-${level}`}>{RECOVERY_TEXT[level].label}</div>
          </div>
          <p className="verdict">{RECOVERY_TEXT[level].advice}</p>
          {r.calibrating && <p className="note">手环还在熟悉您的身体，头几天的数字仅供参考。</p>}
          <div className="stats">
            <Stat label="静息心率" value={show(r.restingHeartRate)} unit="次/分" />
            <Stat label="心率变异" value={show(r.hrv)} unit="毫秒" />
            <Stat label="血氧" value={show(r.spo2, 1)} unit="%" />
            <Stat label="皮肤温度" value={show(r.skinTemp, 1)} unit="°C" />
          </div>
        </>
      ) : r.state === "pending" ? (
        <Pending>正在计算中，过一会儿再点「刷新」看看。</Pending>
      ) : r.state === "unscorable" ? (
        <Pending>昨晚的数据不够，没办法算出恢复分数。睡觉时请把手环戴紧一点。</Pending>
      ) : (
        <Pending>还没有恢复数据。戴着手环睡一晚，第二天早上就有了。</Pending>
      )}
    </section>
  );
}

function StrainCard({ data }: { data: Dashboard }) {
  const s = data.strain;
  const scored = s.state === "scored" && s.strain !== null;
  return (
    <section className="card" id="strain">
      <h2>今日活动量</h2>
      {scored ? (
        <>
          <div className="big-row">
            <div className="big-number">
              {s.strain!.toFixed(1)}
              <span> / 21</span>
            </div>
            <div className="badge neutral">{strainText(s.strain!)}</div>
          </div>
          <Meter value={s.strain!} target={21} kind="strain" />
          <div className="stats">
            <Stat label="消耗热量" value={show(s.kcal)} unit="千卡" />
            <Stat label="平均心率" value={show(s.avgHeartRate)} unit="次/分" />
            <Stat label="今日最高心率" value={show(s.maxHeartRate)} unit="次/分" />
            {s.personalMaxHeartRate !== null && (
              <Stat label="个人最高心率" value={show(s.personalMaxHeartRate)} unit="次/分" />
            )}
          </div>
          {s.dayStart && <p className="note">这一天从昨晚 {clock(s.dayStart, s.tz)} 入睡算起。</p>}
        </>
      ) : s.state === "pending" ? (
        <Pending>正在计算中，过一会儿再点「刷新」看看。</Pending>
      ) : (
        <Pending>今天还没有活动数据。</Pending>
      )}
    </section>
  );
}

function SleepCard({ data }: { data: Dashboard }) {
  const s = data.sleep;
  const scored = s && s.state === "scored" && s.totalMin !== null;
  const verdict = s ? sleepText(s) : null;
  return (
    <section className="card" id="sleep">
      <h2>昨晚睡眠</h2>
      {s && scored ? (
        <>
          <div className="big-row">
            <div className="big-number">{duration(s.totalMin)}</div>
          </div>
          <p className="times">
            {clock(s.start, s.tz)} 上床 → {clock(s.end, s.tz)} 起床
          </p>
          {s.neededMin !== null && s.neededMin > 0 && (
            <div className="goal">
              <Meter value={s.totalMin ?? 0} target={s.neededMin} kind="sleep" />
              <div className="goal-text">
                <span>{verdict}</span>
                <span>需要 {duration(s.neededMin)}</span>
              </div>
            </div>
          )}
          <h3>睡眠阶段</h3>
          <SplitBar
            name="睡眠阶段"
            parts={[
              { name: "浅睡", value: s.lightMin ?? 0, display: duration(s.lightMin), kind: "light" },
              { name: "深睡", value: s.deepMin ?? 0, display: duration(s.deepMin), kind: "deep" },
              { name: "做梦期", value: s.remMin ?? 0, display: duration(s.remMin), kind: "rem" },
              { name: "醒着", value: s.awakeMin ?? 0, display: duration(s.awakeMin), kind: "awake" },
            ]}
          />
          <div className="stats">
            <Stat label="睡眠达标" value={show(s.performance)} unit="%" />
            <Stat label="睡眠效率" value={show(s.efficiency)} unit="%" />
            <Stat label="呼吸频率" value={show(s.respiratoryRate, 1)} unit="次/分" />
            <Stat label="夜里醒动" value={show(s.disturbances)} unit="次" />
            <Stat label="睡眠规律" value={show(s.consistency)} unit="%" />
            <Stat label="睡眠周期" value={show(s.sleepCycles)} unit="个" />
          </div>
          <p className="note">
            在床上一共 {duration(s.inBedMin)}。
            {s.noDataMin !== null && s.noDataMin > 0 && `其中 ${duration(s.noDataMin)} 手环没有记录到数据。`}
          </p>
          {s.needBaselineMin !== null && <h3>身体需要的睡眠</h3>}
          {s.needBaselineMin !== null && (
            <ul className="rows" aria-label="身体需要的睡眠是怎么算的">
              <li>
                <span>平时需要</span>
                <b>{duration(s.needBaselineMin)}</b>
              </li>
              <li>
                <span>补前几天欠的觉</span>
                <b>+{duration(s.needDebtMin ?? 0)}</b>
              </li>
              <li>
                <span>因为最近的活动量</span>
                <b>+{duration(s.needStrainMin ?? 0)}</b>
              </li>
              <li>
                <span>午睡抵掉</span>
                <b>−{duration(Math.abs(s.needNapMin ?? 0))}</b>
              </li>
              <li className="total">
                <span>身体需要睡</span>
                <b>{duration(s.neededMin)}</b>
              </li>
            </ul>
          )}
        </>
      ) : s && s.state === "pending" ? (
        <Pending>
          {clock(s.start, s.tz)} 上床 → {clock(s.end, s.tz)} 起床。睡眠分析还在计算，过一会儿再点「刷新」。
        </Pending>
      ) : (
        <Pending>还没有睡眠数据。戴着手环睡觉，起床后打开 Whoop 应用同步一下。</Pending>
      )}
      {data.naps.length > 0 && (
        <p className="note">
          今天午睡：
          {data.naps.map((n) => `${clock(n.start, n.tz)} 睡了 ${duration(n.totalMin)}`).join("，")}
        </p>
      )}
    </section>
  );
}

const ZONE_NAMES = ["很轻松", "轻松", "中等", "有点累", "很累", "极限"];

function WorkoutRow({ w }: { w: WorkoutData }) {
  const extra: string[] = [];
  if (w.maxHeartRate !== null) extra.push(`最高心率 ${w.maxHeartRate}`);
  if (w.distanceMeter !== null && w.distanceMeter >= 100) extra.push(`${(w.distanceMeter / 1000).toFixed(1)} 公里`);
  if (w.altitudeGainMeter !== null && w.altitudeGainMeter >= 5) extra.push(`爬升 ${Math.round(w.altitudeGainMeter)} 米`);
  return (
    <li className="workout">
      <div className="workout-head">
        <span className="workout-name">{sportName(w.sport)}</span>
        <span className="workout-time">
          {clock(w.start, w.tz)}–{clock(w.end, w.tz)}
        </span>
      </div>
      <div className="mini-stats">
        <div>
          <b>{duration(w.durationMin)}</b>
          <span>时长</span>
        </div>
        <div>
          <b>{show(w.kcal)}</b>
          <span>千卡</span>
        </div>
        <div>
          <b>{show(w.avgHeartRate)}</b>
          <span>平均心率</span>
        </div>
        <div>
          <b>{w.strain === null ? "—" : w.strain.toFixed(1)}</b>
          <span>活动量</span>
        </div>
      </div>
      {extra.length > 0 && <div className="workout-detail">{extra.join(" · ")}</div>}
      {w.zonesMin && <ZoneBar zones={w.zonesMin} names={ZONE_NAMES} />}
    </li>
  );
}

function WorkoutCard({ data }: { data: Dashboard }) {
  return (
    <section className="card" id="workouts">
      <h2>今天的运动</h2>
      {data.workouts.length > 0 ? (
        <ul className="workouts">
          {data.workouts.map((w) => (
            <WorkoutRow key={w.id} w={w} />
          ))}
        </ul>
      ) : (
        <Pending>今天还没有记录到运动。出去走一走吧。</Pending>
      )}
    </section>
  );
}

function dayLabel(d: DayData, index: number): string {
  if (index === 0) return "今天";
  if (index === 1) return "昨天";
  const t = new Date(new Date(d.date).getTime() + offsetMinutes(d.tz) * 60000);
  return `周${"日一二三四五六"[t.getUTCDay()]} ${t.getUTCMonth() + 1}/${t.getUTCDate()}`;
}
/** Short label for a chart axis: 周二 … 昨天 今天 */
function axisLabel(d: DayData, index: number): string {
  if (index === 0) return "今天";
  if (index === 1) return "昨天";
  const t = new Date(new Date(d.date).getTime() + offsetMinutes(d.tz) * 60000);
  return `周${"日一二三四五六"[t.getUTCDay()]}`;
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
  return (
    <section className="card">
      <h2>{title}</h2>
      <div className="trend-head">
        <span className="trend-number">{headline}</span>
        <span className="trend-caption">7 天平均</span>
      </div>
      {children}
      {note && <div className="chart-note">{note}</div>}
    </section>
  );
}

function HistoryCards({ data }: { data: Dashboard }) {
  // oldest on the left, today on the right
  const days = data.history.map((d, i) => ({ d, label: axisLabel(d, i) })).reverse();
  if (days.length === 0) {
    return (
      <section className="card" id="history">
        <h2>最近 7 天</h2>
        <Pending>还没有过去几天的数据。</Pending>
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
          { kind: "deep", name: "深睡", value: d.stages.deep },
          { kind: "rem", name: "做梦期", value: d.stages.rem },
          { kind: "light", name: "浅睡", value: d.stages.light },
        ]
      : null,
  }));
  const strainMax = Math.min(21, Math.max(10, ...strain.map((p) => p.value ?? 0)) * 1.1);
  const sleepMax = Math.max(8 * 60, ...sleep.map((p) => p.value ?? 0)) * 1.05;

  return (
    <div id="history">
      <TrendCard
        title="恢复"
        headline={avgRecovery === null ? "—" : `${Math.round(avgRecovery)}%`}
        note={
          <div className="legend-row">
            <span><span className="swatch tone-good" aria-hidden="true" />好 67+</span>
            <span><span className="swatch tone-ok" aria-hidden="true" />一般 34–66</span>
            <span><span className="swatch tone-low" aria-hidden="true" />不足 0–33</span>
          </div>
        }
      >
        <ColumnChart name="每天的恢复分数" points={recovery} max={100} kind="recovery" />
      </TrendCard>

      <TrendCard
        title="睡眠"
        headline={avgSleep === null ? "—" : duration(Math.round(avgSleep))}
        note={
          <div className="legend-row">
            <span><span className="swatch light" aria-hidden="true" />浅睡</span>
            <span><span className="swatch deep" aria-hidden="true" />深睡</span>
            <span><span className="swatch rem" aria-hidden="true" />做梦期</span>
            <span><span className="ref-key" aria-hidden="true" />7 天平均</span>
            <span>数字是「小时:分钟」</span>
          </div>
        }
      >
        <StackedColumnChart name="每晚睡眠时间和睡眠阶段" stacks={sleepStacks} max={sleepMax} reference={avgSleep} />
      </TrendCard>

      <TrendCard title="活动量" headline={avgStrain === null ? "—" : avgStrain.toFixed(1)}>
        <ColumnChart name="每天的活动量" points={strain} max={strainMax} kind="strain" />
      </TrendCard>

      <TrendCard title="静息心率" headline={avgRhr === null ? "—" : `${Math.round(avgRhr)} 次/分`}>
        <LineChart name="每天的静息心率" points={rhr} kind="rhr" />
      </TrendCard>

      <TrendCard title="心率变异 HRV" headline={avgHrv === null ? "—" : `${Math.round(avgHrv)} 毫秒`}>
        <LineChart name="每天的心率变异" points={hrv} kind="hrv" />
      </TrendCard>

      <section className="card">
        <h2>每天明细</h2>
        <p className="note">点开某一天，看那天的睡眠阶段和运动。</p>
        {data.history.map((d, i) => (
          <details className="day-detail" key={d.date}>
            <summary>
              <span className="day-name">{dayLabel(d, i)}</span>
              <span className="day-sum">
                {d.sleepMin === null ? "没有睡眠记录" : `睡了 ${duration(d.sleepMin)}`} ·{" "}
                {d.workouts.length === 0 ? "没有运动" : `${d.workouts.length} 次运动`}
              </span>
            </summary>
            {d.stages && (
              <SplitBar
                name="睡眠阶段"
                parts={[
                  { name: "浅睡", value: d.stages.light, display: duration(d.stages.light), kind: "light" },
                  { name: "深睡", value: d.stages.deep, display: duration(d.stages.deep), kind: "deep" },
                  { name: "做梦期", value: d.stages.rem, display: duration(d.stages.rem), kind: "rem" },
                  { name: "醒着", value: d.stages.awake, display: duration(d.stages.awake), kind: "awake" },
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
          <summary>查看全部数字</summary>
          <div className="day-table five" role="table">
            <div className="day-row day-head" role="row">
              <span role="columnheader">日期</span>
              <span role="columnheader">恢复</span>
              <span role="columnheader">睡眠</span>
              <span role="columnheader">活动</span>
              <span role="columnheader">心率</span>
              <span role="columnheader">HRV</span>
            </div>
            {data.history.map((d, i) => (
              <div className="day-row" role="row" key={d.date}>
                <span role="cell" className="day-name">
                  {dayLabel(d, i)}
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
  const p = data.profile;
  const fullName = [p.lastName, p.firstName].filter(Boolean).join(" ");
  const rows: [string, string][] = [];
  if (fullName) rows.push(["姓名", fullName]);
  if (p.email) rows.push(["邮箱", p.email]);
  if (p.heightMeter !== null) rows.push(["身高", `${Math.round(p.heightMeter * 100)} 厘米`]);
  if (p.weightKg !== null) rows.push(["体重", `${p.weightKg.toFixed(1)} 公斤`]);
  if (p.maxHeartRate !== null) rows.push(["个人最高心率", `${p.maxHeartRate} 次/分`]);
  if (rows.length === 0) return null;
  return (
    <section className="card">
      <h2>我的资料</h2>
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
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "today", label: "今天", icon: "M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.400M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" },
  { id: "sleep", label: "睡眠", icon: "M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z" },
  { id: "week", label: "7天", icon: "M5 20v-6M12 20V5M19 20v-9" },
];

type View = "loading" | "ready" | "login" | "setup";

const LOGIN_ERRORS: Record<string, string> = {
  denied: "没有完成授权。请再点一次「登录」，并在 Whoop 页面上点同意。",
  state: "登录超时了，请再试一次。",
  token: "登录没有成功，请再试一次。如果一直不行，请让家人帮忙看一下。",
  setup: "网站还没有设置好，请让家人帮忙看一下。",
};

export default function Page() {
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

  const load = useCallback(async (manual: boolean) => {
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
        setError(body.message);
        setView((v) => (v === "loading" ? "ready" : v));
      }
    } catch {
      setError("网络好像断了，请检查手机网络后再点「刷新」。");
      setView((v) => (v === "loading" ? "ready" : v));
    } finally {
      // keep the spinner up long enough that a tap visibly does something
      const wait = manual ? Math.max(0, 600 - (Date.now() - started)) : 0;
      setTimeout(() => {
        setRefreshing(false);
        busy.current = false;
      }, wait);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    if (err) {
      setLoginError(LOGIN_ERRORS[err] ?? LOGIN_ERRORS.token);
      window.history.replaceState(null, "", window.location.pathname);
    }
    setBig(window.localStorage.getItem("mw_big") === "1");
    load(false);

    // Refresh by itself every 3 minutes, and whenever she comes back to the page.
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
  }, [load]);

  useEffect(() => {
    document.documentElement.dataset.big = big ? "1" : "0";
  }, [big]);

  const switchTab = (t: Tab) => {
    setTab(t);
    window.scrollTo({ top: 0 });
  };

  const toggleBig = () => {
    setBig((b) => {
      window.localStorage.setItem("mw_big", b ? "0" : "1");
      return !b;
    });
  };

  if (view === "loading") {
    return (
      <main className="center">
        <div className="spinner large" />
        <p>正在读取数据…</p>
      </main>
    );
  }

  if (view === "setup") {
    return (
      <main className="center">
        <h1>还差一步设置</h1>
        <p>
          网站还没有填写 Whoop 的密钥（WHOOP_CLIENT_ID、WHOOP_CLIENT_SECRET、SESSION_SECRET）。请按照 README
          里的步骤设置。
        </p>
        <a className="button secondary" href="/?demo=1">
          先看看示例页面
        </a>
      </main>
    );
  }

  if (view === "login") {
    return (
      <main className="center">
        <div className="logo" aria-hidden="true">
          ♥
        </div>
        <h1>妈妈的健康</h1>
        <p>用 Whoop 账号登录一次，以后打开就能直接看到每天的数据。</p>
        {loginError && <p className="error">{loginError}</p>}
        <a className="button" href="/api/auth/login">
          登录
        </a>
      </main>
    );
  }

  return (
    <main className="page">
      <header className="top">
        <div>
          <h1>{data?.name ? `${data.name}，您好` : "您好"}</h1>
          <p className="date">
            {todayText()}
            {data && <span aria-live="polite"> · {justRefreshed ? "✓ 已更新" : `更新于 ${localClock(new Date(data.fetchedAt))}`}</span>}
          </p>
        </div>
        <button className="chip" onClick={toggleBig} aria-pressed={big}>
          {big ? "标准字" : "大字"}
        </button>
      </header>

      {demo && <p className="banner">这是示例数据，不是真实数据。</p>}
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
          <form action="/api/auth/logout" method="post">
            <button className="link" type="submit">
              退出登录
            </button>
          </form>
        )}
      </footer>
      <div className="dock">
        <nav className="seg" aria-label="页面">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`seg-item${tab === t.id ? " active" : ""}`}
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => switchTab(t.id)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={t.icon} />
              </svg>
              {t.label}
            </button>
          ))}
        </nav>
        <button className="seg seg-refresh" onClick={() => load(true)} disabled={refreshing} aria-label="刷新数据">
          <svg viewBox="0 0 24 24" aria-hidden="true" className={refreshing ? "spin" : ""}>
            <path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5" />
          </svg>
          刷新
        </button>
      </div>
    </main>
  );
}
