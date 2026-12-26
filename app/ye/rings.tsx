"use client";

import type { DayData } from "@/lib/types";
import { Ticker } from "./cards";
import { C, ZONES, fmtDuration, strainBand, zoneOf, type MetricId } from "./model";

/** The day's three headline numbers: what each ring and each big figure shows. */
export interface Headline {
  id: MetricId;
  label: string;
  value: number | null;
  digits: number;
  unit: string;
  /** how much of the ring is filled, 0 to 1 */
  frac: number;
  color: string;
  /** a few words beside the number: the zone, the hours slept, the strain band */
  words: string;
}

/** Outside in: recovery, sleep, strain. */
export function headlines(d: DayData | null): Headline[] {
  const recovery = d?.recovery ?? null;
  const sleep = d?.sleepPerformance ?? null;
  const strain = d?.strain ?? null;
  return [
    {
      id: "recovery",
      label: "Recovery",
      value: recovery,
      digits: 0,
      unit: "%",
      frac: (recovery ?? 0) / 100,
      color: recovery === null ? C.ink3 : ZONES[zoneOf(recovery)].base,
      words: recovery === null ? "Not scored yet" : ZONES[zoneOf(recovery)].name,
    },
    {
      id: "sleep",
      label: "Sleep",
      value: sleep,
      digits: 0,
      unit: "%",
      frac: (sleep ?? 0) / 100,
      color: C.violet,
      words: d?.sleepMin == null ? "No sleep recorded" : fmtDuration(d.sleepMin),
    },
    {
      id: "strain",
      label: "Strain",
      value: strain,
      digits: 1,
      unit: "",
      frac: (strain ?? 0) / 21,
      color: C.cyan,
      words: strain === null ? "Not scored yet" : strainBand(strain).name,
    },
  ];
}

/** Radii for three rings drawn in a square of `size` CSS pixels. */
export function ringGeometry(size: number) {
  const R = size / 2;
  // thin lines with clear air between them
  const line = Math.max(3.5, Math.min(6, size * 0.011));
  const gap = Math.max(9, size * 0.028);
  const radii = [0, 1, 2].map((i) => R - 10 - line / 2 - i * (line + gap));
  return { R, line, radii, inner: radii[2] - line / 2 };
}

/** Three rings round the body, each filled by today's value. */
export function Rings({ size, items }: { size: number; items: Headline[] }) {
  const { R, line, radii } = ringGeometry(size);
  return (
    <svg
      className="bl-rings"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={items.map((s) => `${s.label} ${s.value === null ? "no reading" : `${s.value.toFixed(s.digits)}${s.unit}`}`).join(", ")}
    >
      {items.map((s, i) => {
        const r = radii[i];
        const c = 2 * Math.PI * r;
        const f = Math.max(0, Math.min(1, s.frac));
        return (
          <g key={s.id} transform={`rotate(-90 ${R} ${R})`}>
            <circle className="bl-rings-track" cx={R} cy={R} r={r} strokeWidth={line} />
            {f > 0 && (
              <circle
                className="bl-rings-value"
                cx={R}
                cy={R}
                r={r}
                strokeWidth={line}
                stroke={s.color}
                strokeDasharray={`${f * c} ${c}`}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** The same three numbers, large, under the body. Press one to open it. */
export function BigStats({ items, onOpen }: { items: Headline[]; onOpen: (id: MetricId) => void }) {
  return (
    <div className="bl-big">
      {items.map((s) => (
        <button key={s.id} onClick={() => onOpen(s.id)} aria-label={`${s.label}: open details`}>
          <span className="bl-eyebrow">
            <i style={{ background: s.color }} aria-hidden="true" />
            {s.label}
          </span>
          <span className="bl-big-num">
            <Ticker value={s.value} digits={s.digits} />
            {s.unit && s.value !== null && <small>{s.unit}</small>}
          </span>
          <span className="bl-big-words">{s.words}</span>
        </button>
      ))}
    </div>
  );
}
