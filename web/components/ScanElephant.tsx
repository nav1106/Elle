"use client";

import { useEffect, useRef, useState } from "react";
import { createElephant, type Pose } from "@/lib/elephantGL";
import FlatElephant from "./FlatElephant";

type Props = {
  className?: string;
  /** "hero": alive, follows the cursor. "reading": a scan beam sweeps (loading). "still": one settled frame. */
  mode?: "hero" | "reading" | "still";
  pitch?: number;
  ghost?: boolean;
  label?: string;
};

/**
 * Elle: a round baby elephant rendered in 3D and drawn as scanlines.
 * The elephant breathes, blinks, flaps its ears, swings its trunk and turns its head
 * toward the cursor. Falls back to the flat drawing without WebGL.
 */
export default function ScanElephant(props: Props) {
  const { className, mode = "hero", pitch, ghost = true, label = "Elle the elephant, drawn in scanlines" } = props;
  const wrap = useRef<HTMLDivElement>(null);
  const cvs = useRef<HTMLCanvasElement>(null);
  const [flat, setFlat] = useState(false);

  useEffect(() => {
    const el = wrap.current!;
    const canvas = cvs.current!;
    const r = createElephant(canvas, { ghost });
    if (!r) { setFlat(true); return; }

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const alive = mode !== "still" && !reduced;
    const start = performance.now();
    let raf = 0, visible = true, cssW = 1, cssH = 1;
    const pose: Pose = { time: 0, intro: mode === "hero" && !reduced ? 0 : 99, headYaw: 0.12, headPitch: 0, blink: 1, ear: 0, breath: 1, camYaw: 0.5, beam: -2 };
    const aim = { yaw: 0.12, pitch: 0 };
    let nextBlink = 1.8, blinkAt = -9;
    let flickAt = -9, nextFlick = 3.2;

    const size = () => {
      const b = el.getBoundingClientRect();
      cssW = Math.max(1, b.width);
      cssH = Math.max(1, b.height);
      const pitchCss = pitch ?? Math.max(4, Math.round(Math.min(cssW, cssH) / 105));
      r.resize(cssW, cssH, Math.min(2, window.devicePixelRatio || 1), pitchCss);
    };

    const step = (now: number) => {
      const t = (now - start) / 1000;
      pose.time = t;
      if (pose.intro < 99) pose.intro = t;
      if (pose.intro > 3) pose.intro = 99;
      pose.breath = 1 + 0.02 * Math.sin(t * 1.7);
      if (t > nextBlink) { blinkAt = t; nextBlink = t + 2.6 + Math.random() * 3.4; }
      const bk = (t - blinkAt) / 0.16;
      pose.blink = bk >= 0 && bk < 2 ? Math.abs(1 - bk) : 1;
      if (t > nextFlick) { flickAt = t; nextFlick = t + 3 + Math.random() * 4; }
      const fk = t - flickAt;
      pose.ear = 0.06 * Math.sin(t * 1.6) + (fk < 0.9 ? 0.32 * Math.sin(fk * Math.PI * 3.3) * (1 - fk / 0.9) : 0);
      pose.headYaw += (aim.yaw - pose.headYaw) * 0.06;
      pose.headPitch += (aim.pitch - pose.headPitch) * 0.06;
      pose.camYaw = 0.5 + 0.04 * Math.sin(t * 0.35);
      if (mode === "reading") {
        const { S, H } = r.size();
        pose.beam = ((t / 1.6) % 1.25) * S - S * 0.1 + (H - S);
      }
    };

    const loop = (now: number) => {
      if (visible && !document.hidden) { step(now); r.draw(pose); }
      raf = requestAnimationFrame(loop);
    };

    size();
    if (alive) raf = requestAnimationFrame(loop);
    else { step(start + 4000); pose.blink = 1; pose.ear = 0; r.draw(pose); }

    const ro = new ResizeObserver(() => { size(); if (!alive) r.draw(pose); });
    ro.observe(el);
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; });
    io.observe(el);

    const onMove = (ev: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      const dx = Math.max(-1, Math.min(1, (ev.clientX - (b.left + b.width * 0.4)) / (window.innerWidth * 0.5)));
      const dy = Math.max(-1, Math.min(1, (ev.clientY - (b.top + b.height * 0.45)) / (window.innerHeight * 0.5)));
      aim.yaw = 0.12 + dx * 0.42;
      aim.pitch = dy * 0.22;
    };
    const onLeave = () => { aim.yaw = 0.12; aim.pitch = 0; };
    if (mode === "hero" && alive) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerleave", onLeave);
    }
    const onLost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); setFlat(true); };
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("webglcontextlost", onLost);
      r.destroy();
    };
  }, [mode, pitch, ghost]);

  if (flat) return <FlatElephant {...props} />;
  return (
    <div ref={wrap} className={className} role="img" aria-label={label}>
      <canvas ref={cvs} style={{ width: "100%", height: "100%" }} />
    </div>
  );
}
