"use client";

/**
 * Hand-written SVG charts for the detail sheet. Shared rules:
 *  - one hovered day is shared by every day-indexed view, the dial included
 *  - the hit target is the whole day slot at full height, never just the painted bar
 *  - bars are capped at 22px; tops are rounded, baselines square
 *  - tooltips lead with the value, follow with the label, and key the series by a short stroke
 */
import { createContext, useContext, useState } from "react";
import { sportName } from "@/lib/sports";
import type { Day, Metric } from "./model";
import {
  C,
  HR_ZONES,
  STAGES,
  WEEKDAYS_MON_FIRST,
  ZONES,
  clockMinutes,
  dayLabel,
  dayOfMonth,
  fmtClockMinutes,
  fmtDuration,
  fmtValue,
  metricColor,
  monthName,
  stats,
  strainBand,
  valuesOf,
  weekday,
  zoneOf,
  type Zone,
} from "./model";
import { useSize } from "./ui";

export interface ChartState {
  /** the days in the selected range, oldest first */
  days: Day[];
  /** timeline index of the hovered day */
  hover: number | null;
  selected: number;
  onHover: (i: number | null) => void;
  onSelect: (i: number) => void;
}
export const ChartContext = createContext<ChartState>({
  days: [],
  hover: null,
  selected: -1,
  onHover: () => {},
  onSelect: () => {},
});

