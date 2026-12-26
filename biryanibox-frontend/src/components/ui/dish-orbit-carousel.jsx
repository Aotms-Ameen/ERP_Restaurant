"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/*
 * Dish Orbit Carousel (adapted from 21st.dev/@kedhareswer/components/dish-orbit-carousel)
 * Plated dish swings over the top on a wide orbit arc while the next swings in.
 * Two-weight title wipes out & back in, chef/rating card cross-fades, and a
 * morphing pastel arc glides behind the scene. Driven by page scroll, arrows,
 * thumbnails, side dot pager, arrow keys, and touch swipes.
 */

// #region carousel helpers
export function wrapIndex(i, n) {
  if (n <= 0) return 0;
  return ((Math.round(i) % n) + n) % n;
}

/** Which way to swing when jumping from one dish to another: the shorter way round. */
export function stepDirection(from, to, n) {
  if (n <= 0) return 1;
  const fwd = (((to - from) % n) + n) % n;
  return fwd <= n - fwd ? 1 : -1;
}

/** Scroll stretches in the section: one per dish change, plus one back round to the first when looping. */
export function scrollSteps(n, loop) {
  return Math.max(0, loop ? n : n - 1);
}

/** The scroll stretch for dish `i` nearest the current one (when looping, dish 0 is also the last stretch). */
export function segmentFor(i, current, n, loop) {
  return loop && i === 0 && current > n / 2 ? n : i;
}

/** First thumbnail shown in the strip window, keeping the current one in view. */
export function stripStart(index, n, visible) {
  if (n <= visible) return 0;
  return Math.max(0, Math.min(index - 1, n - visible));
}

/** Title font size so a line of `chars` characters fits `width` px at `em` average glyph width. */
export function fitSize(chars, max, width, em) {
  return Math.min(max, width / (Math.max(1, chars) * em));
}

/**
 * The pastel band: a thick stroke along the plates' orbit circle, tapering at
 * both ends. Angles in degrees, screen space (0 = right, 90 = straight down).
 */
export function arcPath(a0, a1, cx, cy, r, w, steps = 48) {
  const outer = [];
  const inner = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = ((a0 + (a1 - a0) * t) * Math.PI) / 180;
    const h = (w / 2) * Math.pow(Math.sin(Math.PI * t), 0.45);
    const c = Math.cos(a);
    const s = Math.sin(a);
    outer.push((cx + c * (r + h)).toFixed(1) + " " + (cy + s * (r + h)).toFixed(1));
    inner.push((cx + c * (r - h)).toFixed(1) + " " + (cy + s * (r - h)).toFixed(1));
  }
  return "M" + outer.join("L") + "L" + inner.reverse().join("L") + "Z";
}

/** Where the band rests for each dish, as [start, end] angles along the orbit. */
export const ARC_REST = [
  [50, 98],
  [46, 124],
  [60, 126],
  [40, 100],
];
export function arcRest(index) {
  return ARC_REST[((index % ARC_REST.length) + ARC_REST.length) % ARC_REST.length];
}

/** The band mid-swap: it stretches to trail between the outgoing and incoming plate. */
export const ARC_SWEEP = [38, 146];
// #endregion

// The plates' orbit: its pivot sits above the canvas (the .dsh-orbit transform-origin).
const ORBIT_X = 299;
const ORBIT_Y = -450;
const ORBIT_R = 650;
const SCROLL_PER_DISH = 0.65; // stage heights of scroll per dish
const SWING = 50; // degrees the plate travels round the orbit's pivot
const ITEM = 118; // thumbnail pitch in canvas px
const VISIBLE = 4;

const FONT = "dsh-face";

