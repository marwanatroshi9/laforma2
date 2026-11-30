"use client";

import { useEffect, useRef, useState } from "react";
import { useSite } from "@/providers/SiteProvider";

/**
 * Site-wide snowfall, switched on/off from Admin → Branding → Seasonal.
 *
 * Three depth layers give a soft, cinematic feel: tiny crisp flakes far
 * away, mid-size flakes, and a few large out-of-focus "bokeh" flakes close
 * to the camera. Flakes sway, drift with a slow breeze, and react to page
 * scroll with parallax (near flakes move more). The canvas never captures
 * clicks and pauses when the tab is hidden.
 */

export type SnowAmount = "gentle" | "medium" | "heavy";

const DENSITY: Record<SnowAmount, number> = { gentle: 0.55, medium: 1, heavy: 1.8 };

type Layer = {
  share: number; // fraction of all flakes
  size: [number, number]; // core radius, px
  speed: [number, number]; // fall speed, px/s
  alpha: [number, number];
  soft: boolean; // out-of-focus bokeh sprite
  parallax: number; // how much page scroll moves this layer
  sway: [number, number]; // sideways sway amplitude, px
};

const LAYERS: Layer[] = [
  { share: 0.56, size: [0.7, 1.5], speed: [14, 26], alpha: [0.35, 0.75], soft: false, parallax: 0.12, sway: [6, 16] },
  { share: 0.32, size: [1.5, 2.8], speed: [26, 44], alpha: [0.55, 0.9], soft: false, parallax: 0.3, sway: [10, 26] },
  { share: 0.12, size: [4.5, 9], speed: [44, 70], alpha: [0.14, 0.32], soft: true, parallax: 0.65, sway: [18, 40] },
];

type Flake = {
  layer: number;
  x: number;
  y: number;
  r: number;
  vy: number;
  a: number;
  phase: number;
  freq: number;
  amp: number;
};

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function makeSprite(soft: boolean, light: boolean): HTMLCanvasElement {
  const size = 64;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  if (light) {
    // White snow vanishes on a light page, so use pale silver-blue flakes
    // (filled, never ringed, so they read as snow rather than bubbles).
    const rgb = "150,164,184";
    grad.addColorStop(0, `rgba(${rgb},${soft ? 0.55 : 0.95})`);
    grad.addColorStop(soft ? 0.4 : 0.35, `rgba(${rgb},${soft ? 0.3 : 0.7})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
  } else if (soft) {
    // Out-of-focus bokeh: no hard core, wide gentle falloff.
    grad.addColorStop(0, "rgba(255,252,246,0.9)");
    grad.addColorStop(0.45, "rgba(255,250,240,0.45)");
    grad.addColorStop(1, "rgba(255,250,240,0)");
  } else {
    // Crisp flake with a warm glow, like snow caught in lamplight.
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.35, "rgba(255,252,245,0.9)");
    grad.addColorStop(0.6, "rgba(255,240,215,0.25)");
    grad.addColorStop(1, "rgba(255,240,215,0)");
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

function makeFlake(w: number, h: number, anywhere: boolean): Flake {
  const roll = Math.random();
  let layer = 0;
  let acc = 0;
  for (let i = 0; i < LAYERS.length; i++) {
    acc += LAYERS[i].share;
    if (roll <= acc) {
      layer = i;
      break;
    }
  }
  const L = LAYERS[layer];
  const r = rand(L.size[0], L.size[1]);
  return {
    layer,
    x: rand(0, w),
    y: anywhere ? rand(0, h) : rand(-h * 0.2, -r * 3),
    r,
    vy: rand(L.speed[0], L.speed[1]),
    a: rand(L.alpha[0], L.alpha[1]),
    phase: rand(0, Math.PI * 2),
    freq: rand(0.25, 0.7),
    amp: rand(L.sway[0], L.sway[1]),
  };
}

function targetCount(w: number, h: number, amount: SnowAmount) {
  const base = Math.min(170, Math.max(28, (w * h) / 13000));
  return Math.round(base * DENSITY[amount]);
}

export default function Snow() {
  const { settings, theme } = useSite();
  const enabled = settings?.content?.snow_enabled === true;
  const amount: SnowAmount = (settings?.content?.snow_amount as SnowAmount) || "medium";

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Fade the snow in after the intro loading screen has lifted.
  useEffect(() => {
    if (!enabled) return;
    const id = window.setTimeout(() => setVisible(true), 1800);
    return () => window.clearTimeout(id);
  }, [enabled]);

  useEffect(() => {
    if (!enabled || reducedMotion) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const light = theme === "light";
    const sprites = LAYERS.map((L) => makeSprite(L.soft, light));

    let w = 0;
    let h = 0;
    let dpr = 1;
    let flakes: Flake[] = [];

    const resize = () => {
      const prevW = w;
      w = window.innerWidth;
      h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const want = targetCount(w, h, amount);
      if (prevW === 0) {
        flakes = Array.from({ length: want }, () => makeFlake(w, h, true));
      } else {
        // Keep existing flakes so a mobile address-bar resize doesn't "reset" the sky.
        if (prevW !== w) for (const f of flakes) f.x = (f.x / prevW) * w;
        while (flakes.length < want) flakes.push(makeFlake(w, h, true));
        if (flakes.length > want) flakes.length = want;
      }
    };
    resize();

    let raf = 0;
    let last = performance.now();
    let lastScroll = window.scrollY;
    let running = true;

    const frame = (now: number) => {
      if (!running) return;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const t = now / 1000;

      // Page scroll → parallax. Ignore big jumps (route changes, anchor links).
      const scroll = window.scrollY;
      let dScroll = scroll - lastScroll;
      lastScroll = scroll;
      if (Math.abs(dScroll) > h * 0.6) dScroll = 0;

      // A slow, shifting breeze.
      const wind = Math.sin(t * 0.09) * 9 + Math.sin(t * 0.023 + 1.3) * 6;

      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        const L = LAYERS[f.layer];
        const depth = 0.4 + f.layer * 0.45;
        f.y += f.vy * dt - dScroll * L.parallax;
        f.x += wind * depth * dt;

        const pad = f.r * 4;
        if (f.y > h + pad) {
          Object.assign(f, makeFlake(w, h, false), { y: -pad });
        } else if (f.y < -h * 0.25 - pad) {
          Object.assign(f, makeFlake(w, h, false), { y: h + pad });
        }
        if (f.x > w + pad) f.x = -pad;
        else if (f.x < -pad) f.x = w + pad;

        const x = f.x + Math.sin(t * f.freq + f.phase) * f.amp;
        // Gentle twinkle, like flakes turning in the light.
        const alpha = f.a * (0.82 + 0.18 * Math.sin(t * (f.freq * 2.3) + f.phase * 1.7));
        const d = f.r * (L.soft ? 2.6 : 2.2) * 2;

        ctx.globalAlpha = alpha;
        ctx.drawImage(sprites[f.layer], x - d / 2, f.y - d / 2, d, d);
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (!running) {
        running = true;
        last = performance.now();
        lastScroll = window.scrollY;
        raf = requestAnimationFrame(frame);
      }
    };

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 120);
    };

    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, reducedMotion, amount, theme]);

  if (!enabled || reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="fixed inset-0"
      // Inline on purpose: the overlay must never block clicks, whatever CSS loads.
      // z 55 = above page + navbar (50), below grain/mobile menu (60) and loader (100).
      style={{
        pointerEvents: "none",
        zIndex: 55,
        opacity: visible ? 1 : 0,
        transition: "opacity 2.5s ease",
      }}
    />
  );
}
