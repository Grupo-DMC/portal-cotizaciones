/**
 * Lo que necesita la ventana "Vista documento" del listado: la hoja (la misma del PDF) y el seguimiento
 * (`histHTML` de la demo). Módulo puro: lo arma el servidor y lo pinta el navegador.
 */
import type { EstadoCodigo } from "@/server/data/types";
import type { DocumentoImprimible } from "./documento-imprimible";

export interface MovimientoVista {
  /** "Editó la cotización", "Sin novedad", "Cambió a Aprobada". */
  que: string;
  quien: string;
  /** "YYYY-MM-DDTHH:mm:ss" (hora de Chile, sin zona). */
  cuando: string;
  /** Lo que dijo el cliente; "" si no hay. */
  nota: string;
}

export interface VistaDocumento {
  id: number;
  folio: number;
  estado: EstadoCodigo;
  documento: DocumentoImprimible;
  /** Más reciente primero. No incluye la creación (va aparte en `creada`). */
  movimientos: MovimientoVista[];
  /** Última línea del seguimiento: quién y cuándo se creó. `nota` solo si es un duplicado ("Copia del folio N"). */
  creada: { quien: string; fecha: string; nota: string };
}
