import "server-only";
import { getPool, sql } from "@/server/db/mssql";

/**
 * Ejecución de consultas parametrizadas, dentro o fuera de una transacción.
 * Fuera: cada consulta toma una conexión del pool. Dentro: TODAS van por la conexión de la
 * transacción y de a una (una transacción de mssql no admite peticiones simultáneas, y el
 * código de negocio usa Promise.all).
 */
export interface Param { tipo: sql.ISqlType | (() => sql.ISqlType); valor: unknown }
export type Params = Record<string, Param>;
export type Fila = Record<string, unknown>;

export interface Db {
  q<T = Fila>(texto: string, params?: Params): Promise<T[]>;
  /** Varias sentencias que deben entrar juntas. Si ya hay transacción, se usa esa. */
  atomico<T>(trabajo: (db: Db) => Promise<T>): Promise<T>;
}

/* ------------------------------------------------------------------ Tipos de parámetro */
export const id = (valor: number | null | undefined): Param => ({ tipo: sql.BigInt, valor: valor ?? null });
export const entero = (valor: number | null): Param => ({ tipo: sql.Int, valor });
export const bit = (valor: boolean): Param => ({ tipo: sql.Bit, valor });
export const decimal = (valor: number | null): Param => ({ tipo: sql.Decimal(19, 4), valor });
/** Texto nvarchar; con `max` se recorta al largo de la columna. */
export const texto = (valor: string | null, max?: number): Param => ({
  tipo: sql.NVarChar(sql.MAX),
  valor: valor === null || max === undefined ? valor : valor.slice(0, max),
});
/** Códigos varchar (estados, tipos, RUT): así se usan los índices de esas columnas. */
export const codigo = (valor: string | null, max = 200): Param => ({
  tipo: sql.VarChar(max),
  valor: valor === null ? null : valor.slice(0, max),
});
/**
 * Fechas e instantes viajan como texto ISO ("YYYY-MM-DD" / "YYYY-MM-DDTHH:mm:ss"), tal como los
 * usa la app (hora de Chile sin zona). Así el driver nunca los desplaza. Al leer se usa CONVERT
 * con estilo 23 (fecha) y 126 (instante).
 */
export const fecha = (valor: string | null): Param => ({ tipo: sql.VarChar(19), valor });
export const binario = (valor: Buffer | null): Param => ({ tipo: sql.VarBinary(sql.MAX), valor });
export const json = (valor: unknown): Param => ({ tipo: sql.NVarChar(sql.MAX), valor: JSON.stringify(valor) });

/** bigint llega como texto desde el driver. */
export const num = (v: unknown): number => (v == null ? 0 : Number(v));
export const numONull = (v: unknown): number | null => (v == null ? null : Number(v));

/* ------------------------------------------------------------------------- Ejecución */
const INTERBLOQUEO = 1205;
/** Propio: el turno de escritura se perdió por interbloqueo. */
const TURNO_EN_INTERBLOQUEO = 51101;
const INTENTOS = 3;

function numeroSql(e: unknown): number | undefined {
  const x = e as { number?: number; originalError?: { info?: { number?: number }; number?: number } };
  return x?.number ?? x?.originalError?.info?.number ?? x?.originalError?.number;
}
const esInterbloqueo = (e: unknown) => [INTERBLOQUEO, TURNO_EN_INTERBLOQUEO].includes(numeroSql(e) ?? 0);
const pausa = (intento: number) => new Promise((ok) => setTimeout(ok, 40 * intento + Math.random() * 60));

async function ejecutar<T>(peticion: sql.Request, consulta: string, params: Params): Promise<T[]> {
  for (const [nombre, p] of Object.entries(params)) peticion.input(nombre, p.tipo as sql.ISqlType, p.valor);
  const r = await peticion.query(consulta);
  return (r.recordset ?? []) as unknown as T[];
}

export const dbPool: Db = {
  async q<T>(consulta: string, params: Params = {}) {
    for (let intento = 1; ; intento++) {
      try {
        return await ejecutar<T>((await getPool()).request(), consulta, params);
      } catch (e) {
        // Una sentencia suelta elegida como víctima se deshace entera: repetirla es seguro.
        if (intento >= INTENTOS || !esInterbloqueo(e)) throw e;
        await pausa(intento);
      }
    }
  },
  atomico: (trabajo) => enTransaccion(trabajo),
};

/** Cola sobre la conexión de la transacción. Tras un error no se envía nada más. */
function sobreTransaccion(trx: sql.Transaction) {
  let cola: Promise<unknown> = Promise.resolve();
  let falla: { error: unknown } | null = null;
  const db: Db = {
    q<T>(consulta: string, params: Params = {}) {
      const resultado = cola.then(() => {
        // Si el servidor ya deshizo la transacción, seguir enviando escribiría fuera de ella.
        if (falla) throw falla.error;
        return ejecutar<T>(new sql.Request(trx), consulta, params);
      });
      cola = resultado.catch((error) => {
        falla ??= { error };
      });
      return resultado;
    },
    atomico: (trabajo) => trabajo(db),
  };
  return {
    db,
    esperar: () => cola,
    falla: () => falla,
  };
}

/**
 * Transacción con turno único de escritura (sp_getapplock): las escrituras de la aplicación se
 * hacen de a una, en todas las instancias. Así siguen valiendo las reglas que la demo garantizaba
 * con una cola (comprobar y escribir, una sola casa matriz, un precio por producto y lista, RUT
 * repetido). Ante un interbloqueo se repite completa, con tope.
 */
export async function enTransaccion<T>(trabajo: (db: Db) => Promise<T>): Promise<T> {
  for (let intento = 1; ; intento++) {
    const trx = new sql.Transaction(await getPool());
    await trx.begin();
    const t = sobreTransaccion(trx);
    try {
      await t.db.q(
        `DECLARE @r int;
         EXEC @r = sys.sp_getapplock @Resource = N'cotizaciones.escritura', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
         IF @r = -3 THROW 51101, 'Interbloqueo al esperar el turno de escritura.', 1;
         IF @r < 0 THROW 51100, 'No se obtuvo el turno de escritura.', 1;`,
      );
      const resultado = await trabajo(t.db);
      await t.esperar();
      const falla = t.falla();
      if (falla) throw falla.error;
      await trx.commit();
      return resultado;
    } catch (e) {
      await t.esperar();
      // Si el servidor ya la deshizo, rollback() falla: no hay nada más que hacer.
      await trx.rollback().catch(() => undefined);
      if (intento >= INTENTOS || !esInterbloqueo(e)) throw e;
      await pausa(intento);
    }
  }
}
