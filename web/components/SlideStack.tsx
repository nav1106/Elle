"use client";

import { useEffect, useRef } from "react";
import Lenis from "lenis";

/**
 * Pinned slides: each child marked data-slide sticks once its bottom reaches the
 * bottom of the screen, and the next one slides up over it. While it is being
 * covered a slide gets --cover (0..1), which the CSS turns into a slight sink
 * and dim. Scrolling is smoothed with Lenis unless reduced motion is on.
 */
export default function SlideStack({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current!;
    const slides = Array.from(root.querySelectorAll<HTMLElement>(":scope > [data-slide]"));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let vh = window.innerHeight;
    let heights: number[] = [];

    const measure = () => {
      vh = window.innerHeight;
      heights = slides.map((s) => s.offsetHeight);
      slides.forEach((s, i) => {
        const stick = Math.min(0, vh - heights[i]);
        s.style.setProperty("--stick", `${stick}px`);
        s.style.setProperty("--origin", `${-stick + vh / 2}px`);
      });
      update();
    };

    const update = () => {
      for (let i = 0; i < slides.length - 1; i++) {
        const top = slides[i + 1].getBoundingClientRect().top;
        const p = Math.min(1, Math.max(0, 1 - top / vh));
        slides[i].style.setProperty("--cover", p.toFixed(4));
      }
    };

    const lenis = reduced ? null : new Lenis({ autoRaf: true, anchors: true, lerp: 0.09 });
    lenis?.on("scroll", update);
    window.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(measure);
    slides.forEach((s) => ro.observe(s));
    window.addEventListener("resize", measure);
    measure();

    return () => {
      lenis?.destroy();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", measure);
      ro.disconnect();
    };
  }, []);

  return <main ref={ref} className={className}>{children}</main>;
}
