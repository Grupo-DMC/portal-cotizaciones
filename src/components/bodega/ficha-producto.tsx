"use client";

import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { Boton, BotonEnlace, BotonIcono } from "@/components/ui/button";
import { Icono } from "@/components/ui/icons";
import { Pill } from "@/components/ui/server";
import { formatNum } from "@/lib/format";
import { nivelStock } from "@/server/data/types";
import { ETIQUETA_NIVEL } from "./nivel-stock";
import type { FilaProducto } from "./productos-vista";

/**
 * Ficha de producto del prototipo: `<dialog class="dlg">` propio (540 px, sin animación) que se abre con `showModal()`.
 * Debe renderizarse dentro de `div#p-prod`: las reglas `#p-prod .dlg…` lo alcanzan aunque el diálogo quede en la capa superior.
 *
 * - `lista`: la lista filtrada y ordenada COMPLETA (no solo la página de la tabla); `indice`: posición del producto abierto
 *   en esa lista, o -1 si la ficha está cerrada.
 * - `alCambiar(i)`: anterior / siguiente (botones y flechas ← → del teclado); `alCerrar()`: Esc, clic en el fondo, "Cerrar ficha".
 */
export function FichaProducto({
  lista, indice, alCambiar, alCerrar,
}: {
  lista: readonly FilaProducto[];
  indice: number;
  alCambiar: (indice: number) => void;
  alCerrar: () => void;
}) {
  const dlg = useRef<HTMLDialogElement>(null);
  const abierta = indice >= 0 && indice < lista.length;
  const p = abierta ? lista[indice] : null;
  const primero = indice <= 0;
  const ultimo = indice >= lista.length - 1;

  // Abre/cierra el diálogo nativo y, tras abrir y tras cada navegación, mantiene el foco dentro (`keepFocus` del prototipo):
  // si el botón enfocado quedó desactivado (primero/último) o el foco está fuera, pasa a "Cerrar ficha" para que las flechas sigan funcionando.
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (!abierta) {
      if (d.open) d.close();
      return;
    }
    if (!d.open) d.showModal();
    const a = document.activeElement as HTMLElement | null;
    if (!a || !d.contains(a) || (a as HTMLButtonElement).disabled) d.querySelector<HTMLElement>(".btn.pri")?.focus();
  }, [abierta, indice]);

  function alTeclear(e: KeyboardEvent<HTMLDialogElement>) {
    if (e.key === "ArrowLeft" && !primero) {
      e.preventDefault();
      alCambiar(indice - 1);
    } else if (e.key === "ArrowRight" && !ultimo) {
      e.preventDefault();
      alCambiar(indice + 1);
    }
  }
  // Clic en el fondo (el propio <dialog>, que no tiene relleno): cierra.
  const alPulsar = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) alCerrar();
  };

  return (
    <dialog ref={dlg} className="dlg" id="prod-dlg" aria-labelledby="prod-dlg-t" onKeyDown={alTeclear} onClick={alPulsar} onClose={alCerrar}>
      {p && (
        <>
          <div className="dlg-head">
            <h2 id="prod-dlg-t">Ficha de producto</h2>
            <div className="hd-r">
              <span className="cnt num">{indice + 1} de {lista.length}</span>
              <BotonIcono pequeno icono="chevronIzquierda" etiqueta="Producto anterior" titulo="Anterior (←)" disabled={primero} onClick={() => alCambiar(indice - 1)} />
              <BotonIcono pequeno icono="chevronDerecha" etiqueta="Producto siguiente" titulo="Siguiente (→)" disabled={ultimo} onClick={() => alCambiar(indice + 1)} />
              <BotonIcono pequeno icono="cerrar" etiqueta="Cerrar ficha" titulo="Cerrar" onClick={alCerrar} />
            </div>
          </div>

          <div className="f-top">
            <div className="ph" aria-hidden="true"><Icono nombre="producto" /></div>
            <div>
              <p className="f-code">{p.codigo}</p>
              <p className="f-desc">{p.descripcion}</p>
              <div className="f-tags">
                <Pill tono={p.activo ? "verde" : "gris"}>{p.activo ? "Activo" : "Inactivo"}</Pill>
                {p.stock !== null && <span className={`pill ${nivelStock(p.stock)}`}>{ETIQUETA_NIVEL[nivelStock(p.stock)]}</span>}
              </div>
            </div>
          </div>

          <dl className="f-grid">
            <div><dt>Código</dt><dd>{p.codigo}</dd></div>
            <div><dt>Descripción</dt><dd>{p.descripcion}</dd></div>
            <div><dt>Cantidad</dt><dd>{p.cantidad}</dd></div>
            <div><dt>Formato</dt><dd>{p.formato}</dd></div>
            <div><dt>Familia</dt><dd>{p.familia}</dd></div>
            <div><dt>Subfamilia</dt><dd className={p.subfamilia ? undefined : "mut"}>{p.subfamilia || "Sin subfamilia"}</dd></div>
            <div><dt>Estado</dt><dd>{p.estado}</dd></div>
            <div><dt>Activo</dt><dd>{p.activo ? "Activo" : "Inactivo"}</dd></div>
            {p.stock !== null && <div><dt>Stock actual</dt><dd>{formatNum(p.stock)} unidades</dd></div>}
          </dl>

          <div className="dlg-foot">
            <BotonEnlace variante="secundario" href={`/bodega/movimientos?producto=${p.id}`} hidden={p.stock === null} onClick={alCerrar}>
              Ver movimientos
            </BotonEnlace>
            <Boton variante="primario" onClick={alCerrar}>Cerrar ficha</Boton>
          </div>
        </>
      )}
    </dialog>
  );
}
