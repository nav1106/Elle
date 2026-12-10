"use client";

import { useEffect, useRef } from "react";

/**
 * Elle, drawn as flat horizontal scanlines. Fallback for browsers without WebGL.
 * The silhouette is painted into an offscreen mask, sampled row by row, and
 * every run of "inside" pixels becomes a line chunk. Chunks assemble on load,
 * part around the cursor and spring back. A faint offset ghost (v1) sits
 * behind the front figure (v2).
 */

type Chunk = { k: number; y: number; x0: number; x1: number; ox: number; sx?: number; vx: number; delay: number; ghost: boolean; solid: boolean };

type Props = {
  className?: string;
  /** "hero": full interaction. "reading": a scan beam sweeps (loading). "still": static. */
  mode?: "hero" | "reading" | "still";
  pitch?: number;
  ghost?: boolean;
  label?: string;
};

const INK = "240, 217, 228";
const GHOST = "128, 108, 121";
const ACCENT = "193, 160, 172";

// [x, y, w, h] in the 200-unit design space: near front, far front, far back, near back
const LEGS: [number, number, number, number][] = [[60, 134, 23, 55], [89, 142, 19, 46], [129, 142, 19, 46], [155, 134, 23, 55]];

/** Light from the upper left: full lines on the head, ear and back; thin, broken lines underneath. 0..1 */
function tone(x: number, y: number) {
  let t = 1.08 - Math.hypot(x - 70, y - 58) / 175;
  if (y > 122 && x > 70 && x < 176) t -= ((y - 122) / 30) * 0.32; // belly underside
  for (const [lx, ly, lw] of [LEGS[1], LEGS[2]]) if (x >= lx && x <= lx + lw && y > ly) t -= 0.34; // far legs sit in shade
  if (y > 150) t -= ((y - 150) / 40) * 0.18; // legs darken toward the ground
  return Math.max(0, Math.min(1, t));
}

function drawElephant(ctx: CanvasRenderingContext2D, s: number) {
  // 200 x 200 design space, facing left, standing
  ctx.save();
  ctx.scale(s / 200, s / 200);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#fff";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const ell = (x: number, y: number, rx: number, ry: number, r = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const rrect = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };

  // tail
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(170, 106);
  ctx.quadraticCurveTo(190, 116, 186, 140);
  ctx.stroke();
  ell(186, 143, 5, 7);

  // body (belly raised so the stance reads), four separate legs
  ell(120, 110, 58, 40);
  for (const [x, y, w, h] of LEGS) rrect(x, y, w, h, 7);

  // head + crown
  ell(64, 86, 40, 38);
  ell(78, 60, 26, 17);

  // trunk, tapering in two strokes, curled at the tip
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.moveTo(42, 96);
  ctx.quadraticCurveTo(24, 118, 26, 140);
  ctx.stroke();
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(26, 138);
  ctx.quadraticCurveTo(27, 166, 44, 166);
  ctx.quadraticCurveTo(52, 166, 50, 156);
  ctx.stroke();

  // cut-outs: ear edge, leg seams, eye, mouth, toenails
  ctx.globalCompositeOperation = "destination-out";
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.ellipse(96, 90, 30, 37, -0.18, 0, Math.PI * 2);
  ctx.stroke();
  ell(50, 80, 6.5, 7.5);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(52, 110);
  ctx.quadraticCurveTo(60, 116, 68, 110);
  ctx.stroke();
  for (const [x, , w] of LEGS) for (let k = 0; k < 3; k++) ell(x + 5 + k * ((w - 10) / 2), 186, 2.4, 2.1);
  ctx.restore();
}

function drawFeatures(ctx: CanvasRenderingContext2D, s: number) {
  ctx.save();
  ctx.scale(s / 200, s / 200);
  ctx.fillStyle = "#fff";
  ctx.fillRect(48, 76, 4, 4); // eye glint
  ctx.restore();
}