const CSS =
  ".dsh-trk{position:relative;width:100%;" +
  "--dsh-bg:var(--color-background,#4b0712);" +
  "--dsh-fg:var(--color-foreground,#fff7ec);" +
  "--dsh-muted:var(--color-muted-foreground,rgba(255,236,206,.78));" +
  "--dsh-primary:var(--color-primary,#f2c438);}" +
  ".dsh-root{position:sticky;top:0;overflow:hidden;width:100%;background:var(--dsh-bg);color:var(--dsh-fg);" +
  "font-family:'DM Sans',ui-sans-serif,system-ui,sans-serif;container-type:inline-size;-webkit-tap-highlight-color:transparent}" +
  ".dsh-root *{box-sizing:border-box}" +
  ".dsh-bd{position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:cover;pointer-events:none}" +
  ".dsh-wash{position:absolute;inset:0;background:color-mix(in oklab,var(--dsh-bg) 38%,transparent);pointer-events:none}" +
  ".dsh-dim{position:absolute;inset:0;background:var(--dsh-bg);mix-blend-mode:multiply;opacity:.72;pointer-events:none}" +
  ".dsh-root:focus-visible{outline:2px solid var(--dsh-primary);outline-offset:-4px}" +
  ".dsh-canvas{position:absolute;left:50%;top:calc(50% + var(--dsh-top-offset,0px) / 2);width:960px;height:520px;transform:translate(-50%,-50%) scale(var(--dsh-s,1));transform-origin:50% 50%}" +
  ".dsh-arc{position:absolute;left:0;top:0;width:960px;height:520px;overflow:visible;pointer-events:none}" +
  ".dsh-btn{appearance:none;border:0;background:none;color:inherit;font:inherit;padding:0;margin:0;cursor:pointer}" +
  ".dsh-btn:focus-visible{outline:2px solid var(--dsh-primary);outline-offset:3px;border-radius:10px}" +
  ".dsh-ico{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}" +
  ".dsh-top{position:absolute;left:800px;top:52px;display:flex;gap:14px}" +
  ".dsh-top .dsh-btn{width:36px;height:36px;display:grid;place-items:center;border-radius:10px}" +
  ".dsh-pager{position:absolute;left:76px;top:172px;display:flex;flex-direction:column;align-items:center;gap:7px}" +
  ".dsh-dot{width:14px;height:10px;display:grid;place-items:center}" +
  ".dsh-dot i{display:block;width:3px;height:3px;border-radius:3px;background:var(--dsh-fg);opacity:.45;transition:height .45s cubic-bezier(.3,.7,.2,1),opacity .3s}" +
  ".dsh-dot[aria-current] i{height:22px;opacity:.95;background:var(--dsh-primary)}" +
  ".dsh-dot[aria-current]{height:26px}" +
  ".dsh-dot{transition:height .45s cubic-bezier(.3,.7,.2,1)}" +
  ".dsh-plates{position:absolute;left:130px;top:82px;width:245px;height:245px;touch-action:pan-y}" +
  ".dsh-orbit{position:absolute;inset:0;transform-origin:69% -217%;visibility:hidden;will-change:transform}" +
  ".dsh-orbit>img{display:block;width:245px;height:245px;max-width:none;object-fit:cover;border-radius:50%;user-select:none;-webkit-user-drag:none;" +
  "border:5px solid #fff8eb;" +
  "filter:drop-shadow(0 20px 28px rgba(0,0,0,.38)) drop-shadow(0 4px 10px rgba(0,0,0,.22))}" +
  ".dsh-head{position:absolute;left:398px;top:96px;width:320px;height:156px}" +
  ".dsh-hd{position:absolute;inset:0;visibility:hidden}" +
  ".bb-app .dsh-root p.dsh-eye,.dsh-eye{font-size:11.5px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--dsh-primary);margin:0 0 6px 2px}" +
  ".bb-app .dsh-root h2.dsh-title-wrap,.dsh-title-wrap{margin:0;padding:0;font:inherit;color:var(--dsh-fg);line-height:1}" +
  ".dsh-t1,.dsh-t2{display:block;white-space:nowrap;line-height:.98;text-transform:uppercase;margin:0;font-family:'Barlow Condensed',sans-serif}" +
  ".bb-app .dsh-root .dsh-t1,.dsh-t1{font-weight:500;letter-spacing:.01em;margin-top:4px;color:var(--dsh-fg)}" +
  ".bb-app .dsh-root .dsh-t2,.dsh-t2{font-weight:800;letter-spacing:-.01em;margin-top:4px;color:var(--dsh-primary)}" +
  ".dsh-acts{position:absolute;left:400px;top:276px;display:flex;align-items:center;gap:18px;font-size:11.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}" +
  ".dsh-acts .dsh-btn{display:flex;align-items:center;gap:8px;padding:9px 16px;border-radius:999px;transition:transform .2s,background .2s}" +
  ".dsh-acts .dsh-btn:hover{transform:translateY(-1px)}" +
  ".dsh-acts .dsh-btn-play{border:1px solid rgba(255,247,236,.3);background:rgba(44,7,12,.45);color:var(--dsh-fg)}" +
  ".dsh-acts .dsh-btn-order{background:var(--dsh-primary);color:#2c070c;box-shadow:0 8px 20px rgba(242,196,56,.32)}" +
  ".dsh-acts .dsh-ico{width:13px;height:13px}" +
  ".dsh-acts .dsh-fill{fill:currentColor;stroke:none}" +
  ".dsh-card{position:absolute;left:724px;top:128px;width:228px;padding:18px 20px 20px;border-radius:20px;" +
  "background:rgba(40,6,11,.78);border:1px solid rgba(242,196,56,.22);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);" +
  "box-shadow:0 1px 0 rgba(255,247,236,.08) inset,0 22px 44px -20px rgba(0,0,0,.55)}" +
  ".dsh-tabs{display:flex;justify-content:space-between;padding:0 6px 0 4px;font-size:11.5px;margin-bottom:18px;letter-spacing:.06em;text-transform:uppercase}" +
  ".dsh-tab{color:var(--dsh-muted);font-weight:600;padding:3px 0;border-bottom:2px solid transparent}" +
  ".dsh-tab[aria-selected=true]{color:var(--dsh-primary);font-weight:700;border-bottom-color:var(--dsh-primary)}" +
  ".dsh-bodies{display:grid}" +
  ".dsh-body{grid-area:1/1;visibility:hidden}" +
  ".dsh-rate{position:relative;height:62px;margin:0 0 14px 2px}" +
  ".dsh-badge{position:absolute;left:0;top:0;width:54px;height:62px;border-radius:10px}" +
  ".dsh-badge svg{position:absolute;left:21px;bottom:9px;width:12px;height:12px;fill:#2c070c;opacity:.85}" +
  ".dsh-num{position:absolute;left:0;top:6px;width:54px;text-align:center;font-size:32px;font-weight:800;letter-spacing:-.02em;line-height:1;color:#2c070c;font-family:'Barlow Condensed',sans-serif}" +
  ".bb-app .dsh-root p.dsh-chef,.dsh-chef{font-size:18px;font-weight:700;letter-spacing:.01em;margin:0;color:var(--dsh-fg)}" +
  ".bb-app .dsh-root p.dsh-kit,.dsh-kit{font-size:10.5px;color:var(--dsh-muted);margin:3px 0 12px}" +
  ".bb-app .dsh-root p.dsh-desc,.dsh-desc{font-size:12px;line-height:1.42;margin:0;min-height:52px;color:rgba(255,244,230,.9)}" +
  ".dsh-ing{display:flex;flex-wrap:wrap;gap:5px;margin:0;padding:0;list-style:none;min-height:52px}" +
  ".dsh-ing li{font-size:10.5px;padding:4px 9px;border-radius:99px;background:rgba(242,196,56,.14);border:1px solid rgba(242,196,56,.26);color:#fff7ec}" +
  ".dsh-react{display:flex;gap:10px;margin-top:18px}" +
  ".dsh-like{display:flex;align-items:center;gap:8px;height:34px;padding:0 14px 0 10px;border-radius:99px;font-size:10.5px;font-weight:600;color:var(--dsh-fg);" +
  "background:rgba(255,247,236,.09);border:1px solid rgba(255,247,236,.12);transition:background .25s}" +
  ".dsh-meh{width:34px;height:34px;display:grid;place-items:center;border-radius:99px;color:var(--dsh-fg);background:rgba(255,247,236,.09);border:1px solid rgba(255,247,236,.12)}" +
  ".dsh-react .dsh-ico{width:15px;height:15px}" +
  ".dsh-react [aria-pressed=true]{background:rgba(242,196,56,.22);border-color:var(--dsh-primary);color:var(--dsh-primary)}" +
  ".dsh-react [aria-pressed=true] .dsh-ico{fill:currentColor}" +
  ".dsh-strip{position:absolute;left:130px;top:362px;width:550px;height:122px;display:flex;align-items:center}" +
  ".dsh-arrow{width:36px;height:36px;display:grid;place-items:center;flex:none;color:var(--dsh-primary)}" +
  ".dsh-arrow svg{width:12px;height:16px;fill:currentColor}" +
  ".dsh-win{position:relative;width:" + ITEM * VISIBLE + "px;height:122px;overflow:hidden;flex:none;margin:0 2px;" +
  "-webkit-mask-image:linear-gradient(90deg,#000 88%,transparent);mask-image:linear-gradient(90deg,#000 88%,transparent)}" +
  ".dsh-track{position:absolute;left:0;top:0;display:flex;transition:transform .6s cubic-bezier(.65,0,.35,1)}" +
  ".dsh-th{width:" + ITEM + "px;height:122px;display:flex;justify-content:center;padding-top:3px}" +
  ".dsh-th .dsh-btn{width:88px;height:116px;border-radius:14px;display:flex;flex-direction:column;align-items:center;gap:7px;padding:9px 4px 4px;transition:background .35s,border-color .35s;border:1px solid transparent}" +
  ".dsh-th .dsh-btn[aria-current]{background:rgba(255,247,236,.12);border-color:rgba(242,196,56,.45);box-shadow:0 10px 24px -16px rgba(0,0,0,.4)}" +
  ".dsh-th img{width:56px;height:56px;max-width:none;object-fit:cover;border-radius:50%;border:2px solid rgba(255,248,235,.85);filter:drop-shadow(0 4px 6px rgba(0,0,0,.28));transition:transform .45s}" +
  ".dsh-th .dsh-btn[aria-current] img{transform:scale(1.08);border-color:var(--dsh-primary)}" +
  ".dsh-th span{font-size:10px;line-height:1.2;text-align:center;font-weight:600;color:rgba(255,244,230,.82);max-width:82px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}" +
  ".dsh-th .dsh-btn[aria-current] span{color:var(--dsh-primary)}" +
  ".dsh-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}" +
  "@container (max-width:639px){" +
  ".dsh-canvas{position:relative;left:auto;top:auto;width:100%;height:auto;transform:none;display:flex;flex-direction:column;align-items:center;padding:calc(var(--dsh-top-offset,0px) + 12px) 16px 18px}" +
  ".dsh-arc{width:200%;height:auto;left:-60%;top:-30px}" +
  ".dsh-top{position:relative;left:auto;top:auto;align-self:flex-end}" +
  ".dsh-pager{left:14px;top:150px}" +
  ".dsh-plates{position:relative;left:auto;top:auto;width:min(54vw,30svh);height:min(54vw,30svh);margin-top:0}" +
  ".dsh-orbit>img{width:100%;height:100%}" +
  ".dsh-head{position:relative;left:auto;top:auto;width:100%;height:112px;margin-top:12px}" +
  ".dsh-hd{text-align:center;transform:scale(.82);transform-origin:50% 0}" +
  ".dsh-acts{position:relative;left:auto;top:auto;margin-top:4px;gap:12px}" +
  ".dsh-card{position:relative;left:auto;top:auto;width:100%;max-width:420px;margin-top:14px}" +
  ".dsh-strip{display:none}" +
  "}" +
  "@media (prefers-reduced-motion:reduce){.dsh-track,.dsh-dot,.dsh-dot i,.dsh-th .dsh-btn,.dsh-th img,.dsh-like{transition:none}}";

