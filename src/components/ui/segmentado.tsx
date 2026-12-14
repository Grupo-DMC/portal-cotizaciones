"use client";

import { useState, type ReactNode } from "react";

export interface OpcionSegmento<V extends string | number> {
  value: V;
  label: ReactNode;
  disabled?: boolean;
}

/**
 * Selector segmentado del prototipo (`.seg` con botones `aria-pressed`).
 * Controlado con `value` + `onChange`, o no controlado con `defaultValue`; con `name` viaja en el formulario.
 * Nombre accesible: `etiqueta` (aria-label) o `aria-labelledby` (id de un `<label id>` visible, como el prototipo).
 */
export function Segmentado<V extends string | number>({
  etiqueta, "aria-labelledby": etiquetadoPor, opciones, value, defaultValue, onChange, name, completo,
}: {
  /** Nombre accesible del grupo (si no se usa `aria-labelledby`). */
  etiqueta?: string;
  /** Id del elemento que rotula el grupo. */
  "aria-labelledby"?: string;
  opciones: readonly OpcionSegmento<V>[];
  value?: V;
  defaultValue?: V;
  onChange?: (v: V) => void;
  name?: string;
  /** Ocupa todo el ancho disponible. */
  completo?: boolean;
}) {
  const [propio, setPropio] = useState(defaultValue);
  const elegido = value !== undefined ? value : propio;

  return (
    <div className={completo ? "seg full" : "seg"} role="group" aria-label={etiquetadoPor ? undefined : etiqueta} aria-labelledby={etiquetadoPor}>
      {opciones.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === elegido}
          disabled={o.disabled}
          onClick={() => {
            setPropio(o.value);
            if (o.value !== elegido) onChange?.(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
      {name && <input type="hidden" name={name} value={elegido ?? ""} />}
    </div>
  );
}
