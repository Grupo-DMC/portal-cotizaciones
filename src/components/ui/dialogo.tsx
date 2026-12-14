"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { Icono } from "./icons";

export type AnchoDialogo = "sm" | "md" | "st" | "lg" | "xl" | "doc";

export interface PropsDialogo {
  titulo: ReactNode;
  subtitulo?: ReactNode;
  /** Escape, botón cerrar o clic en el fondo. */
  alCerrar: () => void;
  abierto?: boolean;
  /** sm 440 · md 560 · st 600 · lg 720 · xl 800 · doc 940 px. */
  ancho?: AnchoDialogo;
  /** Controles junto al botón cerrar (p. ej. anterior / siguiente). */
  accionesCabecera?: ReactNode;
  /** Botones del pie. Para enviar un formulario del cuerpo use el atributo `form="id"`. */
  pie?: ReactNode;
  /** Desactivar en formularios para no perder lo escrito con un clic fuera. */
  cerrarAlTocarFondo?: boolean;
  children: ReactNode;
}

/**
 * Diálogo modal sobre `<dialog>` nativo: atrapa el foco, lo devuelve al cerrar y
 * respeta Escape. El control con `data-autofocus` recibe el foco al abrir.
 */
export function Dialogo({ abierto = true, ...props }: PropsDialogo) {
  return abierto ? <DialogoAbierto {...props} /> : null;
}

function DialogoAbierto({
  titulo, subtitulo, alCerrar, ancho = "md", accionesCabecera, pie, cerrarAlTocarFondo = true, children,
}: Omit<PropsDialogo, "abierto">) {
  const ref = useRef<HTMLDialogElement>(null);
  const pulsoEnFondo = useRef(false);
  const tituloId = useId();

  // Efecto de layout: close() debe ejecutarse antes de quitar el nodo para que el foco vuelva a su origen.
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => d.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`modal modal-${ancho}`}
      aria-labelledby={tituloId}
      // Los eventos de un diálogo anidado también llegan aquí: solo se atienden los propios.
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        e.preventDefault();
        alCerrar();
      }}
      onClose={(e) => {
        if (e.target === ref.current && !ref.current.open) alCerrar();
      }}
      onMouseDown={(e) => {
        pulsoEnFondo.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (cerrarAlTocarFondo && pulsoEnFondo.current && e.target === ref.current) alCerrar();
      }}
    >
      <div className="modal-head">
        <div>
          <h2 id={tituloId}>{titulo}</h2>
          {subtitulo && <p className="modal-sub">{subtitulo}</p>}
        </div>
        <div className="modal-head-actions">
          {accionesCabecera}
          <button type="button" className="ib sm" aria-label="Cerrar" title="Cerrar" onClick={alCerrar}>
            <Icono nombre="cerrar" />
          </button>
        </div>
      </div>
      <div className="modal-body">{children}</div>
      {pie && <div className="modal-foot">{pie}</div>}
    </dialog>
  );
}
