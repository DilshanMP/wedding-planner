"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ChevronDown, FastForward, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { ADDRESS_TEXT, FONTS, musicOf, readableOn, type GuestLanguage } from "@/lib/domain/invite-studio";
import { clock, coupleNames, localise, shortDate, words } from "@/lib/domain/invite-i18n";
import { SI_DISPLAY, SI_TEXT } from "@/lib/domain/sinhala-text";
import { InviteSound } from "@/lib/invite-sound";
import { mix } from "@/lib/theme-colors";
import { CrystalBackdrop, GateDefs, RibbonBand, RibbonBow, Sparkle, gateTints, useGateIds } from "./gate-art";
import { GatePage } from "./gate-page";
import { LangToggle } from "./lang-toggle";
import type { ExperienceProps } from "./invitation-experience";

/**
 * "Garden gate" opening, on photographic sculpted-plaster art. A tap unties
 * the silk ribbon (petals burst upward), the carved doors swing open onto a
 * floral arch, the camera moves in on the card, then two gold rings rise in
 * a beam of golden light. Below it the invitation continues.
 *
 * Art (public/everafter/gate) was generated for this app and is tinted with
 * the design colours on top.
 */

type Phase = 0 | 1 | 2 | 3 | 4 | 5;
// 0 tied · 1 ribbon + petals · 2 doors open · 3 card (camera in) · 4 rings rise · 5 open (scroll)

const ART = "/everafter/gate";
// The stage art is 768 × 1376; the blank panel sits at x 256–512, y 530–925.
const W = 768;
const H = 1376;
const CX = 384;
const RINGS_Y = 418;

const PRESET_PACE = { gentle: 1.2, cinematic: 1.08, swift: 0.72, royal: 1.02 } as const;
const EASE = [0.22, 1, 0.36, 1] as const;
const EASE_DOOR = [0.6, 0, 0.25, 1] as const;

const rnd = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const PETALS = Array.from({ length: 44 }, (_, i) => ({
  dx: (rnd(i, 1) - 0.5) * 130,
  rise: 50 + rnd(i, 2) * 50,
  rot: (rnd(i, 3) - 0.5) * 540,
  size: 18 + rnd(i, 4) * 18,
  delay: rnd(i, 5) * 0.9,
  dur: 3.4 + rnd(i, 6) * 2,
  hue: rnd(i, 7),
}));
const DRIFT = Array.from({ length: 12 }, (_, i) => ({ left: rnd(i, 8) * 100, size: 16 + rnd(i, 9) * 14, delay: rnd(i, 10) * 9, dur: 9 + rnd(i, 11) * 7 }));
const TWINKLES = Array.from({ length: 16 }, (_, i) => ({ left: (i * 61) % 100, top: (i * 37 + 11) % 100, d: (i * 0.53) % 4, s: 6 + (i % 4) * 3 }));
const GLINTS = Array.from({ length: 9 }, (_, i) => ({ left: 12 + ((i * 47) % 76), top: 8 + ((i * 29) % 70), d: (i * 0.7) % 4, s: 8 + (i % 3) * 4 }));

function Petal({ color, edge }: { color: string; edge: string }) {
  return (
    <svg viewBox="0 0 20 24" aria-hidden="true">
      <path d="M10 1C15 5 19 11 17 17C15 22 5 22 3 17C1 11 5 5 10 1Z" fill={color} />
      <path d="M10 1C15 5 19 11 17 17C16 19.5 13 21 10 21C12 15 12.5 8 10 1Z" fill="#000" opacity="0.1" />
      <path d="M8.5 4C6 8 5 12 6 16" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity="0.45" />
      <path d="M10 3C11 9 10.5 15 9 21" stroke={edge} strokeWidth="0.6" fill="none" opacity="0.6" />
    </svg>
  );
}

/** Pixels per second when the page glides down by itself, and how long it rests on the envelope. */
const GLIDE = 62;
const ENVELOPE_REST = 3200;
/** How long the closed doors are shown before they open by themselves (`autoOpen`). */
const AUTO_OPEN = 2600;