const HIDE_1 = "inset(0% 0% 0% 100%)"; // thin line: wipes in from the right
const HIDE_2 = "inset(0% 100% 0% 0%)"; // heavy line: wipes in from the left
const SHOW = "inset(0% 0% 0% 0%)";

const Icon = {
  search: (
    <svg className="dsh-ico" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </svg>
  ),
  menu: (
    <svg className="dsh-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 6.5h16M4 12h16M4 17.5h16" />
    </svg>
  ),
  play: (
    <svg className="dsh-ico dsh-fill" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 3.5v17l14-8.5z" />
    </svg>
  ),
  order: (
    <svg className="dsh-ico dsh-fill" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 5 3 15h18zM3 18h18v2.5H3z" />
    </svg>
  ),
  up: (
    <svg className="dsh-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 10v10H3.5V10zM7 10l4-7c1.6 0 2.6 1.2 2.2 2.8L12.6 9H19a2 2 0 0 1 2 2.3l-1.3 7A2 2 0 0 1 17.7 20H7" />
    </svg>
  ),
  down: (
    <svg className="dsh-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17 14V4h3.5v10zM17 14l-4 7c-1.6 0-2.6-1.2-2.2-2.8l.6-3.2H5a2 2 0 0 1-2-2.3l1.3-7A2 2 0 0 1 6.3 4H17" />
    </svg>
  ),
};

