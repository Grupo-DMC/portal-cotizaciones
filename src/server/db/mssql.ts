import "server-only";
import sql from "mssql";

/**
 * Conexión a SQL Server (un solo pool por instancia del servidor, reutilizado entre peticiones).
 *
 * Variables de entorno (nunca en el repositorio):
 *   DB_SERVER (equipo o "equipo\instancia"), DB_NAME, DB_USER, DB_PASSWORD
 *   DB_PORT (1433; no se usa si DB_SERVER trae instancia)
 *   DB_ENCRYPT (true)            → TLS; en Vercel es obligatorio
 *   DB_TRUST_CERT (false)        → true solo en desarrollo con certificados autofirmados
 *   DB_TLS_SERVERNAME, DB_CA_CERT → para validar un certificado propio sin desactivar la validación
 *   DB_POOL_MAX                  → conexiones por instancia (5 en Vercel, 10 en un servidor propio)
 *
 * Toda consulta debe ser parametrizada. Nunca concatenar valores del usuario en el texto SQL.
 */
const g = globalThis as unknown as { __dmcPool?: Promise<sql.ConnectionPool> };

function config(): sql.config {
  const { DB_SERVER, DB_NAME, DB_USER, DB_PASSWORD, DB_TLS_SERVERNAME, DB_CA_CERT, VERCEL } = process.env;
  if (!DB_SERVER || !DB_NAME || !DB_USER || !DB_PASSWORD) {
    throw new Error("Faltan variables de entorno de base de datos (DB_SERVER, DB_NAME, DB_USER, DB_PASSWORD).");
  }
  const [server, instanceName] = DB_SERVER.trim().split("\\");
  const encrypt = process.env.DB_ENCRYPT !== "false";
  // En Vercel la conexión cruza internet: sin TLS no se conecta.
  if (VERCEL && !encrypt) throw new Error("DB_ENCRYPT=false no está permitido en Vercel: la conexión cruza internet.");
  const enServerless = !!VERCEL;
  return {
    server,
    database: DB_NAME,
    user: DB_USER,
    password: DB_PASSWORD,
    ...(instanceName ? {} : { port: Number(process.env.DB_PORT) || 1433 }),
    options: {
      encrypt,
      trustServerCertificate: process.env.DB_TRUST_CERT === "true",
      ...(instanceName ? { instanceName } : {}),
      ...(DB_TLS_SERVERNAME ? { serverName: DB_TLS_SERVERNAME } : {}),
      // Certificado raíz propio (PEM). Admite "\n" escritos como texto.
      ...(DB_CA_CERT ? { cryptoCredentialsDetails: { ca: DB_CA_CERT.replace(/\\n/g, "\n") } } : {}),
    },
    // Serverless: pocas conexiones, ninguna fija y se sueltan pronto (la instancia puede quedar suspendida).
    pool: {
      max: Number(process.env.DB_POOL_MAX) || (enServerless ? 5 : 10),
      min: 0,
      idleTimeoutMillis: enServerless ? 5000 : 30000,
    },
    connectionTimeout: 15000,
    requestTimeout: 20000,
  };
}

function conectar(): Promise<sql.ConnectionPool> {
  const pool = new sql.ConnectionPool(config());
  // Sin este manejador, un error de fondo del pool tumbaría el proceso.
  pool.on("error", (e: Error) => console.error("SQL Server (pool):", e.message));
  const promesa = pool.connect().catch((e) => {
    g.__dmcPool = undefined;
    throw e;
  });
  g.__dmcPool = promesa;
  return promesa;
}

export async function getPool(): Promise<sql.ConnectionPool> {
  const actual = g.__dmcPool;
  if (!actual) return conectar();
  const pool = await actual;
  if (pool.connected) return pool;
  // El pool quedó cerrado o roto: se arma otro.
  if (g.__dmcPool === actual) g.__dmcPool = undefined;
  return g.__dmcPool ?? conectar();
}

export { sql };
