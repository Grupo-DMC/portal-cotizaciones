import "server-only";
import { createHash } from "node:crypto";
import { codigo, dbPool, entero } from "@/server/data/repositorios/mssql/conexion";

/**
 * Limitador de intentos de inicio de sesión.
 *
 * Con SQL Server la cuenta vive en `cotizaciones.intento_acceso`, así que vale para todas las
 * instancias (en Vercel hay varias y la memoria no se comparte). En la demo queda en memoria.
 *
 * El intento se cuenta ANTES de verificar la clave, en una sola operación: dos solicitudes
 * simultáneas no pueden pasar ambas por el último intento libre. Si el ingreso resulta bien, se
 * limpia o se devuelve.
 */
const VENTANA_MIN = 15;

interface Contador {
  /** Cuenta un intento. false = la clave está bloqueada (y no se cuenta). */
  reservar(clave: string, maximo: number): Promise<boolean>;
  /** Devuelve el intento reservado (no fue un fallo). */
  devolver(clave: string, maximo: number): Promise<void>;
  /** Borra la cuenta de fallos. */
  limpiar(clave: string): Promise<void>;
}

/* ----------------------------------------------------------------------------- Memoria */
interface Registro { fallos: number; desde: number; bloqueadoHasta: number }
const g = globalThis as unknown as { __dmcRL?: Map<string, Registro> };
const mapa = () => (g.__dmcRL ??= new Map<string, Registro>());

const enMemoria: Contador = {
  async reservar(clave, maximo) {
    const ahora = Date.now();
    const m = mapa();
    // Barrido ocasional para que el mapa no crezca sin límite.
    if (m.size > 5000) for (const [k, v] of m) if (ahora - v.desde > VENTANA_MIN * 60_000) m.delete(k);
    let r = m.get(clave);
    if (r && r.bloqueadoHasta > ahora) return false;
    if (!r || ahora - r.desde > VENTANA_MIN * 60_000) m.set(clave, (r = { fallos: 0, desde: ahora, bloqueadoHasta: 0 }));
    r.fallos += 1;
    if (r.fallos >= maximo) r.bloqueadoHasta = ahora + VENTANA_MIN * 60_000;
    return true;
  },
  async devolver(clave, maximo) {
    const r = mapa().get(clave);
    if (!r) return;
    r.fallos = Math.max(0, r.fallos - 1);
    if (r.fallos < maximo) r.bloqueadoHasta = 0;
  },
  async limpiar(clave) {
    mapa().delete(clave);
  },
};

/* -------------------------------------------------------------------------- SQL Server */
// Se guarda la huella y no lo escrito: en la casilla de usuario puede terminar una contraseña.
const huella = (clave: string) => codigo(createHash("sha256").update(clave).digest("hex"), 64);

const enBaseDeDatos: Contador = {
  async reservar(clave, maximo) {
    const [r] = await dbPool.q<{ permitido: boolean }>(
      `SET NOCOUNT ON; SET XACT_ABORT ON;
       DECLARE @ahora datetime2(0) = SYSUTCDATETIME(), @permitido bit = 1, @desde datetime2(0), @fallos int, @hasta datetime2(0);
       BEGIN TRAN;
       SELECT @desde = desde, @fallos = fallos, @hasta = bloqueado_hasta
         FROM cotizaciones.intento_acceso WITH (UPDLOCK, HOLDLOCK) WHERE clave = @clave;
       IF @desde IS NULL
         INSERT INTO cotizaciones.intento_acceso (clave, fallos, desde, bloqueado_hasta)
         VALUES (@clave, 1, @ahora, CASE WHEN 1 >= @max THEN DATEADD(minute, ${VENTANA_MIN}, @ahora) END);
       ELSE IF @hasta > @ahora
         SET @permitido = 0;
       ELSE
       BEGIN
         IF @desde < DATEADD(minute, -${VENTANA_MIN}, @ahora) SELECT @desde = @ahora, @fallos = 0;
         UPDATE cotizaciones.intento_acceso
            SET fallos = @fallos + 1, desde = @desde,
                bloqueado_hasta = CASE WHEN @fallos + 1 >= @max THEN DATEADD(minute, ${VENTANA_MIN}, @ahora) END
          WHERE clave = @clave;
       END;
       COMMIT;
       SELECT @permitido AS permitido;`,
      { clave: huella(clave), max: entero(maximo) },
    );
    return !!r.permitido;
  },
  async devolver(clave, maximo) {
    await dbPool.q(
      `UPDATE cotizaciones.intento_acceso
          SET fallos = CASE WHEN fallos > 0 THEN fallos - 1 ELSE 0 END,
              bloqueado_hasta = CASE WHEN fallos - 1 < @max THEN NULL ELSE bloqueado_hasta END
        WHERE clave = @clave;`,
      { clave: huella(clave), max: entero(maximo) },
    );
  },
  async limpiar(clave) {
    await dbPool.q(`UPDATE cotizaciones.intento_acceso SET fallos = 0, bloqueado_hasta = NULL WHERE clave = @clave;`, { clave: huella(clave) });
  },
};

const contador = () => (process.env.DATA_SOURCE === "mssql" ? enBaseDeDatos : enMemoria);

export const reservar = (clave: string, maximo: number) => contador().reservar(clave, maximo);
export const devolver = (clave: string, maximo: number) => contador().devolver(clave, maximo);
export const limpiar = (clave: string) => contador().limpiar(clave);
