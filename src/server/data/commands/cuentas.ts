import "server-only";
import { esModoDemo } from "@/server/auth/demo";

/**
 * Solicitud de recuperación de contraseña. Devuelve si se puede decir al usuario que fue recibida.
 * El resultado NUNCA depende de que la cuenta exista, para no revelar quién está registrado.
 *
 * Todavía no hay servicio de correo: en demostración no se envía nada y fuera de ella se responde
 * false, así la pantalla no afirma que envió algo.
 *
 * Para conectarlo: buscar con usuarioPorIdentificador(identificador); solo si existe y está activo,
 * generar un enlace de un solo uso con vencimiento y enviarlo a su correo (fuera del tiempo de
 * respuesta, para que no delate la existencia de la cuenta). Devolver true en todos los casos.
 */
export async function solicitarRecuperacion(identificador: string): Promise<boolean> {
  return identificador !== "" && esModoDemo();
}
