"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ApiResponse, Dashboard } from "@/lib/types";
import { OrbitCard, type FocusState } from "./cards";
import { DIAL_MODES, Dial, dialGeometry, dialReading, type DialMode } from "./dial";
import { FIGURE_BOX, Figure, HOTSPOTS, ORGAN_METRIC } from "./figure";
import { Inspector } from "./inspector";
import {
  C,
  METRICS,
  ORGAN_NAMES,
  ZONES,
  buildTimeline,
  dayLabel,
  metricById,
  metricColor,
  zoneOf,
  type MetricId,
  type Organ,
  type SheetTab,
} from "./model";
import { Share } from "./share";
import { SHEET_TABS, Sheet } from "./sheet";
import { Icon, IconButton, Segmented, useSize } from "./ui";

/** How much history the page asks Whoop for. The dial shows all of it. */
const DAYS_LOADED = 90;
const RANGES = [7, 14, 30, 90] as const;
type Range = (typeof RANGES)[number];
const REFRESH_MS = 10 * 60 * 1000;
const SPEEDS = [1, 2, 4] as const;

type View = "loading" | "ready" | "login" | "setup";

const LOGIN_ERRORS: Record<string, string> = {
  denied: "Access wasn't granted. Sign in again and approve on the WHOOP page.",
  state: "The sign-in timed out. Please try again.",
  token: "Sign-in failed. Please try again.",
  setup: "The site isn't configured yet.",
};

const SHORTCUTS: [string, string][] = [
  ["← →", "Previous / next recorded day"],
  ["⇧ ← →", "A week back / forward"],
  ["Home", "First day in range"],
  ["L", "Latest day"],
  ["1 2 3 4", "Dial: recovery, sleep, strain, HRV"],
  ["Space", "Play / pause the time-lapse"],
  ["I", "Inspect recovery / close"],
  ["↑ ↓", "Previous / next reading (while inspecting)"],
  ["O", "Open the full charts"],
  ["P", "Put your stats on a photo"],
  ["R", "Refresh from WHOOP"],
  ["?", "This list"],
  ["Esc", "Stop playback, or close what is open"],
];

function Mark() {
  return (
    <svg className="bl-mark-ring" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="4" />
      <circle
        cx="16"
        cy="16"
        r="9"
        fill="none"
        stroke="var(--zone)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="40 57"
        transform="rotate(-90 16 16)"
      />
    </svg>
  );
}