export function DishOrbitCarousel({
  dishes,
  height = "100svh",
  backdrop,
  loop = true,
  fontSrc = null,
  topOffset = 0,
  hideTopBar = false,
  playLabel = "Explore Menu",
  orderLabel = "Order food",
  onPlay,
  onOrder,
  onChange,
  className,
  id,
}) {
  const n = dishes.length;
  const [index, setIndex] = useState(0);
  const [tab, setTab] = useState("overview");
  const [liked, setLiked] = useState({});
  const [disliked, setDisliked] = useState({});

  const trackRef = useRef(null);
  const rootRef = useRef(null);
  const stRef = useRef(null);
  const segRef = useRef(0);
  const indexRef = useRef(0);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const orbits = useRef([]);
  const heads = useRef([]);
  const bodies = useRef([]);
  const arcRef = useRef(null);
  const arc = useRef({ a0: 0, a1: 0 });
  const shown = useRef(-1);
  const dirRef = useRef(1);
  const tlRef = useRef(null);
  const reducedRef = useRef(false);
  const swipe = useRef(null);

  // Fit the 960 x 520 design canvas to the root. Measured on resize only.
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth;
      const h = Math.max(320, el.clientHeight - topOffset);
      el.style.setProperty("--dsh-s", String(Math.min(w / 960, h / 520, 1.48)));
      el.style.setProperty("--dsh-top-offset", topOffset + "px");
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [topOffset]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => (reducedRef.current = mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  // The swap. Every dish is in the DOM; GSAP only moves the outgoing and incoming ones.
  useLayoutEffect(() => {
    if (!n) return;
    const from = shown.current;
    const to = index;
    const parts = (i) => {
      const head = heads.current[i];
      return {
        orbit: orbits.current[i],
        head,
        eye: head && head.querySelector(".dsh-eye"),
        t1: head && head.querySelector(".dsh-t1"),
        t2: head && head.querySelector(".dsh-t2"),
        body: bodies.current[i],
      };
    };
    const drawArc = () =>
      arcRef.current?.setAttribute(
        "d",
        arcPath(arc.current.a0, arc.current.a1, ORBIT_X, ORBIT_Y, ORBIT_R, 118)
      );
    const rest = arcRest(to);
    const tint = dishes[to] ? dishes[to].accent : "transparent";
    if (tlRef.current) tlRef.current.progress(1).kill();
    const b = parts(to);
    if (from === -1 || from === to || reducedRef.current) {
      for (let i = 0; i < n; i++) {
        if (i !== to) {
          const p = parts(i);
          gsap.set([p.orbit, p.head, p.body].filter(Boolean), { autoAlpha: 0 });
        }
      }
      gsap.set([b.orbit, b.head, b.body, b.eye].filter(Boolean), {
        autoAlpha: 1,
        rotation: 0,
        y: 0,
      });
      if (b.t1) gsap.set(b.t1, { clipPath: SHOW });
      if (b.t2) gsap.set(b.t2, { clipPath: SHOW });
      arc.current.a0 = rest[0];
      arc.current.a1 = rest[1];
      drawArc();
      if (arcRef.current) gsap.set(arcRef.current, { fill: tint });
      shown.current = to;
      return;
    }
    const a = parts(from);
    const d = dirRef.current;
    const tl = gsap.timeline({
      onComplete: () => {
        tlRef.current = null;
      },
    });
    tlRef.current = tl;
    // plate: out over the top on the orbit, next swings in from the far side
    if (a.orbit) {
      tl.to(a.orbit, { rotation: SWING * d, duration: 0.62, ease: "power2.in" }, 0).set(
        a.orbit,
        { autoAlpha: 0, rotation: 0 },
        0.62
      );
    }
    if (b.orbit) {
      tl.fromTo(
        b.orbit,
        { autoAlpha: 1, rotation: -SWING * d },
        { rotation: 0, duration: 0.95, ease: "power3.out" },
        0.3
      );
    }
    // title: thin line clips away to the right, heavy line to the left, then next wipes in
    if (a.t1) tl.to(a.t1, { clipPath: HIDE_1, duration: 0.42, ease: "power2.in" }, 0);
    if (a.t2) tl.to(a.t2, { clipPath: HIDE_2, duration: 0.42, ease: "power2.in" }, 0.06);
    if (a.eye) tl.to(a.eye, { autoAlpha: 0, duration: 0.25 }, 0);
    if (a.head) tl.set(a.head, { autoAlpha: 0 }, 0.5);
    if (b.head) tl.set(b.head, { autoAlpha: 1 }, 0.5);
    if (b.eye) {
      tl.fromTo(
        b.eye,
        { autoAlpha: 0, y: 6 },
        { autoAlpha: 1, y: 0, duration: 0.4, ease: "power2.out" },
        0.55
      );
    }
    if (b.t1) {
      tl.fromTo(
        b.t1,
        { clipPath: HIDE_1 },
        { clipPath: SHOW, duration: 0.7, ease: "power3.out" },
        0.55
      );
    }
    if (b.t2) {
      tl.fromTo(
        b.t2,
        { clipPath: HIDE_2 },
        { clipPath: SHOW, duration: 0.7, ease: "power3.out" },
        0.62
      );
    }
    // card: cross-fade, incoming rows rise in turn
    if (a.body) tl.to(a.body, { autoAlpha: 0, y: -6, duration: 0.3, ease: "power1.in" }, 0.05);
    if (b.body) {
      tl.set(b.body, { autoAlpha: 1, y: 0 }, 0.4).fromTo(
        b.body.children,
        { autoAlpha: 0, y: 10 },
        { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.06, ease: "power2.out" },
        0.4
      );
    }
    // arc stretches along the orbit with the plates, then settles & morphs colour
    tl.to(
      arc.current,
      { a0: ARC_SWEEP[0], a1: ARC_SWEEP[1], duration: 0.6, ease: "power2.inOut", onUpdate: drawArc },
      0
    ).to(
      arc.current,
      { a0: rest[0], a1: rest[1], duration: 0.85, ease: "power3.out", onUpdate: drawArc },
      0.6
    );
    if (arcRef.current) {
      tl.to(arcRef.current, { fill: tint, duration: 1.1, ease: "power1.inOut" }, 0.1);
    }
    shown.current = to;
  }, [index, n, dishes]);

  useEffect(() => () => { tlRef.current?.kill(); }, []);

  const select = (next, dir) => {
    if (next === indexRef.current) return;
    dirRef.current = dir;
    indexRef.current = next;
    setIndex(next);
    onChangeRef.current?.(next);
  };

  // Page scroll drives the dish: the stage pins, one stretch per dish, snapping between them.
  const steps = scrollSteps(n, loop);
  useEffect(() => {
    const track = trackRef.current;
    if (!track || steps < 1) return;
    const trigger = ScrollTrigger.create({
      trigger: track,
      start: "top top",
      end: "bottom bottom",
      snap: {
        snapTo: 1 / steps,
        duration: { min: 0.3, max: 0.8 },
        delay: 0.08,
        ease: "power2.inOut",
      },
      onUpdate: (self) => {
        if (loop && self.progress >= 1 && self.direction > 0) {
          segRef.current = 0;
          self.scroll(self.start + 1);
          select(0, 1);
          return;
        }
        const seg = Math.round(self.progress * steps);
        if (seg === segRef.current) return;
        const dir = seg > segRef.current ? 1 : -1;
        segRef.current = seg;
        select(wrapIndex(seg, n), dir);
      },
    });
    let raf = 0;
    const onWheel = (e) => {
      const y = trigger.scroll();
      if (!loop || e.deltaY >= 0 || y < trigger.start - 1 || y > trigger.start + 1) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        segRef.current = n - 1;
        trigger.scroll(trigger.start + ((trigger.end - trigger.start) * (n - 1)) / steps);
        select(n - 1, -1);
      });
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    stRef.current = trigger;
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("wheel", onWheel);
      trigger.kill();
      stRef.current = null;
    };
  }, [steps, loop, n]);

  // Buttons, keys, and swipes jump to a dish and keep ScrollTrigger in sync.
  const go = (to, dir) => {
    if (n < 2) return;
    const next = wrapIndex(to, n);
    if (next === index) return;
    const st = stRef.current;
    const y = st ? st.scroll() : 0;
    if (st && y >= st.start - 1 && y <= st.end + 1) {
      const seg = segmentFor(next, segRef.current, n, loop);
      segRef.current = seg;
      st.scroll(st.start + ((st.end - st.start) * seg) / steps);
    }
    select(next, dir ?? stepDirection(index, next, n));
  };
  const step = (d) => go(index + d, d);

  const onKeyDown = (e) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      step(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      step(-1);
    }
  };
  const onPointerDown = (e) => {
    swipe.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.4) {
      step(dx < 0 ? 1 : -1);
    }
  };

  const start = stripStart(index, n, VISIBLE);
  const dish = dishes[index];

  return (
    <div
      id={id}
      ref={trackRef}
      className={"dsh-trk" + (className ? " " + className : "")}
      style={{ height: `calc(${height} * ${1 + steps * SCROLL_PER_DISH})` }}
    >
      <div
        ref={rootRef}
        className="dsh-root"
        style={{ height }}
        role="region"
        aria-roledescription="carousel"
        aria-label="Dishes"
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        <style>
          {(fontSrc
            ? `@font-face{font-family:${FONT};src:url(${fontSrc}) format('woff2');font-weight:100 900;font-display:swap}`
            : "") + CSS}
        </style>
        {backdrop ? <img className="dsh-bd" src={backdrop} alt="" width={1200} height={900} /> : null}
        {backdrop ? <div className="dsh-dim" /> : null}
        {backdrop ? <div className="dsh-wash" /> : null}

        <div className="dsh-canvas">
          <svg className="dsh-arc" viewBox="0 0 960 520" aria-hidden="true">
            <path ref={arcRef} style={{ opacity: 0.36 }} />
          </svg>

          {!hideTopBar && (
            <div className="dsh-top">
              <button type="button" className="dsh-btn" aria-label="Search">
                {Icon.search}
              </button>
              <button type="button" className="dsh-btn" aria-label="Menu">
                {Icon.menu}
              </button>
            </div>
          )}

          <div className="dsh-pager" role="tablist" aria-label="Choose a dish">
            {dishes.map((d, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                className="dsh-btn dsh-dot"
                aria-selected={i === index}
                aria-current={i === index ? "true" : undefined}
                aria-label={`${d.title} ${d.subtitle}`}
                onClick={() => go(i)}
              >
                <i />
              </button>
            ))}
          </div>

          <div
            className="dsh-plates"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => (swipe.current = null)}
          >
            {dishes.map((d, i) => (
              <div
                key={i}
                ref={(el) => {
                  orbits.current[i] = el;
                }}
                className="dsh-orbit"
                aria-hidden={i !== index}
              >
                <img
                  src={d.image}
                  alt={d.alt ?? `${d.title} ${d.subtitle}`}
                  width={245}
                  height={245}
                  draggable={false}
                />
              </div>
            ))}
          </div>

          <div className="dsh-head" aria-live="polite">
            {dishes.map((d, i) => (
              <div
                key={i}
                ref={(el) => {
                  heads.current[i] = el;
                }}
                className="dsh-hd"
                aria-hidden={i !== index}
              >
                <p className="dsh-eye">{d.eyebrow ?? `#${i + 1} Most loved dish`}</p>
                <h2 className="dsh-title-wrap">
                  <span
                    className="dsh-t1"
                    style={{ fontSize: `${fitSize(d.title.length, 52, 320, 0.56)}px` }}
                  >
                    {d.title}
                  </span>
                  <span
                    className="dsh-t2"
                    style={{ fontSize: `${fitSize(d.subtitle.length, 60, 315, 0.6)}px` }}
                  >
                    {d.subtitle}
                  </span>
                </h2>
              </div>
            ))}
          </div>

          <div className="dsh-acts">
            <button
              type="button"
              className="dsh-btn dsh-btn-play"
              onClick={() => dish && onPlay?.(dish, index)}
            >
              {Icon.play}
              {playLabel}
            </button>
            <button
              type="button"
              className="dsh-btn dsh-btn-order"
              onClick={() => dish && onOrder?.(dish, index)}
            >
              {Icon.order}
              {orderLabel}
            </button>
          </div>

          <div className="dsh-card">
            <div className="dsh-tabs" role="tablist" aria-label="Dish details">
              {["overview", "ingredients"].map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  className="dsh-btn dsh-tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                >
                  {t === "overview" ? "Overview" : "Ingredients"}
                </button>
              ))}
            </div>
            <div className="dsh-bodies">
              {dishes.map((d, i) => (
                <div
                  key={i}
                  ref={(el) => {
                    bodies.current[i] = el;
                  }}
                  className="dsh-body"
                  aria-hidden={i !== index}
                >
                  <div className="dsh-rate">
                    <div className="dsh-badge" style={{ background: d.accent }}>
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m12 2.5 2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.2l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" />
                      </svg>
                    </div>
                    <span
                      className="dsh-num"
                      aria-label={`Rated ${d.rating.toFixed(1)} out of 5`}
                    >
                      {d.rating.toFixed(1)}
                    </span>
                  </div>
                  <p className="dsh-chef">{d.chef}</p>
                  <p className="dsh-kit">{d.kitchen ?? "\u00a0"}</p>
                  {tab === "overview" || !d.ingredients?.length ? (
                    <p className="dsh-desc">{d.description}</p>
                  ) : (
                    <ul className="dsh-ing">
                      {d.ingredients.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  )}
                  <div className="dsh-react">
                    <button
                      type="button"
                      className="dsh-btn dsh-like"
                      aria-pressed={!!liked[i]}
                      tabIndex={i === index ? 0 : -1}
                      onClick={() => {
                        setLiked((s) => ({ ...s, [i]: !s[i] }));
                        setDisliked((s) => ({ ...s, [i]: false }));
                      }}
                    >
                      {Icon.up}
                      {d.likes + (liked[i] ? 1 : 0)} likes
                    </button>
                    <button
                      type="button"
                      className="dsh-btn dsh-meh"
                      aria-pressed={!!disliked[i]}
                      aria-label="Not for me"
                      tabIndex={i === index ? 0 : -1}
                      onClick={() => {
                        setDisliked((s) => ({ ...s, [i]: !s[i] }));
                        setLiked((s) => ({ ...s, [i]: false }));
                      }}
                    >
                      {Icon.down}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="dsh-strip">
            <button
              type="button"
              className="dsh-btn dsh-arrow"
              aria-label="Previous dish"
              onClick={() => step(-1)}
            >
              <svg viewBox="0 0 12 16" aria-hidden="true">
                <path d="M11 0v16L0 8z" />
              </svg>
            </button>
            <div className="dsh-win">
              <div
                className="dsh-track"
                style={{ transform: `translateX(${-start * ITEM}px)` }}
              >
                {dishes.map((d, i) => (
                  <div key={i} className="dsh-th">
                    <button
                      type="button"
                      className="dsh-btn"
                      aria-current={i === index ? "true" : undefined}
                      onClick={() => go(i)}
                    >
                      <img src={d.image} alt="" width={56} height={56} draggable={false} />
                      <span>{d.label ?? `${d.title} ${d.subtitle}`}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="dsh-btn dsh-arrow"
              aria-label="Next dish"
              onClick={() => step(1)}
            >
              <svg viewBox="0 0 12 16" aria-hidden="true">
                <path d="M1 0v16l11-8z" />
              </svg>
            </button>
          </div>
        </div>
        <p className="dsh-sr" aria-live="polite">
          {dish ? `Dish ${index + 1} of ${n}: ${dish.title} ${dish.subtitle}` : ""}
        </p>
      </div>
    </div>
  );
}

export default DishOrbitCarousel;
