import "server-only";
import type { Repositorios } from "../contratos";
import { dbPool, enTransaccion, type Db } from "./conexion";
import { operativos } from "./documentos";
import { maestros } from "./maestros";

/** Implementación SQL Server sobre el esquema `cotizaciones` (ver docs/PRODUCCION.md). */
const sobre = (db: Db) => ({ ...maestros(db), ...operativos(db) });

export const repositoriosMssql: Repositorios = {
  ...sobre(dbPool),
  transaccion: (trabajo) =>
    enTransaccion((db) =>
      trabajo({
        ...sobre(db),
        transaccion: () => Promise.reject(new Error("No se pueden anidar transacciones.")),
      }),
    ),
};
