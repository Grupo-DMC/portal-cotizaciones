"use client";

import { memo, useMemo } from "react";
import type { ManillaLinea } from "@/components/documentos/editor/arrastre-lineas";
import { Combobox, type OpcionCombo } from "@/components/ui/combobox";
import { Icono } from "@/components/ui/icons";
import { aCentavos, calcularLinea } from "@/lib/calculo";
import { aNum, lineaValida, pistaLinea, type CampoLinea, type Linea } from "@/lib/cotizacion-editor";
import { formatCLP, formatPrecio } from "@/lib/format";

/** Valor de la opción "Elige un producto…" (sin producto) y de la opción propia de una línea libre. */
export const SIN_PRODUCTO = 0;
const LINEA_LIBRE = -1;

export interface PropsFilaLinea {
  linea: Linea;
  /** Posición visible (1, 2, 3…): rótulos accesibles y número de la línea. */
  numero: number;
  /** Cuántas líneas hay: con una sola no hay nada que mover (sin manilla ni Subir/Bajar). */
  total: number;
  /** Stock del producto de la línea; null = sin dato (no se muestra nada de stock). */
  stock: number | null;
  opciones: readonly OpcionCombo<number>[];
  /** Sin cliente el paso está bloqueado y no se pinta ninguna fila. */
  onProducto: (id: number, valor: number) => void;
  onCampo: (id: number, campo: CampoLinea, valor: string) => void;
  onQuitar: (id: number) => void;
  /** Mueve la línea una posición (-1 arriba, +1 abajo). `origen` es el control que lo pidió, para devolverle el foco. */
  onMover: (id: number, paso: -1 | 1, origen: "manilla" | "subir" | "bajar" | HTMLElement) => void;
  /** Eventos de puntero de la manilla (arrastre). */
  manilla: ManillaLinea;
  /** Mapa de referencias por id (foco, "Revisar", y la Mejora 1: medir y mover). */
  registrar: (id: number, el: HTMLDivElement | null) => void;
}

/**
 * Una línea del detalle (`.ln`). Memoizada: al escribir en una línea, las demás no se vuelven a pintar. Todos sus
 * manejadores reciben el id de la línea, nunca la posición.
 */
