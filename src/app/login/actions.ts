"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { crearCookieSesion, borrarCookieSesion } from "@/server/auth/session";
import { hashSenuelo, verifyPassword } from "@/server/auth/password";
import { devolver, limpiar, reservar } from "@/server/auth/rate-limit";
import { rutaSegura } from "@/server/auth/dal";
import { rolPorId, usuarioPorIdentificador } from "@/server/data/queries";
import { solicitarRecuperacion } from "@/server/data/commands";
import { normalizarIdentificador } from "@/lib/identificador";

// Las dos acciones reciben FormData a propósito: en desarrollo Next escribe en la terminal los
// argumentos de cada Server Action, y un objeto plano dejaría la contraseña a la vista.

const identificador = z.string().trim().min(1).max(120);
const esquemaIngreso = z.object({
  user: identificador,
  password: z.string().min(1).max(200),
  remember: z.literal("on").optional(),
  next: z.string().max(300).optional().catch(undefined),
});

const CREDENCIALES = "Usuario o contraseña incorrectos.";
const BLOQUEO = "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.";
const FALLA = "No pudimos iniciar sesión. Inténtalo nuevamente en unos minutos.";

const LIMITE_CUENTA = 5;
const LIMITE_IP = 30;

export type ResultadoIngreso = { ok: true; destino: string } | { ok: false; error: string };

/** Detrás de un proxy de confianza (Vercel la sobrescribe), x-forwarded-for trae la IP real del cliente. */
async function ipCliente() {
  return ((await headers()).get("x-forwarded-for") ?? "local").split(",")[0].trim();
}

export async function iniciarSesion(fd: FormData): Promise<ResultadoIngreso> {
  const r = esquemaIngreso.safeParse(Object.fromEntries(fd));
  if (!r.success) return { ok: false, error: CREDENCIALES };
  const { user, password, remember, next } = r.data;

  try {
    const claveDato = `dato:${normalizarIdentificador(user)}`;
    const claveIp = `ip:${await ipCliente()}`;
    const usuario = await usuarioPorIdentificador(user);
    // Un rol inactivo ("Sin acceso") no entra: si no, la sesión rebotaría de vuelta al login.
    const conAcceso = !!usuario?.activo && !!(await rolPorId(usuario.rolId))?.activo;

    // Cada intento se cuenta antes de verificar la clave (ver rate-limit.ts).
    if (!(await reservar(claveIp, LIMITE_IP))) return { ok: false, error: BLOQUEO };
    if (!(await reservar(claveDato, LIMITE_CUENTA))) {
      await devolver(claveIp, LIMITE_IP);
      return { ok: false, error: BLOQUEO };
    }
    // Además del límite por lo escrito, uno por cuenta: alternar usuario, RUT y correo no da más intentos.
    // Su bloqueo responde como una clave errada, para no revelar que esos datos son de la misma persona.
    const claveCuenta = usuario ? `cuenta:${usuario.id}` : null;
    const cuentaPermitida = claveCuenta === null || (await reservar(claveCuenta, LIMITE_CUENTA));

    // Se verifica siempre un hash (real o señuelo) para no revelar por tiempo si el usuario existe.
    const claveOk = verifyPassword(password, usuario?.claveHash || hashSenuelo());

    if (!usuario || !claveOk || !conAcceso || !cuentaPermitida) return { ok: false, error: CREDENCIALES };

    await limpiar(claveDato);
    await limpiar(`cuenta:${usuario.id}`);
    await devolver(claveIp, LIMITE_IP);
    await crearCookieSesion(usuario.id, usuario.claveHash, remember === "on");
    // No se usa redirect(): la pantalla muestra "Acceso correcto" y luego navega.
    return { ok: true, destino: rutaSegura(next) ?? "/inicio" };
  } catch (e) {
    console.error("Inicio de sesión:", e instanceof Error ? e.message : e);
    return { ok: false, error: FALLA };
  }
}

/** true = se puede mostrar el mensaje de "si existe una cuenta…"; false = no se pudo enviar. */
export async function recuperarClave(fd: FormData): Promise<boolean> {
  const r = identificador.safeParse(fd.get("user"));
  if (!r.success) return false;
  try {
    // Cuenta solicitudes, exista o no la cuenta.
    if (!(await reservar(`recuperar:${await ipCliente()}`, 10))) return false;
    return await solicitarRecuperacion(normalizarIdentificador(r.data));
  } catch (e) {
    console.error("Recuperar contraseña:", e instanceof Error ? e.message : e);
    return false;
  }
}

export async function cerrarSesion() {
  await borrarCookieSesion();
  redirect("/login");
}
