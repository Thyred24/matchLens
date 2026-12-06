"use client";

import { useEffect } from "react";

// Cursor-proximity border light. Every `.card` / `.spot` near the pointer receives --mx/--my (pointer
// position relative to the element) and --spot-o (0–1, stronger the closer the pointer is to its edge),
// which globals.css turns into a gradient border and a soft inner glow. Disabled for touch and reduced motion.
const RANGE = 160;

export function SpotlightProvider() {
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduce) return undefined;
    let raf = 0, x = -1e4, y = -1e4;
    let lit = new Set();
    const paint = () => {
      raf = 0;
      const next = new Set();
      const nodes = document.querySelectorAll(".card, .spot");
      for (const node of nodes) {
        const r = node.getBoundingClientRect();
        if (r.bottom < -RANGE || r.top > window.innerHeight + RANGE) continue;
        const dx = Math.max(r.left - x, 0, x - r.right);
        const dy = Math.max(r.top - y, 0, y - r.bottom);
        const dist = Math.hypot(dx, dy);
        if (dist > RANGE) continue;
        const o = 1 - dist / RANGE;
        node.style.setProperty("--mx", `${x - r.left}px`);
        node.style.setProperty("--my", `${y - r.top}px`);
        node.style.setProperty("--spot-o", o.toFixed(3));
        next.add(node);
      }
      for (const node of lit) if (!next.has(node)) node.style.setProperty("--spot-o", "0");
      lit = next;
    };
    const onMove = (event) => { x = event.clientX; y = event.clientY; if (!raf) raf = requestAnimationFrame(paint); };
    const onLeave = () => { x = -1e4; y = -1e4; if (!raf) raf = requestAnimationFrame(paint); };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(paint); }, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", onMove); document.documentElement.removeEventListener("pointerleave", onLeave); };
  }, []);
  return null;
}