export const FilaLinea = memo(function FilaLinea({ linea: l, numero: n, total, stock, opciones, onProducto, onCampo, onQuitar, onMover, manilla, registrar }: PropsFilaLinea) {
  const valida = lineaValida(l);
  const opcionesFila = useMemo(
    () => (l.productoId == null && l.deDocumento && l.codigo ? [...opciones, { value: LINEA_LIBRE, label: l.codigo }] : opciones),
    [opciones, l.productoId, l.deDocumento, l.codigo],
  );
  const precio = aNum(l.valorNeto);
  const desc = aNum(l.descuento);
  const unitario = aCentavos(precio * (1 - desc / 100));
  const totalNeto = calcularLinea({ cantidad: aNum(l.cantidad), valorNeto: precio, descuento: desc }).totalLinea;
  const pista = pistaLinea(l, stock);
  const id = l.id;
  const puedeMover = total > 1;

  return (
    <div
      className="ln"
      data-linea-id={id}
      ref={(el) => registrar(id, el)}
      // Alt+↑ / Alt+↓ desde cualquier campo de la línea (en captura: gana a las flechas del combo de producto sin tocarlo). Con la lista
      // de producto abierta no se actúa: las flechas son de la lista.
      onKeyDownCapture={(e) => {
        if (!puedeMover || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
        const t = e.target as HTMLElement;
        if (t.getAttribute("aria-expanded") === "true") return;
        e.preventDefault();
        e.stopPropagation();
        onMover(id, e.key === "ArrowUp" ? -1 : 1, t.classList.contains("grip") ? "manilla" : t);
      }}
    >
      <div className={puedeMover ? "n" : "n solo"}>
        {puedeMover && (
          <button
            type="button"
            className="grip"
            data-mover="manilla"
            aria-label={`Mover la línea ${n}`}
            aria-describedby="nc-mover-ayuda"
            title="Arrastra para mover la línea (o Alt + ↑ / ↓)"
            onPointerDown={(e) => manilla.alPresionar(id, e)}
            onPointerMove={manilla.alMover}
            onPointerUp={manilla.alSoltar}
            onPointerCancel={manilla.alCancelar}
            onLostPointerCapture={manilla.alCancelar}
            onContextMenu={(e) => e.preventDefault()}
          >
            <Icono nombre="manilla" />
          </button>
        )}
        <span className="num" aria-hidden="true">{n}</span>
      </div>
      <div className="c prod">
        <Combobox<number>
          id={`nc-p-${id}`}
          options={opcionesFila}
          value={l.productoId ?? (opcionesFila !== opciones ? LINEA_LIBRE : SIN_PRODUCTO)}
          onChange={(v) => {
            // La opción de una línea libre no hace nada (como la 'x' de la demo).
            if (v !== LINEA_LIBRE) onProducto(id, v ?? SIN_PRODUCTO);
          }}
          abrirAlEnfocar
          valorVacio={SIN_PRODUCTO}
          ariaLabel={`Producto, línea ${n}`}
        />
        <input
          className="input ln-desc"
          maxLength={200}
          placeholder="Descripción"
          autoComplete="off"
          aria-label={`Descripción, línea ${n}`}
          value={l.descripcion}
          onChange={(e) => onCampo(id, "descripcion", e.target.value)}
        />
        <span className={pista.aviso ? "hint warn" : "hint"}>{pista.texto}</span>
      </div>
      <div className="c qty" data-l="Cantidad">
        <input className="input num" inputMode="decimal" data-f="qty" aria-label={`Cantidad, línea ${n}`} value={l.cantidad} onChange={(e) => onCampo(id, "cantidad", e.target.value)} />
      </div>
      <div className="c price" data-l="Precio base">
        <input className="input num" inputMode="decimal" data-f="price" aria-label={`Precio base neto, línea ${n}`} value={l.valorNeto} onChange={(e) => onCampo(id, "valorNeto", e.target.value)} />
      </div>
      <div className="c disc" data-l="Desc. %">
        <input className="input num" inputMode="decimal" data-f="disc" aria-label={`Descuento en porcentaje, línea ${n}`} value={l.descuento} onChange={(e) => onCampo(id, "descuento", e.target.value)} />
      </div>
      <div className="c unit" data-l="Precio unitario neto"><span className="calc num">{valida ? formatPrecio(unitario) : "—"}</span></div>
      <div className="c tot" data-l="Total neto"><span className="calc num">{valida ? formatCLP(totalNeto) : "—"}</span></div>
      {/* En la tabla: el basurero queda donde lo deja la demo y Subir/Bajar debajo; en tarjeta: Subir, Bajar y basurero en fila. */}
      <div className="acts-ln">
        <button type="button" className="ib del" title="Eliminar línea" aria-label={`Eliminar línea ${n}`} onClick={() => onQuitar(id)}>
          <Icono nombre="eliminar" />
        </button>
        {puedeMover && (
          <>
            {/* aria-disabled y no disabled: el botón recién pulsado no pierde el foco al llegar a la primera/última posición. */}
            <button type="button" className="ib sm" data-mover="subir" title="Subir" aria-label={`Subir la línea ${n}`} aria-disabled={n === 1 || undefined} onClick={() => onMover(id, -1, "subir")}>
              <Icono nombre="flechaArriba" />
            </button>
            <button type="button" className="ib sm" data-mover="bajar" title="Bajar" aria-label={`Bajar la línea ${n}`} aria-disabled={n === total || undefined} onClick={() => onMover(id, 1, "bajar")}>
              <Icono nombre="flechaAbajo" />
            </button>
          </>
        )}
      </div>
    </div>
  );
});
