"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { Buscador } from "@/components/ui/buscador";
import { Boton, BotonIcono } from "@/components/ui/button";
import { useAviso } from "@/components/ui/avisos";
import { Combobox } from "@/components/ui/combobox";
import { ConfirmarDlg } from "@/components/ui/confirmar-dlg";
import { Segmentado } from "@/components/ui/segmentado";
import { ActivoChip, PageHead } from "@/components/ui/server";
import { ordenarFilas, Tabla, type Columna, type Orden } from "@/components/ui/tabla";
import {
  avisoExportados, coincideCliente, COLUMNAS_CSV_CLIENTES, filasCsvClientes, listaEtiqueta, rutPorRevisar, rutSolo, textoConteoClientes,
  urlFotoCliente, type CatalogosCliente, type FilaCliente, type ResultadoAccion, type ResultadoGuardarCliente,
} from "@/lib/clientes";
import { descargarCsv } from "@/lib/exportar-csv";
import { AVISOS } from "@/lib/validar-cliente";
import { alternarClienteAction } from "@/server/actions/comercial";
import { AvatarCliente } from "./avatar-cliente";
import { ClienteDialogo } from "./cliente-dialogo";
import { ClienteFicha } from "./cliente-ficha";
import { ListaPreciosDialogo } from "./lista-precios-dialogo";
import { CELDA_RUT, RutCliente } from "./rut-cliente";

type Actividad = "all" | "S" | "N";
interface Filtros { q: string; lista: string; actividad: Actividad }

const POR_PAGINA = 10;
const FLASH_MS = 1800;
const ORDEN_INICIAL: Orden = { clave: "name", dir: "asc" };
const FILTROS_LIMPIOS: Filtros = { q: "", lista: "", actividad: "all" };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Valores de orden de la demo (`sortVal`): RUT por su número (sin DV), razón social y comuna sin acentos (comuna vacía = al final
 * en ascendente, como la demo) y lista por su número.
 */
const VALOR_ORDEN: Record<string, (f: FilaCliente) => string | number | null> = {
  rut: (f) => Number(rutSolo(f.rut).slice(0, -1)) || 0,
  name: (f) => norm(f.razonSocial),
  comuna: (f) => norm(f.comuna) || "￿",
  lista: (f) => f.listaPrecioId,
};
/** Solo para ordenar (la misma ordenación que aplica `Tabla`): el orden de la tabla lo conocen estas claves. */
const COLUMNAS_ORDEN: readonly Columna<FilaCliente>[] = Object.entries(VALOR_ORDEN).map(([clave, orden]) => ({
  clave, titulo: clave, celda: () => null, orden,
}));

const filtrar = (filas: readonly FilaCliente[], f: Filtros) =>
  filas.filter(
    (c) =>
      (!f.lista || String(c.listaPrecioId) === f.lista) &&
      (f.actividad === "all" || (f.actividad === "S") === c.activo) &&
      coincideCliente(c, f.q),
  );

/** Reemplaza (o agrega) los clientes recibidos del servidor en la lista local. */
function fusionar(filas: readonly FilaCliente[], nuevos: readonly FilaCliente[]): FilaCliente[] {
  const resultado = [...filas];
  for (const n of nuevos) {
    const i = resultado.findIndex((f) => f.id === n.id);
    if (i >= 0) resultado[i] = n;
    else resultado.push(n);
  }
  return resultado;
}

const Sin = () => <span className="dash" aria-label="Sin dato">—</span>;

/**
 * Maestro de clientes del prototipo: encabezado, panel con filtros (búsqueda en vivo, lista de precios, estado), tabla ordenable
 * de 10 por página que pasa a tarjetas bajo 1200 px, y las ventanas (ficha, formulario, lista de precios, confirmación).
 * Todo el filtrado, orden y paginación ocurre aquí, en el navegador; el servidor solo entrega las filas (sin fotos).
 * Debe renderizarse dentro de `div.page#p-cli`: la hoja del prototipo está acotada a ese ámbito y alcanza también las ventanas.
 *
 * Estado: las filas se copian de las props SOLO al montar y cuando el servidor manda unas nuevas (tras guardar, la página se
 * vuelve a renderizar); entre medio se fusiona el resultado de cada acción para ver el cambio sin esperar.
 * `verInicial` / `editarInicial` / `nuevoInicial` (`?ver=ID`, `?editar=ID`, `?nuevo=1`) solo fijan el estado inicial.
 */
