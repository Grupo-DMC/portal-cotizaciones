import { rutConPuntos } from "@/lib/cliente-avatar";

/**
 * Props de columna de `Tabla` para la celda del RUT: `td.num` sin cortes de línea (`white-space:nowrap`, como la demo;
 * en tarjetas la hoja lo anula a propósito). Úsese como `{ clave: "rut", titulo: "RUT", ...CELDA_RUT, celda: ... }`.
 */
export const CELDA_RUT = { claseCelda: "num", estiloCelda: { whiteSpace: "nowrap" } } as const;

/**
 * RUT con puntos y guion y, si `invalido`, el "!" ámbar (`.rutwarn`, 18 px, ayuda "El dígito verificador no coincide…")
 * del prototipo. `invalido` lo calcula quien lo usa (regla `rutOk` de la demo); aquí no se valida nada.
 */
export function RutCliente({ rut, invalido }: { rut: string; invalido: boolean }) {
  return (
    <>
      {rutConPuntos(rut)}
      {invalido && (
        <span className="rutwarn" title="El dígito verificador no coincide. Revísalo al editar." aria-label="RUT por revisar">
          !
        </span>
      )}
    </>
  );
}
