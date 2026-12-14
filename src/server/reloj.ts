import "server-only";

/**
 * Reloj de la aplicación: el ÚNICO lugar que decide qué día es "hoy".
 * Usa la hora de Chile (no la del servidor) y admite un desfase en días para el modo demo
 * ("pasar 3 días"). No afecta a las sesiones ni al límite de intentos, que usan la hora real.
 */
const ZONA = "America/Santiago";
const g = globalThis as unknown as { __dmcReloj?: { desfaseDias: number } };
const estado = () => (g.__dmcReloj ??= { desfaseDias: 0 });

const formato = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

function enChile(d: Date): string {
  const p = Object.fromEntries(formato.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}

const ahoraDate = () => new Date(Date.now() + estado().desfaseDias * 86_400_000);

/** "YYYY-MM-DDTHH:mm:ss" de ahora, o de hace `minutosAtras` minutos. */
export const ahora = (minutosAtras = 0) => enChile(new Date(ahoraDate().getTime() - minutosAtras * 60_000));
/** "YYYY-MM-DD" de hoy. */
export const hoy = () => ahora().slice(0, 10);

export const desfaseDias = () => estado().desfaseDias;
export function adelantarDias(dias: number) { estado().desfaseDias += dias; }
export function restablecerReloj() { estado().desfaseDias = 0; }
