/**
 * Lo que es de ESTE equipo y no de la cuenta: avisos del navegador y sonido (localStorage), el
 * permiso del navegador y la emisión de ambos.
 */
import type { ItemBandeja } from "@/lib/notificaciones";

const CLAVE = "dmc-notif-equipo";
export const SIN_PERMISO =
  "El navegador no dio permiso para mostrar avisos. Permítelos en los ajustes del sitio y vuelve a marcar la casilla.";
const SIN_SOPORTE = "Este navegador no permite avisos en pantalla.";

export interface Equipo { desk: boolean; sound: boolean }

export function leerEquipo(): Equipo {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) ?? "null") as Partial<Equipo> | null;
    return { desk: !!g?.desk, sound: !!g?.sound };
  } catch {
    return { desk: false, sound: false };
  }
}
export function guardarEquipo(e: Equipo) {
  try { localStorage.setItem(CLAVE, JSON.stringify(e)); } catch { /* almacenamiento bloqueado */ }
}

const soportados = () => "Notification" in window && window.isSecureContext;
export const avisosPermitidos = () => soportados() && Notification.permission === "granted";

/** Hay sonido activado, o aviso del navegador activado y permitido. */
export function equipoQuiereAvisos() {
  const e = leerEquipo();
  return e.sound || (e.desk && avisosPermitidos());
}

/** Pide el permiso si hace falta. Devuelve "" si quedó concedido o el motivo para mostrar. */
export async function pedirPermiso(): Promise<string> {
  if (!soportados()) return SIN_SOPORTE;
  const permiso = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  return permiso === "granted" ? "" : SIN_PERMISO;
}

function ding() {
  try {
    const audio = new AudioContext();
    const oscilador = audio.createOscillator();
    const volumen = audio.createGain();
    oscilador.frequency.value = 880;
    volumen.gain.setValueAtTime(0.12, audio.currentTime);
    volumen.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.35);
    oscilador.connect(volumen);
    volumen.connect(audio.destination);
    oscilador.start();
    oscilador.stop(audio.currentTime + 0.36);
    oscilador.onended = () => void audio.close();
  } catch { /* sin audio */ }
}

/** Sonido y aviso del navegador para lo recién llegado de nivel "Avisar", si el equipo los activó. */
export function emitirAvisos(llegadas: ItemBandeja[]) {
  const equipo = leerEquipo();
  if (equipo.sound) ding();
  if (!equipo.desk || !avisosPermitidos()) return;
  for (const n of llegadas.slice(0, 5)) {
    const cuerpo = [n.sistema ? "" : n.actor, n.verbo, n.referencia, n.detalle].filter(Boolean).join(" ");
    // `tag`: con la app en dos pestañas no se duplica. Algunos celulares no admiten este constructor.
    try { new Notification("Cotizaciones DMC", { body: cuerpo, tag: `dmc-${n.id}` }); } catch { /* no admitido */ }
  }
}
