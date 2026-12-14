import "server-only";
import { gruposDePreferencias, grupoDeNotificacion, nivelesRecomendados, type Bandeja, type ItemBandeja } from "@/lib/notificaciones";
import { hoy } from "@/server/reloj";
import { repos } from "../repositorios";
import type { PreferenciasNotificacion } from "../types";
import { nombresDeUsuarios } from "./usuarios";

export async function preferenciasDe(usuarioId: number): Promise<PreferenciasNotificacion> {
  const guardadas = await repos().notificaciones.preferencias(usuarioId);
  const base = { usuarioId, verMisCambios: true, niveles: nivelesRecomendados() };
  return guardadas ? { ...base, ...guardadas, niveles: { ...base.niveles, ...guardadas.niveles } } : base;
}

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "Hoy" sale del reloj de la aplicación (hora de Chile y desfase de la demo), no del navegador. */
function momento(fecha: string, dia: string) {
  const esHoy = fecha.slice(0, 10) === dia;
  const cuando = esHoy ? "hoy" : `${Number(fecha.slice(8, 10))} ${MESES_CORTOS[Number(fecha.slice(5, 7)) - 1]}`;
  return { esHoy, cuando: `${cuando} ${fecha.slice(11, 16)}` };
}

/** No se ofrece un destino que el rol no puede abrir. */
function destino(href: string, paginas: number[]) {
  const exige: [string, number[]][] = [
    ["/documentos", [302]],
    ["/comercial/clientes", [201]],
    ["/bodega/movimientos", [103]],
  ];
  const regla = exige.find(([ruta]) => href.startsWith(ruta));
  return !regla || regla[1].some((p) => paginas.includes(p)) ? href : "";
}

/**
 * Notificaciones que el usuario puede ver: según sus permisos (no se muestran datos de módulos a
 * los que no tiene acceso) y sus preferencias.
 */
export async function bandejaDe(usuario: { id: number; paginas: number[] }): Promise<Bandeja> {
  const [todas, prefs, nombres] = await Promise.all([repos().notificaciones.listar(), preferenciasDe(usuario.id), nombresDeUsuarios()]);
  const dia = hoy();
  const permitidas = todas
    .filter((n) => grupoDeNotificacion(n.tipo).permisos.some((p) => usuario.paginas.includes(p)))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);

  const items = permitidas.flatMap((n): ItemBandeja[] => {
    const propia = n.actorId === usuario.id;
    const nivel = prefs.niveles[n.tipo];
    if (propia ? !prefs.verMisCambios : nivel === "ocultar") return [];
    const aviso = !propia && nivel === "avisar";
    return [{
      id: n.id,
      etiqueta: grupoDeNotificacion(n.tipo).etiqueta,
      actor: n.actorId ? nombres.get(n.actorId) ?? "—" : "Bodega",
      propia,
      sistema: n.actorId === null,
      verbo: propia ? n.verboPropio : n.verbo,
      referencia: n.referencia,
      detalle: n.detalle,
      lugar: n.lugar,
      ...momento(n.fecha, dia),
      href: destino(n.href, usuario.paginas),
      aviso,
      nueva: aviso && !n.leidaPor.includes(usuario.id),
    }];
  });

  return {
    items,
    grupos: gruposDePreferencias(usuario.paginas),
    verMisCambios: prefs.verMisCambios,
    niveles: prefs.niveles,
    ultimoId: permitidas.reduce((m, n) => Math.max(m, n.id), 0),
  };
}
