"use client";

import { useEffect, useState, type PointerEvent as EventoPuntero, type RefObject } from "react";

/**
 * Arrastre de líneas con eventos de puntero (mouse y dedo), sin librerías.
 *
 * - Solo se arrastra desde la manilla (`touch-action:none` va en ella; el resto de la tarjeta sigue permitiendo el scroll táctil).
 * - Durante el gesto NADA se reordena en React ni en el DOM: la línea levantada sigue al puntero con `transform`, las demás se
 *   corren con `transform` para abrir su hueco y una línea morada de 2 px marca dónde caerá. Así no cambian los rectángulos medidos
 *   ni se pierde el puntero (se captura con `setPointerCapture`). Al soltar se limpia todo y se avisa UNA vez (`alTerminar`).
 * - Un clic simple (menos de 4 px) no arrastra. Escape, `pointercancel` o perder la captura cancelan sin cambios.
 * - Si el puntero está a menos de 56 px del borde de la ventana, la página se desplaza sola.
 */

const UMBRAL = 4;
const BORDE = 56;
const VELOCIDAD_MAX = 20;

interface Medida {
  id: number;
  /** Coordenadas de documento (no cambian aunque la página se desplace). */
  arriba: number;
  alto: number;
  /** Lo que ocupa en la columna: alto + margen inferior. */
  paso: number;
  centro: number;
}

interface Gesto {
  id: number;
  pointerId: number;
  manilla: HTMLElement;
  inicioX: number;
  inicioY: number;
  inicioScroll: number;
  clientY: number;
  activo: boolean;
  medidas: Medida[];
  desde: number;
  destino: number;
  topContenedor: number;
  raf: number | null;
  teclado: ((e: KeyboardEvent) => void) | null;
}

export interface ManillaLinea {
  alPresionar: (id: number, e: EventoPuntero<HTMLElement>) => void;
  alMover: (e: EventoPuntero<HTMLElement>) => void;
  alSoltar: (e: EventoPuntero<HTMLElement>) => void;
  alCancelar: (e: EventoPuntero<HTMLElement>) => void;
}

interface Opciones {
  /** `#nc-lines`: contenedor de las filas (position:relative; contiene la línea de destino `.ln-drop`). */
  contenedor: RefObject<HTMLElement | null>;
  refs: RefObject<Map<number, HTMLDivElement>>;
  /** Ids en el orden visible de ese momento. */
  ids: () => number[];
  /** Se soltó (con o sin cambio de lugar): `desde` y `hasta` son posiciones (0 = primera). */
  alTerminar: (id: number, desde: number, hasta: number) => void;
  alCancelar: (id: number) => void;
}

export function useArrastreLineas(opciones: Opciones): ManillaLinea {
  const [control] = useState(crearArrastre);
  // Los eventos siempre ven las opciones de la última pintura (las lee el controlador al ocurrir, nunca al pintar).
  useEffect(() => {
    control.usar(opciones);
  });
  useEffect(() => () => control.limpiar(), [control]);
  return control.manilla;
}