export function ClientesVista({
  filas: filasServidor, catalogos, puedeEditarPrecios, verInicial, editarInicial, nuevoInicial,
}: {
  filas: FilaCliente[];
  catalogos: CatalogosCliente;
  /** Permiso 202: puede agregar o cambiar precios en la lista de precios del cliente. */
  puedeEditarPrecios: boolean;
  verInicial?: number;
  editarInicial?: number;
  nuevoInicial?: boolean;
}) {
  const avisar = useAviso();
  const [, iniciar] = useTransition();

  const [filas, setFilas] = useState<FilaCliente[]>(filasServidor);
  const [origen, setOrigen] = useState(filasServidor);
  if (origen !== filasServidor) {
    setOrigen(filasServidor);
    setFilas(filasServidor);
  }

  const [q, setQ] = useState("");
  const [lista, setLista] = useState("");
  const [actividad, setActividad] = useState<Actividad>("all");
  const [orden, setOrden] = useState<Orden>(ORDEN_INICIAL);
  const [pagina, setPagina] = useState(1);
  const [flash, setFlash] = useState<number | null>(null);

  const [fichaId, setFichaId] = useState<number | null>(() => (editarInicial ? null : (verInicial ?? null)));
  const [formulario, setFormulario] = useState<{ cliente: FilaCliente | null } | null>(() => {
    if (editarInicial) {
      const c = filasServidor.find((f) => f.id === editarInicial);
      if (c) return { cliente: c };
    }
    return nuevoInicial ? { cliente: null } : null;
  });
  const [listaCliente, setListaCliente] = useState<FilaCliente | null>(null);
  /** Cliente a desactivar o reactivar (los dos piden confirmación; `activar` decide el texto y el color). */
  const [confirmar, setConfirmar] = useState<{ cliente: FilaCliente; activar: boolean } | null>(null);

  // Lo último que se ve, para los manejadores que corren después de una acción asíncrona (sin cierres viejos).
  const vivo = useRef({ filas, q, lista, actividad, orden });
  useLayoutEffect(() => {
    vivo.current = { filas, q, lista, actividad, orden };
  });
  const ocupado = useRef(false);

  const filtradas = useMemo(() => filtrar(filas, { q, lista, actividad }), [filas, q, lista, actividad]);
  // La lista tal como se ve (todas las páginas): es la que se exporta.
  const vista = useMemo(() => ordenarFilas(filtradas, COLUMNAS_ORDEN, orden), [filtradas, orden]);

  const opcionesLista = useMemo(() => {
    const conocidas = new Map(catalogos.listas.map((l) => [l.id, l.nombre]));
    for (const f of filas) if (!conocidas.has(f.listaPrecioId)) conocidas.set(f.listaPrecioId, f.listaNombre);
    return [
      { value: "", label: "Todas las listas" },
      ...[...conocidas].sort((a, b) => a[0] - b[0]).map(([id, nombre]) => ({ value: String(id), label: listaEtiqueta(id, nombre) })),
    ];
  }, [catalogos.listas, filas]);

  /* ------------------------------------------------------------- Resaltado */
  // La fila marcada parpadea en lila un momento y se trae a la vista (`flashId` + `scrollIntoView` de la demo).
  useEffect(() => {
    if (flash === null) return;
    document.querySelector(`#p-cli tr[data-id="${flash}"]`)?.scrollIntoView({ block: "nearest" });
    const t = setTimeout(() => setFlash(null), FLASH_MS);
    return () => clearTimeout(t);
  }, [flash]);

  // Pasa por `null` para que el parpadeo se repita si la misma fila se marca dos veces seguidas.
  function destacar(id: number) {
    setFlash(null);
    requestAnimationFrame(() => setFlash(id));
  }

  /** Muestra la fila aunque los filtros la ocultaran (limpia los filtros) y salta a su página (el `reveal` de la demo). */
  function revelar(todas: readonly FilaCliente[], id: number) {
    const v = vivo.current;
    let filtros: Filtros = { q: v.q, lista: v.lista, actividad: v.actividad };
    if (!filtrar(todas, filtros).some((c) => c.id === id)) {
      filtros = FILTROS_LIMPIOS;
      setQ("");
      setLista("");
      setActividad("all");
    }
    const i = ordenarFilas(filtrar(todas, filtros), COLUMNAS_ORDEN, v.orden).findIndex((c) => c.id === id);
    setPagina(Math.floor(Math.max(i, 0) / POR_PAGINA) + 1);
    destacar(id);
  }

  /* --------------------------------------------------------------- Acciones */
  const motivo = (r: Extract<ResultadoAccion<unknown>, { ok: false }>) =>
    r.mensaje ?? Object.values(r.errores)[0] ?? "No se pudo completar la acción.";

  function alGuardado(r: ResultadoGuardarCliente) {
    const todas = fusionar(vivo.current.filas, [r.cliente, ...r.creados]);
    setFilas(todas);
    setFormulario(null);
    avisar(r.modo === "creado" ? AVISOS.clienteCreado : AVISOS.clienteActualizado);
    revelar(todas, r.cliente.id);
  }

  /** Desactivar o reactivar (los dos tras confirmar): solo el aviso y el parpadeo, sin saltar a la fila (como la demo). */
  function cambiarEstado(c: FilaCliente, activar: boolean) {
    if (ocupado.current) return;
    ocupado.current = true;
    iniciar(async () => {
      try {
        const r = await alternarClienteAction(c.id, activar);
        if (!r.ok) {
          avisar(motivo(r));
          return;
        }
        setFilas(fusionar(vivo.current.filas, [r.datos]));
        if (r.aviso) avisar(r.aviso);
        destacar(c.id);
      } catch {
        avisar("No se pudo completar la acción. Intenta de nuevo.");
      } finally {
        ocupado.current = false;
      }
    });
  }

  function exportar() {
    const n = descargarCsv("clientes-dmc", COLUMNAS_CSV_CLIENTES, filasCsvClientes(vista));
    avisar(avisoExportados(n));
  }

  const abrirFicha = (c: FilaCliente) => setFichaId(c.id);
  const editar = (c: FilaCliente) => setFormulario({ cliente: c });

  /* --------------------------------------------------------------- Columnas */
  const columnas: readonly Columna<FilaCliente>[] = [
    {
      clave: "rut",
      titulo: "RUT",
      ...CELDA_RUT,
      orden: VALOR_ORDEN.rut,
      celda: (f) => <RutCliente rut={f.rut} invalido={rutPorRevisar(f.rut)} />,
    },
    {
      clave: "name",
      titulo: "Razón social",
      completa: true,
      orden: VALOR_ORDEN.name,
      celda: (f) => (
        <div className="who">
          <AvatarCliente tamano="sm" razonSocial={f.razonSocial} rut={f.rut} fotoUrl={f.tieneFoto ? urlFotoCliente(f.id, f.fotoVersion) : null} />
          <span style={{ display: "grid", justifyItems: "start", gap: 3, minWidth: 0 }}>
            <button type="button" className="lnk" onClick={() => setFichaId(f.id)}>{f.razonSocial}</button>
            {f.tipo === "constructora" && <span className="cons-tag">Constructora</span>}
          </span>
        </div>
      ),
    },
    { clave: "direccion", titulo: "Dirección", estiloCelda: { minWidth: 170 }, celda: (f) => f.direccion || <Sin /> },
    { clave: "comuna", titulo: "Comuna", orden: VALOR_ORDEN.comuna, celda: (f) => f.comuna || <Sin /> },
    {
      clave: "contacto",
      titulo: "Contacto",
      estiloCelda: { minWidth: 170 },
      celda: (f) =>
        f.contacto || f.email ? (
          <>
            {f.contacto}
            {f.email && <span className="s2">{f.email}</span>}
          </>
        ) : (
          <Sin />
        ),
    },
    {
      clave: "lista",
      titulo: "Lista de precios",
      orden: VALOR_ORDEN.lista,
      celda: (f) => (
        <>
          <span className="num">{f.listaPrecioId}</span>{" "}
          <span className="s2" style={{ display: "inline" }}>· {f.listaNombre}</span>
        </>
      ),
    },
    { clave: "activo", titulo: "Activo", celda: (f) => <ActivoChip activo={f.activo} textoInactivo="Inactivo" /> },
    {
      clave: "acciones",
      titulo: "Funciones",
      alinear: "derecha",
      sinRotulo: true,
      celda: (f) => (
        <div className="acts">
          <BotonIcono icono="ojo" etiqueta={`Ver ficha de ${f.razonSocial}`} onClick={() => setFichaId(f.id)} />
          <BotonIcono icono="editar" etiqueta={`Editar ${f.razonSocial}`} onClick={() => editar(f)} />
          <BotonIcono icono="lista" etiqueta={`Lista de precios de ${f.razonSocial}`} onClick={() => setListaCliente(f)} />
          <BotonIcono icono="sucursales" etiqueta={`Sucursales de ${f.razonSocial}`} titulo="Sucursales" href={`/comercial/clientes/${f.id}/sucursales`} />
          {f.activo ? (
            <BotonIcono icono="desactivar" tono="peligro" etiqueta={`Desactivar ${f.razonSocial}`} onClick={() => setConfirmar({ cliente: f, activar: false })} />
          ) : (
            <BotonIcono icono="reactivar" tono="exito" etiqueta={`Reactivar ${f.razonSocial}`} onClick={() => setConfirmar({ cliente: f, activar: true })} />
          )}
        </div>
      ),
    },
  ];

  const ficha = fichaId === null ? null : (filas.find((f) => f.id === fichaId) ?? null);

  return (
    <>
      <PageHead
        migaFinalTexto
        migas={[{ label: "Inicio", href: "/inicio" }, { label: "Comercial", href: "/comercial/clientes" }, { label: "Clientes" }]}
        title="Maestro de clientes"
        sub="Cartera de clientes DMC. Agrega, edita o desactiva clientes y revisa su ficha, lista de precios y sucursales."
        actions={
          <>
            <Boton variante="secundario" icono="descargar" id="cli-export" onClick={exportar}>Exportar Excel</Boton>
            <Boton variante="primario" icono="mas" id="cli-new" onClick={() => setFormulario({ cliente: null })}>Nuevo cliente</Boton>
          </>
        }
      />

      <section className="panel flush" aria-label="Listado de clientes">
        <div className="tools">
          <Buscador
            id="cli-q"
            etiqueta="Buscar"
            placeholder="RUT, razón social, comuna, contacto o email…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPagina(1);
            }}
          />
          <div className="field">
            <label htmlFor="cli-lista">Lista de precios</label>
            <Combobox<string>
              id="cli-lista"
              options={opcionesLista}
              value={lista}
              onChange={(v) => {
                setLista(v ?? "");
                setPagina(1);
              }}
              abrirAlEnfocar
              valorVacio=""
            />
          </div>
          <div className="field seg-wrap">
            <label id="cli-al">Estado</label>
            <Segmentado<Actividad>
              aria-labelledby="cli-al"
              opciones={[
                { value: "all", label: "Todos" },
                { value: "S", label: "Activos" },
                { value: "N", label: "Inactivos" },
              ]}
              value={actividad}
              onChange={(v) => {
                setActividad(v);
                setPagina(1);
              }}
            />
          </div>
        </div>
        <Tabla
          etiqueta="Clientes"
          columnas={columnas}
          filas={filtradas}
          idFila={(f) => f.id}
          orden={orden}
          alOrdenar={setOrden}
          porPagina={POR_PAGINA}
          pagina={pagina}
          alCambiarPagina={setPagina}
          anchoMinimo={1120}
          umbralTarjetas={1200}
          alPulsarFila={abrirFicha}
          filaDestacada={flash ?? undefined}
          claseFila={(f) => (f.activo ? undefined : "off")}
          datosFila={(f) => ({ "data-id": f.id })}
          vacio={<div className="empty"><b>Sin resultados</b>Prueba con otra búsqueda o cambia los filtros.</div>}
          textoConteo={({ desde, hasta, total }) => textoConteoClientes(desde, hasta, total)}
        />
      </section>

      <ClienteFicha
        cliente={ficha}
        filas={filas}
        alCerrar={() => setFichaId(null)}
        alEditar={(c) => {
          setFichaId(null);
          editar(c);
        }}
        alListaPrecios={(c) => {
          setFichaId(null);
          setListaCliente(c);
        }}
      />

      <ClienteDialogo
        abierto={formulario !== null}
        cliente={formulario?.cliente ?? null}
        filas={filas}
        catalogos={catalogos}
        alCerrar={() => setFormulario(null)}
        onGuardado={alGuardado}
      />

      <ListaPreciosDialogo
        abierto={listaCliente !== null}
        cliente={listaCliente}
        filas={filas}
        puedeEditar={puedeEditarPrecios}
        alCerrar={() => setListaCliente(null)}
        alAviso={avisar}
      />

      <ConfirmarDlg
        id="cli-adlg"
        abierto={confirmar !== null}
        titulo={confirmar?.activar ? "¿Reactivar cliente?" : "¿Desactivar cliente?"}
        texto={
          confirmar?.activar
            ? `${confirmar.cliente.razonSocial} volverá a figurar como activo y se podrá usar en nuevas cotizaciones.`
            : `${confirmar?.cliente.razonSocial ?? ""} dejará de figurar como activo y no se podrá usar en nuevas cotizaciones. Podrás reactivarlo cuando quieras.`
        }
        etiqueta={confirmar?.activar ? "Reactivar" : "Desactivar"}
        variante={confirmar?.activar ? "ok" : "danger"}
        alCerrar={() => setConfirmar(null)}
        alConfirmar={() => {
          const c = confirmar;
          setConfirmar(null);
          if (c) cambiarEstado(c.cliente, c.activar);
        }}
      />
    </>
  );
}
