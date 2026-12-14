import type { Metadata } from "next";
import { ListadoDocumentos, type FilaListado } from "@/components/documentos/listado-documentos";
import { BotonEnlace } from "@/components/ui/button";
import { PageHead } from "@/components/ui/server";
import { puedeAlguno, requirePermission } from "@/server/auth/dal";
import { opcionesFiltroDocs, paginaDocumentos, vistaDocumento } from "@/server/data/queries";
import { TIPOS_DOCUMENTO } from "@/server/data/types";
import { hoy } from "@/server/reloj";
import { leerOrden } from "@/lib/listado-documentos";
import { entero, uno, type SearchParams } from "@/lib/urls";
import { PERMISOS_COTIZACION } from "@/lib/permisos";

export const metadata: Metadata = { title: "Listado de documentos" };

/** Valor explícito de "sin filtro" para año y mes (sin ninguno de los dos se usan los del documento más reciente). */
const TODOS = "todos";

/**
 * Listado de documentos. Todo vive en la URL (la usan el Inicio y el editor):
 *  - `anio`, `mes` (1-12) ("todos" = sin filtro; sin ninguno de los dos, los del documento más reciente),
 *    `cliente` (id; incluye a los clientes finales), `tipo` (COT|NV), `q`.
 *  - `orden` (folio|fecha|cliente|total), `dir` (asc|desc), `pagina`.
 *  - `destacar=ID`: marca esa fila al llegar (parpadeo) y salta a su página; si los filtros la ocultaban, los reemplaza
 *    por su año y mes. Es lo que usa el editor ("Ver cotizaciones" o cerrar la ventana "Listo, cotización N guardada").
 *  - `ver=ID`: además abre la vista del documento (desde el Inicio).
 *  - `ok` (+ `folio`): aviso al llegar (`cot-actualizada`, `cot-creada`, `no-existe`; ver `AvisoUrl`); con `pdf=ID&descargar=1`
 *    baja ese PDF solo.
 */
export default async function Documentos({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePermission(302);
  const sp = await searchParams;
  const opciones = await opcionesFiltroDocs();

  const q = uno(sp, "q")?.slice(0, 80);
  // Año y mes por defecto: los del documento más reciente (no los de hoy).
  const sinFecha = uno(sp, "anio") === undefined && uno(sp, "mes") === undefined;
  const dia = hoy();
  const porDefecto = opciones.reciente ?? { anio: Number(dia.slice(0, 4)), mes: Number(dia.slice(5, 7)) };
  const anio = sinFecha ? porDefecto.anio : uno(sp, "anio") === TODOS ? undefined : entero(sp, "anio");
  const mesCrudo = sinFecha ? porDefecto.mes : uno(sp, "mes") === TODOS ? undefined : entero(sp, "mes");
  const mes = mesCrudo && mesCrudo >= 1 && mesCrudo <= 12 ? mesCrudo : undefined;
  const clienteId = entero(sp, "cliente");
  const tipo = TIPOS_DOCUMENTO.find((t) => t.codigo === uno(sp, "tipo"))?.codigo;

  const verId = entero(sp, "ver");
  const verInicial = verId ? await vistaDocumento(verId) : null;
  const destacar = entero(sp, "destacar") ?? verInicial?.id;

  const orden = leerOrden(uno(sp, "orden"), uno(sp, "dir"));
  const p = await paginaDocumentos({ filtros: { q, anio, mes, clienteId, tipo }, orden, pagina: entero(sp, "pagina"), destacar });

  const ok = uno(sp, "ok");
  const pdfId = entero(sp, "pdf");
  const descargarId = (ok === "cot-actualizada" || ok === "cot-creada") && pdfId != null && uno(sp, "descargar") === "1" ? pdfId : null;

  const filas: FilaListado[] = p.filas.map((d) => ({
    id: d.id,
    folio: d.folio,
    fecha: d.fecha,
    tipo: d.tipo,
    razonSocial: d.razonSocial,
    clienteFinal: d.clienteFinalId ? d.clienteFinalRazonSocial : "",
    sucursal: d.sucursal,
    proyecto: d.proyecto,
    neto: d.neto,
    estado: d.estado,
    ejecutivo: d.ejecutivo,
    diasSinSeguimiento: d.diasPendiente,
  }));
  // El año del filtro siempre aparece, aunque ya no haya documentos de ese año.
  const anios = p.filtros.anio && !opciones.anios.includes(p.filtros.anio) ? [p.filtros.anio, ...opciones.anios] : opciones.anios;
  // Cotizacion.aspx acepta 301 o 302: Nueva/Editar/Clonar se muestran con cualquiera de los dos.
  const puedeCotizar = puedeAlguno(user, PERMISOS_COTIZACION);

  return (
    <div className="page" id="p-docs">
      <PageHead
        migas={[{ label: "Inicio", href: "/inicio" }, { label: "Documentos", href: "/documentos" }, { label: "Listado" }]}
        migaFinalTexto
        title="Listado de documentos"
        sub="Busca, revisa y descarga cotizaciones y documentos emitidos."
        actions={puedeCotizar ? <BotonEnlace variante="primario" icono="mas" href="/documentos/cotizacion">Nueva cotización</BotonEnlace> : null}
      />
      <ListadoDocumentos
        filas={filas}
        filtros={{
          anio: p.filtros.anio ?? null,
          mes: p.filtros.mes ?? null,
          cliente: p.filtros.clienteId ?? null,
          tipo: p.filtros.tipo ?? "",
          q: p.filtros.q ?? "",
        }}
        orden={orden}
        pagina={p.pagina}
        paginas={p.paginas}
        total={p.total}
        totalNeto={p.totalNeto}
        desde={p.desde}
        hasta={p.hasta}
        destacado={p.destacado}
        anios={anios}
        clientes={opciones.clientes}
        verInicial={verInicial}
        descargarId={descargarId}
      />
    </div>
  );
}
