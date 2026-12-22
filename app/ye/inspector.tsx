"use client";

import { useEffect, useRef } from "react";
import { MiniRing, Ticker, metricWords } from "./cards";
import type { Day, Metric, MetricId, SheetTab } from "./model";
import { METRICS, ORGAN_NAMES, dayLabel, deltaTone, fmtValue, metricColor, stats, valuesOf } from "./model";

interface Props {
  metric: Metric;
  days: Day[];
  selected: number;
  rangeDays: Day[];
  rangeLabel: string;
  onClose: () => void;
  onMetric: (id: MetricId) => void;
  onCharts: (tab: SheetTab) => void;
}

/** A reading, opened up: where today sits in the range, how it has moved, and what goes with it. */
export function Inspector({ metric, days, selected, rangeDays, rangeLabel, onClose, onMetric, onCharts }: Props) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    panel.current?.focus();
  }, [metric.id]);

  const day = days[selected];
  const value = day?.d ? metric.get(day.d) : null;
  const color = metricColor(metric, day?.d ?? null);
  const series = valuesOf(rangeDays, metric);
  const s = stats(series);
  const words = metricWords(metric, day);
  const related = METRICS.filter((m) => m.organ === metric.organ && m.id !== metric.id);

  // the range bar runs from the range's low to its high
  const span = s ? s.max - s.min || 1 : 1;
  const pos = (v: number) => (s ? Math.max(0, Math.min(100, ((v - s.min) / span) * 100)) : 50);
  const delta = value !== null && s ? value - s.mean : null;
  const tone = delta === null ? "flat" : deltaTone(metric, delta);

  // trend: the range as a line, the selected day marked
  const known = series.map((v, i) => (v === null ? null : { v, i })).filter((p) => p !== null);
  const tx = (i: number) => (series.length < 2 ? 50 : (i / (series.length - 1)) * 100);
  const ty = (v: number) => 100 - pos(v) * 0.84 - 8;
  const path = known.map((p, k) => `${k ? "L" : "M"}${tx(p.i).toFixed(2)} ${ty(p.v).toFixed(2)}`).join("");
  const selInRange = rangeDays.findIndex((d) => d.i === selected);

  return (
    <aside
      ref={panel}
      className="bl-inspector bl-panel"
      data-side={metric.side}
      role="dialog"
      aria-label={`${metric.name} details`}
      tabIndex={-1}
    >
      <header>
        <span className="bl-eyebrow">
          <i style={{ background: color.base }} aria-hidden="true" />
          {ORGAN_NAMES[metric.organ]} · {day ? dayLabel(day) : ""}
        </span>
        <button className="bl-icon" onClick={onClose} aria-label="Close details">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </header>

      <div className="bl-insp-head">
        <div>
          <h2>{metric.name}</h2>
          <p className="bl-insp-num">
            <Ticker value={value} digits={metric.digits} />
            {metric.unit && <small>{metric.unit}</small>}
          </p>
          {words && <p className="bl-insp-words">{words}</p>}
        </div>
        {metric.ringMax && <MiniRing frac={(value ?? 0) / metric.ringMax} color={color.base} size={72} />}
      </div>

      {s && s.n >= 2 ? (
        <>
          <section>
            <h3 className="bl-eyebrow">Where it sits in the last {rangeLabel.replace("-day", " days")}</h3>
            <div className="bl-rangebar">
              <span
                className="bl-rangebar-band"
                style={{ left: `${pos(s.mean - s.sd)}%`, right: `${100 - pos(s.mean + s.sd)}%` }}
              />
              <span className="bl-rangebar-avg" style={{ left: `${pos(s.mean)}%` }} />
              {value !== null && (
                <span className="bl-rangebar-dot" style={{ left: `${pos(value)}%`, background: color.hi }} />
              )}
            </div>
            <div className="bl-rangebar-ends">
              <span>Low {fmtValue(metric, s.min)}</span>
              <span>Avg {fmtValue(metric, s.mean)}</span>
              <span>High {fmtValue(metric, s.max)}</span>
            </div>
            {delta !== null &&
              (Number(fmtValue(metric, Math.abs(delta)).replace(/,/g, "")) === 0 ? (
                <p className="bl-insp-delta">Right on the {rangeLabel} average.</p>
              ) : (
                <p className="bl-insp-delta">
                  <b data-tone={tone}>
                    {delta > 0 ? "+" : "−"}
                    {fmtValue(metric, Math.abs(delta))} {metric.unit}
                  </b>{" "}
                  against the {rangeLabel} average
                  {metric.good === null ? ". Neither direction is good or bad for this one." : "."}
                </p>
              ))}
          </section>

          <section>
            <h3 className="bl-eyebrow">Trend</h3>
            <div className="bl-trend">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <line className="bl-trend-avg" x1="0" x2="100" y1={ty(s.mean)} y2={ty(s.mean)} vectorEffect="non-scaling-stroke" />
                {known.length > 1 && (
                  <path d={path} fill="none" stroke={color.base} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                )}
              </svg>
              {selInRange >= 0 && value !== null && (
                <span
                  className="bl-trend-dot"
                  style={{ left: `${tx(selInRange)}%`, top: `${ty(value)}%`, background: color.hi }}
                />
              )}
            </div>
            <div className="bl-rangebar-ends">
              <span>{dayLabel(rangeDays[0])}</span>
              <span>{dayLabel(rangeDays[rangeDays.length - 1])}</span>
            </div>
          </section>
        </>
      ) : (
        <section>
          <p className="bl-insp-note">Not enough readings in this range to compare against yet.</p>
        </section>
      )}

      <p className="bl-insp-note">{metric.note}</p>

      {related.length > 0 && (
        <section>
          <h3 className="bl-eyebrow">Also from the {ORGAN_NAMES[metric.organ].toLowerCase()}</h3>
          <ul className="bl-related">
            {related.map((m) => (
              <li key={m.id}>
                <button onClick={() => onMetric(m.id)}>
                  <span>{m.name}</span>
                  <b>
                    {fmtValue(m, day?.d ? m.get(day.d) : null)} <small>{m.unit}</small>
                  </b>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <button className="bl-pill bl-pill-ink" onClick={() => onCharts(metric.tab)}>
        Open the charts
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </button>
    </aside>
  );
}