export default function BodyLog() {
  const [view, setView] = useState<View>("loading");
  const [data, setData] = useState<Dashboard | null>(null);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [range, setRange] = useState<Range>(30);
  const [mode, setMode] = useState<DialMode>("recovery");
  const [hover, setHover] = useState<number | null>(null);
  const [hoverMetric, setHoverMetric] = useState<MetricId | null>(null);
  const [hoverOrgan, setHoverOrgan] = useState<Organ | null>(null);
  const [inspect, setInspect] = useState<MetricId | null>(null);
  const [sheet, setSheet] = useState<SheetTab | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [keysOpen, setKeysOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const [viewport, setViewport] = useState(800);

  const busy = useRef(false);
  const lastLoad = useRef(0);

  /* ---------- data ---------- */

  const load = useCallback(async (manual: boolean) => {
    if (busy.current) return;
    busy.current = true;
    if (manual) setRefreshing(true);
    const started = Date.now();
    try {
      const isDemo = new URLSearchParams(window.location.search).get("demo") === "1";
      const res = await fetch(`/api/data?days=${DAYS_LOADED}${isDemo ? "&demo=1" : ""}`, { cache: "no-store" });
      const body = (await res.json()) as ApiResponse;
      if (body.status === "ok") {
        setData(body.data);
        setDemo(Boolean(body.demo));
        setError(null);
        setView("ready");
        lastLoad.current = Date.now();
      } else if (body.status === "login") setView("login");
      else if (body.status === "setup") setView("setup");
      else {
        setError("Couldn't reach WHOOP. Try again in a minute.");
        setView((v) => (v === "loading" ? "ready" : v));
      }
    } catch {
      setError("You seem to be offline. Check your connection and refresh.");
      setView((v) => (v === "loading" ? "ready" : v));
    } finally {
      // keep the spinner turning long enough that a press visibly does something
      setTimeout(
        () => {
          setRefreshing(false);
          busy.current = false;
        },
        manual ? Math.max(0, 700 - (Date.now() - started)) : 0,
      );
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    if (err) {
      setLoginError(LOGIN_ERRORS[err] ?? LOGIN_ERRORS.token);
      window.history.replaceState(null, "", window.location.pathname);
    }
    load(false);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") load(false);
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastLoad.current > 5 * 60 * 1000) load(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 1000px)");
    const sync = () => {
      setWide(query.matches);
      setViewport(window.innerHeight);
    };
    sync();
    query.addEventListener("change", sync);
    window.addEventListener("resize", sync);
    return () => {
      query.removeEventListener("change", sync);
      window.removeEventListener("resize", sync);
    };
  }, []);

  /* ---------- the timeline and what is selected on it ---------- */

  const days = useMemo(() => (data ? buildTimeline(data.history) : []), [data]);
  const n = days.length;
  const latest = n - 1;
  const selected = useMemo(() => {
    const found = selectedKey ? days.findIndex((d) => d.key === selectedKey) : -1;
    return found >= 0 ? found : latest;
  }, [days, selectedKey, latest]);
  const rangeStart = Math.max(0, n - range);
  const rangeDays = useMemo(() => days.slice(rangeStart), [days, rangeStart]);
  const rangeLabel = `${Math.min(range, n)}-day`;
  const day = days[selected];

  /** Choosing a day outside the visible range widens the range instead of hiding the choice. */
  const select = useCallback(
    (i: number) => {
      const target = days[i];
      if (!target) return;
      setSelectedKey(i === days.length - 1 ? null : target.key);
      if (i < days.length - range) setRange(RANGES.find((r) => days.length - r <= i) ?? 90);
    },
    [days, range],
  );
  const recordedFrom = useCallback(
    (from: number, direction: 1 | -1): number | null => {
      for (let i = from; i >= 0 && i < days.length; i += direction) if (days[i].d) return i;
      return null;
    },
    [days],
  );
  const step = useCallback(
    (by: number) => {
      const direction = by > 0 ? 1 : -1;
      const target = Math.max(0, Math.min(days.length - 1, selected + by));
      const next = recordedFrom(target, direction) ?? recordedFrom(target, direction === 1 ? -1 : 1);
      if (next !== null && next !== selected) select(next);
    },
    [days, selected, recordedFrom, select],
  );

  /* ---------- time-lapse ---------- */

  const live = useRef({ selected, select, recordedFrom });
  live.current = { selected, select, recordedFrom };
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const next = live.current.recordedFrom(live.current.selected + 1, 1);
      if (next === null) setPlaying(false);
      else live.current.select(next);
    }, 680 / speed);
    return () => clearInterval(timer);
  }, [playing, speed]);
  const togglePlay = useCallback(() => {
    if (!playing && selected >= latest) {
      const first = recordedFrom(rangeStart, 1);
      if (first !== null) select(first);
    }
    setPlaying((p) => !p);
  }, [playing, selected, latest, rangeStart, recordedFrom, select]);

  /* ---------- keyboard ---------- */

  const openInspector = useCallback((id: MetricId | null) => {
    setInspect(id);
    if (id) setPlaying(false);
  }, []);

  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  onKey.current = (e) => {
    if (view !== "ready" || e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    if (e.key === "Escape") {
      if (shareOpen) setShareOpen(false);
      else if (keysOpen) setKeysOpen(false);
      else if (sheet) setSheet(null);
      else if (inspect) setInspect(null);
      else if (playing) setPlaying(false);
      else return;
      e.preventDefault();
      return;
    }
    // global shortcuts stand down while an overlay is open
    if (sheet || keysOpen || shareOpen) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (inspect && (key === "ArrowUp" || key === "ArrowDown")) {
      const at = METRICS.findIndex((m) => m.id === inspect);
      setInspect(METRICS[(at + (key === "ArrowDown" ? 1 : -1) + METRICS.length) % METRICS.length].id);
    } else if (key === "ArrowLeft") step(e.shiftKey ? -7 : -1);
    else if (key === "ArrowRight") step(e.shiftKey ? 7 : 1);
    else if (key === "Home") {
      const first = recordedFrom(rangeStart, 1);
      if (first !== null) select(first);
    } else if (key === "l") select(latest);
    else if (key >= "1" && key <= "4") setMode(DIAL_MODES[Number(key) - 1].id);
    else if (key === " ") {
      // leave Space alone when a button has focus, so it still presses that button
      if (target && target.tagName === "BUTTON") return;
      togglePlay();
    } else if (key === "i") openInspector(inspect ? null : "recovery");
    else if (key === "o") setSheet(inspect ? metricById(inspect).tab : "recovery");
    else if (key === "p") setShareOpen(true);
    else if (key === "r") load(true);
    else if (key === "?") setKeysOpen(true);
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  /* ---------- the stage: sizes and beams ---------- */

  const stageRef = useRef<HTMLElement>(null);
  const figureRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Partial<Record<MetricId, HTMLButtonElement | null>>>({});
  const [centerRef, center] = useSize<HTMLDivElement>();
  const size = Math.floor(
    wide ? Math.min(center.width, 660, Math.max(400, viewport - 236)) : Math.min(center.width, 520),
  );
  const geometry = dialGeometry(Math.max(size, 1));
  const figureHeight = Math.max(0, 2.02 * (geometry.base - 14));

  const [beams, setBeams] = useState<{ id: MetricId; d: string }[]>([]);
  const measureBeams = useCallback(() => {
    const stage = stageRef.current;
    const figure = figureRef.current;
    if (!stage || !figure) return setBeams([]);
    const s = stage.getBoundingClientRect();
    const f = figure.getBoundingClientRect();
    const next = METRICS.flatMap((m) => {
      const cardEl = cardRefs.current[m.id];
      if (!cardEl) return [];
      // offsets, not client rects: the cards' entrance animation must not move the beams
      let top = cardEl.offsetTop;
      let left = cardEl.offsetLeft;
      for (let p = cardEl.offsetParent as HTMLElement | null; p && p !== stage; p = p.offsetParent as HTMLElement | null) {
        top += p.offsetTop;
        left += p.offsetLeft;
      }
      const lean = parseFloat(cardEl.style.translate || "0") || 0;
      const x1 = left + lean + (m.side === "left" ? cardEl.offsetWidth : 0);
      const y1 = top + cardEl.offsetHeight / 2;
      const x2 = f.left - s.left + (HOTSPOTS[m.id][0] / FIGURE_BOX.w) * f.width;
      const y2 = f.top - s.top + (HOTSPOTS[m.id][1] / FIGURE_BOX.h) * f.height;
      const bend = (x2 - x1) * 0.5;
      return [
        {
          id: m.id,
          d: `M${x1.toFixed(1)} ${y1.toFixed(1)}C${(x1 + bend).toFixed(1)} ${y1.toFixed(1)} ${(x2 - bend).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
        },
      ];
    });
    setBeams((prev) => (prev.length === next.length && prev.every((b, i) => b.d === next[i].d) ? prev : next));
  }, []);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!wide || !stage || size < 10) {
      setBeams([]);
      return;
    }
    measureBeams();
    // measure again whenever the stage settles into a new size
    const observer = new ResizeObserver(measureBeams);
    observer.observe(stage);
    const frame = requestAnimationFrame(measureBeams);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [wide, size, center.width, viewport, n, view, measureBeams]);

  /* ---------- focus: active, related, dim ---------- */

  const activeMetric = inspect ?? hoverMetric;
  const focusOrgan = activeMetric ? metricById(activeMetric).organ : hoverOrgan;
  const focusOf = (id: MetricId): FocusState => {
    const m = metricById(id);
    if (activeMetric) return id === activeMetric ? "active" : m.organ === focusOrgan ? "related" : "dim";
    if (hoverOrgan) return m.organ === hoverOrgan ? "related" : "dim";
    return "idle";
  };

  /* ---------- screens before the dashboard ---------- */

  if (view === "loading") {
    return (
      <div className="bl bl-center">
        <div className="bl-boot" aria-hidden="true">
          <Figure scan zone={{ base: C.green, hi: C.greenHi }} bpm={null} rpm={null} focus={null} onOrgan={() => {}} onHover={() => {}} />
        </div>
        <p className="bl-eyebrow" role="status">
          Calibrating body scan
        </p>
      </div>
    );
  }
  if (view === "setup" || view === "login") {
    return (
      <div className="bl bl-center">
        <span className="bl-mark bl-mark-big">
          <Mark />
        </span>
        <h1>Body Log</h1>
        {view === "setup" ? (
          <>
            <p>The WHOOP keys aren&apos;t set on this site yet. Follow the steps in the README, then reload.</p>
            <a className="bl-pill" href="/ye?demo=1">
              See it with sample data
            </a>
          </>
        ) : (
          <>
            <p>Your WHOOP data, drawn around one body. Sign in once and it opens straight to today.</p>
            {loginError && <p className="bl-banner bl-banner-error">{loginError}</p>}
            <a className="bl-pill bl-pill-ink" href="/api/auth/login?next=/ye">
              Sign in with WHOOP
            </a>
            <a className="bl-link" href="/ye?demo=1">
              See it with sample data
            </a>
          </>
        )}
      </div>
    );
  }

  /* ---------- the dashboard ---------- */

  const d = day?.d ?? null;
  const zone = d?.recovery != null ? ZONES[zoneOf(d.recovery)] : null;
  const zoneColor = zone ? { base: zone.base, hi: zone.hi } : { base: C.ink3, hi: C.ink2 };
  const hrvValues = days.map((x) => x.d?.hrv).filter((v): v is number => v != null);
  const hrvRange = hrvValues.length ? { min: Math.min(...hrvValues), max: Math.max(...hrvValues) } : null;
  const hoverDay = hover !== null ? days[hover] : null;
  const hoverReading = hoverDay ? dialReading(hoverDay, mode, hrvRange) : null;
  const statusHover = hoverDay
    ? `${dayLabel(hoverDay)} · ${hoverReading ? hoverReading.text : "no recording"}`
    : hoverMetric
      ? metricById(hoverMetric).note
      : hoverOrgan
        ? `${ORGAN_NAMES[hoverOrgan]} · press to open ${metricById(ORGAN_METRIC[hoverOrgan]).name.toLowerCase()}`
        : wide
          ? "Drag round the dial to scrub through days. Press ? for shortcuts."
          : "Drag round the dial to move through days. Tap a card to open it.";
  const updated = data ? new Date(data.fetchedAt) : null;
  const clock = updated ? `${String(updated.getHours()).padStart(2, "0")}:${String(updated.getMinutes()).padStart(2, "0")}` : "";
  const recordedCount = days.filter((x) => x.d).length;

  const rangeControl = (
    <Segmented
      label="Range"
      value={String(range)}
      onChange={(id) => setRange(Number(id) as Range)}
      options={RANGES.map((r) => ({ id: String(r), label: `${r}D`, hint: `Compare against the last ${r} days` }))}
    />
  );
  // Cards sit in orbit: the top and bottom ones lean in to follow the curve of the dial.
  const lean = (row: number) => {
    if (!wide) return 0;
    const dy = (row - 2) * 138;
    const half = size / 2;
    const chord = Math.abs(dy) < half ? Math.sqrt(half * half - dy * dy) : 0;
    return Math.round(Math.min(120, (half - chord) * 0.8));
  };
  const card = (id: MetricId, row: number) => (
    <OrbitCard
      shift={metricById(id).side === "left" ? lean(row) : -lean(row)}
      key={id}
      metric={metricById(id)}
      days={days}
      selected={selected}
      rangeDays={rangeDays}
      rangeLabel={rangeLabel}
      state={focusOf(id)}
      onPress={() => openInspector(inspect === id ? null : id)}
      onHover={(on) => setHoverMetric(on ? id : null)}
      innerRef={(el) => {
        cardRefs.current[id] = el;
      }}
    />
  );

  const shownDay = hoverDay ?? day;
  const centerCol = (
    <div className="bl-center-col" ref={centerRef}>
      {size > 10 && (
        <div className="bl-orbit" style={{ width: size, height: size }}>
          <div className="bl-dial-wrap">
            <Dial
              size={size}
              days={days}
              rangeStart={rangeStart}
              selected={selected}
              hover={hover}
              mode={mode}
              onSelect={(i) => {
                setPlaying(false);
                select(i);
              }}
              onHover={setHover}
            />
          </div>
          <div
            className="bl-figure-wrap"
            ref={figureRef}
            style={{ height: figureHeight, width: (figureHeight * FIGURE_BOX.w) / FIGURE_BOX.h }}
          >
            <Figure
              zone={zoneColor}
              bpm={d?.restingHeartRate ?? null}
              rpm={d?.respiratoryRate ?? null}
              focus={focusOrgan}
              onOrgan={(organ) => openInspector(ORGAN_METRIC[organ])}
              onHover={setHoverOrgan}
            />
          </div>
          <div className="bl-dial-label" style={{ top: geometry.R - (geometry.base + geometry.tip) / 2 }}>
            <span className="bl-eyebrow">{shownDay ? dayLabel(shownDay).split(" ")[0] : ""}</span>
            <b>{shownDay ? dayLabel(shownDay).split(" ").slice(1).join(" ") : ""}</b>
          </div>
        </div>
      )}
    </div>
  );
  const leftCol = (
    <div className="bl-col bl-col-left">{METRICS.filter((m) => m.side === "left").map((m, row) => card(m.id, row))}</div>
  );
  const rightCol = (
    <div className="bl-col bl-col-right">{METRICS.filter((m) => m.side === "right").map((m, row) => card(m.id, row))}</div>
  );
  const inspector = inspect && (
    <>
      <div className="bl-scrim bl-scrim-soft" onClick={() => setInspect(null)} />
      <Inspector
        metric={metricById(inspect)}
        days={days}
        selected={selected}
        rangeDays={rangeDays}
        rangeLabel={rangeLabel}
        onClose={() => setInspect(null)}
        onMetric={setInspect}
        onCharts={(tab) => {
          setInspect(null);
          setSheet(tab);
        }}
      />
    </>
  );
  const toolbar = (
    <div className="bl-toolbar">
      <div className="bl-toolbar-group">
        <span className="bl-eyebrow">Dial shows</span>
        <Segmented
          label="What the dial shows"
          value={mode}
          onChange={setMode}
          options={DIAL_MODES.map((m, i) => ({ id: m.id, label: m.name, hint: `Press ${i + 1}` }))}
        />
      </div>
      {!wide && (
        <div className="bl-toolbar-group">
          <span className="bl-eyebrow">Compare against the last</span>
          {rangeControl}
        </div>
      )}
      <div className="bl-toolbar-group bl-toolbar-play">
        <button className="bl-pill" onClick={togglePlay} aria-pressed={playing}>
          <Icon name={playing ? "pause" : "play"} />
          {playing ? "Pause" : "Time-lapse"}
        </button>
        <button
          className="bl-pill bl-pill-mono"
          onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}
          aria-label={`Playback speed ${speed} times. Press to change.`}
        >
          {speed}×
        </button>
        <button className="bl-pill" onClick={() => setShareOpen(true)} aria-label="Put your stats on a photo">
          <Icon name="photo" />
          Photo
        </button>
        <button className="bl-pill bl-pill-ink" onClick={() => setSheet(SHEET_TABS[0].id)}>
          <Icon name="charts" />
          Open charts
        </button>
      </div>
    </div>
  );
  const advice = (
    <p className="bl-status-advice">
      <i style={{ background: zoneColor.base }} aria-hidden="true" />
      {zone ? zone.advice : "No recovery score for this day."}
    </p>
  );
  const source = (
    <div className="bl-status-source">
      WHOOP API · {recordedCount} of {n} days recorded · updated {clock}
      {!wide && !demo && (
        <form action="/api/auth/logout?next=/ye" method="post">
          <button className="bl-link" type="submit">
            Sign out
          </button>
        </form>
      )}
    </div>
  );

  return (
    <div
      className="bl"
      data-wide={wide || undefined}
      data-playing={playing || undefined}
      style={{ "--zone": zoneColor.base, "--zone-hi": zoneColor.hi } as React.CSSProperties}
    >
      <div className="bl-ambient" aria-hidden="true" />

      <div className="bl-page">
        <header className="bl-bar">
          <span className="bl-mark">
            <Mark />
            <b>Body Log</b>
          </span>
          <div className="bl-daynav">
            <IconButton name="left" label="Previous recorded day (←)" onClick={() => step(-1)} disabled={recordedFrom(selected - 1, -1) === null} />
            <div className="bl-daynav-label" aria-live="polite">
              <b>{day ? dayLabel(day) : "No data yet"}</b>
              <span className="bl-eyebrow">{selected === latest ? "Latest" : `${latest - selected} days back`}</span>
            </div>
            <IconButton name="right" label="Next recorded day (→)" onClick={() => step(1)} disabled={recordedFrom(selected + 1, 1) === null} />
          </div>
          <div className="bl-bar-actions">
            {selected !== latest && (
              <button className="bl-pill" onClick={() => select(latest)}>
                Latest
              </button>
            )}
            {wide && rangeControl}
            <IconButton name="refresh" label="Refresh from WHOOP (R)" onClick={() => load(true)} disabled={refreshing} spin={refreshing} />
            {wide && <IconButton name="keys" label="Keyboard shortcuts (?)" onClick={() => setKeysOpen(true)} />}
            {!demo && wide && (
              <form action="/api/auth/logout?next=/ye" method="post">
                <button className="bl-icon" type="submit" aria-label="Sign out" title="Sign out">
                  <Icon name="out" />
                </button>
              </form>
            )}
          </div>
        </header>

        {demo && <p className="bl-banner">Sample data, not a real person&apos;s.</p>}
        {error && <p className="bl-banner bl-banner-error">{error}</p>}

        {n === 0 ? (
          <p className="bl-banner">WHOOP has no days on record for this account yet. Wear the band overnight and refresh.</p>
        ) : (
          <>
            {wide ? (
              <>
                <section
                  className="bl-stage"
                  ref={stageRef}
                  aria-label="Body and readings"
                  data-inspect={inspect ? metricById(inspect).side : undefined}
                  onPointerMove={(e) => {
                    if (e.pointerType !== "mouse") return;
                    const box = e.currentTarget.getBoundingClientRect();
                    e.currentTarget.style.setProperty("--px", (((e.clientX - box.left) / box.width) * 2 - 1).toFixed(3));
                    e.currentTarget.style.setProperty("--py", (((e.clientY - box.top) / box.height) * 2 - 1).toFixed(3));
                  }}
                  onPointerLeave={(e) => {
                    e.currentTarget.style.setProperty("--px", "0");
                    e.currentTarget.style.setProperty("--py", "0");
                  }}
                >
                  <svg className="bl-beams" aria-hidden="true">
                    {beams.map((b) => {
                      const color = metricColor(metricById(b.id), d).base;
                      return (
                        <g key={b.id} data-state={focusOf(b.id)} style={{ color }}>
                          <path className="bl-beam" d={b.d} />
                        </g>
                      );
                    })}
                  </svg>
                  {leftCol}
                  {centerCol}
                  {rightCol}
                  {inspector}
                </section>
                {toolbar}
                <footer className="bl-status">
                  {advice}
                  <p className="bl-status-hover">{statusHover}</p>
                  {source}
                </footer>
              </>
            ) : (
              <>
                <section className="bl-stage" ref={stageRef} aria-label="Body">
                  {centerCol}
                </section>
                {toolbar}
                {advice}
                <section className="bl-cards" aria-label="Readings">
                  {leftCol}
                  {rightCol}
                </section>
                <footer className="bl-status">
                  <p className="bl-status-hover">{statusHover}</p>
                  {source}
                </footer>
                {inspector}
              </>
            )}
          </>
        )}
      </div>

      {sheet && (
        <Sheet
          tab={sheet}
          onTab={setSheet}
          onClose={() => setSheet(null)}
          chart={{
            days: rangeDays,
            hover,
            selected,
            onHover: setHover,
            onSelect: select,
          }}
        />
      )}

      {shareOpen && <Share day={d} dayName={day ? dayLabel(day) : "today"} onClose={() => setShareOpen(false)} />}

      {keysOpen && (
        <>
          <div className="bl-scrim" onClick={() => setKeysOpen(false)} />
          <section className="bl-keys bl-panel" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
            <header>
              <h2>Shortcuts</h2>
              <IconButton name="close" label="Close (Esc)" onClick={() => setKeysOpen(false)} />
            </header>
            <dl>
              {SHORTCUTS.map(([keys, action]) => (
                <div key={keys}>
                  <dt>
                    {keys.split(" ").map((k) => (
                      <kbd key={k}>{k}</kbd>
                    ))}
                  </dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </section>
        </>
      )}
    </div>
  );
}
