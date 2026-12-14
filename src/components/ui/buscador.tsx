import type { InputHTMLAttributes } from "react";
import { Icono } from "./icons";

/**
 * Buscador del prototipo: `.field > label + .search > Icono buscar + input.input[type=search]`
 * (la lupa, a 14 px del borde, la posiciona la hoja del prototipo).
 *
 * Props: `id` y `etiqueta` (obligatorios; el label va con `htmlFor`), `placeholder`, y el resto de atributos
 * de `<input>` (`value`/`onChange` para controlarlo, `name`, `defaultValue`...). `autoComplete="off"` por defecto.
 * Sirve en componentes de servidor y de cliente (no usa estado).
 */
export function Buscador({
  id, etiqueta, className, ...resto
}: { id: string; etiqueta: string; className?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "type" | "className">) {
  return (
    <div className={className ? `field ${className}` : "field"}>
      <label htmlFor={id}>{etiqueta}</label>
      <div className="search">
        <Icono nombre="buscar" />
        <input id={id} className="input" type="search" autoComplete="off" {...resto} />
      </div>
    </div>
  );
}
