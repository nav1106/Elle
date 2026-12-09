"use client";

import { useEffect, useRef, useState, type HTMLAttributes } from "react";

/** Adds data-in="true" once the element scrolls into view. Content is visible without JS. */
export default function Reveal({ children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "armed" | "in">("idle");
  useEffect(() => {
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.85) { setState("in"); return; }
    setState("armed");
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setState("in"); io.disconnect(); }
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} data-reveal={state} {...rest}>{children}</div>;
}
