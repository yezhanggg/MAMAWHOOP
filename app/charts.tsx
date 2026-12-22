/**
 * Small chart pieces for the dashboard. Plain HTML/SVG, sized in rem so they
 * follow the 大字 setting. Colours are fixed per meaning (see globals.css).
 */

export interface Point {
  /** x-axis label, e.g. 周二 */
  label: string;
  value: number | null;
  /** the number as shown to the reader, e.g. 6:52 */
  display: string;
  /** optional status colour for this column */
  tone?: "good" | "ok" | "low";
}

const pct = (v: number, max: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;

/** Columns on one baseline, value printed on each cap. */
export function ColumnChart({
  points,
  max,
  kind,
  reference,
  name,
}: {
  points: Point[];
  max: number;
  kind: string;
  reference?: number | null;
  name: string;
}) {
  return (
    <div className="chart" role="img" aria-label={`${name}：${points.map((p) => `${p.label} ${p.display}`).join("，")}`}>
      <div className="cols">
        {reference != null && <div className="cols-ref" style={{ bottom: `calc((100% - 1.5rem) * ${reference / max})` }} />}
        {points.map((p, i) => (
          <div className="col" key={i} title={`${p.label} ${p.display}`}>
            <div className="col-plot">
              <span className="col-val" style={{ bottom: p.value === null ? 0 : pct(p.value, max) }}>
                {p.display}
              </span>
              {p.value !== null && (
                <span className={`col-bar ${p.tone ? `tone-${p.tone}` : kind}`} style={{ height: pct(p.value, max) }} />
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="axis">
        {points.map((p, i) => (
          <span key={i} className={i === points.length - 1 ? "now" : ""}>
            {p.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export interface Stack {
  label: string;
  /** total as shown on the cap, e.g. 6:52 */
  display: string;
  segments: { kind: string; name: string; value: number }[] | null;
}

/** Stacked columns: how one whole splits, day by day. First segment sits on the baseline. */
export function StackedColumnChart({
  stacks,
  max,
  reference,
  name,
}: {
  stacks: Stack[];
  max: number;
  reference?: number | null;
  name: string;
}) {
  return (
    <div className="chart" role="img" aria-label={`${name}：${stacks.map((s) => `${s.label} ${s.display}`).join("，")}`}>
      <div className="cols">
        {reference != null && <div className="cols-ref" style={{ bottom: `calc((100% - 1.5rem) * ${reference / max})` }} />}
        {stacks.map((s, i) => {
          const total = s.segments ? s.segments.reduce((a, g) => a + g.value, 0) : 0;
          return (
            <div
              className="col"
              key={i}
              title={`${s.label} ${s.segments ? s.segments.map((g) => `${g.name} ${g.value}`).join(" · ") : s.display}`}
            >
              <div className="col-plot">
                <span className="col-val" style={{ bottom: pct(total, max) }}>
                  {s.display}
                </span>
                {s.segments && (
                  <span className="col-stack" style={{ height: pct(total, max) }}>
                    {s.segments
                      .filter((g) => g.value > 0)
                      .map((g) => (
                        <span key={g.kind} className={g.kind} style={{ flexGrow: g.value }} />
                      ))}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="axis">
        {stacks.map((s, i) => (
          <span key={i} className={i === stacks.length - 1 ? "now" : ""}>
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** One line over time. Labels only the highest, the lowest and the latest point. */
export function LineChart({ points, kind, name, empty }: { points: Point[]; kind: string; name: string; empty: string }) {
  const known = points.map((p, i) => ({ ...p, i })).filter((p) => p.value !== null) as (Point & {
    i: number;
    value: number;
  })[];
  if (known.length < 2) return <p className="pending">{empty}</p>;
  const lo = Math.min(...known.map((p) => p.value));
  const hi = Math.max(...known.map((p) => p.value));
  const span = hi - lo || 1;
  const x = (i: number) => ((i + 0.5) / points.length) * 100;
  const y = (v: number) => ((v - lo) / span) * 100;
  const path = known.map((p, k) => `${k ? "L" : "M"}${x(p.i)} ${100 - y(p.value)}`).join(" ");
  const last = known[known.length - 1];
  const labelled = new Set([last.i, known.find((p) => p.value === hi)!.i, known.find((p) => p.value === lo)!.i]);
  return (
    <div className="chart" role="img" aria-label={`${name}：${points.map((p) => `${p.label} ${p.display}`).join("，")}`}>
      <div className="line-plot">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <path className={`line-area ${kind}`} d={`${path} L${x(last.i)} 100 L${x(known[0].i)} 100 Z`} />
          <path className={`line ${kind}`} d={path} vectorEffect="non-scaling-stroke" />
        </svg>
        {known.map((p) => (
          <span
            key={p.i}
            className={`dot ${kind}`}
            style={{ left: `${x(p.i)}%`, bottom: `${y(p.value)}%` }}
            title={`${p.label} ${p.display}`}
          >
            {labelled.has(p.i) && <span className={`dot-val${p.value === lo && hi !== lo ? " below" : ""}`}>{p.display}</span>}
          </span>
        ))}
      </div>
      <div className="axis">
        {points.map((p, i) => (
          <span key={i} className={i === points.length - 1 ? "now" : ""}>
            {p.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export interface Part {
  name: string;
  value: number;
  /** amount as shown, e.g. 3小时41分 */
  display: string;
  kind: string;
}

/** One whole split into parts: a bar with shares on it, and a list naming each part. */
export function SplitBar({ parts, name }: { parts: Part[]; name: string }) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  if (total <= 0) return null;
  return (
    <div className="chart">
      <div className="split" role="img" aria-label={`${name}：${parts.map((p) => `${p.name} ${p.display}`).join("，")}`}>
        {parts
          .filter((p) => p.value > 0)
          .map((p) => {
            const share = (p.value / total) * 100;
            return (
              <span key={p.name} className={`split-part ${p.kind}`} style={{ flexGrow: p.value }} title={`${p.name} ${p.display}`}>
                {share >= 14 ? `${Math.round(share)}%` : ""}
              </span>
            );
          })}
      </div>
      <ul className="legend-list">
        {parts.map((p) => (
          <li key={p.name}>
            <span className={`swatch ${p.kind}`} aria-hidden="true" />
            <span className="legend-name">{p.name}</span>
            <b>{p.display}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Thin split bar with an inline legend, for a workout's intensity zones. */
export function ZoneBar({ zones, names, minute }: { zones: number[]; names: string[]; minute: string }) {
  const shown = zones.map((m, i) => ({ m, i })).filter((z) => z.m >= 1);
  if (shown.length === 0) return null;
  return (
    <div className="zones" role="img" aria-label={shown.map((z) => `${names[z.i]} ${z.m}${minute}`).join(", ")}>
      <div className="zone-bar">
        {shown.map((z) => (
          <span key={z.i} className={`zone-${z.i}`} style={{ flexGrow: z.m }} title={`${names[z.i]} ${z.m}${minute}`} />
        ))}
      </div>
      <div className="zone-legend">
        {shown.map((z) => (
          <span key={z.i}>
            <span className={`swatch zone-${z.i}`} aria-hidden="true" />
            {names[z.i]} {z.m}
            {minute}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A value against its target. */
export function Meter({ value, target, kind }: { value: number; target: number; kind: string }) {
  return (
    <div className="meter" aria-hidden="true">
      <div className={`meter-fill ${kind}`} style={{ width: pct(value, target) }} />
    </div>
  );
}
