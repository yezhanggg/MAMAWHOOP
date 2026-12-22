"use client";

import { useEffect, useRef, useState } from "react";
import { sportName } from "@/lib/sports";
import type { Day, Metric } from "./model";
import {
  C,
  ORGAN_NAMES,
  ZONES,
  deltaTone,
  fmtDuration,
  fmtValue,
  fortnightBadge,
  metricColor,
  stats,
  strainBand,
  valuesOf,
  zoneOf,
} from "./model";

const prefersCalm = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A number that counts to its new value instead of jumping. */
export function Ticker({ value, digits }: { value: number | null; digits: number }) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    const from = current.current;
    if (value === null || from === null || from === value || prefersCalm()) {
      current.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 420);
      const eased = 1 - Math.pow(1 - k, 4);
      current.current = from + (value - from) * eased;
      setShown(current.current);
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <>
      {shown === null
        ? "—"
        : shown.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}
    </>
  );
}

export function MiniRing({ frac, color, size = 46 }: { frac: number; color: string; size?: number }) {
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, frac));
  return (
    <svg className="bl-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.grid} strokeWidth="5" />
      <circle
        className="bl-ring-value"
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${f * c} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

/** The last fortnight in miniature: the run in a quiet tone, the selected day in the accent. */
export function Spark({ values, color, bars = false }: { values: (number | null)[]; color: string; bars?: boolean }) {
  const W = 76;
  const H = 30;
  const known = values.filter((v): v is number => v !== null);
  if (known.length < 2) return <svg className="bl-spark" width={W} height={H} aria-hidden="true" />;
  const lo = bars ? 0 : Math.min(...known);
  const hi = Math.max(...known);
  const span = hi - lo || 1;
  const x = (i: number) => 4 + (i / Math.max(1, values.length - 1)) * (W - 8);
  const y = (v: number) => H - 4 - ((v - lo) / span) * (H - 9);
  if (bars) {
    const w = Math.max(2, (W - 8) / values.length - 2);
    return (
      <svg className="bl-spark" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {values.map((v, i) =>
          v === null ? null : (
            <rect
              key={i}
              x={x(i) - w / 2}
              y={v === 0 ? H - 5 : y(v)}
              width={w}
              height={v === 0 ? 1 : H - 4 - y(v)}
              rx="1"
              fill={i === values.length - 1 ? color : C.axis}
            />
          ),
        )}
      </svg>
    );
  }
  const points = values.map((v, i) => (v === null ? null : ([x(i), y(v)] as const))).filter((p) => p !== null);
  const last = values[values.length - 1];
  return (
    <svg className="bl-spark" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path d={points.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("")} fill="none" stroke={C.ink3} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      {last !== null && <circle cx={x(values.length - 1)} cy={y(last)} r="3.5" fill={color} stroke={C.surface} strokeWidth="2" />}
    </svg>
  );
}

export type FocusState = "idle" | "active" | "related" | "dim";

interface CardProps {
  metric: Metric;
  days: Day[];
  selected: number;
  /** the days the footnote compares against */
  rangeDays: Day[];
  rangeLabel: string;
  state: FocusState;
  onPress: () => void;
  onHover: (on: boolean) => void;
  innerRef: (el: HTMLButtonElement | null) => void;
  /** how far the card leans in toward the dial, in px (wide layout only) */
  shift?: number;
}

/** What a reading says about itself in a few words, beside the number. */
export function metricWords(metric: Metric, day: Day | undefined): string | null {
  const d = day?.d;
  if (!d) return null;
  if (metric.id === "sleep") return d.sleepMin === null ? null : fmtDuration(d.sleepMin);
  if (metric.id === "recovery") return d.recovery === null ? null : ZONES[zoneOf(d.recovery)].name;
  if (metric.id === "strain") return d.strain === null ? null : strainBand(d.strain).name;
  if (metric.id === "workouts") {
    if (d.workouts.length === 0) return "Rest day";
    const names = [...new Set(d.workouts.map((w) => sportName(w.sport, true)))];
    return names.length > 2 ? `${names.slice(0, 2).join(", ")} +${names.length - 2}` : names.join(", ");
  }
  return null;
}

export function OrbitCard({ metric, days, selected, rangeDays, rangeLabel, state, onPress, onHover, innerRef, shift = 0 }: CardProps) {
  const day = days[selected];
  const value = day?.d ? metric.get(day.d) : null;
  const color = metricColor(metric, day?.d ?? null);
  const average = stats(valuesOf(rangeDays, metric))?.mean ?? null;
  const words = metricWords(metric, day);
  const badge = fortnightBadge(days, selected, metric);
  const fortnight = valuesOf(days.slice(Math.max(0, selected - 13), selected + 1), metric);

  let foot: React.ReactNode = "No reading";
  if (value !== null && average !== null) {
    const delta = value - average;
    const tone = deltaTone(metric, delta);
    const size = fmtValue(metric, Math.abs(delta));
    foot =
      Number(size.replace(/,/g, "")) === 0 ? (
        <>On the {rangeLabel} avg</>
      ) : (
        <>
          <b data-tone={tone}>
            {delta > 0 ? "+" : "−"}
            {size}
          </b>{" "}
          vs {rangeLabel} avg
        </>
      );
  }

  return (
    <button
      ref={innerRef}
      className="bl-card bl-panel"
      data-state={state}
      data-side={metric.side}
      style={shift ? { translate: `${shift}px 0` } : undefined}
      onClick={onPress}
      onPointerEnter={(e) => e.pointerType === "mouse" && onHover(true)}
      onPointerLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      aria-label={`${metric.name}: ${fmtValue(metric, value)} ${metric.unit}. Open details.`}
    >
      <span className="bl-eyebrow">
        <i style={{ background: color.base }} aria-hidden="true" />
        {metric.name}
        <em>{ORGAN_NAMES[metric.organ]}</em>
      </span>
      <span className="bl-card-main">
        <span className="bl-num">
          <Ticker value={value} digits={metric.digits} />
          {metric.unit && <small>{metric.unit}</small>}
        </span>
        {metric.ringMax ? (
          <MiniRing frac={(value ?? 0) / metric.ringMax} color={color.base} />
        ) : (
          <Spark values={fortnight} color={color.hi} bars={metric.id === "workouts"} />
        )}
      </span>
      <span className="bl-card-foot">
        {words && <strong>{words}</strong>}
        <span>{foot}</span>
      </span>
      {badge && (
        <span className="bl-badge" data-tone={metric.good === null ? "flat" : (badge === "high") === (metric.good === "up") ? "good" : "bad"}>
          <span className="bl-badge-long">14-day {badge}</span>
          <span className="bl-badge-short" aria-hidden="true">
            {badge === "high" ? "▲" : "▼"} 14d
          </span>
        </span>
      )}
    </button>
  );
}
