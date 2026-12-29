"use client";

import { motion, useReducedMotion } from "motion/react";
import type { InviteDesign } from "@/lib/domain/invite-studio";
import { mix } from "@/lib/theme-colors";

const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 91.7 + k * 47.3) * 24634.6345;
  return x - Math.floor(x);
};

/** Flight paths out of the envelope: up and away to both sides. */
const FLIGHTS = Array.from({ length: 16 }, (_, i) => {
  const side = i % 2 ? 1 : -1;
  const reach = 70 + rnd(i, 1) * 170;
  const rise = 170 + rnd(i, 2) * 260;
  return {
    x: [0, side * reach * 0.25, side * reach * 0.8, side * reach * 0.6, side * reach * 1.25],
    y: [30, -rise * 0.25, -rise * 0.5, -rise * 0.78, -rise],
    rotate: [0, side * 18, side * 34, side * -8, side * 26],
    size: 24 + rnd(i, 3) * 20,
    delay: 0.5 + i * 0.13,
    duration: 4.2 + rnd(i, 4) * 2.2,
  };
});

/** Butterflies in the wedding colours that fly out as the envelope opens. */
export function Butterflies({ design }: { design: InviteDesign }) {
  const reduce = useReducedMotion();
  if (reduce) return null;
  const c = design.colors;
  const wings = [c.floralA, mix(c.floralA, c.seal, 0.45), c.liner, mix(c.card, c.accent, 0.3)];
  return (
    <span className="mx-butterflies" aria-hidden="true">
      {FLIGHTS.map((f, i) => {
        const wing = wings[i % wings.length];
        return (
          <motion.span key={i} className="mx-butterfly" style={{ width: f.size, height: f.size, marginLeft: -f.size / 2, marginTop: -f.size / 2 }}
            initial={{ opacity: 0, scale: 0.2, x: 0, y: 30 }} animate={{ opacity: [0, 1, 1, 1, 0], scale: [0.2, 0.8, 1, 1, 0.9], x: f.x, y: f.y, rotate: f.rotate }}
            transition={{ duration: f.duration, delay: f.delay, ease: "easeInOut" }}>
            <svg viewBox="0 0 40 40">
              {[1, -1].map((s) => (
                <g key={s} transform={s < 0 ? "translate(40 0) scale(-1 1)" : undefined}>
                  <g className="mx-wing" style={{ animationDelay: `${-(i * 0.07).toFixed(2)}s` }}>
                    <path d="M20 19C22 9 31 3 37 6C41 10 36 20 20 21Z" fill={wing} stroke={c.accent} strokeWidth="0.8" />
                    <path d="M20 21C30 20 35 25 32 31C28 36 21 30 20 22Z" fill={mix(wing, "#ffffff", 0.3)} stroke={c.accent} strokeWidth="0.8" />
                    <path d="M21 19C26 14 31 10 35 9M21 22C25 24 28 27 29 30" fill="none" stroke={c.accent} strokeWidth="0.5" opacity="0.7" />
                    <circle cx="34" cy="10" r="1.3" fill={c.card} />
                  </g>
                </g>
              ))}
              <path d="M20 14V29" stroke={c.ink} strokeWidth="1.8" strokeLinecap="round" />
              <path d="M20 14C19 10 17 8 15 7M20 14C21 10 23 8 25 7" stroke={c.ink} strokeWidth="0.7" fill="none" strokeLinecap="round" />
            </svg>
          </motion.span>
        );
      })}
    </span>
  );
}