function sample(size: number, pitch: number, quant: number) {
  const make = (fn: (c: CanvasRenderingContext2D, s: number) => void) => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d")!;
    fn(ctx, size);
    return ctx.getImageData(0, 0, size, size).data;
  };
  const body = make(drawElephant);
  const feat = make(drawFeatures);
  const rows: { y: number; runs: [number, number][]; solid: [number, number][] }[] = [];
  for (let y = Math.floor(pitch / 2); y < size; y += pitch) {
    const runs: [number, number][] = [];
    const solid: [number, number][] = [];
    let a = -1, f = -1;
    for (let x = 0; x <= size; x += quant) {
      const i = (y * size + Math.min(x, size - 1)) * 4 + 3;
      const inBody = x < size && body[i] > 110;
      const inFeat = x < size && feat[i] > 110;
      if (inBody && a < 0) a = x;
      if (!inBody && a >= 0) { runs.push([a, x]); a = -1; }
      if (inFeat && f < 0) f = x;
      if (!inFeat && f >= 0) { solid.push([f, x]); f = -1; }
    }
    if (runs.length || solid.length) rows.push({ y, runs, solid });
  }
  return rows;
}

export default function FlatElephant({ className, mode = "hero", pitch: pitchProp, ghost = true, label = "Elle the elephant, drawn in scanlines" }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = wrap.current!;
    const canvas = cvs.current!;
    const ctx = canvas.getContext("2d")!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let chunks: Chunk[] = [];
    let rows: ReturnType<typeof sample> = [];
    let W = 0, H = 0, S = 0, ox0 = 0, oy0 = 0, pitch = 5, line = 2;
    let raf = 0, t0 = performance.now(), visible = true;
    const ptr = { x: -9999, y: -9999, active: false };
    let assembled = false; // the assemble-in plays once; later rebuilds (resize) redraw in place

    const build = () => {
      const r = el.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      canvas.style.width = W + "px";
      canvas.style.height = H + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      S = Math.min(W, H);
      pitch = pitchProp ?? Math.max(4, Math.round(S / 105));
      line = Math.max(1.2, pitch * 0.48);
      const quant = Math.max(2, Math.round(pitch * 0.6));
      ox0 = (W - S) / 2 + S * 0.02;
      oy0 = H - S;
      rows = sample(Math.round(S), pitch, quant);
      const maxChunk = Math.max(14, pitch * 4);
      const next: Chunk[] = [];
      const rowsN = rows.length || 1;
      rows.forEach((row, ri) => {
        const delayBase = (ri / rowsN) * 700;
        for (const [a, b] of row.runs) {
          for (let x = a; x < b; x += maxChunk) {
            const x1 = Math.min(b, x + maxChunk);
            const tn = tone(((x + x1) / 2) * (200 / S), row.y * (200 / S));
            next.push({ k: 0.32 + 1.0 * tn, y: row.y, x0: x, x1, ox: 0, vx: 0, delay: delayBase + Math.random() * 380, ghost: false, solid: false });
          }
        }
        for (const [a, b] of row.solid) {
          next.push({ k: 1, y: row.y, x0: a, x1: b, ox: 0, vx: 0, delay: delayBase + 300, ghost: false, solid: true });
        }
        if (ghost) {
          // v1 ghost: same rows, shifted up-right, lines stretched toward the edge on some rows
          for (const [a, b] of row.runs) {
            const stretch = ri % 3 === 0 && a > S * 0.45 ? S * (0.15 + ((ri * 37) % 11) / 30) : 0;
            next.push({ k: 0.8, y: row.y, x0: a, x1: b + stretch, ox: 0, vx: 0, delay: delayBase * 0.6, ghost: true, solid: false });
          }
        }
      });
      // start positions for the assemble-in
      const settle = reduced || mode === "still" || assembled;
      for (const c of next) c.sx = c.ox = settle ? 0 : (c.ghost ? 1 : 0.6 + Math.random() * 0.8) * W * 0.5;
      chunks = [...next.filter((c) => c.ghost), ...next.filter((c) => !c.ghost)];
      if (assembled) { for (const c of chunks) c.delay = -2000; }
      else t0 = performance.now();
      assembled = true;
    };

    const draw = (now: number) => {
      const t = now - t0;
      ctx.clearRect(0, 0, W, H);
      const gx = S * 0.09, gy = -Math.round((S * 0.07) / pitch) * pitch;



      // reading beam
      const beamY = mode === "reading" ? ((t / 1600) % 1.25) * S - S * 0.1 : -9999;

      const ordered = chunks;
      let occluded = false;
      for (const c of ordered) {
        if (!c.ghost && !occluded) {
          occluded = true;
          // the front figure hides the ghost behind it
          for (const r of rows) for (const [a, b] of r.runs) ctx.clearRect(ox0 + a - 1, oy0 + r.y - pitch / 2, b - a + 2, pitch);
        }
        const p = Math.min(1, Math.max(0, (t - c.delay) / 900));
        const e = 1 - Math.pow(1 - p, 4);
        let target = 0;
        const yy = oy0 + c.y + (c.ghost ? gy : 0);
        if (!c.ghost && ptr.active && mode === "hero") {
          const cx = ox0 + (c.x0 + c.x1) / 2;
          const dx = cx - ptr.x, dy = yy - ptr.y;
          const R = S * 0.16;
          const d = Math.hypot(dx * 0.7, dy);
          if (d < R) target = Math.sign(dx || 1) * Math.pow(1 - d / R, 2) * S * 0.09;
        }
        if (p < 1) {
          c.ox = (c.sx ?? 0) * (1 - e);
        } else {
          // spring back
          c.vx += (target - c.ox) * 0.12;
          c.vx *= 0.72;
          c.ox += c.vx;
        }
        const alphaIn = c.ghost ? 0.26 * e : 0.94 * e;
        if (alphaIn <= 0.01) continue;
        const x = ox0 + c.x0 + c.ox + (c.ghost ? gx : 0);
        const w = c.x1 - c.x0;
        let col = c.ghost ? GHOST : INK;
        let a = alphaIn;
        if (mode === "reading" && !c.ghost) {
          const near = Math.abs(yy - (oy0 + beamY));
          if (near < S * 0.05) { col = ACCENT; a = 1; }
          else a *= 0.55;
        }
        ctx.fillStyle = `rgba(${col}, ${a})`;
        const h = c.solid ? pitch : Math.min(pitch * 0.86, line * c.k);
        ctx.fillRect(x, yy - h / 2, w, h);
      }

      // floor lines under the feet
      const fy = oy0 + S * 0.955;
      ctx.fillStyle = `rgba(${GHOST}, 0.5)`;
      for (let i = 0; i < 3; i++) {
        const span = S * (0.62 - i * 0.16);
        ctx.fillRect(ox0 + S * 0.55 - span / 2, fy + i * pitch * 1.2, span, Math.max(1, line * 0.7));
      }
    };

    const loop = (now: number) => {
      if (visible && !document.hidden) draw(now);
      raf = requestAnimationFrame(loop);
    };

    build();
    if (reduced || mode === "still") {
      draw(performance.now() + 5000);
    } else {
      raf = requestAnimationFrame(loop);
    }

    const ro = new ResizeObserver(() => {
      build();
      if (reduced || mode === "still") draw(performance.now() + 5000);
    });
    ro.observe(el);
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; });
    io.observe(el);

    const onMove = (ev: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      ptr.x = ev.clientX - r.left;
      ptr.y = ev.clientY - r.top;
      ptr.active = ptr.x > -80 && ptr.y > -80 && ptr.x < W + 80 && ptr.y < H + 80;
    };
    const onLeave = () => { ptr.active = false; };
    if (mode === "hero" && !reduced) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerleave", onLeave);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [mode, pitchProp, ghost]);

  return (
    <div ref={wrap} className={className} role="img" aria-label={label}>
      <canvas ref={cvs} />
    </div>
  );
}
