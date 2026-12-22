"use client";

import { useRef } from "react";
import type { Day } from "./model";
import { C, ZONES, dayLabel, dayOfMonth, monthName, sleepStep, strainBand, zoneOf } from "./model";

export type DialMode = "recovery" | "sleep" | "strain" | "hrv";
export const DIAL_MODES: { id: DialMode; name: string; unit: string }[] = [
  { id: "recovery", name: "Recovery", unit: "%" },
  { id: "sleep", name: "Sleep", unit: "%" },
  { id: "strain", name: "Strain", unit: "" },
  { id: "hrv", name: "HRV", unit: " ms" },
];

/** The dial leaves this much of the circle open at the top for the day's label. */
const GAP = 30;
const SPAN = 360 - GAP;

/** Radii for a dial drawn in a square of `size` CSS pixels. */
export function dialGeometry(size: number) {
  const R = size / 2;
  const barMax = Math.max(24, Math.min(58, size * 0.088));
  const tip = R - 20;
  const base = tip - barMax;
  return { R, barMax, tip, base };
}

/** What one day shows on the dial: a length from 0 to 1, a colour, and words for it. */
export function dialReading(
  day: Day,
  mode: DialMode,
  hrv: { min: number; max: number } | null,
): { frac: number; color: string; hi: string; text: string } | null {
  const d = day.d;
  if (!d) return null;
  if (mode === "recovery") {
    if (d.recovery === null) return null;
    const z = ZONES[zoneOf(d.recovery)];
    return { frac: d.recovery / 100, color: z.base, hi: z.hi, text: `Recovery ${d.recovery}% · ${z.name}` };
  }
  if (mode === "sleep") {
    if (d.sleepPerformance === null) return null;
    const step = sleepStep(d.sleepPerformance);
    return {
      frac: d.sleepPerformance / 100,
      color: step.color,
      hi: C.violetHi,
      text: `Sleep performance ${Math.round(d.sleepPerformance)}%`,
    };
  }
  if (mode === "strain") {
    if (d.strain === null) return null;
    const band = strainBand(d.strain);
    return { frac: d.strain / 21, color: band.color, hi: "#c2f1fd", text: `Strain ${d.strain.toFixed(1)} · ${band.name}` };
  }
  if (d.hrv === null || !hrv) return null;
  const span = hrv.max - hrv.min || 1;
  // relative to this stretch's own low and high; length only, so one off-white
  return { frac: 0.12 + 0.88 * ((d.hrv - hrv.min) / span), color: "#c9c8be", hi: C.ink, text: `HRV ${d.hrv} ms` };
}

interface Props {
  size: number;
  days: Day[];
  /** first day inside the selected range */
  rangeStart: number;
  selected: number;
  hover: number | null;
  mode: DialMode;
  onSelect: (index: number) => void;
  onHover: (index: number | null) => void;
}