interface TipRow {
  color?: string;
  value: string;
  label: string;
}
interface Frame {
  days: Day[];
  /** centre of the k-th day's slot */
  x: (k: number) => number;
  y: (v: number) => number;
  slot: number;
  bar: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Axis ticks on round numbers (steps of 1, 2, 2.5 or 5 times a power of ten) that cover lo..hi. */
function roundTicks(lo: number, hi: number, about = 4): number[] {
  const raw = (hi - lo || 1) / about;
  const power = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
  const first = Math.floor(lo / step) * step;
  const ticks: number[] = [];
  for (let t = first; t < hi + step - 1e-9; t += step) ticks.push(Number(t.toFixed(6)));
  return ticks;
}

/** A column with a rounded top and a square foot. */
function column(x: number, top: number, bottom: number, w: number): string {
  const r = Math.min(3, w / 2, Math.max(0, (bottom - top) / 2));
  const l = x - w / 2;
  const rt = x + w / 2;
  return `M${l} ${bottom}V${top + r}Q${l} ${top} ${l + r} ${top}H${rt - r}Q${rt} ${top} ${rt} ${top + r}V${bottom}Z`;
}

/** The frame every day-indexed chart sits in: grid, axis, hover slots and the tooltip. */
function DayPlot({
  height,
  min = 0,
  max,
  ticks,
  tickFormat = (v) => String(v),
  xLabels = true,
  tip,
  label,
  children,
}: {
  height: number;
  min?: number;
  max: number;
  ticks: number[];
  tickFormat?: (v: number) => string;
  xLabels?: boolean;
  tip: (day: Day) => TipRow[] | null;
  label: string;
  children: (f: Frame) => React.ReactNode;
}) {
  const { days, hover, selected, onHover, onSelect } = useContext(ChartContext);
  const [ref, { width }] = useSize<HTMLDivElement>();
  const [inside, setInside] = useState(false);
  const left = 34;
  const right = width - 8;
  const top = 12;
  const bottom = height - (xLabels ? 22 : 6);
  const slot = days.length ? (right - left) / days.length : 0;
  const frame: Frame = {
    days,
    x: (k) => left + (k + 0.5) * slot,
    y: (v) => bottom - ((v - min) / (max - min || 1)) * (bottom - top),
    slot,
    bar: Math.max(1.5, Math.min(22, slot * 0.62)),
    left,
    right,
    top,
    bottom,
  };
  // axis labels thin out by available width
  const every = Math.max(1, Math.ceil(46 / Math.max(1, slot)));
  const hoverK = hover === null ? -1 : days.findIndex((d) => d.i === hover);
  const selectedK = days.findIndex((d) => d.i === selected);
  const rows = inside && hoverK >= 0 ? tip(days[hoverK]) : null;

  return (
    <div
      ref={ref}
      className="bl-plot"
      style={{ height }}
      onPointerEnter={() => setInside(true)}
      onPointerLeave={() => {
        setInside(false);
        onHover(null);
      }}
    >
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={label}>
          {ticks.map((t) => (
            <g key={t}>
              <line className="bl-gridline" x1={left} x2={right} y1={frame.y(t)} y2={frame.y(t)} />
              <text className="bl-tick" x={left - 7} y={frame.y(t)} textAnchor="end" dominantBaseline="middle">
                {tickFormat(t)}
              </text>
            </g>
          ))}
          {hoverK >= 0 && (
            <rect className="bl-hoverband" x={left + hoverK * slot} y={top - 4} width={slot} height={bottom - top + 4} />
          )}
          {children(frame)}
          <line className="bl-baseline" x1={left} x2={right} y1={bottom} y2={bottom} />
          {selectedK >= 0 && (
            <path className="bl-selmark" d={`M${frame.x(selectedK) - 3.500} ${bottom + 6}h7l-3.500 -5z`} />
          )}
          {xLabels &&
            days.map((day, k) => {
              const first = dayOfMonth(day) === 1;
              if ((days.length - 1 - k) % every !== 0) return null;
              const text = first || k < every ? `${dayOfMonth(day)} ${monthName(day)}` : String(dayOfMonth(day));
              return (
                <text
                  key={day.key}
                  className="bl-tick"
                  x={Math.max(left + 14, Math.min(right - 8, frame.x(k)))}
                  y={height - 5}
                  textAnchor="middle"
                >
                  {text}
                </text>
              );
            })}
          {days.map((day, k) => (
            <rect
              key={day.key}
              className="bl-slot"
              x={left + k * slot}
              y={0}
              width={slot}
              height={height}
              onPointerEnter={() => onHover(day.i)}
              onPointerDown={() => onHover(day.i)}
              onClick={() => day.d && onSelect(day.i)}
            />
          ))}
        </svg>
      )}
      {rows && (
        <div
          className="bl-tip"
          role="tooltip"
          // beside the hovered day, on whichever side has room, so it never covers the day itself
          data-side={frame.x(hoverK) > width / 2 ? "left" : "right"}
          style={{ left: frame.x(hoverK) + (frame.x(hoverK) > width / 2 ? -1 : 1) * (slot / 2 + 8) }}
        >
          <span className="bl-tip-day">{dayLabel(days[hoverK])}</span>
          {rows.map((r) => (
            <span key={r.label} className="bl-tip-row">
              <b>{r.value}</b>
              <i style={{ background: r.color ?? C.ink3 }} />
              {r.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const noReading = (day: Day): TipRow[] | null => (day.d ? null : [{ value: "—", label: "No recording" }]);

/* ---------- Recovery ---------- */

/** Two plots on one time axis, not two y-axes on one plot. */
export function RecoveryAndStrain() {
  return (
    <>
      <p className="bl-plot-title">Recovery</p>
      <DayPlot
        height={170}
        max={100}
        ticks={[0, 34, 67, 100]}
        xLabels={false}
        label="Recovery, day by day"
        tip={(day) =>
          noReading(day) ??
          (day.d!.recovery === null
            ? [{ value: "—", label: "Not scored" }]
            : [
                {
                  value: `${day.d!.recovery}%`,
                  label: `Recovery · ${ZONES[zoneOf(day.d!.recovery)].name}`,
                  color: ZONES[zoneOf(day.d!.recovery)].base,
                },
              ])
        }
      >
        {(f) =>
          f.days.map((day, k) => {
            const v = day.d?.recovery;
            return v == null ? null : (
              <path key={day.key} className="bl-col" d={column(f.x(k), f.y(v), f.bottom, f.bar)} fill={ZONES[zoneOf(v)].base} />
            );
          })
        }
      </DayPlot>
      <p className="bl-plot-title">Strain</p>
      <DayPlot
        height={150}
        max={21}
        ticks={[0, 10, 14, 18]}
        label="Day strain, day by day"
        tip={(day) =>
          noReading(day) ??
          (day.d!.strain === null
            ? [{ value: "—", label: "Not scored" }]
            : [
                {
                  value: day.d!.strain.toFixed(1),
                  label: `Strain · ${strainBand(day.d!.strain).name}`,
                  color: strainBand(day.d!.strain).color,
                },
              ])
        }
      >
        {(f) =>
          f.days.map((day, k) => {
            const v = day.d?.strain;
            return v == null ? null : (
              <path key={day.key} className="bl-col" d={column(f.x(k), f.y(v), f.bottom, f.bar)} fill={strainBand(v).color} />
            );
          })
        }
      </DayPlot>
      <ZoneLegend />
    </>
  );
}

/** Zone colours always sit beside the zone's name, never alone. */
export function ZoneLegend() {
  return (
    <ul className="bl-legend">
      {(Object.keys(ZONES) as Zone[]).map((z) => (
        <li key={z}>
          <i style={{ background: ZONES[z].base }} />
          {ZONES[z].name} <span>{ZONES[z].range}</span>
        </li>
      ))}
    </ul>
  );
}

/** One square per day, a column per week, coloured by recovery zone. */
export function RecoveryCalendar() {
  const { days, hover, selected, onHover, onSelect } = useContext(ChartContext);
  const [ref, { width }] = useSize<HTMLDivElement>();
  if (days.length === 0) return null;
  const row = (day: Day) => (weekday(day) + 6) % 7; // Monday on top
  const firstRow = row(days[0]);
  const weeks = Math.ceil((firstRow + days.length) / 7);
  const gap = 4;
  const cell = Math.max(12, Math.min(34, (width - 34 - (weeks - 1) * gap) / weeks));
  const hovered = hover === null ? null : days.find((d) => d.i === hover);
  return (
    <div ref={ref} className="bl-calendar" onPointerLeave={() => onHover(null)}>
      {width > 0 && (
        <svg width={width} height={7 * (cell + gap) + 16} role="img" aria-label="Recovery calendar">
          {WEEKDAYS_MON_FIRST.map((name, r) =>
            r % 2 === 0 ? (
              <text key={name} className="bl-tick" x={0} y={16 + r * (cell + gap) + cell / 2} dominantBaseline="middle">
                {name}
              </text>
            ) : null,
          )}
          {days.map((day, k) => {
            const col = Math.floor((firstRow + k) / 7);
            const x = 34 + col * (cell + gap);
            const y = 16 + row(day) * (cell + gap);
            const v = day.d?.recovery ?? null;
            const active = day.i === hover || day.i === selected;
            return (
              <g key={day.key}>
                {dayOfMonth(day) === 1 && (
                  <text className="bl-tick" x={x} y={8}>
                    {monthName(day)}
                  </text>
                )}
                <rect
                  x={x}
                  y={y}
                  width={cell}
                  height={cell}
                  rx={Math.min(6, cell / 4)}
                  fill={v === null ? C.grid : ZONES[zoneOf(v)].base}
                  opacity={v === null ? 1 : 0.35 + 0.65 * (v / 100)}
                  stroke={active ? C.ink : "none"}
                  strokeWidth="1.5"
                />
                <rect
                  className="bl-slot"
                  x={x - gap / 2}
                  y={y - gap / 2}
                  width={cell + gap}
                  height={cell + gap}
                  onPointerEnter={() => onHover(day.i)}
                  onPointerDown={() => onHover(day.i)}
                  onClick={() => day.d && onSelect(day.i)}
                />
              </g>
            );
          })}
        </svg>
      )}
      <p className="bl-chart-read">
        {hovered
          ? `${dayLabel(hovered)} · ${
              hovered.d?.recovery == null ? "no recovery score" : `${hovered.d.recovery}% · ${ZONES[zoneOf(hovered.d.recovery)].name}`
            }`
          : ""}
      </p>
      <ZoneLegend />
    </div>
  );
}

/** Average recovery on each day of the week. A weekday needs two or more days to show. */
export function WeekShape() {
  const { days } = useContext(ChartContext);
  const groups = WEEKDAYS_MON_FIRST.map((name, r) => {
    const values = days.filter((d) => (weekday(d) + 6) % 7 === r).map((d) => d.d?.recovery ?? null);
    return { name, s: stats(values) };
  });
  return (
    <div className="bl-weekshape" role="img" aria-label="Average recovery by weekday">
      {groups.map(({ name, s }) => {
        const ok = s !== null && s.n >= 2;
        const zone = ok ? ZONES[zoneOf(s.mean)] : null;
        return (
          <div key={name} className="bl-weekshape-col">
            <div className="bl-weekshape-plot">
              {ok && zone ? (
                <>
                  <span className="bl-weekshape-val" style={{ bottom: `${s.mean * 0.86}%` }}>
                    {Math.round(s.mean)}
                  </span>
                  <span className="bl-weekshape-bar bl-grow" style={{ height: `${s.mean * 0.86}%`, background: zone.base }} />
                </>
              ) : (
                <span className="bl-weekshape-val" style={{ bottom: 0 }}>
                  —
                </span>
              )}
            </div>
            <span className="bl-tick-html">{name}</span>
            <span className="bl-tick-html bl-faint">{s ? `${s.n}×` : ""}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Sleep ---------- */

const stageMinutes = (day: Day) =>
  day.d?.stages ? STAGES.map((st) => ({ ...st, min: day.d!.stages![st.id] })) : null;

/** Stacked columns: deep sleep sits on the baseline, awake on top. */
export function SleepStages() {
  const { days } = useContext(ChartContext);
  const tallest = Math.max(8, ...days.map((d) => (stageMinutes(d)?.reduce((a, s) => a + s.min, 0) ?? 0) / 60));
  const max = Math.ceil(tallest);
  return (
    <>
      <DayPlot
        height={230}
        max={max}
        ticks={Array.from({ length: Math.floor(max / 2) + 1 }, (_, i) => i * 2)}
        tickFormat={(v) => `${v}h`}
        label="Sleep stages per night"
        tip={(day) => {
          const stages = stageMinutes(day);
          if (!stages) return [{ value: "—", label: "No sleep recorded" }];
          return [
            { value: fmtDuration(day.d!.sleepMin), label: "Asleep" },
            ...stages.map((s) => ({ value: fmtDuration(s.min), label: s.name, color: s.color })),
          ];
        }}
      >
        {(f) =>
          f.days.map((day, k) => {
            const stages = stageMinutes(day);
            if (!stages) return null;
            let acc = 0;
            const lastIndex = stages.map((s) => s.min > 0).lastIndexOf(true);
            return (
              <g key={day.key} className="bl-col">
                {stages.map((s, idx) => {
                  if (s.min <= 0) return null;
                  const y0 = f.y(acc / 60);
                  acc += s.min;
                  const y1 = f.y(acc / 60);
                  // a 2px gap in the surface colour separates the segments
                  const top = Math.min(y0 - 1, y1 + (idx === lastIndex ? 0 : 2));
                  return idx === lastIndex ? (
                    <path key={s.id} d={column(f.x(k), top, y0, f.bar)} fill={s.color} />
                  ) : (
                    <rect key={s.id} x={f.x(k) - f.bar / 2} y={top} width={f.bar} height={y0 - top} fill={s.color} />
                  );
                })}
              </g>
            );
          })
        }
      </DayPlot>
      <ul className="bl-legend">
        {STAGES.map((s) => (
          <li key={s.id}>
            <i style={{ background: s.color }} />
            {s.name}
          </li>
        ))}
      </ul>
    </>
  );
}

/** The average night in the range, as one bar. */
export function TypicalNight() {
  const { days } = useContext(ChartContext);
  const nights = days.filter((d) => d.d?.stages);
  if (nights.length < 2) return <p className="bl-chart-read">Not enough nights yet</p>;
  const mean = (pick: (d: Day) => number | null) => stats(nights.map(pick))?.mean ?? null;
  const parts = STAGES.map((s) => ({ ...s, min: mean((d) => d.d!.stages![s.id]) ?? 0 }));
  const total = parts.reduce((a, p) => a + p.min, 0) || 1;
  // bedtimes straddle midnight, so average them as minutes after noon
  const afterNoon = (iso: string | null, tz: string) => (iso ? (clockMinutes(iso, tz) + 720) % 1440 : null);
  const bed = mean((d) => afterNoon(d.d!.sleepStart, d.d!.tz));
  const up = mean((d) => (d.d!.sleepEnd ? clockMinutes(d.d!.sleepEnd, d.d!.tz) : null));
  const asleep = mean((d) => d.d!.sleepMin);
  return (
    <div className="bl-typical">
      <div className="bl-kpis">
        <div>
          <span className="bl-eyebrow">Lights out</span>
          <b>{bed === null ? "—" : fmtClockMinutes(bed + 720)}</b>
        </div>
        <div>
          <span className="bl-eyebrow">Up</span>
          <b>{up === null ? "—" : fmtClockMinutes(up)}</b>
        </div>
        <div>
          <span className="bl-eyebrow">Asleep</span>
          <b>{fmtDuration(asleep)}</b>
        </div>
      </div>
      <div className="bl-split" role="img" aria-label={parts.map((p) => `${p.name} ${fmtDuration(p.min)}`).join(", ")}>
        {parts.map((p) => {
          const share = (p.min / total) * 100;
          return p.min > 0 ? (
            <span
              key={p.id}
              style={{ flexGrow: p.min, background: p.color, color: p.id === "deep" ? "#0b0b0b" : "#fff" }}
              title={`${p.name} ${fmtDuration(p.min)}`}
            >
              {share >= 13 ? `${Math.round(share)}%` : ""}
            </span>
          ) : null;
        })}
      </div>
      <ul className="bl-legend bl-legend-rows">
        {parts.map((p) => (
          <li key={p.id}>
            <i style={{ background: p.color }} />
            {p.name}
            <b>{fmtDuration(p.min)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Lights-out to wake-up, night by night, on a clock that runs from 8pm down to noon. */
export function SleepWindow() {
  const START = 20 * 60;
  const fromStart = (iso: string, tz: string) => (clockMinutes(iso, tz) - START + 1440) % 1440;
  return (
    <DayPlot
      height={230}
      min={-960}
      max={0}
      ticks={[0, -240, -480, -720, -960]}
      tickFormat={(v) => fmtClockMinutes(START - v)}
      label="Time in bed each night"
      tip={(day) =>
        day.d?.sleepStart && day.d.sleepEnd
          ? [
              {
                value: `${fmtClockMinutes(clockMinutes(day.d.sleepStart, day.d.tz))} → ${fmtClockMinutes(clockMinutes(day.d.sleepEnd, day.d.tz))}`,
                label: "Lights out to up",
                color: C.violet,
              },
              { value: fmtDuration(day.d.inBedMin), label: "In bed" },
            ]
          : [{ value: "—", label: "No sleep recorded" }]
      }
    >
      {(f) =>
        f.days.map((day, k) => {
          const d = day.d;
          if (!d?.sleepStart || !d.sleepEnd) return null;
          const a = fromStart(d.sleepStart, d.tz);
          const length = Math.min(960 - a, (new Date(d.sleepEnd).getTime() - new Date(d.sleepStart).getTime()) / 60000);
          const y0 = f.y(-a);
          const y1 = f.y(-(a + length));
          return (
            <rect
              key={day.key}
              className="bl-fade"
              x={f.x(k) - f.bar / 2}
              y={y0}
              width={f.bar}
              height={Math.max(2, y1 - y0)}
              rx={Math.min(3, f.bar / 2)}
              fill={C.violet}
            />
          );
        })
      }
    </DayPlot>
  );
}

/* ---------- Training ---------- */

export function HrZoneLegend() {
  return (
    <ul className="bl-legend">
      {HR_ZONES.map((color, z) => (
        <li key={z}>
          <i style={{ background: color }} />
          {z === 0 ? "Rest" : `Z${z}`}
        </li>
      ))}
    </ul>
  );
}

export function WorkoutLog() {
  const { days, onSelect } = useContext(ChartContext);
  const [all, setAll] = useState(false);
  const sessions = days.flatMap((day) => (day.d?.workouts ?? []).map((w) => ({ day, w }))).reverse();
  if (sessions.length === 0) return <p className="bl-chart-read">No workouts</p>;
  const shown = all ? sessions : sessions.slice(0, 8);
  return (
    <>
      <ul className="bl-log">
        {shown.map(({ day, w }) => {
          const zones = (w.zonesMin ?? []).map((m, z) => ({ m, z })).filter((x) => x.m >= 1);
          return (
            <li key={w.id}>
              <button onClick={() => onSelect(day.i)} title="Show this day on the body">
                <span className="bl-log-day">{dayLabel(day)}</span>
                <span className="bl-log-name">{sportName(w.sport, true)}</span>
                <span className="bl-log-nums">
                  <b>{fmtDuration(w.durationMin)}</b>
                  <span>{w.strain === null ? "—" : w.strain.toFixed(1)} strain</span>
                  <span>{w.avgHeartRate === null ? "—" : Math.round(w.avgHeartRate)} bpm</span>
                  <span>{w.kcal === null ? "—" : w.kcal} kcal</span>
                </span>
                {zones.length > 0 && (
                  <span
                    className="bl-zonebar"
                    role="img"
                    aria-label={zones.map((x) => `${x.z === 0 ? "below zone 1" : `zone ${x.z}`} ${x.m} min`).join(", ")}
                  >
                    {zones.map((x) => (
                      <i key={x.z} style={{ flexGrow: x.m, background: HR_ZONES[x.z] }} title={`Zone ${x.z}: ${x.m} min`} />
                    ))}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <HrZoneLegend />
      {sessions.length > 8 && (
        <button className="bl-pill" onClick={() => setAll((v) => !v)}>
          {all ? "Less" : `All ${sessions.length}`}
        </button>
      )}
    </>
  );
}

/** Time spent per activity, largest first, on one baseline. */
export function ActivityMix() {
  const { days } = useContext(ChartContext);
  const totals = new Map<string, { min: number; count: number }>();
  for (const day of days)
    for (const w of day.d?.workouts ?? []) {
      const name = sportName(w.sport, true);
      const t = totals.get(name) ?? { min: 0, count: 0 };
      totals.set(name, { min: t.min + w.durationMin, count: t.count + 1 });
    }
  const rows = [...totals.entries()].sort((a, b) => b[1].min - a[1].min).slice(0, 8);
  if (rows.length === 0) return <p className="bl-chart-read">No workouts</p>;
  const max = rows[0][1].min;
  return (
    <ul className="bl-hbars">
      {rows.map(([name, t]) => (
        <li key={name}>
          <span className="bl-hbars-name">{name}</span>
          <span className="bl-hbars-track">
            <i className="bl-grow-x" style={{ width: `${(t.min / max) * 100}%`, background: C.cyan }} />
          </span>
          <span className="bl-hbars-val">
            <b>{fmtDuration(t.min)}</b> · {t.count}×
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Average day strain on days in each recovery zone. Averages, not causes. */
export function StrainByZone() {
  const { days } = useContext(ChartContext);
  const groups = (Object.keys(ZONES) as Zone[]).map((z) => ({
    z,
    s: stats(days.filter((d) => d.d?.recovery != null && zoneOf(d.d.recovery) === z).map((d) => d.d!.strain)),
  }));
  return (
    <>
      <ul className="bl-hbars">
        {groups.map(({ z, s }) => (
          <li key={z}>
            <span className="bl-hbars-name">
              <i style={{ background: ZONES[z].base }} />
              {ZONES[z].name}
            </span>
            <span className="bl-hbars-track">
              {s && s.n >= 2 && <i className="bl-grow-x" style={{ width: `${(s.mean / 21) * 100}%`, background: ZONES[z].base }} />}
            </span>
            <span className="bl-hbars-val">
              {s && s.n >= 2 ? (
                <>
                  <b>{s.mean.toFixed(1)}</b> · {s.n} days
                </>
              ) : (
                "—"
              )}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ---------- Vitals ---------- */

/** One vital across the range, with the range average and a ±1σ band. */
export function VitalLine({ metric }: { metric: Metric }) {
  const { days } = useContext(ChartContext);
  const values = valuesOf(days, metric);
  const s = stats(values);
  if (!s || s.n < 2) return <p className="bl-chart-read">Not enough readings yet</p>;
  const color = metricColor(metric, null);
  const pad = Math.max((s.max - s.min) * 0.08, metric.digits === 0 ? 1 : 0.1);
  const ticks = roundTicks(s.min - pad, s.max + pad);
  const min = ticks[0];
  const max = ticks[ticks.length - 1];
  return (
    <>
      <DayPlot
        height={150}
        min={min}
        max={max}
        ticks={ticks}
        tickFormat={(v) => (Number.isInteger(v) ? String(v) : v.toFixed(Math.max(1, metric.digits)))}
        label={`${metric.name} across the range`}
        tip={(day) => {
          const v = day.d ? metric.get(day.d) : null;
          return [
            { value: v === null ? "—" : `${fmtValue(metric, v)} ${metric.unit}`, label: metric.name, color: C.ink },
            { value: `${fmtValue(metric, s.mean)} ${metric.unit}`, label: "Range average" },
          ];
        }}
      >
        {(f) => {
          const segments: string[] = [];
          let open = false;
          values.forEach((v, k) => {
            if (v === null) {
              open = false;
              return;
            }
            segments.push(`${open ? "L" : "M"}${f.x(k).toFixed(1)} ${f.y(v).toFixed(1)}`);
            open = true;
          });
          const last = values.map((v) => v !== null).lastIndexOf(true);
          // each unbroken stretch of the line gets a wash of colour beneath it
          const runs: { d: string; x0: string; x1: string }[] = [];
          values.forEach((v, k) => {
            if (v === null) return;
            const x = f.x(k).toFixed(1);
            const point = `${x} ${f.y(v).toFixed(1)}`;
            const current = runs[runs.length - 1];
            if (current && values[k - 1] != null) {
              current.d += `L${point}`;
              current.x1 = x;
            } else runs.push({ d: `M${point}`, x0: x, x1: x });
          });
          return (
            <>
              <defs>
                <linearGradient id={`bl-vital-${metric.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={color.base} stopOpacity="0.3" />
                  <stop offset="1" stopColor={color.base} stopOpacity="0" />
                </linearGradient>
              </defs>
              {runs.map((run, r) => (
                <path key={r} className="bl-fade" d={`${run.d}L${run.x1} ${f.bottom}L${run.x0} ${f.bottom}Z`} fill={`url(#bl-vital-${metric.id})`} />
              ))}
              <line className="bl-refline" x1={f.left} x2={f.right} y1={f.y(s.mean)} y2={f.y(s.mean)} />
              <path className="bl-line bl-fade" d={segments.join("")} style={{ stroke: color.hi }} />
              {values.map((v, k) =>
                v !== null && values.length <= 31 ? (
                  <circle key={k} cx={f.x(k)} cy={f.y(v)} r="2" fill={color.hi} />
                ) : null,
              )}
              {last >= 0 && (
                <circle cx={f.x(last)} cy={f.y(values[last]!)} r="4" fill={color.hi} stroke={C.surface} strokeWidth="2" />
              )}
            </>
          );
        }}
      </DayPlot>
      <ul className="bl-legend">
        <li>
          <i className="bl-key-dash" />
          Avg {fmtValue(metric, s.mean)} {metric.unit}
        </li>
      </ul>
    </>
  );
}
