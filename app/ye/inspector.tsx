"use client";

import { useEffect, useRef } from "react";
import { MiniRing, Ticker, metricWords } from "./cards";
import type { Day, Metric, MetricId, SheetTab } from "./model";
import { METRICS, dayLabel, deltaTone, fmtValue, metricColor, stats, valuesOf } from "./model";
import { Icon, IconButton } from "./ui";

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

/** One reading, opened up: the number, where it sits in the range, and how it has moved. */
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
  const deltaText = delta === null ? null : fmtValue(metric, Math.abs(delta));
  const flat = deltaText !== null && Number(deltaText.replace(/,/g, "")) === 0;

  // trend: the range as a line over a wash of its colour, the selected day marked
  const known = series.map((v, i) => (v === null ? null : { v, i })).filter((p) => p !== null);
  const tx = (i: number) => (series.length < 2 ? 50 : (i / (series.length - 1)) * 100);
  const ty = (v: number) => 100 - pos(v) * 0.8 - 10;
  const line = known.map((p, k) => `${k ? "L" : "M"}${tx(p.i).toFixed(2)} ${ty(p.v).toFixed(2)}`).join("");
  const area = known.length > 1 ? `${line}L${tx(known[known.length - 1].i).toFixed(2)} 100L${tx(known[0].i).toFixed(2)} 100Z` : "";
  const selInRange = rangeDays.findIndex((d) => d.i === selected);

  return (
    <aside ref={panel} className="bl-inspector bl-panel" role="dialog" aria-modal="true" aria-label={metric.name} tabIndex={-1}>
      <header>
        <span className="bl-eyebrow">{day ? dayLabel(day) : ""}</span>
        <IconButton name="close" label="Close" onClick={onClose} />
      </header>

      <div className="bl-insp-head">
        <div>
          <h2>
            <i style={{ background: color.base }} aria-hidden="true" />
            {metric.name}
          </h2>
          <p className="bl-insp-num">
            <Ticker value={value} digits={metric.digits} />
            {metric.unit && <small>{metric.unit}</small>}
          </p>
          <p className="bl-insp-words">
            {words && <span>{words}</span>}
            {delta !== null && deltaText !== null && !flat && (
              <b data-tone={deltaTone(metric, delta)}>
                {delta > 0 ? "+" : "−"}
                {deltaText} vs avg
              </b>
            )}
          </p>
        </div>
        {metric.ringMax && <MiniRing frac={(value ?? 0) / metric.ringMax} color={color.base} size={76} />}
      </div>

      {s && s.n >= 2 && (
        <>
          <section>
            <h3 className="bl-eyebrow">{rangeLabel} range</h3>
            <div className="bl-rangebar">
              {value !== null && (
                <>
                  <span
                    className="bl-rangebar-fill"
                    style={{ width: `${pos(value)}%`, background: `linear-gradient(90deg, transparent, ${color.base})` }}
                  />
                  <span className="bl-rangebar-dot" style={{ left: `${pos(value)}%`, background: color.hi }} />
                </>
              )}
              <span className="bl-rangebar-avg" style={{ left: `${pos(s.mean)}%` }} />
            </div>
            <div className="bl-rangebar-ends">
              <span>Low {fmtValue(metric, s.min)}</span>
              <span>Avg {fmtValue(metric, s.mean)}</span>
              <span>High {fmtValue(metric, s.max)}</span>
            </div>
          </section>

          <section>
            <h3 className="bl-eyebrow">Trend</h3>
            <div className="bl-trend">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id={`bl-trend-${metric.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={color.base} stopOpacity="0.38" />
                    <stop offset="1" stopColor={color.base} stopOpacity="0" />
                  </linearGradient>
                </defs>
                {area && <path d={area} fill={`url(#bl-trend-${metric.id})`} />}
                {known.length > 1 && (
                  <path d={line} fill="none" stroke={color.hi} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                )}
              </svg>
              {selInRange >= 0 && value !== null && (
                <span className="bl-trend-dot" style={{ left: `${tx(selInRange)}%`, top: `${ty(value)}%`, background: color.hi }} />
              )}
            </div>
          </section>
        </>
      )}

      {related.length > 0 && (
        <ul className="bl-related">
          {related.map((m) => (
            <li key={m.id}>
              <button onClick={() => onMetric(m.id)}>
                <span>
                  <i style={{ background: metricColor(m, day?.d ?? null).base }} aria-hidden="true" />
                  {m.name}
                </span>
                <b>
                  {fmtValue(m, day?.d ? m.get(day.d) : null)} <small>{m.unit}</small>
                </b>
              </button>
            </li>
          ))}
        </ul>
      )}

      <button className="bl-action" onClick={() => onCharts(metric.tab)}>
        <Icon name="charts" />
        Charts
      </button>
    </aside>
  );
}
