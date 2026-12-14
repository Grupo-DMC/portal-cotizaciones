"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { escalaFlujo, signed, type EscalaFlujo, type MesFlujo } from "@/lib/bodega";
import { formatNum } from "@/lib/format";

const VERDE = "#1B7A4E";
const VIOLETA = "#9B4DB5";

/** Barra de punta redondeada (4 px) con base recta y el valor encima; con 0, un trazo gris de 2 px. */
function Barra({ x, v, color, esc }: { x: number; v: number; color: string; esc: EscalaFlujo }) {
  const { y, bw } = esc;
  if (!v) return <rect x={x} y={y(0) - 2} width={bw} height="2" fill="#E4DCE9" />;
  const h = Math.max(4, y(0) - y(v));
  const r = Math.min(4, h);
  const yy = y(0) - h;
  return (
    <>
      <path fill={color} d={`M${x} ${y(0)}V${yy + r}Q${x} ${yy} ${x + r} ${yy}H${x + bw - r}Q${x + bw} ${yy} ${x + bw} ${yy + r}V${y(0)}Z`} />
      <text textAnchor="middle" x={x + bw / 2} y={yy - 7}>{formatNum(v)}</text>
    </>
  );
}

/**
 * Entradas y salidas por mes en barras delgadas en pares (`flowDraw` del prototipo): las dos barras parten de la misma
 * base, con el valor encima, el mes y el neto abajo. El gráfico mide al menos el ancho disponible y 84 px por mes
 * (si no cabe, hace scroll dentro de `.flowwrap`). Tooltip `.ch-tip` al pasar el puntero o enfocar un mes.
 */
export function GraficoFlujo({ datos }: { datos: readonly MesFlujo[] }) {
  const envoltura = useRef<HTMLDivElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(0);
  const [activo, setActivo] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = envoltura.current;
    if (!el) return;
    const medir = () => setAvail((a) => (el.clientWidth && el.clientWidth !== a ? el.clientWidth : a));
    medir();
    const observador = new ResizeObserver(() => requestAnimationFrame(medir));
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  const esc = avail > 0 && datos.length > 0 ? escalaFlujo(datos, avail) : null;

  // El globo se centra en el mes, sin salirse de la caja.
  useLayoutEffect(() => {
    const t = tip.current;
    const el = caja.current;
    if (!t || !el || !esc || activo === null) return;
    const mitad = t.offsetWidth / 2;
    const x = esc.l + esc.gw * activo + esc.gw / 2;
    t.style.left = `${Math.max(mitad, Math.min(el.clientWidth - mitad, x))}px`;
  }, [activo, esc]);

  const detalle = esc && activo !== null ? datos[activo] : null;

  return (
    <div className="flowwrap" ref={envoltura}>
      <div className="ch" ref={caja} style={esc ? { width: esc.W } : undefined}>
        {esc && (
          <svg height={esc.H} viewBox={`0 0 ${esc.W} ${esc.H}`} role="group" aria-label="Entradas y salidas por mes" onPointerLeave={() => setActivo(null)}>
            {[0, 1, 2, 3].map((k) => (
              <g key={k}>
                <line className={k ? "gl" : "base"} x1={esc.l} x2={esc.W} y1={esc.y(k * esc.paso)} y2={esc.y(k * esc.paso)} />
                <text x="0" y={esc.y(k * esc.paso) + 4}>{formatNum(k * esc.paso)}</text>
              </g>
            ))}
            {datos.map((d, i) => {
              const cx = esc.l + esc.gw * i + esc.gw / 2;
              const n = d.i - d.o;
              return (
                <g key={d.l}>
                  <Barra x={cx - esc.bw - 3} v={d.i} color={VERDE} esc={esc} />
                  <Barra x={cx + 3} v={d.o} color={VIOLETA} esc={esc} />
                  <text className="v" textAnchor="middle" x={cx} y={esc.H - 28}>{d.l}</text>
                  <text textAnchor="middle" x={cx} y={esc.H - 10} style={{ fill: n < 0 ? "var(--red)" : n > 0 ? "var(--green)" : "var(--muted)" }}>{`Neto ${signed(n)}`}</text>
                  <rect
                    className="hit"
                    tabIndex={0}
                    data-i={i}
                    x={esc.l + esc.gw * i}
                    y="0"
                    width={esc.gw}
                    height={esc.H}
                    aria-label={`${d.l}: ${d.i} entradas, ${d.o} salidas`}
                    onPointerOver={() => setActivo(i)}
                    onFocus={() => setActivo(i)}
                    onBlur={() => setActivo(null)}
                  />
                </g>
              );
            })}
          </svg>
        )}
        {esc && detalle && activo !== null && (
          <div className="ch-tip" ref={tip} style={{ top: esc.y(Math.max(detalle.i, detalle.o)) - 24 }}>
            {detalle.l}
            <b>{`Neto ${signed(detalle.i - detalle.o)}`}</b>
            {`Entradas ${formatNum(detalle.i)} · Salidas ${formatNum(detalle.o)}`}
          </div>
        )}
      </div>
    </div>
  );
}