/** Every day as a bar radiating round the body. Click a bar, or drag round the ring to scrub. */
export function Dial({ size, days, rangeStart, selected, hover, mode, onSelect, onHover }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const n = days.length;
  const { R, barMax, tip, base } = dialGeometry(size);
  const slot = SPAN / Math.max(1, n);
  const angle = (i: number) => GAP / 2 + (i + 0.5) * slot;
  const at = (deg: number, r: number): [number, number] => {
    const a = (deg * Math.PI) / 180;
    return [R + r * Math.sin(a), R - r * Math.cos(a)];
  };
  const arc = (from: number, to: number, r: number) => {
    const [x1, y1] = at(from, r);
    const [x2, y2] = at(to, r);
    return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };

  const hrvValues = days.map((day) => day.d?.hrv).filter((v): v is number => v != null);
  const hrv = hrvValues.length ? { min: Math.min(...hrvValues), max: Math.max(...hrvValues) } : null;

  // bars are capped at 22px wide; spare room stays as air
  const width = Math.max(1.5, Math.min(22, ((2 * Math.PI * base * slot) / 360) * 0.62));
  const bar = (len: number) => {
    const top = R - base - len;
    const bottom = R - base;
    const r = Math.min(width / 2, 3, len / 2);
    const l = R - width / 2;
    const rt = R + width / 2;
    return `M${l} ${bottom}V${top + r}Q${l} ${top} ${l + r} ${top}H${rt - r}Q${rt} ${top} ${rt} ${top + r}V${bottom}Z`;
  };

  /** Which day is under the pointer. Scrubbing lands on the nearest recorded day. */
  const indexAt = (e: React.PointerEvent): number | null => {
    const box = ref.current?.getBoundingClientRect();
    if (!box || n === 0) return null;
    const dx = e.clientX - (box.left + box.width / 2);
    const dy = e.clientY - (box.top + box.height / 2);
    const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    const raw = Math.max(0, Math.min(n - 1, Math.floor((deg - GAP / 2) / slot)));
    for (let step = 0; step < n; step++) {
      if (days[raw - step]?.d) return raw - step;
      if (days[raw + step]?.d) return raw + step;
    }
    return null;
  };

  const sel = days[selected];
  const selReading = sel ? dialReading(sel, mode, hrv) : null;
  const selLen = selReading ? Math.max(4, selReading.frac * barMax) : 6;

  return (
    <svg
      ref={ref}
      className="bl-dial"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="slider"
      tabIndex={0}
      aria-label="Day"
      aria-valuemin={0}
      aria-valuemax={Math.max(0, n - 1)}
      aria-valuenow={selected}
      aria-valuetext={sel ? `${dayLabel(sel)}${selReading ? `, ${selReading.text}` : ""}` : undefined}
    >
      {/* the track, and the arc that marks the selected range */}
      <path className="bl-dial-track" d={arc(GAP / 2, 360 - GAP / 2, base - 1)} />
      <path className="bl-dial-range" d={arc(GAP / 2 + rangeStart * slot, 360 - GAP / 2, base - 8)} />

      {/* month marks just inside the ring, where they can never be clipped */}
      {days.map((day, i) => {
        if (i === 0 || dayOfMonth(day) !== 1) return null;
        const edge = GAP / 2 + i * slot;
        const [x1, y1] = at(edge, base - 13);
        const [x2, y2] = at(edge, base - 19);
        const [tx, ty] = at(edge + (16 / (base - 28)) * (180 / Math.PI), base - 28);
        return (
          <g key={day.key} className="bl-dial-month">
            <line x1={x1} y1={y1} x2={x2} y2={y2} />
            <text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle">
              {monthName(day).toUpperCase()}
            </text>
          </g>
        );
      })}

      <g className="bl-dial-bars">
        {days.map((day, i) => {
          const reading = dialReading(day, mode, hrv);
          const inRange = i >= rangeStart;
          const isSel = i === selected;
          const isHover = i === hover;
          const rotate = `rotate(${angle(i).toFixed(3)} ${R} ${R})`;
          if (!reading) {
            // a day with no recording still holds its slot
            return (
              <circle
                key={day.key}
                className="bl-dial-empty"
                cx={R}
                cy={R - base - 3}
                r={Math.min(1.6, width / 2)}
                transform={rotate}
                opacity={inRange ? 1 : 0.45}
              />
            );
          }
          return (
            <path
              key={day.key}
              d={bar(Math.max(4, reading.frac * barMax))}
              transform={rotate}
              fill={isSel || isHover ? reading.hi : reading.color}
              opacity={isSel || isHover ? 1 : inRange ? 0.86 : 0.28}
              style={isSel ? { filter: `drop-shadow(0 0 5px ${reading.color})` } : undefined}
            />
          );
        })}
      </g>

      {/* the selected day: a hairline through the bar and a marker at the rim */}
      {sel && (
        <g className="bl-dial-cursor" transform={`rotate(${angle(selected).toFixed(3)} ${R} ${R})`}>
          <line x1={R} y1={R - base + 12} x2={R} y2={R - base + 4} />
          <line x1={R} y1={R - base - selLen - 3} x2={R} y2={R - tip - 6} />
          <path d={`M${R - 4} ${R - tip - 12}L${R + 4} ${R - tip - 12}L${R} ${R - tip - 6}Z`} />
        </g>
      )}

      {/* one wide, invisible ring takes every click and drag */}
      <circle
        className="bl-dial-hit"
        cx={R}
        cy={R}
        r={(base + tip) / 2 + 2}
        strokeWidth={barMax + 30}
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          const i = indexAt(e);
          if (i !== null) onSelect(i);
        }}
        onPointerMove={(e) => {
          const i = indexAt(e);
          if (dragging.current) {
            if (i !== null && i !== selected) onSelect(i);
          } else if (e.pointerType === "mouse") onHover(i);
        }}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        onPointerLeave={() => onHover(null)}
      />
    </svg>
  );
}
