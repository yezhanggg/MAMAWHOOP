"use client";

import { useLayoutEffect, useState } from "react";

/**
 * Width and height of an element, kept current as it resizes.
 * Returns a callback ref, so it also works for elements that mount later.
 */
export function useSize<T extends HTMLElement>(): [(el: T | null) => void, { width: number; height: number }] {
  const [el, setEl] = useState<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return [setEl, size];
}

/** A row of choices with an ink thumb that slides to the chosen one. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { id: T; label: string; hint?: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  const index = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div
      className="bl-seg"
      role="radiogroup"
      aria-label={label}
      style={{ "--n": options.length, "--i": index } as React.CSSProperties}
    >
      <span className="bl-seg-thumb" aria-hidden="true" />
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={o.id === value}
          title={o.hint}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const ICONS = {
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  refresh: "M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5",
  play: "M8 5.500v13l11-6.500z",
  pause: "M8 5v14M16 5v14",
  close: "M6 6l12 12M18 6L6 18",
  keys: "M4 7h16v10H4zM8 11h.01M12 11h.01M16 11h.01M8 14h8",
  out: "M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10",
  charts: "M5 20v-6M12 20V5M19 20v-9",
  arrow: "M5 12h14M13 6l6 6-6 6",
  photo: "M4 6h16v12H4zM4 15l4.500-4.500 4 4 2.500-2.500L20 17M15.500 9.500h.01",
  save: "M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19h14",
} as const;

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

export function IconButton({
  name,
  label,
  onClick,
  disabled,
  spin,
}: {
  name: keyof typeof ICONS;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  spin?: boolean;
}) {
  return (
    <button className="bl-icon" onClick={onClick} disabled={disabled} aria-label={label} title={label} data-spin={spin || undefined}>
      <Icon name={name} />
    </button>
  );
}
