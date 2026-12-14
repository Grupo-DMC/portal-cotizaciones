"use client";

import { useState, type CSSProperties } from "react";
import { formatCLP } from "@/lib/format";
import { datosEstado, nombreEstado, type EstadoCodigo } from "@/lib/estados";

export interface Etapa { codigo: EstadoCodigo; cantidad: number; neto: number }

/** Color sólido del tramo y del punto: el del catálogo de estados (gris si el código no existe). */
const colorDe = (codigo: string) => datosEstado(codigo)?.color ?? "#8E8696";
const RADIO = 84;
const C = 2 * Math.PI * RADIO;

/** Anillo de estados por cantidad de documentos, con su lista (`drawRing` del prototipo). */
export function AnilloEstados({ etapas }: { etapas: Etapa[] }) {
  const [foco, setFoco] = useState<number | null>(null);
  const total = etapas.reduce((t, e) => t + e.cantidad, 0);
  const separacion = etapas.filter((e) => e.cantidad).length > 1 ? 3 : 0;
  const enfocada = foco === null ? null : etapas[foco];

  const tramos = etapas.map((e, i) => {
    const largo = total ? (e.cantidad / total) * C : 0;
    const antes = total ? (etapas.slice(0, i).reduce((t, x) => t + x.cantidad, 0) / total) * C : 0;
    return { ...e, i, largo, antes };
  });

  return (
    <>
      <div className={enfocada?.cantidad ? "ring dim" : "ring"}>
        <svg viewBox="0 0 200 200" aria-hidden="true">
          {total ? (
            tramos.filter((t) => t.cantidad).map((t) => (
              <circle
                key={t.codigo}
                data-i={t.i}
                className={t.i === foco ? "on" : undefined}
                cx="100"
                cy="100"
                r={RADIO}
                stroke={colorDe(t.codigo)}
                strokeDasharray={`${t.largo - separacion} ${C - t.largo + separacion}`}
                strokeDashoffset={-t.antes}
                onPointerEnter={() => setFoco(t.i)}
                onPointerLeave={() => setFoco(null)}
              />
            ))
          ) : (
            <circle cx="100" cy="100" r={RADIO} stroke="#EDE7F1" />
          )}
        </svg>
        <div className="ring-c">
          <b className="num">{enfocada ? enfocada.cantidad : total}</b>
          <span>{enfocada ? `${nombreEstado(enfocada.codigo)} · ${formatCLP(enfocada.neto)}` : total === 1 ? "documento" : "documentos"}</span>
        </div>
      </div>
      <ul className="stages">
        {etapas.map((e, i) => (
          <li
            key={e.codigo}
            className={[!e.cantidad && "zero", i === foco && "on"].filter(Boolean).join(" ") || undefined}
            style={{ "--c": colorDe(e.codigo) } as CSSProperties}
            onPointerEnter={() => setFoco(i)}
            onPointerLeave={() => setFoco(null)}
          >
            <i />
            <span>{nombreEstado(e.codigo)}</span>
            <b className="num">{e.cantidad}</b>
            <span className="a num">{formatCLP(e.neto)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
