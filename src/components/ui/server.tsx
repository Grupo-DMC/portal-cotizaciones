/**
 * Piezas de presentación sin estado. Sirven tanto en componentes de servidor como de cliente.
 */
import Link from "next/link";
import { Fragment, useId, type ReactNode } from "react";
import { href, type Params } from "@/lib/urls";
import { datosEstado, nombreEstado } from "@/lib/estados";

export interface Miga { label: string; href?: string }

/** Cabecera de página, con el mismo marcado del prototipo (`div.page-head > div > p.eyebrow + h1 + p.sub`, `div.actions`): migas (o `kicker` simple), título, subtítulo y acciones. */
export function PageHead({ kicker, migas, migaFinalTexto, title, extra, sub, actions }: {
  kicker?: string;
  migas?: readonly Miga[];
  /** La última miga va como texto suelto (sin `<span aria-current>`), como las migas de Comercial en el prototipo. */
  migaFinalTexto?: boolean;
  title: string;
  /** Junto al título, p. ej. una pill con el folio. */
  extra?: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        {migas ? (
          <p className="eyebrow">
            {migas.map((m, i) => (
              <Fragment key={m.label}>
                {i > 0 && <i aria-hidden="true">/</i>}
                {m.href && i < migas.length - 1 ? <Link href={m.href}>{m.label}</Link> : migaFinalTexto && i === migas.length - 1 ? m.label : <span aria-current={i === migas.length - 1 ? "page" : undefined}>{m.label}</span>}
              </Fragment>
            ))}
          </p>
        ) : (
          kicker && <p className="eyebrow">{kicker}</p>
        )}
        {extra ? (
          <div className="page-title">
            <h1>{title}</h1>
            {extra}
          </div>
        ) : (
          <h1>{title}</h1>
        )}
        {sub && <p className="sub">{sub}</p>}
      </div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}

/** Panel blanco con borde (`.panel`). Con `sinRelleno` (`.panel.flush`) el contenido llega a los bordes (tablas, listas). */
export function Panel({ titulo, sub, acciones, sinRelleno, className, children }: {
  titulo?: ReactNode;
  sub?: ReactNode;
  acciones?: ReactNode;
  sinRelleno?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const tituloId = useId();
  return (
    <section className={["panel", sinRelleno && "flush", className].filter(Boolean).join(" ")} aria-labelledby={titulo ? tituloId : undefined}>
      {titulo && (
        <div className="panel-head">
          <div>
            <h2 id={tituloId}>{titulo}</h2>
            {sub && <p className="panel-sub">{sub}</p>}
          </div>
          {acciones}
        </div>
      )}
      {children}
    </section>
  );
}

/** `ok` = estado "OK" del producto (gris, como `gris`); `alto` = stock alto (verde, como `verde`). Cada uno lleva su clase del prototipo. */
export type TonoPill = "ambar" | "verde" | "azul" | "morado" | "rojo" | "rojo-solido" | "gris" | "ok" | "alto";

/** Clase del prototipo para cada tono. */
const CLASE_TONO: Record<TonoPill, string> = {
  ambar: "medio",
  verde: "in",
  azul: "desp",
  morado: "out",
  rojo: "bajo",
  "rojo-solido": "cero",
  gris: "nil",
  ok: "ok",
  alto: "alto",
};

export function Pill({ tono = "gris", sinPunto, children }: { tono?: TonoPill; sinPunto?: boolean; children: ReactNode }) {
  return <span className={`pill ${CLASE_TONO[tono] ?? "nil"}${sinPunto ? " no-dot" : ""}`}>{children}</span>;
}

/**
 * Pill del estado de un documento. Los colores salen del catálogo (`@/lib/estados`) y se pintan en línea sobre la `.pill`
 * (conserva el punto, el tamaño y la tipografía): así se ven igual en el Inicio, el listado, la vista y el PDF.
 * Un código que no esté en el catálogo (datos antiguos) se muestra en gris con su propio código.
 */
export function EstadoPill({ codigo }: { codigo: string }) {
  const estado = datosEstado(codigo);
  if (!estado) return <span className="pill nil">{nombreEstado(codigo)}</span>;
  return <span className="pill" style={{ color: estado.texto, background: estado.fondo }}>{estado.nombre}</span>;
}

/** Nombre anterior de `EstadoPill`. */
export const EstadoChip = EstadoPill;

/** `textoInactivo`: rótulo del estado inactivo ("Desactivado" por defecto; el Maestro de productos usa "Inactivo"). */
export function ActivoChip({ activo, textoInactivo = "Desactivado" }: { activo: boolean; textoInactivo?: string }) {
  return <Pill tono={activo ? "verde" : "gris"}>{activo ? "Activo" : textoInactivo}</Pill>;
}

/** Paginación por URL (listados que paginan en el servidor): pie `.tfoot` que va justo después de `.table-wrap`. */
export function Pager({ base, params, actual, paginas, total, tam }: { base: string; params: Params; actual: number; paginas: number; total: number; tam: number }) {
  const desde = total === 0 ? 0 : (actual - 1) * tam + 1;
  const hasta = Math.min(total, actual * tam);
  const paso = (destino: number, texto: string) =>
    destino >= 1 && destino <= paginas ? (
      <Link className="btn sec" href={href(base, { ...params, pagina: destino })}>{texto}</Link>
    ) : (
      <span className="btn sec" aria-disabled="true">{texto}</span>
    );
  return (
    <div className="tfoot">
      <span>{total === 0 ? "Sin registros" : `Mostrando ${desde}–${hasta} de ${total}`}</span>
      {paginas > 1 && (
        <nav className="pager" aria-label="Paginación">
          {paso(actual - 1, "Anterior")}
          <span><b>{actual}</b> / {paginas}</span>
          {paso(actual + 1, "Siguiente")}
        </nav>
      )}
    </div>
  );
}

export function EstadoVacio({ titulo, accion, children }: { titulo?: string; accion?: ReactNode; children?: ReactNode }) {
  return (
    <div className="empty">
      {titulo && <b>{titulo}</b>}
      {children}
      {accion && <div className="empty-actions">{accion}</div>}
    </div>
  );
}

/** Nombre anterior de `EstadoVacio`. */
export const Vacio = EstadoVacio;

/** Cabecera de filtros (GET): campo de búsqueda + filtros extra. */
export function Filtros({ q, placeholder, children, etiqueta = "Buscar" }: { q?: string; placeholder: string; children?: ReactNode; etiqueta?: string }) {
  return (
    <form method="get" className="filters" role="search">
      <div className="field grow">
        <label htmlFor="q">{etiqueta}</label>
        <input id="q" name="q" type="search" className="input" defaultValue={q ?? ""} placeholder={placeholder} maxLength={80} autoComplete="off" />
      </div>
      {children}
      <button type="submit" className="btn sec">Filtrar</button>
    </form>
  );
}
