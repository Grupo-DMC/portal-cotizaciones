import "server-only";
import type { Repositorios } from "./contratos";
import { repositoriosDemo } from "./demo";
import { repositoriosMssql } from "./mssql";

export type * from "./contratos";

/** Único punto donde se elige la implementación de datos (variable DATA_SOURCE). */
export function repos(): Repositorios {
  const origen = process.env.DATA_SOURCE || (process.env.NODE_ENV === "production" ? "" : "mock");
  if (origen === "mssql") return repositoriosMssql;
  if (origen === "mock") return repositoriosDemo;
  // Falla en cerrado: en producción hay que decirlo, y nunca se sirven datos ficticios cuando se pidió otra fuente.
  throw new Error(`DATA_SOURCE="${origen}" no es válido: use "mssql" o "mock" (ver .env.example).`);
}
