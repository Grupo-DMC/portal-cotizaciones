"use client";

import { useId, useLayoutEffect, useRef, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Icono } from "./icons";

/**
 * `<dialog class="dlg w1|w2|w3|w5">` del prototipo (Clientes, Sucursales y Documentos), con su HTML y clases exactas.
 *
 * ÁMBITO: la hoja del prototipo acota `.dlg*` por pantalla. Este componente debe renderizarse DENTRO de uno de esos
 * ámbitos. Un `<dialog>` abierto con `showModal()` va a la capa superior, pero sigue siendo descendiente de su ámbito
 * en el DOM, así que el selector lo alcanza.
 *  - Comercial: la página con `id="p-cli"` / `id="p-suc"`.
 *  - Documentos: la página entera va en `<div className="page" id="p-docs">` (listado) o `id="p-new"` (editor), y
 *    las ventanas van dentro, sin nada más. `w5` (600 px) solo existe en estos dos ámbitos.
 *  - Las ventanas de Comercial abiertas desde el editor (ClienteDialogo, SucursalDialogo) van además dentro de
 *    `<div className="cli-scope suc-scope" style={{ display: "contents" }}>` (sin `contents` la caja vacía
 *    agregaría un hueco a la rejilla de la página).
 *
 * Como el `<dialog>` nativo de la demo: sin animación, sin bloquear el scroll de la página, Escape cierra sin avisar
 * (descarta lo escrito), el foco vuelve al elemento que lo tenía al abrir. Mientras `abierto` es falso no se pinta
 * contenido, así que cada apertura empieza con el estado limpio.
 *
 * Estructura: `titulo` pinta la cabecera (`.dlg-head`: `h2` + botón X `ib sm`); lo demás va en `children`, normalmente
 * `DlgCuerpo` y `DlgPie`, o contenido propio (la lista de precios no usa `.dlg-body`). Con `alEnviar` todo (cabecera
 * incluida) queda dentro de un `<form novalidate>`, hijo directo del `<dialog>`, como el formulario de la demo.
 */
export interface PropsDialogoDlg {
  abierto: boolean;
  /** Escape, botón X, clic en el fondo (solo con `cerrarAlTocarFondo`) o `<form method="dialog">`. */
  alCerrar: () => void;
  /** w1 720 px · w2 800 px · w3 440 px · w5 600 px · sin valor 560 px (todos con `calc(100vw - 32px)` como máximo). */
  ancho?: "w1" | "w2" | "w3" | "w5";
  /** Estilo del `<dialog>`: la demo lo usa para la vista del documento (`width: "min(940px,calc(100vw - 32px))"`). */
  estilo?: CSSProperties;
  titulo?: ReactNode;
  /** A la derecha del título (la pill del estado): ambos quedan en `div.hd-l`. Solo en Documentos. */
  juntoAlTitulo?: ReactNode;
  /** `id` del título (`aria-labelledby`); si falta se genera uno. En la confirmación apunta al `h2.ask-t`. */
  idTitulo?: string;
  /** Nombre accesible del botón X: "Cerrar ficha", "Cerrar sin guardar"… (el `title` es siempre "Cerrar"). */
  etiquetaCerrar?: string;
  /** Clic en el fondo: la demo solo lo hace en la ficha, la lista de precios y la confirmación. */
  cerrarAlTocarFondo?: boolean;
  /** Selector del control que recibe el foco al abrir (RUT, Nombre, filtro, botón de acción…). Sin él, el navegador elige el primero. */
  autoFocus?: string;
  id?: string;
  /** Con él, cabecera y contenido van dentro de `<form novalidate onSubmit>`. */
  alEnviar?: (e: FormEvent<HTMLFormElement>) => void;
  /** `id` del `<form>` (solo con `alEnviar`). */
  idFormulario?: string;
  children?: ReactNode;
}

