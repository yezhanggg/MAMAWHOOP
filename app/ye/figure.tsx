"use client";

import { useRef, useState } from "react";
import type { MetricId, Organ } from "./model";
import { C, ORGAN_NAMES } from "./model";

/** The figure is drawn in this box; everything else places itself against it. */
export const FIGURE_BOX = { w: 200, h: 440 };

/** Where each reading's beam lands on the body, in the figure's own box. */
export const HOTSPOTS: Record<MetricId, [number, number]> = {
  sleep: [88, 33],
  respiration: [85, 114],
  spo2: [83, 132],
  energy: [93, 171],
  workouts: [80, 276],
  recovery: [110, 119],
  hrv: [113.5, 123.5],
  rhr: [110, 129],
  skin: [154.5, 192],
  strain: [120, 276],
};

/** Pressing an organ opens its main reading. */
export const ORGAN_METRIC: Record<Organ, MetricId> = {
  brain: "sleep",
  heart: "recovery",
  lungs: "respiration",
  metabolism: "energy",
  skin: "skin",
  muscle: "strain",
};

/**
 * The right half of a front-facing silhouette, head to crotch. The left half is this
 * path mirrored, so the two always match. Left open on purpose: the fill closes it down
 * the centre line, the stroke does not.
 */
const HALF =
  "M100 14 C112 14 120.5 24 120.5 38 C120.5 50 116 59 109 63.5 L109 70 C109.5 75 113 78 122 80.5 " +
  "C134 83.5 145 86 149.5 96 C152.5 104 153 114 153.5 124 C154 140 156 150 157.5 164 " +
  "C159 180 161 196 162 212 C163 220 164.5 226 164.5 234 C164.5 243 161.5 251 157.500 251 " +
  "C153.500 251 151.500 245 151.500 237 C151.500 228 151.500 220 151 212 C150 196 147.500 180 145.500 166 " +
  "C143.500 152 141.500 138 140.500 123 C140 117 139 113 137.500 111 C137.500 122 137 136 135 150 " +
  "C133 164 129.500 172 129 184 C128.500 196 132.500 206 135.500 218 C138 232 138.500 246 137.500 262 " +
  "C136 282 132.500 298 131 312 C130 322 131.500 332 131.500 344 C131.500 362 127.500 380 125 398 " +
  "C124.500 404 125 408 127 412 C130.500 418 133.500 422 132.500 426 C131.500 429.500 122 429.500 113 429 " +
  "C109.500 428.500 108.500 424 109.500 418 C110.500 410 110.500 404 110 398 C108.500 380 109.500 362 110 346 " +
  "C110.500 334 109.500 324 108.500 314 C107 296 105 268 103.500 246 C103 240 102 236 100 234";

const MIRROR = "translate(200 0) scale(-1 1)";

/** Where the pulse travels from the heart: up to the head, down an arm, down a leg. */
const VEINS = {
  head: "M100 120 L100 66 L100 42",
  arm: "M101 118 C113 100 133 92 145 101 C151 120 152 152 154.500 190 L158 240",
  leg: "M100 126 L100 205 C104 218 117 226 120 250 L120.500 312 L119 404",
};

interface Props {
  /** colour of the day's recovery zone: tints the heart, the pulse and the glow */
  zone: { base: string; hi: string };
  /** resting heart rate: the heart beats at it */
  bpm: number | null;
  /** breaths a minute: the body breathes at it */
  rpm: number | null;
  /** the organ in focus, if any; the others dim */
  focus: Organ | null;
  onOrgan: (organ: Organ) => void;
  onHover: (organ: Organ | null) => void;
  /** a scan line sweeps down the body; only the loading screen uses it */
  scan?: boolean;
}

