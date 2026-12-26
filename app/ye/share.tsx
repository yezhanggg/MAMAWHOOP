"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DayData } from "@/lib/types";
import { C, ZONES, zoneOf } from "./model";
import { Icon, IconButton } from "./ui";

interface Stat {
  label: string;
  text: string;
  unit: string;
  /** how much of the ring is filled, 0 to 1 */
  frac: number;
  color: string;
}

function statsFor(d: DayData | null): Stat[] {
  const sleep = d?.sleepPerformance ?? null;
  const recovery = d?.recovery ?? null;
  const strain = d?.strain ?? null;
  return [
    { label: "SLEEP", text: sleep === null ? "—" : String(Math.round(sleep)), unit: sleep === null ? "" : "%", frac: (sleep ?? 0) / 100, color: C.violetHi },
    {
      label: "RECOVERY",
      text: recovery === null ? "—" : String(recovery),
      unit: recovery === null ? "" : "%",
      frac: (recovery ?? 0) / 100,
      color: recovery === null ? C.ink2 : ZONES[zoneOf(recovery)].base,
    },
    { label: "STRAIN", text: strain === null ? "—" : strain.toFixed(1), unit: "", frac: (strain ?? 0) / 21, color: C.cyanHi },
  ];
}

/** Size of the three-ring group for a picture of W × H, so the preview and the saved file agree. */
function groupSize(W: number, H: number, scale: number) {
  const d = Math.min(W, H) * 0.2 * scale;
  const gap = d * 0.3;
  return { d, gap, width: 3 * d + 2 * gap, height: d * 1.36 };
}

/** Draws the photo with the three rings on top. Used for the preview and for the saved picture. */
function drawCard(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  img: HTMLImageElement,
  stats: Stat[],
  pos: { x: number; y: number },
  scale: number,
) {
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(img, 0, 0, W, H);
  const { d, gap, width } = groupSize(W, H, scale);
  const line = d * 0.075;
  const r = d / 2 - line / 2;
  const top = -Math.PI / 2;
  ctx.save();
  ctx.lineCap = "round";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  // a soft shadow keeps the rings readable on any photo
  ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
  ctx.shadowBlur = d * 0.1;
  stats.forEach((s, i) => {
    const cx = pos.x * W - width / 2 + d / 2 + i * (d + gap);
    const cy = pos.y * H - d * 0.18;
    ctx.lineWidth = line;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.3)";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    if (s.frac > 0) {
      ctx.strokeStyle = s.color;
      ctx.beginPath();
      ctx.arc(cx, cy, r, top, top + Math.PI * 2 * Math.min(1, s.frac));
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 ${d * 0.3}px "Bricolage Grotesque Variable", system-ui, sans-serif`;
    const valueWidth = ctx.measureText(s.text).width;
    ctx.font = `600 ${d * 0.16}px "Bricolage Grotesque Variable", system-ui, sans-serif`;
    const unitWidth = s.unit ? ctx.measureText(s.unit).width + d * 0.015 : 0;
    const left = cx - (valueWidth + unitWidth) / 2;
    ctx.font = `600 ${d * 0.3}px "Bricolage Grotesque Variable", system-ui, sans-serif`;
    ctx.fillText(s.text, left, cy + d * 0.105);
    if (s.unit) {
      ctx.font = `600 ${d * 0.16}px "Bricolage Grotesque Variable", system-ui, sans-serif`;
      ctx.fillText(s.unit, left + valueWidth + d * 0.015, cy + d * 0.105);
    }
    ctx.font = `500 ${d * 0.1}px "Martian Mono Variable", ui-monospace, monospace`;
    ctx.textAlign = "center";
    // spread the label's letters a little, where the browser supports it
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${d * 0.014}px`;
    ctx.fillText(s.label, cx + d * 0.007, cy + d / 2 + d * 0.24);
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = "0px";
    ctx.textAlign = "left";
  });
  ctx.restore();
}

/** Keeps the group fully inside the picture. */
function clampPos(pos: { x: number; y: number }, W: number, H: number, scale: number) {
  const g = groupSize(W, H, scale);
  const mx = Math.min(0.5, g.width / 2 / W + 0.01);
  const myTop = Math.min(0.5, (g.d * 0.18 + g.d / 2) / H + 0.01);
  const myBottom = Math.min(0.5, (g.height - g.d * 0.68) / H + 0.01);
  return { x: Math.max(mx, Math.min(1 - mx, pos.x)), y: Math.max(myTop, Math.min(1 - myBottom, pos.y)) };
}