export function DialogoDlg({
  abierto, alCerrar, ancho, estilo, titulo, juntoAlTitulo, idTitulo, etiquetaCerrar = "Cerrar", cerrarAlTocarFondo = false,
  autoFocus, id, alEnviar, idFormulario, children,
}: PropsDialogoDlg) {
  const ref = useRef<HTMLDialogElement>(null);
  const idInterno = useId();
  const tituloId = idTitulo ?? idInterno;
  const pulsoEnFondo = useRef(false);
  // Valores recientes para el efecto y los manejadores, sin volver a abrir el diálogo al cambiar.
  const estado = useRef({ abierto, autoFocus });
  useLayoutEffect(() => {
    estado.current = { abierto, autoFocus };
  });

  // Layout: `close()` debe correr antes de quitar el contenido para que el navegador devuelva el foco a su origen.
  useLayoutEffect(() => {
    const d = ref.current;
    if (!d || !abierto) return;
    const origen = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!d.open) d.showModal();
    if (estado.current.autoFocus) d.querySelector<HTMLElement>(estado.current.autoFocus)?.focus();
    return () => {
      if (d.open) d.close();
      // Si el origen sigue en el documento y el navegador no le devolvió el foco, se lo devolvemos.
      if (origen?.isConnected && (!document.activeElement || document.activeElement === document.body)) origen.focus();
    };
  }, [abierto]);

  const cabecera = titulo !== undefined && (
    <div className="dlg-head">
      {juntoAlTitulo ? (
        <div className="hd-l">
          <h2 id={tituloId}>{titulo}</h2>
          {juntoAlTitulo}
        </div>
      ) : (
        <h2 id={tituloId}>{titulo}</h2>
      )}
      <button type="button" className="ib sm" aria-label={etiquetaCerrar} title="Cerrar" onClick={alCerrar}>
        <Icono nombre="cerrar" />
      </button>
    </div>
  );
  const contenido = abierto && (
    <>
      {cabecera}
      {children}
    </>
  );

  return (
    <dialog
      ref={ref}
      id={id}
      className={ancho ? `dlg ${ancho}` : "dlg"}
      style={estilo}
      aria-labelledby={tituloId}
      // Los eventos de un diálogo anidado también llegan aquí: solo se atienden los propios.
      onCancel={(e) => {
        if (e.target !== ref.current) return;
        // El cierre lo decide el dueño del estado: así el `<dialog>` y `abierto` no se desfasan.
        e.preventDefault();
        alCerrar();
      }}
      onClose={(e) => {
        if (e.target === ref.current && estado.current.abierto) alCerrar();
      }}
      onMouseDown={(e) => {
        pulsoEnFondo.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (cerrarAlTocarFondo && pulsoEnFondo.current && e.target === ref.current) alCerrar();
      }}
    >
      {alEnviar ? (
        <form id={idFormulario} noValidate onSubmit={alEnviar}>
          {contenido}
        </form>
      ) : (
        contenido
      )}
    </dialog>
  );
}

/**
 * `div.dlg-body`. `estilo`: p. ej. `{ padding: 0 }` (ficha) o `{ padding: "24px 24px 8px" }` (confirmación), como la demo.
 * `clase`: clase extra ("vbody" en la vista del documento, "st-form" en Actualizar estado).
 */
export function DlgCuerpo({ children, estilo, clase }: { children: ReactNode; estilo?: CSSProperties; clase?: string }) {
  return <div className={clase ? `dlg-body ${clase}` : "dlg-body"} style={estilo}>{children}</div>;
}

/**
 * `div.dlg-foot`: `nota` a la izquierda (o un `<span>` vacío) y los botones en `div.grp` a la derecha.
 * `crudo`: pinta `children` tal cual dentro del pie (la ficha pone su `.grp` y el botón "Cerrar ficha" como hermanos).
 * `sinBorde`: quita la línea superior (confirmación).
 */
export function DlgPie({
  nota, crudo, sinBorde, children,
}: {
  nota?: ReactNode;
  crudo?: boolean;
  sinBorde?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="dlg-foot" style={sinBorde ? { border: 0 } : undefined}>
      {crudo ? (
        children
      ) : (
        <>
          {nota ?? <span />}
          <div className="grp">{children}</div>
        </>
      )}
    </div>
  );
}