const calm = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Figure({ zone, bpm, rpm, focus, onOrgan, onHover, scan = false }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  // each tap gets a number, so the ripple can replay
  const [burst, setBurst] = useState(0);
  const [lit, setLit] = useState<Organ | null>(null);

  /** A tap anywhere on the body: it takes a deep breath and lights up. */
  const breatheIn = () => {
    if (calm()) return;
    setBurst((b) => b + 1);
    svg.current?.animate(
      [{ transform: "scale(1)" }, { transform: "scale(1.06)", offset: 0.38 }, { transform: "scale(1)" }],
      { duration: 1500, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
    );
  };
  /** A tap on an organ: it flares first, then its reading opens. */
  const press = (organ: Organ) => {
    if (calm()) return onOrgan(organ);
    setLit(organ);
    breatheIn();
    window.setTimeout(() => {
      setLit(null);
      onOrgan(organ);
    }, 340);
  };

  const state = (organ: Organ) => (focus === null ? "idle" : focus === organ ? "active" : "dim");
  const organ = (id: Organ, color: string) => ({
    className: "bl-organ",
    "data-state": state(id),
    "data-lit": lit === id || undefined,
    style: { color },
  });
  const hit = (id: Organ) => ({
    role: "button" as const,
    tabIndex: 0,
    "aria-label": ORGAN_NAMES[id],
    className: "bl-hit",
    onClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      press(id);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        onOrgan(id);
      }
    },
    onPointerEnter: () => onHover(id),
    onPointerLeave: () => onHover(null),
  });
  const beatSeconds = bpm ? 60 / bpm : 1.1;
  const beat = `${beatSeconds.toFixed(2)}s`;
  const breath = rpm ? `${(60 / rpm).toFixed(2)}s` : "4s";
  // the pulse takes two beats to reach the hands and feet
  const flow = (delay: number) => ({ animationDuration: `${(beatSeconds * 2).toFixed(2)}s`, animationDelay: `${delay}s` });

  return (
    <svg
      ref={svg}
      className="bl-figure"
      viewBox={`0 0 ${FIGURE_BOX.w} ${FIGURE_BOX.h}`}
      role="group"
      aria-label="Body"
      data-skin={state("skin")}
      style={{ color: zone.hi }}
    >
      <defs>
        <path id="bl-half" d={HALF} />
        <clipPath id="bl-body-clip">
          <use href="#bl-half" />
          <use href="#bl-half" transform={MIRROR} />
        </clipPath>
        <linearGradient id="bl-body-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.ink} stopOpacity="0.17" />
          <stop offset="0.55" stopColor={C.ink} stopOpacity="0.07" />
          <stop offset="1" stopColor={C.ink} stopOpacity="0.03" />
        </linearGradient>
        <radialGradient id="bl-core" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={zone.base} stopOpacity="0.45" />
          <stop offset="1" stopColor={zone.base} stopOpacity="0" />
        </radialGradient>
        <linearGradient id="bl-scan" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={zone.hi} stopOpacity="0" />
          <stop offset="0.88" stopColor={zone.hi} stopOpacity="0.12" />
          <stop offset="1" stopColor={zone.hi} stopOpacity="0.6" />
        </linearGradient>
      </defs>

      {/* the whole body rises and falls with the breath */}
      <g className="bl-live" style={{ animationDuration: breath }}>
        {/* silhouette: tap it and it takes a deep breath */}
        <g className="bl-body" onClick={breatheIn}>
          <use href="#bl-half" fill="url(#bl-body-fill)" />
          <use href="#bl-half" transform={MIRROR} fill="url(#bl-body-fill)" />
        </g>

        {/* what shows through the skin: a glow in the chest and the pulse moving outward */}
        <g clipPath="url(#bl-body-clip)" className="bl-inside">
          <ellipse className="bl-core" cx="100" cy="128" rx="62" ry="78" fill="url(#bl-core)" style={{ animationDuration: beat }} />
          <g className="bl-veins">
            <path className="bl-vein" d={VEINS.head} />
            <path className="bl-flow" d={VEINS.head} pathLength={100} style={flow(0)} />
            {[undefined, MIRROR].map((t, side) => (
              <g key={t ?? "r"} transform={t}>
                <path className="bl-vein" d={VEINS.arm} />
                <path className="bl-flow" d={VEINS.arm} pathLength={100} style={flow(side * 0.12)} />
                <path className="bl-vein" d={VEINS.leg} />
                <path className="bl-flow" d={VEINS.leg} pathLength={100} style={flow(0.2 + side * 0.12)} />
              </g>
            ))}
          </g>
          {scan && <rect className="bl-scanline" x="20" y="-70" width="160" height="70" fill="url(#bl-scan)" />}
        </g>

        <g className="bl-outline">
          <use href="#bl-half" />
          <use href="#bl-half" transform={MIRROR} />
        </g>
        {/* a light that runs round the outline */}
        <g className="bl-trace">
          <path d={HALF} pathLength={100} />
          <path d={HALF} pathLength={100} transform={MIRROR} />
        </g>

        {/* muscle: the thighs */}
        <g {...organ("muscle", C.cyanHi)}>
          {[undefined, MIRROR].map((t) => (
            <g key={t ?? "r"} transform={t} className="bl-flex">
              <path className="o-fill" d="M108.500 246 C106.500 264 107.500 286 111.500 306 L126 306 C130 288 133.500 264 132.500 246 Z" />
              <path
                className="o-line"
                d="M113.500 250 C112 266 112.500 286 115 301 M120.500 248 C120.500 266 120.500 286 120.500 303 M127.500 250 C128.500 266 127 286 125 301"
              />
            </g>
          ))}
          <circle {...hit("muscle")} cx="80" cy="276" r="17" />
          <circle {...hit("muscle")} cx="120" cy="276" r="17" />
        </g>

        {/* metabolism: a flame at the core */}
        <g {...organ("metabolism", "#ffc37a")}>
          <g className="bl-flicker">
            <path
              className="o-fill"
              d="M100 156 C104 162 109 166 108 173.500 C107.300 179.500 103.500 182.500 100 182.500 C96.500 182.500 92.700 179.500 92 173.500 C91.600 169.500 94 167.500 95 164.500 C96.500 166.500 97.200 167.200 98 167.200 C98 163 99 159 100 156 Z"
            />
            <circle className="o-dot" cx="100" cy="175.500" r="2.200" />
          </g>
          <circle {...hit("metabolism")} cx="100" cy="170" r="14" />
        </g>

        {/* lungs: they breathe at the night's respiratory rate */}
        <g {...organ("lungs", "#8cc6ff")}>
          <path className="o-line" d="M100 87 V100.500 M100 100.500 L96.500 104.500 M100 100.500 L103.500 104.500" />
          <g className="bl-breathe" style={{ animationDuration: breath }}>
            <path className="o-fill" d="M96.500 103 C93 100 87 105 84 114 C81 123 80 135 81.500 141.500 C84 145 92 142.500 96.500 138 Z" />
            <path className="o-fill" d="M103.500 103 C107 100 113 105 116 114 C119 123 120 135 118.500 141.500 C116 145 108 142.500 103.500 138 Z" />
          </g>
          <ellipse {...hit("lungs")} cx="88" cy="122" rx="10" ry="22" />
          <ellipse {...hit("lungs")} cx="113" cy="134" rx="8" ry="11" />
        </g>

        {/* heart: it beats at the day's resting heart rate */}
        <g {...organ("heart", zone.hi)}>
          <circle className="bl-ripple" cx="106" cy="124" r="9" style={{ animationDuration: beat }} />
          <circle className="bl-ripple" cx="106" cy="124" r="9" style={{ animationDuration: beat, animationDelay: `${(beatSeconds * 0.3).toFixed(2)}s` }} />
          <g className="bl-beat" style={{ animationDuration: beat }}>
            <path
              className="o-heart"
              d="M106 119.500 c-1.800 -3.800 -7.600 -3 -7.600 1.800 c0 4.600 5.400 7.400 7.600 10.400 c2.200 -3 7.600 -5.800 7.600 -10.400 c0 -4.800 -5.800 -5.600 -7.600 -1.800 z"
            />
          </g>
          <circle {...hit("heart")} cx="106" cy="124" r="11" />
        </g>

        {/* brain */}
        <g {...organ("brain", C.violetHi)}>
          <path
            className="o-fill"
            d="M100 21.500 C93 19.500 86.500 24.500 87 31 C84 35 86 42.500 92 44 C95 46 98 46 100 44.500 C102 46 105 46 108 44 C114 42.500 116 35 113 31 C113.500 24.500 107 19.500 100 21.500 Z"
          />
          <path
            className="o-line bl-think"
            d="M100 22.500 V44 M93 27 q3.500 3 0.500 6.500 M107 27 q-3.500 3 -0.500 6.500 M90.500 37.500 q3.500 -0.500 5 2.500 M109.500 37.500 q-3.500 -0.500 -5 2.500"
          />
          <circle {...hit("brain")} cx="100" cy="33" r="17" />
        </g>

        {/* skin: read at the wrist */}
        <g {...organ("skin", "#f0d2b6")}>
          <circle className="o-dot" cx="154.500" cy="192" r="2.200" />
          <circle className="o-ring" cx="154.500" cy="192" r="5.500" />
          <circle className="bl-ripple" cx="154.500" cy="192" r="5.500" style={{ animationDuration: "3.2s" }} />
          <circle {...hit("skin")} cx="154.500" cy="192" r="13" />
        </g>
      </g>

      {/* the answer to a tap: two rings spread from the chest and the outline flashes */}
      {burst > 0 && (
        <g key={burst} className="bl-burst" aria-hidden="true">
          <circle cx="100" cy="124" r="30" />
          <circle cx="100" cy="124" r="30" style={{ animationDelay: "0.16s" }} />
          <use href="#bl-half" />
          <use href="#bl-half" transform={MIRROR} />
        </g>
      )}
    </svg>
  );
}
