"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Ondas de antena EAS sobre el banner: iluminan una malla de puntos. El cursor y los clics generan
 * ondas propias. Mismos parámetros que el login corporativo de referencia.
 * Devuelve las referencias del lienzo y del banner, y pulso(): la triple onda de un ingreso correcto.
 */
const GAP = 26;
const SIGMA = 22;

interface Onda { x: number; y: number; t0: number; v: number; amp: number; max: number }

export function useOndas() {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const banner = useRef<HTMLElement>(null);
  const pulsoRef = useRef<() => void>(() => {});

  useEffect(() => {
    const cv = lienzo.current;
    const brand = banner.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !brand || !ctx) return;

    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let W = 0, H = 0, AX = 0, AY = 0, wide = true, raf = 0, lastAmbient = 0, lastPointer = 0;
    let dots: { x: number; y: number }[] = [];
    let ripples: Onda[] = [];

    const emit = (now: number, x: number, y: number, amp: number, v: number, delay: number) => {
      ripples.push({ x, y, t0: now + delay, v, amp, max: Math.hypot(W, H) * 0.75 });
      if (ripples.length > 14) ripples.shift();
    };

    const render = (now: number) => {
      ctx.clearRect(0, 0, W, H);
      ripples = ripples.filter((rp) => (now - rp.t0) * rp.v < rp.max);
      for (const d of dots) {
        let e = 0;
        for (const rp of ripples) {
          const r = (now - rp.t0) * rp.v;
          if (r < 0) continue;
          const delta = Math.hypot(d.x - rp.x, d.y - rp.y) - r;
          if (delta > SIGMA * 3 || delta < -SIGMA * 3) continue;
          e += rp.amp * (1 - r / rp.max) * Math.exp(-(delta * delta) / (2 * SIGMA * SIGMA));
        }
        e = Math.min(e, 1);
        const mask = wide ? Math.max(0, Math.min(1, (d.y / H - 0.6) / 0.3)) : 0;
        const a = (0.1 + 0.8 * e) * (1 - 0.75 * mask);
        ctx.fillStyle = `rgba(238,222,246,${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 1.3 + 2 * e, 0, 6.2832);
        ctx.fill();
      }
      ctx.lineWidth = 1;
      for (const rp of ripples) {
        const r = (now - rp.t0) * rp.v;
        if (r <= 0) continue;
        ctx.strokeStyle = `rgba(195,155,211,${(0.2 * (1 - r / rp.max)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, r, 0, 6.2832);
        ctx.stroke();
      }
    };

    const frame = (now: number) => {
      if (now - lastAmbient > 2600) {
        emit(now, AX, AY, 0.9, 0.17, 0);
        lastAmbient = now;
      }
      render(now);
      raf = requestAnimationFrame(frame);
    };

    /** Con movimiento reducido: un único cuadro fijo con dos ondas. */
    const staticFrame = () => {
      const now = performance.now();
      ripples = [];
      emit(now, AX, AY, 0.9, 0.17, -1800);
      emit(now, AX, AY, 0.7, 0.17, -4200);
      render(now);
    };

    const resize = () => {
      const r = cv.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = r.width;
      H = r.height;
      wide = W > 700 && H > 400;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      AX = W * 0.5;
      AY = H * (wide ? 0.52 : 0.5);
      dots = [];
      for (let j = 0, rows = Math.ceil(H / GAP) + 1; j < rows; j++)
        for (let i = 0, cols = Math.ceil(W / GAP) + 1; i < cols; i++)
          dots.push({ x: i * GAP + (j % 2 ? GAP / 2 : 0), y: j * GAP });
      if (reduce.matches) staticFrame();
    };

    const start = () => {
      cancelAnimationFrame(raf);
      if (reduce.matches) staticFrame();
      else raf = requestAnimationFrame(frame);
    };

    const pointerWave = (ev: PointerEvent, amp: number, v: number) => {
      if (reduce.matches) return;
      const r = cv.getBoundingClientRect();
      emit(performance.now(), ev.clientX - r.left, ev.clientY - r.top, amp, v, 0);
    };
    const onMove = (ev: PointerEvent) => {
      const n = performance.now();
      if (n - lastPointer < 180) return;
      lastPointer = n;
      pointerWave(ev, 0.55, 0.15);
    };
    const onDown = (ev: PointerEvent) => pointerWave(ev, 0.95, 0.2);
    // Pausa la animación cuando la pestaña no está visible.
    const onVisibility = () => {
      if (document.hidden) cancelAnimationFrame(raf);
      else start();
    };
    const onReduce = () => {
      resize();
      start();
    };

    pulsoRef.current = () => {
      if (reduce.matches) return;
      const now = performance.now();
      emit(now, AX, AY, 1.2, 0.3, 0);
      emit(now, AX, AY, 1.0, 0.3, 180);
      emit(now, AX, AY, 0.8, 0.3, 360);
    };

    brand.addEventListener("pointermove", onMove);
    brand.addEventListener("pointerdown", onDown);
    document.addEventListener("visibilitychange", onVisibility);
    reduce.addEventListener("change", onReduce);
    const observer = new ResizeObserver(resize);
    observer.observe(cv);
    resize();
    start();

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      brand.removeEventListener("pointermove", onMove);
      brand.removeEventListener("pointerdown", onDown);
      document.removeEventListener("visibilitychange", onVisibility);
      reduce.removeEventListener("change", onReduce);
      pulsoRef.current = () => {};
    };
  }, []);

  const pulso = useCallback(() => pulsoRef.current(), []);
  return { lienzo, banner, pulso };
}
