import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import { Icono, type NombreIcono } from "./icons";

export type VarianteBoton = "primario" | "secundario" | "peligro" | "exito";

/** Clases del prototipo: `.btn.pri`, `.btn.sec`, `.btn.danger`, `.btn.ok` (y `.sm`). */
const CLASES: Record<VarianteBoton, string> = {
  primario: "pri",
  secundario: "sec",
  peligro: "danger",
  exito: "ok",
};

interface Estilo { variante?: VarianteBoton; pequeno?: boolean; icono?: NombreIcono; className?: string; children?: ReactNode }

const clases = ({ variante = "secundario", pequeno, className }: Estilo) =>
  ["btn", CLASES[variante], pequeno && "sm", className].filter(Boolean).join(" ");

/** Botón de acción. Por defecto `type="button"`: solo envía formularios si se pide `type="submit"`. */
export function Boton({ variante, pequeno, icono, className, children, type = "button", ...resto }: Estilo & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={clases({ variante, pequeno, className })} {...resto}>
      {icono && <Icono nombre={icono} />}
      {children}
    </button>
  );
}

export function BotonEnlace({ variante, pequeno, icono, className, children, ...resto }: Estilo & Omit<ComponentProps<typeof Link>, "className">) {
  return (
    <Link className={clases({ variante, pequeno, className })} {...resto}>
      {icono && <Icono nombre={icono} />}
      {children}
    </Link>
  );
}

type PropsIcono = {
  icono: NombreIcono;
  /** Nombre accesible y texto de ayuda, p. ej. "Eliminar documento 21314". */
  etiqueta: string;
  tono?: "peligro" | "exito";
  pequeno?: boolean;
  /** Texto del tooltip si debe ser distinto del nombre accesible (p. ej. etiqueta "Ver ficha de X · Y", titulo "Ver ficha"). */
  titulo?: string;
} & (
  | ({ href?: undefined; descarga?: undefined } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">)
  /** Con `href` es un enlace; con `descarga` baja el archivo (sin navegación del router). */
  | { href: string; descarga?: boolean }
);

/** Botón cuadrado de solo ícono (`.ib`, acciones de fila). `etiqueta` = aria-label; `titulo` = title (por defecto, la etiqueta). */
export function BotonIcono({ icono, etiqueta, titulo, tono, pequeno, ...resto }: PropsIcono) {
  const className = ["ib", pequeno && "sm", tono === "peligro" && "warn", tono === "exito" && "ok"].filter(Boolean).join(" ");
  const comunes = { className, "aria-label": etiqueta, title: titulo ?? etiqueta };
  const contenido = <Icono nombre={icono} />;

  if (resto.href !== undefined) {
    return resto.descarga ? (
      <a {...comunes} href={resto.href} download>{contenido}</a>
    ) : (
      <Link {...comunes} href={resto.href}>{contenido}</Link>
    );
  }
  return (
    <button {...resto} {...comunes} type={resto.type ?? "button"}>
      {contenido}
    </button>
  );
}
