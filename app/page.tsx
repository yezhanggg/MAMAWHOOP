"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

function Explain({ children }: { children: React.ReactNode }) {
  return (
    <details className="explain">
      <summary>这是什么意思？</summary>
      <div className="explain-body">{children}</div>
    </details>
  );
}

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
  href,
  label,
  text,
  unit,
  fraction,
  kind,
}: {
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
    <a className="ring-link" href={href} aria-label={`${label} ${text}${unit ?? ""}`}>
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
function Rings({ data }: { data: Dashboard }) {
  const sleep = data.sleep?.state === "scored" ? data.sleep.performance : null;
  const rec = data.recovery.state === "scored" ? data.recovery.score : null;
  const strain = data.strain.state === "scored" ? data.strain.strain : null;
  return (
    <section className="rings" aria-label="今日概览">
      <Ring
        href="#sleep"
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
      <Explain>
        <p>
          <b>恢复分数</b>表示身体今天准备得怎么样，满分 100%。
          <b className="t-good">绿色（67 以上）</b>很好，<b className="t-ok">黄色（34–66）</b>一般，
          <b className="t-low">红色（33 以下）</b>要多休息。
        </p>
        <p>
          <b>静息心率</b>：睡觉时心脏每分钟跳几下。比平时低一点通常是好事。
        </p>
        <p>
          <b>心率变异 HRV</b>：数字越高，说明身体越放松、恢复越好。每个人不一样，只要和自己平时比就行。
        </p>
        <p>
          <b>血氧</b>：血液里的氧气含量，一般在 95% 以上。
        </p>
        <p>
          <b>皮肤温度</b>：睡觉时手腕皮肤的温度，会比体温低几度，这是正常的。主要看和自己平时比有没有明显升高。
        </p>
      </Explain>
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
          <div className="meter" aria-hidden="true">
            <div className="meter-fill strain" style={{ width: `${Math.min(100, (s.strain! / 21) * 100)}%` }} />
          </div>
          <div className="stats">
            <Stat label="消耗热量" value={show(s.kcal)} unit="千卡" />
            <Stat label="平均心率" value={show(s.avgHeartRate)} unit="次/分" />
            <Stat label="今日最高心率" value={show(s.maxHeartRate)} unit="次/分" />
            {s.personalMaxHeartRate !== null && (
              <Stat label="个人最高心率" value={show(s.personalMaxHeartRate)} unit="次/分" />
            )}
          </div>
        </>
      ) : s.state === "pending" ? (
        <Pending>正在计算中，过一会儿再点「刷新」看看。</Pending>
      ) : (
        <Pending>今天还没有活动数据。</Pending>
      )}
      <Explain>
        <p>
          <b>活动量</b>是 Whoop 根据心率算出来的，从 0 到 21。走路、做家务、运动都会让它升高，一天里只会越来越高。
        </p>
        <p>10 以下算轻松，10–14 适中，14 以上就是比较累的一天了。恢复分数低的那天，活动量低一点比较好。</p>
        <p>
          <b>消耗热量</b>是今天到现在为止身体一共消耗的能量（包括什么都不做时的消耗）。
        </p>
        <p>
          <b>今日最高心率</b>是今天心跳最快的时候每分钟跳了几下。<b>个人最高心率</b>是 Whoop
          估计您的心脏最快能跳到多少，平时活动不需要接近这个数字。
        </p>
      </Explain>
    </section>
  );
}

