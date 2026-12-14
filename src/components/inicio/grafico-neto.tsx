"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { enMillones } from "./formato";

export interface PuntoMes {
  /** "ene", "feb"… */
  corto: string;
  /** "Enero", "Febrero"… */
  nombre: string;
  anio: number;
  millones: number;
}

type Par = [x: number, y: number];

/** Curva suave que no se pasa de los datos (interpolación monótona). `smooth` del prototipo. */
function suavizar(p: Par[]): string[] {
  const n = p.length;
  const d: number[] = [];
  const m: number[] = [];
  for (let i = 0; i < n - 1; i++) d[i] = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return p.slice(0, -1).map((a, i) => {
    const b = p[i + 1];
    const h = (b[0] - a[0]) / 3;
    return `C${a[0] + h} ${a[1] + m[i] * h} ${b[0] - h} ${b[1] - m[i + 1] * h} ${b[0]} ${b[1]}`;
  });
}

const H = 260, L = 34, R = 18, T = 26, B = 28;

/** Monto neto por mes (`trend` del prototipo): el último punto es el mes en curso. */
export function GraficoNeto({ meses }: { meses: PuntoMes[] }) {
  const caja = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(0);
  const [activo, setActivo] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = caja.current;
    if (!el) return;
    const medir = () => { if (el.clientWidth) setW(el.clientWidth); };
    medir();
    const observador = new ResizeObserver(() => requestAnimationFrame(medir));
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  const ultimo = meses.length - 1;
  const valores = meses.map((m) => m.millones);
  const promedio = Math.round((valores.reduce((a, v) => a + v, 0) / meses.length) * 10) / 10;
  const mejor = valores.indexOf(Math.max(...valores));
  // Grilla de 0 a 30 M como el prototipo; solo crece si algún mes no cabe.
  const paso = Math.max(10, Math.ceil(Math.max(...valores) / 30) * 10);
  const maximo = paso * 3;

  const ancho = (W - L - R - 14) / ultimo;
  const x = (i: number) => L + 14 + i * ancho;
  const y = (v: number) => T + (1 - v / maximo) * (H - T - B);
  const pts: Par[] = meses.map((m, i) => [x(i), y(m.millones)]);
  const seg = W ? suavizar(pts) : [];

  // El globo no se sale de la caja: se centra en el punto salvo cerca de los bordes.
  useLayoutEffect(() => {
    const t = tip.current;
    const el = caja.current;
    if (!t || !el || activo === null) return;
    const mitad = t.offsetWidth / 2;
    const centro = L + 14 + activo * ((W - L - R - 14) / ultimo);
    t.style.left = `${Math.max(mitad, Math.min(el.clientWidth - mitad, centro))}px`;
  }, [activo, W, ultimo]);

  const detalle = activo === null ? null : meses[activo];
  const dif = detalle && promedio ? Math.round((detalle.millones / promedio - 1) * 100) : 0;

  return (
    <div className="ch" ref={caja}>
      {W > 0 && (
        <svg height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Monto neto cotizado por mes" onPointerLeave={() => setActivo(null)}>
          <defs>
            <linearGradient id="ini-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#9B4DB5" stopOpacity=".30" />
              <stop offset="1" stopColor="#9B4DB5" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3].map((n) => (
            <g key={n}>
              <line className={n ? "gl" : "base"} x1={L} x2={W} y1={y(n * paso)} y2={y(n * paso)} />
              <text x="0" y={y(n * paso) + 4}>{n ? `${n * paso} M` : "0"}</text>
            </g>
          ))}
          <path d={`M${pts[0].join(" ")}${seg.join("")}L${pts[ultimo][0]} ${y(0)}L${pts[0][0]} ${y(0)}Z`} fill="url(#ini-grad)" />
          <line x1={L} x2={W} y1={y(promedio)} y2={y(promedio)} stroke="#8E8696" strokeDasharray="3 5" />
          <line className="cross" x1={activo === null ? 0 : pts[activo][0]} x2={activo === null ? 0 : pts[activo][0]} y1={T} y2={y(0)} stroke="#C39BD3" visibility={activo === null ? "hidden" : "visible"} />
          <path d={`M${pts[0].join(" ")}${seg.slice(0, -1).join("")}`} fill="none" stroke="#6A1F7E" strokeWidth="2.5" strokeLinecap="round" />
          <path d={`M${pts[ultimo - 1].join(" ")}${seg[ultimo - 1]}`} fill="none" stroke="#6A1F7E" strokeWidth="2.5" strokeDasharray="5 6" strokeLinecap="round" />
          {pts.map(([px, py], i) => {
            const enCurso = i === ultimo;
            // Con el mes casi en cero el rótulo de abajo chocaría con el nombre del mes: va encima.
            const rotuloY = enCurso && py + 26 <= y(0) + 12 ? py + 26 : py - 13;
            return (
              <g key={meses[i].corto}>
                <circle className="dot" cx={px} cy={py} r={i === activo ? 7 : enCurso ? 6 : 4.5} fill={enCurso ? "#fff" : "#6A1F7E"} stroke={enCurso ? "#6A1F7E" : "#fff"} strokeWidth={enCurso ? 3 : 2} />
                {(i === mejor || enCurso) && (
                  <text className="v" textAnchor={enCurso ? "end" : "middle"} x={px + (enCurso ? 8 : 0)} y={rotuloY}>{enMillones(meses[i].millones)}</text>
                )}
                <text textAnchor="middle" className={enCurso ? "cur" : ""} x={px} y={H - 6}>{meses[i].corto}</text>
              </g>
            );
          })}
          {pts.map(([px], i) => (
            <rect
              key={meses[i].corto}
              className="hit"
              tabIndex={0}
              data-i={i}
              x={px - ancho / 2}
              y="0"
              width={ancho}
              height={H}
              aria-label={`${meses[i].nombre}: ${enMillones(meses[i].millones)}`}
              onPointerOver={() => setActivo(i)}
              onFocus={() => setActivo(i)}
              onBlur={() => setActivo(null)}
            />
          ))}
        </svg>
      )}
      {detalle && activo !== null && (
        <div className="ch-tip" ref={tip} style={{ top: pts[activo][1] - 14 }}>
          {`${detalle.nombre} ${detalle.anio}${activo === ultimo ? " · a la fecha" : ""}`}
          <b>{enMillones(detalle.millones)}</b>
          {`${dif >= 0 ? "+" : "−"}${Math.abs(dif)}% vs. promedio`}
        </div>
      )}
    </div>
  );
}
