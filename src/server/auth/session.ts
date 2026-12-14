import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const COOKIE_SESION = "dmc_session";
const DURACION_SEG = 8 * 60 * 60; // 8 horas
const DURACION_RECORDADA_SEG = 7 * 24 * 60 * 60; // "Mantener sesión": 7 días

function secreto(): string {
  const v = process.env.SESSION_SECRET;
  if (v && v.length >= 32) return v;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET debe definirse (mínimo 32 caracteres) en producción.");
  }
  return "dmc-clave-solo-para-desarrollo-local-no-usar-en-produccion";
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const firma = (datos: string) => createHmac("sha256", secreto()).update(datos).digest();

/** Huella corta de la clave: cambiar la contraseña invalida las sesiones abiertas. */
export const huellaClave = (claveHash: string) => createHash("sha256").update(claveHash).digest("base64url").slice(0, 10);

/** `sid`: identificador al azar de este inicio de sesión (cada ingreso tiene uno nuevo). Falta en las cookies anteriores. */
interface Carga { uid: number; exp: number; h: string; sid?: string }

export function firmarSesion(uid: number, claveHash: string, duracion = DURACION_SEG): string {
  const carga: Carga = { uid, exp: Math.floor(Date.now() / 1000) + duracion, h: huellaClave(claveHash), sid: randomBytes(9).toString("base64url") };
  const cuerpo = b64(JSON.stringify(carga));
  return `${cuerpo}.${b64(firma(cuerpo))}`;
}

export function leerSesion(token: string | undefined): Carga | null {
  if (!token) return null;
  const [cuerpo, sig, ...resto] = token.split(".");
  if (!cuerpo || !sig || resto.length) return null;
  const esperada = firma(cuerpo);
  let recibida: Buffer;
  try { recibida = Buffer.from(sig, "base64url"); } catch { return null; }
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) return null;
  try {
    const c = JSON.parse(Buffer.from(cuerpo, "base64url").toString()) as Carga;
    if (typeof c.uid !== "number" || typeof c.exp !== "number" || c.exp < Date.now() / 1000) return null;
    return c;
  } catch { return null; }
}

/**
 * Identificador PÚBLICO del inicio de sesión, para que el navegador sepa si ya mostró algo "una vez por ingreso" (el
 * recordatorio de seguimiento). Es un hash de `sid`: no sirve para nada más y no revela la cookie, que es httpOnly.
 */
export const idPublicoDeSesion = (c: Carga) => createHash("sha256").update(`${c.sid ?? c.exp}:${c.uid}`).digest("base64url").slice(0, 12);

export async function crearCookieSesion(uid: number, claveHash: string, mantener = false) {
  // La cookie y la firma vencen a la vez.
  const duracion = mantener ? DURACION_RECORDADA_SEG : DURACION_SEG;
  (await cookies()).set(COOKIE_SESION, firmarSesion(uid, claveHash, duracion), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: duracion,
  });
}

export async function borrarCookieSesion() {
  (await cookies()).delete(COOKIE_SESION);
}