function StageBar({ label, min, total, kind }: { label: string; min: number | null; total: number; kind: string }) {
  const pct = min === null || total === 0 ? 0 : Math.min(100, (min / total) * 100);
  return (
    <div className="stage">
      <div className="stage-head">
        <span>{label}</span>
        <span className="stage-value">{duration(min)}</span>
      </div>
      <div className="meter" aria-hidden="true">
        <div className={`meter-fill ${kind}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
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
          <p className="verdict">
            {s.neededMin !== null && <>身体需要睡 <b>{duration(s.neededMin)}</b>。</>}
            {verdict}
          </p>
          <div className="stages">
            <StageBar label="浅睡" min={s.lightMin} total={s.inBedMin ?? 0} kind="light" />
            <StageBar label="深睡" min={s.deepMin} total={s.inBedMin ?? 0} kind="deep" />
            <StageBar label="做梦期" min={s.remMin} total={s.inBedMin ?? 0} kind="rem" />
            <StageBar label="醒着" min={s.awakeMin} total={s.inBedMin ?? 0} kind="awake" />
          </div>
          <div className="stats">
            <Stat label="睡眠达标" value={show(s.performance)} unit="%" />
            <Stat label="睡眠效率" value={show(s.efficiency)} unit="%" />
            <Stat label="呼吸频率" value={show(s.respiratoryRate, 1)} unit="次/分" />
            <Stat label="夜里醒动" value={show(s.disturbances)} unit="次" />
            <Stat label="睡眠规律" value={show(s.consistency)} unit="%" />
            <Stat label="睡眠周期" value={show(s.sleepCycles)} unit="个" />
          </div>
          <p className="note">在床上一共 {duration(s.inBedMin)}。</p>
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
      <Explain>
        <p>
          <b>睡眠时间</b>是真正睡着的时间，不算躺在床上醒着的时间。
        </p>
        <p>
          <b>深睡</b>让身体恢复体力，<b>做梦期</b>（快速眼动睡眠）帮助大脑休息和记忆，<b>浅睡</b>
          占的时间最多，这都是正常的。
        </p>
        <p>
          <b>身体需要</b>是 Whoop 估计您昨晚应该睡多久。<b>睡眠达标</b>就是实际睡的时间占它的百分之几，85%
          以上就不错。
        </p>
        <p>
          <b>睡眠效率</b>：躺在床上的时间里，有百分之几是真正睡着的。
        </p>
        <p>
          <b>睡眠规律</b>：最近几天上床和起床的时间是不是差不多。每天时间越固定，分数越高，对身体越好。
        </p>
        <p>
          <b>睡眠周期</b>：一晚上从浅睡到深睡再到做梦，算一个周期，一般一晚有三到五个。
        </p>
        <p>
          <b>夜里醒动</b>：夜里短暂醒来或翻身的次数，十次上下很常见，自己通常不记得。
        </p>
      </Explain>
    </section>
  );
}

const ZONE_NAMES = ["很轻松", "轻松", "中等", "有点累", "很累", "极限"];

function WorkoutRow({ w }: { w: WorkoutData }) {
  const parts = [duration(w.durationMin)];
  if (w.kcal !== null) parts.push(`${w.kcal} 千卡`);
  if (w.avgHeartRate !== null) parts.push(`平均心率 ${w.avgHeartRate}`);
  if (w.maxHeartRate !== null) parts.push(`最高心率 ${w.maxHeartRate}`);
  if (w.strain !== null) parts.push(`活动量 ${w.strain.toFixed(1)}`);
  if (w.distanceMeter !== null && w.distanceMeter >= 100) parts.push(`${(w.distanceMeter / 1000).toFixed(1)} 公里`);
  if (w.altitudeGainMeter !== null && w.altitudeGainMeter >= 5) parts.push(`爬升 ${Math.round(w.altitudeGainMeter)} 米`);
  const zones = (w.zonesMin ?? [])
    .map((m, i) => ({ m, name: ZONE_NAMES[i] }))
    .filter((z) => z.m >= 1)
    .map((z) => `${z.name} ${duration(z.m)}`);
  return (
    <li className="workout">
      <div className="workout-head">
        <span className="workout-name">{sportName(w.sport)}</span>
        <span className="workout-time">
          {clock(w.start, w.tz)}–{clock(w.end, w.tz)}
        </span>
      </div>
      <div className="workout-detail">{parts.join(" · ")}</div>
      {zones.length > 0 && <div className="workout-detail">强度：{zones.join(" · ")}</div>}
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
      <Explain>
        <p>这里是手环今天记录到的每一次运动：做了多久、消耗了多少热量、运动时的心率，以及这次运动的活动量。</p>
        <p>
          <b>强度</b>是按心率分的：心跳越快，强度越高。大部分时间在「轻松」和「中等」就很好。
        </p>
        <p>运动持续十几分钟以上、心率明显升高时，手环一般会自动记录，也可以在 Whoop 应用里手动开始。</p>
      </Explain>
    </section>
  );
}

function dayLabel(d: DayData, index: number): string {
  if (index === 0) return "今天";
  if (index === 1) return "昨天";
  const t = new Date(new Date(d.date).getTime() + offsetMinutes(d.tz) * 60000);
  return `周${"日一二三四五六"[t.getUTCDay()]} ${t.getUTCMonth() + 1}/${t.getUTCDate()}`;
}

function HistoryCard({ data }: { data: Dashboard }) {
  const days = data.history;
  const avg = (pick: (d: DayData) => number | null) => {
    const v = days.map(pick).filter((n): n is number => n !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const avgRecovery = avg((d) => d.recovery);
  const avgSleep = avg((d) => d.sleepMin);
  const avgStrain = avg((d) => d.strain);
  return (
    <section className="card" id="history">
      <h2>最近 7 天</h2>
      {days.length > 0 ? (
        <>
          <div className="day-table" role="table">
            <div className="day-row day-head" role="row">
              <span role="columnheader">日期</span>
              <span role="columnheader">恢复</span>
              <span role="columnheader">睡眠</span>
              <span role="columnheader">活动量</span>
            </div>
            {days.map((d, i) => (
              <div className="day-row" role="row" key={d.date}>
                <span role="cell" className="day-name">
                  {dayLabel(d, i)}
                </span>
                <span role="cell" className={d.recovery === null ? "" : `t-${recoveryLevel(d.recovery)}`}>
                  <b>{d.recovery === null ? "—" : `${d.recovery}%`}</b>
                </span>
                <span role="cell">{d.sleepMin === null ? "—" : shortDuration(d.sleepMin)}</span>
                <span role="cell">{d.strain === null ? "—" : d.strain.toFixed(1)}</span>
              </div>
            ))}
            <div className="day-row day-avg" role="row">
              <span role="cell">平均</span>
              <span role="cell">{avgRecovery === null ? "—" : `${Math.round(avgRecovery)}%`}</span>
              <span role="cell">{avgSleep === null ? "—" : shortDuration(Math.round(avgSleep))}</span>
              <span role="cell">{avgStrain === null ? "—" : avgStrain.toFixed(1)}</span>
            </div>
          </div>
        </>
      ) : (
        <Pending>还没有过去几天的数据。</Pending>
      )}
      <Explain>
        <p>
          这里是最近七天每天的恢复分数、晚上睡了多久、当天的活动量，最下面一行是这几天的平均数。睡眠一栏写的是「小时:分钟」，比如
          6:52 就是 6 小时 52 分。
        </p>
        <p>不用太在意某一天的高低，主要看这一周大体上是不是平稳。如果恢复连续好几天都是红色，就要多休息了。</p>
      </Explain>
    </section>
  );
}

/* ---------- page ---------- */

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
          <p className="date">{todayText()}</p>
        </div>
        <button className="chip" onClick={toggleBig} aria-pressed={big}>
          {big ? "标准字" : "大字"}
        </button>
      </header>

      {demo && <p className="banner">这是示例数据，不是真实数据。</p>}
      {error && <p className="banner error">{error}</p>}

      {data && (
        <>
          <Rings data={data} />
          <RecoveryCard data={data} />
          <StrainCard data={data} />
          <SleepCard data={data} />
          <WorkoutCard data={data} />
          <HistoryCard data={data} />
        </>
      )}

      <footer className="foot">
        <p>
          数字看起来不是最新的？请先打开手机上的 <b>Whoop 应用</b>，等它同步完，再回到这里点「刷新」。
        </p>
        <p>本页面仅供参考，不能代替医生的诊断。身体不舒服请及时看医生。</p>
        {!demo && (
          <form action="/api/auth/logout" method="post">
            <button className="link" type="submit">
              退出登录
            </button>
          </form>
        )}
      </footer>
      <div className="refresh-dock">
        <p className="updated" aria-live="polite">
          {justRefreshed ? "✓ 已经是最新数据" : data ? `上次更新 ${localClock(new Date(data.fetchedAt))}` : "还没有数据"}
        </p>
        <button className="button refresh" onClick={() => load(true)} disabled={refreshing}>
          {refreshing ? <span className="spinner" /> : <span className="refresh-icon" aria-hidden="true">↻</span>}
          {refreshing ? "正在刷新…" : "刷新数据"}
        </button>
      </div>
    </main>
  );
}