export function GateExperience(given: ExperienceProps) {
  // Links published before the option existed also show one time only.
  const props = given.content.onwards === undefined ? { ...given, content: { ...given.content, onwards: true } } : given;
  const { design, guestName, addressee, framed, startOpen, silent, onOpen, autoOpen } = props;
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<Phase>(startOpen ? 5 : 0);
  const [muted, setMuted] = useState(Boolean(silent));
  // The doors opened by themselves: browsers allow music only after a touch, so it waits for one.
  const [waiting, setWaiting] = useState(false);
  const [lang, setLang] = useState<GuestLanguage>(design.language ?? "en");
  const w = words(lang);
  const si = lang === "si";
  const music = musicOf(design);
  const content = localise(props.content, design.closingMessage, lang).content;
  // Scrolling down the page hides the corner buttons so they never cover the text; scrolling up brings them back.
  const [tucked, setTucked] = useState(false);
  const lastTop = useRef(0);
  const onScroll = () => {
    const top = scroller.current?.scrollTop ?? 0;
    if (Math.abs(top - lastTop.current) < 8) return;
    setTucked(top > lastTop.current && top > 120);
    lastTop.current = top;
  };
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const sound = useRef<InviteSound | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const ids = useGateIds();
  const c = design.colors;
  const t = useMemo(() => gateTints(c), [c]);
  const pace = PRESET_PACE[design.animation.preset] / Math.min(2, Math.max(0.5, design.animation.speed || 1));
  const T = { ribbon: 1.1 * pace, doors: 2.8 * pace, card: 3.4 * pace, rings: 2.6 * pace };

  const modern = design.addressing !== "name" || !guestName;
  const kind = addressee ?? (guestName ? "you" : design.publicAddress !== "none" ? design.publicAddress : null);
  const to = modern ? (kind ? ADDRESS_TEXT[kind][lang] : null) : guestName ?? null;
  const [first, second] = coupleNames(content, lang);
  const latinScript = FONTS[design.fonts.names].family;
  const script = si ? SI_DISPLAY : latinScript;
  const head = si ? SI_TEXT : FONTS[design.fonts.headings].family;
  const body = si ? SI_TEXT : FONTS[design.fonts.body].family;
  const nameSize = (n: string) => Math.max(34, Math.min(64, 540 / Math.max(6, n.length * 0.55)));
  const tint = mix(c.floralA, "#ffffff", 0.15);
  const petal = [mix(c.floralA, "#f0c4b4", 0.35), mix(c.floralA, c.seal, 0.35), mix(c.floralA, "#fff4ea", 0.45), mix(c.floralB, "#fff4ea", 0.3)];

  /**
   * After the rings appear the page glides down on its own as far as the reply
   * form, resting on the envelope. Any touch, wheel, key or other scroll stops it.
   */
  const glide = useRef(0);
  const stopGlide = useCallback(() => {
    cancelAnimationFrame(glide.current);
    glide.current = 0;
  }, []);
  const startGlide = () => {
    const box = scroller.current;
    if (!box) return;
    const mid = (sel: string) => {
      const el = box.querySelector(sel);
      return el ? el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop : null;
    };
    let pos = box.scrollTop;
    let last = 0;
    let began = 0;
    let rest = 0;
    let rested = false;
    const step = (now: number) => {
      if (Math.abs(box.scrollTop - pos) > 4) return stopGlide(); // the guest took over
      const dt = last ? Math.min(50, now - last) : 0;
      last = now;
      began ||= now;
      const envelope = mid(".mx-env");
      const end = mid("#rsvp");
      if (!rested && envelope !== null && pos >= envelope - box.clientHeight * 0.4) {
        rested = true;
        rest = now + ENVELOPE_REST;
      }
      if (now >= rest) pos += (GLIDE * Math.min(1, (now - began) / 1600) * dt) / 1000;
      const stop = Math.min(box.scrollHeight - box.clientHeight, (end ?? Infinity) - 24);
      if (pos >= stop) return stopGlide();
      box.scrollTop = pos;
      glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  };

  const clear = useCallback(() => {
    stopGlide();
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, [stopGlide]);
  useEffect(() => () => {
    clear();
    sound.current?.dispose();
  }, [clear]);
  useEffect(() => {
    const onVis = () => sound.current?.setHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const at = (s: number, fn: () => void) => timers.current.push(setTimeout(fn, s * 1000));

  const open = (byItself = false) => {
    if (phase !== 0) return;
    onOpen?.();
    if (byItself) setWaiting(!silent && music !== "none");
    else if (!silent) {
      sound.current ??= new InviteSound();
      sound.current.setMuted(muted);
      sound.current.start(music);
      sound.current.chime();
    }
    if (reduce) {
      setPhase(5);
      return;
    }
    setPhase(1);
    const doors = T.ribbon * 0.9;
    const card = doors + T.doors * 0.8;
    const rings = card + T.card;
    at(doors, () => {
      setPhase(2);
      if (!silent) sound.current?.whoosh();
    });
    at(card, () => setPhase(3));
    at(rings, () => {
      setPhase(4);
      if (!silent) sound.current?.sparkle();
    });
    at(rings + T.rings, () => setPhase(5));
    at(rings + T.rings + 1.4, startGlide);
  };

  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  });
  useEffect(() => {
    if (!autoOpen || startOpen) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      live = false;
      clearTimeout(timer);
      window.removeEventListener("pointerdown", stop, true);
      window.removeEventListener("keydown", stop, true);
      document.removeEventListener("visibilitychange", wait);
    };
    const wait = () => {
      clearTimeout(timer);
      if (!live || document.hidden) return;
      timer = setTimeout(() => {
        stop();
        openRef.current(true);
      }, AUTO_OPEN);
    };
    // Any touch hands the doors to the guest (they may be choosing a language).
    window.addEventListener("pointerdown", stop, true);
    window.addEventListener("keydown", stop, true);
    document.addEventListener("visibilitychange", wait);
    // Count from when the doors can be seen, not from when they start loading.
    const doors = new Image();
    doors.src = `${ART}/doors.webp`;
    doors.decode().then(wait, wait);
    return stop;
  }, [autoOpen, startOpen]);

  const startMusic = useCallback(() => {
    setWaiting(false);
    sound.current ??= new InviteSound();
    sound.current.start(music);
  }, [music]);
  useEffect(() => {
    if (!waiting) return;
    const onTouch = (e: Event) => {
      if (e.target instanceof Element && e.target.closest(".mx-sound")) return; // the button does it itself
      // Swiping doesn't count as a touch that allows sound.
      if (navigator.userActivation && !navigator.userActivation.isActive) return;
      startMusic();
    };
    const events = ["click", "touchend", "keydown"] as const;
    events.forEach((n) => window.addEventListener(n, onTouch, true));
    return () => events.forEach((n) => window.removeEventListener(n, onTouch, true));
  }, [waiting, startMusic]);

  const skip = () => {
    clear();
    if (phase === 0) onOpen?.();
    setPhase(5);
  };

  const reset = useCallback(() => {
    clear();
    setPhase(startOpen ? 5 : 0);
    scroller.current?.scrollTo({ top: 0 });
  }, [startOpen, clear]);

  const toggleMute = () => {
    if (waiting) return startMusic();
    const next = !muted;
    setMuted(next);
    if (!sound.current && !next && !silent) {
      sound.current = new InviteSound();
      sound.current.start(music);
    }
    sound.current?.setMuted(next);
  };

  const vars = useMemo(() => ({
    "--mx-bg": c.background,
    "--mx-ink": mix(c.ink, "#000000", 0.25),
    "--mx-accent": c.accent,
    "--mx-card": c.card,
    "--mx-soft": mix(c.ink, c.card, 0.22),
    "--mx-line": mix(c.accent, c.card, 0.45),
    "--mx-glow": mix(c.accent, "#fff3d6", 0.55),
    "--mx-tint-color": tint,
    "--mx-script": script,
    "--mx-amp": latinScript,
    "--mx-head": head,
    "--mx-body": body,
    "--ea-bg": c.background,
    "--ea-on-bg": readableOn(c.background),
    "--ea-card": c.card,
    "--ea-ink": mix(c.ink, "#000000", 0.25),
    "--ea-accent": c.accent,
    "--ea-soft": mix(c.floralA, c.card, 0.6),
    "--ea-names": script,
    "--ea-head": head,
    "--ea-body": body,
  }) as CSSProperties, [c, tint, script, latinScript, head, body]);

  const opened = phase === 5;
  const show = (p: Phase) => phase >= p;
  const instant = reduce || startOpen;
  const ink = mix(c.ink, "#000000", 0.3);
  // Camera: move in on the card while it is read, ease back for the rings.
  const when = content.onwards && content.ceremonyTime ? { title: content.ceremonyTitle, time: w.onwards(clock(content.ceremonyTime, lang)) } : null;
  const up = when ? 16 : 0; // make room for the time line
  const camera = phase === 3 ? { scale: 1.2, y: "-3%" } : phase === 4 ? { scale: 1.06, y: "0%" } : { scale: 1, y: "0%" };

  return (
    <div className={`mx-root${framed ? " mx-root--framed" : ""}${si ? " is-si" : ""}`} style={vars} data-phase={phase} lang={lang}>
      <div className="mx-crystal" aria-hidden="true">
        <CrystalBackdrop c={c} />
        <div className="mx-prism" />
        {TWINKLES.map((s, i) => (
          <svg key={i} className="mx-twinkle" viewBox="-10 -10 20 20" style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.s, height: s.s, animationDelay: `${s.d}s` }}><Sparkle x={0} y={0} s={9} /></svg>
        ))}
      </div>
      <svg width="0" height="0" className="mx-defs" aria-hidden="true"><GateDefs ids={ids} t={t} /></svg>

      <div ref={scroller} className="mx-scroll" onScroll={onScroll} onPointerDown={stopGlide} onTouchStart={stopGlide} onWheel={stopGlide} onKeyDown={stopGlide} style={{ overflowY: opened ? "auto" : "hidden" }}>
        <section className="mx-hero" aria-label={`${content.brideName} & ${content.groomName}`}>
          <motion.div className="mx-camera" initial={false} animate={camera} transition={{ duration: instant ? 0 : phase === 3 ? T.card * 0.6 : 1.4, ease: EASE }}>
            <div className="mx-stage">
              {/* eslint-disable-next-line @next/next/no-img-element -- static art, sized by CSS */}
              <img src={`${ART}/stage.webp`} alt="" className="mx-fill" draggable={false} />
              <div className="mx-tint" aria-hidden="true" />
              <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="mx-overlay" aria-hidden="true">
                {/* Golden light rising behind the card */}
                <motion.g initial={false} animate={show(4) ? { opacity: phase === 4 ? 1 : 0.6, scaleY: 1 } : { opacity: 0, scaleY: 0 }}
                  transition={{ duration: instant ? 0 : T.rings * 0.5, ease: EASE }} style={{ transformBox: "view-box", transformOrigin: `${CX}px ${H}px`, mixBlendMode: "screen" }}>
                  <rect x={CX - 150} y="200" width="300" height={H - 200} fill={`url(#${ids.beam})`} filter={`url(#${ids.blurWide})`} />
                  <rect x={CX - 40} y="220" width="80" height={H - 220} fill={`url(#${ids.beam})`} filter={`url(#${ids.blur})`} />
                  <rect x={CX - 10} y="240" width="20" height={H - 240} fill={`url(#${ids.beam})`} opacity="0.9" />
                </motion.g>

                {/* Card text on the blank panel */}
                {[
                  <text key="k" x={CX} y={588 - up / 2} textAnchor="middle" fontFamily={head} fontSize={si ? 18 : 13} fontWeight="700" letterSpacing={si ? 0 : 2.2} fill={ink}>{si ? w.gettingMarried : w.gettingMarried.toUpperCase()}</text>,
                  <text key="b" x={CX} y={672 - up} textAnchor="middle" fontFamily={script} fontWeight={si ? 700 : 400} fontSize={nameSize(first)} fill={ink}>{first}</text>,
                  <text key="a" x={CX} y={716 - up * 1.2} textAnchor="middle" fontFamily={latinScript} fontSize="34" fill={c.accent}>&amp;</text>,
                  <text key="g" x={CX} y={772 - up * 1.6} textAnchor="middle" fontFamily={script} fontWeight={si ? 700 : 400} fontSize={nameSize(second)} fill={ink}>{second}</text>,
                  <g key="d" transform={`translate(0 ${-up * 1.9})`}><path d={`M${CX - 70} 812H${CX - 12}M${CX + 12} 812H${CX + 70}`} stroke={c.accent} strokeWidth="1.6" /><path d={`M${CX} 805L${CX + 7} 812L${CX} 819L${CX - 7} 812Z`} fill={c.accent} /></g>,
                  <text key="t" x={CX} y={856 - up * 2.1} textAnchor="middle" fontFamily={head} fontSize={si ? 20 : 18} fontWeight="700" letterSpacing={si ? 0 : 3.6} fill={ink}>{shortDate(content.date, lang)}</text>,
                  when && (
                    <g key="w">
                      <text x={CX} y="845" textAnchor="middle" fontFamily={head} fontSize={si ? 16.5 : 12} fontWeight="700" letterSpacing={si ? 0 : 2} fill={ink}>{si ? when.title : when.title.toUpperCase()}</text>
                      <text x={CX} y="867" textAnchor="middle" fontFamily={head} fontSize={si ? 17 : 18} fontWeight="600" fill={ink}>{when.time}</text>
                    </g>
                  ),
                  <text key="v" x={CX} y={when ? 899 : 892} textAnchor="middle" fontFamily={head} fontSize={Math.max(12, Math.min(23, 440 / Math.max(1, content.venueName.length)))} fontWeight="700" fill={ink}>{content.venueName}</text>,
                ].map((el, i) => (
                  <motion.g key={i} initial={false} animate={show(3) ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
                    transition={{ duration: instant ? 0 : 0.9, delay: instant ? 0 : 0.35 + i * 0.2 * pace, ease: EASE }}>
                    {el}
                  </motion.g>
                ))}

                {/* Halo and the rings */}
                <motion.circle cx={CX} cy={RINGS_Y} r="190" fill={`url(#${ids.halo})`} initial={false}
                  animate={show(4) ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.4 }} transition={{ duration: instant ? 0 : T.rings * 0.7, delay: instant ? 0 : T.rings * 0.3 }}
                  style={{ transformBox: "fill-box", transformOrigin: "center", mixBlendMode: "screen" }} />
                <g transform={`translate(${CX} ${RINGS_Y})`}>
                  <motion.g initial={false} animate={show(4) ? { y: 0, opacity: 1, rotate: 0, scale: 1 } : { y: 900, opacity: 0, rotate: -18, scale: 0.6 }}
                    transition={{ duration: instant ? 0 : T.rings, ease: EASE }} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
                    <g className={opened ? "mx-ring-float" : undefined}>
                      <g className={show(4) && !instant ? "mx-ring-spin" : undefined}>
                        <image href={`${ART}/rings.webp`} x="-74" y="-87" width="148" height="174" />
                      </g>
                    </g>
                  </motion.g>
                  {show(4) && [[-92, -60, 12, 0], [96, -72, 10, 0.6], [-70, 70, 9, 1.1], [80, 62, 11, 0.3], [0, -118, 14, 0.9], [120, 6, 8, 1.4], [-124, 4, 8, 1.8]].map(([x, y, s, d], i) => (
                    <Sparkle key={i} x={x} y={y} s={s} className="mx-spark" style={{ animationDelay: `${d + (instant ? 0 : T.rings * 0.6)}s` }} />
                  ))}
                </g>
              </svg>
            </div>
          </motion.div>

          {/* Crystal glints over the scene */}
          <div className="mx-glints" aria-hidden="true">
            {GLINTS.map((s, i) => (
              <svg key={i} className="mx-twinkle" viewBox="-10 -10 20 20" style={{ left: `${s.left}%`, top: `${s.top}%`, width: s.s, height: s.s, animationDelay: `${s.d}s` }}><Sparkle x={0} y={0} s={9} /></svg>
            ))}
          </div>

          {/* Doors: the generated art split down the middle */}
          <div className="mx-doors" aria-hidden={phase >= 3}>
            {(["l", "r"] as const).map((side) => (
              <motion.div key={side} className={`mx-door mx-door--${side}`} initial={false}
                animate={show(2) ? { rotateY: side === "l" ? -82 : 82, opacity: phase >= 3 ? 0 : 1 } : { rotateY: 0, opacity: 1 }}
                transition={{ rotateY: { duration: instant ? 0 : T.doors, ease: EASE_DOOR }, opacity: { duration: instant ? 0 : 0.9, delay: instant ? 0 : 0.2 } }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- static art, sized by CSS */}
                <img src={`${ART}/doors.webp`} alt="" className={`mx-door-img mx-door-img--${side}`} draggable={false} />
                <div className="mx-tint" />
                <div className={`mx-door-shade mx-door-shade--${side}`} />
              </motion.div>
            ))}
          </div>

          {/* Ribbon */}
          {phase < 3 && (
            <div className="mx-ribbon" aria-hidden="true">
              <motion.div className="mx-band mx-band--l" initial={false} animate={show(1) ? { x: "-75%", y: 160, rotate: -16, opacity: 0 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
                transition={{ duration: instant ? 0 : T.ribbon * 1.3, ease: [0.5, 0, 0.75, 0.4] }}>
                <RibbonBand t={t} half="left" />
              </motion.div>
              <motion.div className="mx-band mx-band--r" initial={false} animate={show(1) ? { x: "75%", y: 180, rotate: 14, opacity: 0 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
                transition={{ duration: instant ? 0 : T.ribbon * 1.3, ease: [0.5, 0, 0.75, 0.4] }}>
                <RibbonBand t={t} half="right" />
              </motion.div>
              <motion.div className="mx-bow" initial={false} animate={show(1) ? { scale: 0.3, y: -40, rotate: 20, opacity: 0 } : { scale: 1, y: 0, rotate: 0, opacity: 1 }}
                transition={{ duration: instant ? 0 : T.ribbon, ease: [0.45, 0, 0.7, 0.5] }}>
                <RibbonBow t={t} />
              </motion.div>
            </div>
          )}

          {/* Petals burst upward as the ribbon unties, then drift down softly */}
          {show(1) && !instant && phase < 5 && (
            <div className="mx-petals" aria-hidden="true">
              {PETALS.map((p, i) => (
                <span key={i} className="mx-petal" style={{ "--dx": `${p.dx}vw`, "--rise": `${p.rise}dvh`, "--rot": `${p.rot}deg`, width: p.size, height: p.size * 1.2, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` } as CSSProperties}>
                  <Petal color={petal[Math.floor(p.hue * petal.length)]} edge={c.ink} />
                </span>
              ))}
            </div>
          )}
          {show(2) && (
            <div className="mx-drift" aria-hidden="true">
              {DRIFT.map((p, i) => (
                <span key={i} className="mx-drift-petal" style={{ left: `${p.left}%`, width: p.size, height: p.size * 1.2, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s` }}>
                  <Petal color={petal[i % petal.length]} edge={c.ink} />
                </span>
              ))}
            </div>
          )}

          {phase === 0 && (
            <>
              {to && (
                <p className={`mx-to${modern ? " mx-to--modern" : ""}`}>
                  {modern ? <>{w.invitationFor}<b>{to}</b></> : <>{w.dear} <b>{to}</b></>}
                </p>
              )}
              <button type="button" className="mx-tap" onClick={() => open()} aria-label={`${lang === "si" ? w.tapToOpen : design.openingText} — ${content.brideName} & ${content.groomName}`} />
              <div className="mx-hint-wrap">
                <button type="button" className="mx-hint" onClick={() => open()} tabIndex={-1}><span aria-hidden="true" className="mx-hint-dot" />{lang === "si" ? w.tapToOpen : design.openingText}</button>
                <LangToggle lang={lang} onChange={setLang} />
              </div>
            </>
          )}

          {opened && (
            <motion.button type="button" className="mx-scroll-cue" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}
              onClick={() => scroller.current?.scrollBy({ top: (scroller.current?.clientHeight ?? 600) * 0.85, behavior: "smooth" })}>
              {w.scroll}<ChevronDown aria-hidden="true" />
            </motion.button>
          )}
        </section>

        {opened && <GatePage content={props.content} design={design} ids={ids} t={t} lang={lang} rsvp={props.rsvp} shareUrl={props.shareUrl} onReplay={reset} startOpen={startOpen} />}
      </div>

      <div className={`ea-controls mx-controls${tucked && opened ? " is-tucked" : ""}`}>
        {opened && <LangToggle lang={lang} onChange={setLang} className="inv-lang--sm" />}
        {phase > 0 && phase < 5 && <button type="button" className="ea-ctl" onClick={skip}><FastForward aria-hidden="true" />{w.skipShort}</button>}
        {phase === 0 && <button type="button" className="ea-ctl" onClick={skip}>{w.skip}</button>}
        {opened && !startOpen && <button type="button" className="ea-ctl ea-ctl--icon" onClick={reset} aria-label={w.replay} title={w.replay}><RotateCcw aria-hidden="true" /></button>}
        {!silent && music !== "none" && (
          <button type="button" className={`ea-ctl mx-sound${waiting ? "" : " ea-ctl--icon"}`} onClick={toggleMute} aria-pressed={!muted && !waiting} aria-label={muted || waiting ? w.musicOn : w.musicOff}>
            {waiting ? <><Volume2 aria-hidden="true" />{w.musicShort}</> : muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
          </button>
        )}
      </div>
    </div>
  );
}