function crearArrastre() {
  const ult = { current: null as unknown as Opciones };
  let g: Gesto | null = null;
  let previo = { seleccion: "", cursor: "" };

  function limpiar() {
    const x = g;
    if (!x) return;
    g = null;
    if (x.raf != null) cancelAnimationFrame(x.raf);
    if (x.teclado) window.removeEventListener("keydown", x.teclado, true);
    const { contenedor, refs } = ult.current;
    // Las transformaciones y la clase se quitan en el mismo instante en que React pinta el orden nuevo: sin parpadeo ni transición.
    contenedor.current?.classList.remove("arrastrando");
    for (const el of refs.current?.values() ?? []) {
      el.style.transform = "";
      el.classList.remove("lev");
    }
    if (x.activo) {
      document.body.style.userSelect = previo.seleccion;
      document.body.style.cursor = previo.cursor;
    }
    try {
      if (x.manilla.hasPointerCapture(x.pointerId)) x.manilla.releasePointerCapture(x.pointerId);
    } catch {
      /* ya liberado */
    }
  }

  function actualizar() {
    const x = g;
    if (!x?.activo) return;
    const { contenedor, refs } = ult.current;
    const m = x.medidas[x.desde];
    const primero = x.medidas[0];
    const ultimo = x.medidas[x.medidas.length - 1];
    const dyPuntero = x.clientY + window.scrollY - (x.inicioY + x.inicioScroll);
    // Dónde cae se decide con el puntero; a la vista, la línea levantada no sale del bloque de líneas.
    const dy = Math.max(primero.arriba - m.arriba, Math.min(dyPuntero, ultimo.arriba + ultimo.alto - (m.arriba + m.alto)));
    const centro = m.centro + dyPuntero;
    const otros = x.medidas.filter((_, i) => i !== x.desde);
    const destino = otros.filter((o) => o.centro < centro).length;
    x.destino = destino;
    // Orden final tal como quedaría: cada línea ocupa su hueco, una tras otra desde donde empieza la primera.
    const orden = otros.slice();
    orden.splice(destino, 0, m);
    let y = primero.arriba;
    const arriba = new Map<number, number>();
    for (const o of orden) {
      arriba.set(o.id, y);
      y += o.paso;
    }
    for (const o of otros) {
      const el = refs.current?.get(o.id);
      if (el) el.style.transform = `translateY(${(arriba.get(o.id) ?? o.arriba) - o.arriba}px)`;
    }
    const fila = refs.current?.get(x.id);
    if (fila) fila.style.transform = `translateY(${dy}px)`;
    const linea = contenedor.current?.querySelector<HTMLElement>(".ln-drop");
    if (linea) {
      const yLinea = (arriba.get(x.id) ?? m.arriba) + (destino > x.desde ? m.alto : 0) - x.topContenedor;
      linea.style.transform = `translateY(${yLinea - 1}px)`;
    }
  }

  function vueltaAutomatica() {
    const x = g;
    if (!x?.activo) return;
    const alto = window.innerHeight;
    let v = 0;
    if (x.clientY < BORDE) v = -Math.min(VELOCIDAD_MAX, Math.ceil(((BORDE - x.clientY) / BORDE) * VELOCIDAD_MAX));
    else if (x.clientY > alto - BORDE) v = Math.min(VELOCIDAD_MAX, Math.ceil(((x.clientY - (alto - BORDE)) / BORDE) * VELOCIDAD_MAX));
    if (v) {
      window.scrollBy(0, v);
      actualizar();
    }
    x.raf = requestAnimationFrame(vueltaAutomatica);
  }

  function empezar() {
    const x = g;
    if (!x) return;
    const { contenedor, refs, ids } = ult.current;
    // Una lista de producto abierta se cierra antes de mover (su campo pierde el foco).
    const enfocado = document.activeElement;
    if (enfocado instanceof HTMLElement && enfocado !== x.manilla && contenedor.current?.contains(enfocado)) enfocado.blur();
    const caja = contenedor.current?.getBoundingClientRect();
    if (!caja) return;
    const medidas: Medida[] = [];
    for (const id of ids()) {
      const el = refs.current?.get(id);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const arriba = r.top + window.scrollY;
      const margen = parseFloat(getComputedStyle(el).marginBottom) || 0;
      medidas.push({ id, arriba, alto: r.height, paso: r.height + margen, centro: arriba + r.height / 2 });
    }
    const desde = medidas.findIndex((m) => m.id === x.id);
    if (desde < 0) return;
    x.medidas = medidas;
    x.desde = desde;
    x.destino = desde;
    x.topContenedor = caja.top + window.scrollY;
    x.activo = true;
    previo = { seleccion: document.body.style.userSelect, cursor: document.body.style.cursor };
    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";
    contenedor.current?.classList.add("arrastrando");
    refs.current?.get(x.id)?.classList.add("lev");
    x.teclado = (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      const id = x.id;
      limpiar();
      ult.current.alCancelar(id);
    };
    window.addEventListener("keydown", x.teclado, true);
    x.raf = requestAnimationFrame(vueltaAutomatica);
  }

  const manilla: ManillaLinea = {
    alPresionar(id, e) {
      if (g || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
      const el = e.currentTarget;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        return; // sin captura el gesto no seguiría al puntero fuera de la manilla
      }
      g = {
        id, pointerId: e.pointerId, manilla: el, inicioX: e.clientX, inicioY: e.clientY, inicioScroll: window.scrollY, clientY: e.clientY,
        activo: false, medidas: [], desde: 0, destino: 0, topContenedor: 0, raf: null, teclado: null,
      };
    },
    alMover(e) {
      const x = g;
      if (!x || e.pointerId !== x.pointerId) return;
      x.clientY = e.clientY;
      if (!x.activo) {
        if (Math.hypot(e.clientX - x.inicioX, e.clientY - x.inicioY) < UMBRAL) return;
        empezar();
        if (!x.activo) return;
      }
      actualizar();
    },
    alSoltar(e) {
      const x = g;
      if (!x || e.pointerId !== x.pointerId) return;
      const { id, desde, destino, activo } = x;
      limpiar();
      if (activo) ult.current.alTerminar(id, desde, destino);
    },
    alCancelar(e) {
      const x = g;
      if (!x || e.pointerId !== x.pointerId) return;
      const { id, activo } = x;
      limpiar();
      if (activo) ult.current.alCancelar(id);
    },
  };

  return {
    manilla,
    limpiar,
    usar(o: Opciones) {
      ult.current = o;
    },
  };
}
