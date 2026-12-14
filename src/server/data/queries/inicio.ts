import "server-only";
import { hoy } from "@/server/reloj";
import { ESTADOS_GANADOS, ESTADOS_PERDIDOS, ESTADOS_POR_CERRAR } from "@/lib/estados";
import type { EstadoCodigo, FilaReciente, FiltroRecientes } from "../types";
import { repos } from "../repositorios";
import { datosSeguimiento, decorarDocumentos, listarDocumentos } from "./documentos";

/** Estados que cuentan como cotización ganada (Aprobada, Por despachar, Por facturar, Facturada). */
const GANADAS = ESTADOS_GANADOS;
/** Etapas del recorrido, en este orden (las anuladas no cuentan). */
const ETAPAS: EstadoCodigo[] = ["P", "E", "A", "PD", "PF", "F", "R"];
const RECIENTES = 6;
/** Meses del gráfico, incluido el actual. */
const MESES = 6;
/** Filtros de "Documentos recientes" (null = todos). */
const FILTROS: (EstadoCodigo | null)[] = [null, "P", "E", "A", "PD", "PF"];

type Doc = Awaited<ReturnType<typeof listarDocumentos>>[number];

const suma = (xs: Doc[], campo: "neto" | "total") => xs.reduce((t, d) => t + d[campo], 0);
const cuenta = (d: Doc) => d.estado !== "R" && d.estado !== "AN";

const filaReciente = (d: Doc): FilaReciente => ({
  id: d.id,
  folio: d.folio,
  fecha: d.fecha,
  razonSocial: d.razonSocial,
  clienteFinal: d.clienteFinalId ? d.clienteFinalRazonSocial : "",
  proyecto: d.proyecto,
  vendedor: d.ejecutivo,
  neto: d.neto,
  estado: d.estado,
  diasPendiente: d.diasPendiente,
});

/**
 * Seguimiento del Inicio: las tarjetas de la ventana del recordatorio y el aviso fijo. El aviso cuenta lo propio; si no hay
 * nada propio, lo del equipo (solo para quien puede verlo).
 */
async function seguimientoDelInicio(usuarioId: number, verEquipo: boolean) {
  const datos = await datosSeguimiento(usuarioId, verEquipo);
  const lista = datos.mias.length ? datos.mias : (datos.equipo ?? []);
  const aviso = lista.length ? { propio: datos.mias.length > 0, cantidad: lista.length, diasMax: Math.max(...lista.map((d) => d.dias)) } : null;
  return { datos, aviso };
}

/**
 * Cifras del Inicio, calculadas desde los documentos activos. Solo para roles con acceso a
 * cotizaciones: la pantalla no la llama para los demás.
 */
export async function resumenInicio({ usuarioId, verEquipo }: { usuarioId: number; verEquipo: boolean }) {
  const dia = hoy();
  const anio = Number(dia.slice(0, 4));
  const mes = Number(dia.slice(5, 7));
  // Solo lo que las cifras necesitan: los documentos del período del gráfico y los últimos de cada filtro.
  const desde = new Date(Date.UTC(anio, mes - MESES, 1)).toISOString().slice(0, 10);
  const [documentos, porFiltro, { datos: seguimientoDatos, aviso: seguimiento }] = await Promise.all([
    listarDocumentos({ desde }),
    Promise.all(FILTROS.map((e) => repos().documentos.listar({ ...(e ? { estados: [e] } : {}), limite: RECIENTES }))).then(decorarDocumentos),
    seguimientoDelInicio(usuarioId, verEquipo),
  ]);

  // Del mes: sin anuladas. Vigentes: además sin rechazadas.
  const delMes = documentos.filter((d) => d.fecha.slice(0, 7) === dia.slice(0, 7) && d.estado !== "AN");
  const vigentes = delMes.filter(cuenta);

  /** Neto de los últimos 6 meses, sin rechazadas ni anuladas; el último es el mes en curso. */
  const meses = Array.from({ length: MESES }, (_, i) => {
    const d = new Date(Date.UTC(anio, mes - 1 - (MESES - 1 - i), 1));
    const clave = d.toISOString().slice(0, 7);
    return {
      anio: d.getUTCFullYear(),
      mes: d.getUTCMonth() + 1,
      neto: suma(documentos.filter((x) => x.fecha.slice(0, 7) === clave && cuenta(x)), "neto"),
    };
  });

  const etapas = ETAPAS.map((codigo) => {
    const xs = delMes.filter((d) => d.estado === codigo);
    return { codigo, cantidad: xs.length, neto: suma(xs, "neto") };
  });

  // Cada filtro busca entre todos los documentos, del folio más alto hacia abajo.
  const recientes = Object.fromEntries(
    FILTROS.map((e, i) => [e ?? "todos", porFiltro[i].sort((a, b) => b.folio - a.folio).map(filaReciente)]),
  ) as Record<FiltroRecientes, FilaReciente[]>;
  const netoDeEstados = (estados: readonly EstadoCodigo[]) => suma(delMes.filter((d) => estados.includes(d.estado)), "neto");

  return {
    vigentes: vigentes.length,
    totalMes: delMes.length,
    neto: suma(vigentes, "neto"),
    total: suma(vigentes, "total"),
    aprobadas: delMes.filter((d) => GANADAS.includes(d.estado)).length,
    ganado: netoDeEstados(GANADAS),
    /** Neto de Pendiente + Enviada. */
    porCerrar: netoDeEstados(ESTADOS_POR_CERRAR),
    /** Neto de Rechazada. */
    perdido: netoDeEstados(ESTADOS_PERDIDOS),
    meses,
    etapas,
    recientes,
    seguimiento,
    /** Las tarjetas de la ventana del recordatorio. */
    seguimientoDatos,
  };
}