/** Put the day's three stats on one of your own photos, place them, and save the picture. */
export function Share({ day, dayName, onClose }: { day: DayData | null; dayName: string; onClose: () => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [pos, setPos] = useState({ x: 0.5, y: 0.84 });
  const [scale, setScale] = useState(1);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; pos: { x: number; y: number } } | null>(null);
  const stats = statsFor(day);

  const choose = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const next = new Image();
    next.onload = () => {
      setImg(next);
      setPos({ x: 0.5, y: 0.84 });
      setScale(1);
      setStatus(null);
    };
    next.onerror = () => setStatus("That file couldn't be opened as a picture. Try a JPEG or PNG.");
    next.src = url;
  };

  // preview: the same drawing as the saved file, at screen size
  const paint = useCallback(() => {
    const el = canvas.current;
    if (!el || !img) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const width = el.clientWidth;
    const height = (width * img.naturalHeight) / img.naturalWidth;
    el.width = Math.round(width * ratio);
    el.height = Math.round(height * ratio);
    const ctx = el.getContext("2d");
    if (ctx) drawCard(ctx, el.width, el.height, img, stats, clampPos(pos, el.width, el.height, scale), scale);
  }, [img, pos, scale, stats]);
  useEffect(() => {
    paint();
    // draw again once the fonts are in, and whenever the window changes size
    document.fonts?.ready.then(paint);
    window.addEventListener("resize", paint);
    return () => window.removeEventListener("resize", paint);
  }, [paint]);

  const save = async () => {
    if (!img) return;
    setSaving(true);
    setStatus(null);
    try {
      // full size, capped so phones don't run out of memory
      const shrink = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight));
      const out = document.createElement("canvas");
      out.width = Math.round(img.naturalWidth * shrink);
      out.height = Math.round(img.naturalHeight * shrink);
      const ctx = out.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      await document.fonts?.ready;
      drawCard(ctx, out.width, out.height, img, stats, clampPos(pos, out.width, out.height, scale), scale);
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/jpeg", 0.93));
      if (!blob) throw new Error("no image");
      const file = new File([blob], `body-log-${dayName.replace(/\s+/g, "-").toLowerCase()}.jpg`, { type: "image/jpeg" });
      // On a phone this opens the share sheet, where "Save Image" puts it in the photo album.
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        setStatus("Shared. If you chose Save Image, it's in your photo album.");
      } else {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 4000);
        setStatus("Saved to your downloads.");
      }
    } catch (e) {
      // closing the share sheet without choosing anything is not an error
      if (!(e instanceof DOMException && e.name === "AbortError")) setStatus("Couldn't save the picture. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="bl-scrim" onClick={onClose} />
      <section className="bl-share bl-panel" role="dialog" aria-modal="true" aria-label="Put your stats on a photo">
        <header>
          <div>
            <span className="bl-eyebrow">Photo · {dayName}</span>
            <h2>Your day on a photo</h2>
          </div>
          <IconButton name="close" label="Close (Esc)" onClick={onClose} />
        </header>

        {img ? (
          <>
            <div className="bl-share-stage">
              <canvas
                ref={canvas}
                aria-label="Preview. Drag to move the three stats."
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag.current = { x: e.clientX, y: e.clientY, pos };
                }}
                onPointerMove={(e) => {
                  const from = drag.current;
                  const el = canvas.current;
                  if (!from || !el) return;
                  const next = {
                    x: from.pos.x + (e.clientX - from.x) / el.clientWidth,
                    y: from.pos.y + (e.clientY - from.y) / el.clientHeight,
                  };
                  setPos(clampPos(next, el.width, el.height, scale));
                }}
                onPointerUp={() => (drag.current = null)}
                onPointerCancel={() => (drag.current = null)}
              />
            </div>
            <p className="bl-share-hint">Drag on the photo to move the stats.</p>
            <label className="bl-share-size">
              <span className="bl-eyebrow">Size</span>
              <input
                type="range"
                min="0.55"
                max="1.6"
                step="0.01"
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
              />
            </label>
            <div className="bl-share-actions">
              <label className="bl-pill">
                <Icon name="photo" />
                Change photo
                <input type="file" accept="image/*" hidden onChange={(e) => choose(e.target.files?.[0])} />
              </label>
              <button className="bl-pill bl-pill-ink" onClick={save} disabled={saving}>
                <Icon name="save" />
                {saving ? "Saving…" : "Save picture"}
              </button>
            </div>
          </>
        ) : (
          <label className="bl-share-drop">
            <Icon name="photo" />
            <b>Choose a photo</b>
            <span>Your sleep, recovery and strain for {dayName} go on top. You can move them before saving.</span>
            <input type="file" accept="image/*" hidden onChange={(e) => choose(e.target.files?.[0])} />
          </label>
        )}
        {status && (
          <p className="bl-share-status" role="status">
            {status}
          </p>
        )}
      </section>
    </>
  );
}
