"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { PaginacionNumerada } from "@/components/clientes/paginacion-numerada";
import { Boton } from "@/components/ui/button";
import { Buscador } from "@/components/ui/buscador";
import { Combobox, type OpcionCombo } from "@/components/ui/combobox";
import { DialogoDlg } from "@/components/ui/dialogo-dlg";
import { Icono } from "@/components/ui/icons";
import { EstadoVacio } from "@/components/ui/server";
import { Tabla, type Columna } from "@/components/ui/tabla";
import { clientesQueUsanLista, type FilaCliente, type FilaPrecio, type ProductoLigero } from "@/lib/clientes";
import {
  filtrarLineas, ID_CAMPO_PRECIO, integrarLinea, LINEAS_POR_PAGINA, lineaDeProducto, notaGuardaEnLista, paginaDeLinea,
  scrollTopParaVer, subtituloLista, textoBotonPrecio, textoCampoPrecio, textoConteoProductos, textoPrecio, textosVacioLista, etiquetaProducto,
} from "@/lib/lista-precios";
import { AVISOS, ORDEN_ERRORES_PRECIO, primerCampoConError, validarPrecio } from "@/lib/validar-cliente";
import { guardarPrecioAction, lineasDePrecioAction, productosLigerosAction } from "@/server/actions/comercial";

/**
 * Ventana "Maestro lista de precios" (`#cli-pdlg`, `.dlg.w2` 800 px) del Maestro de clientes: filtro en vivo, "Agregar producto"
 * (agrega o ACTUALIZA el precio de un producto en la lista) y tabla con paginación numerada. Réplica de la demo
 * (docs/rediseno/clientes-spec.md §5 y §8.10). Debe renderizarse dentro de `#p-cli` o `.cli-scope` (ámbito de la hoja).
 *
 * Datos: las líneas se piden al abrir (`lineasDePrecioAction`); el catálogo de productos, al abrir "Agregar producto"
 * (`productosLigerosAction`, permiso 202). Cada apertura parte limpia: el contenido solo existe mientras la ventana está abierta.
 */
export interface PropsListaPreciosDialogo {
  abierto: boolean;
  cliente: FilaCliente | null;
  /** Maestro actual: para contar cuántos clientes usan la lista. */
  filas: FilaCliente[];
  /** Permiso 202: si es false no se muestra "Agregar producto". */
  puedeEditar: boolean;
  alCerrar: () => void;
  /** Toast del maestro. */
  alAviso: (texto: string) => void;
}

export function ListaPreciosDialogo({ abierto, cliente, filas, puedeEditar, alCerrar, alAviso }: PropsListaPreciosDialogo) {
  return (
    <DialogoDlg
      abierto={abierto && cliente !== null}
      alCerrar={alCerrar}
      ancho="w2"
      id="cli-pdlg"
      idTitulo="cli-pdlg-t"
      titulo="Maestro lista de precios"
      etiquetaCerrar="Cerrar lista de precios"
      cerrarAlTocarFondo
      autoFocus="#cli-pl-q"
    >
      {cliente && (
        <ContenidoLista key={cliente.id} cliente={cliente} filas={filas} puedeEditar={puedeEditar} alCerrar={alCerrar} alAviso={alAviso} />
      )}
    </DialogoDlg>
  );
}

const ERROR_CARGA = "No se pudo cargar la lista de precios.";
const ERROR_CATALOGO = "No se pudo cargar el catálogo de productos.";
const ERROR_GUARDAR = "No se pudo guardar el precio. Intenta de nuevo.";
const SIN_PRODUCTO = 0;

type CampoPrecio = keyof typeof ID_CAMPO_PRECIO;
const enfocar = (id: string) => document.getElementById(id)?.focus();

function ContenidoLista({
  cliente, filas, puedeEditar, alCerrar, alAviso,
}: Pick<PropsListaPreciosDialogo, "filas" | "puedeEditar" | "alCerrar" | "alAviso"> & { cliente: FilaCliente }) {
  const listaId = cliente.listaPrecioId;

  // ---- Líneas de la lista
  const [lineas, setLineas] = useState<FilaPrecio[] | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    let vigente = true;
    lineasDePrecioAction(listaId)
      .then((r) => {
        if (!vigente) return;
        if (r.ok) setLineas(r.datos);
        else setErrorCarga(r.mensaje || ERROR_CARGA);
      })
      .catch(() => {
        if (vigente) setErrorCarga(ERROR_CARGA);
      });
    return () => {
      vigente = false;
    };
  }, [listaId, intento]);

  // ---- Filtro, página y fila resaltada
  const [consulta, setConsulta] = useState("");
  const [pagina, setPagina] = useState(1);
  const [destacada, setDestacada] = useState<number | undefined>(undefined);
  /** Cuenta los guardados: cada uno vuelve a llevar la fila a la vista, aunque sea la misma línea. */
  const [guardados, setGuardados] = useState(0);
  const visibles = useMemo(() => filtrarLineas(lineas ?? [], consulta), [lineas, consulta]);

  // ---- Formulario "Agregar producto"
  const [formAbierto, setFormAbierto] = useState(false);
  const [catalogo, setCatalogo] = useState<ProductoLigero[] | null>(null);
  const [producto, setProducto] = useState<number>(SIN_PRODUCTO);
  const [precioLista, setPrecioLista] = useState("");
  const [precioVenta, setPrecioVenta] = useState("");
  const [error, setError] = useState<{ campo: CampoPrecio | null; mensaje: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const botonAgregar = useRef<HTMLButtonElement>(null);
  const volverAlBoton = useRef(false);

  const opciones = useMemo<OpcionCombo<number>[]>(
    () => [{ value: SIN_PRODUCTO, label: "Elige un producto…" }, ...(catalogo ?? []).map((p) => ({ value: p.id, label: etiquetaProducto(p) }))],
    [catalogo],
  );
  const existente = lineaDeProducto(lineas, producto);
  const clientesDeLaLista = clientesQueUsanLista(filas, listaId);

  // Foco: al abrir el formulario, en el producto (cuando ya hay catálogo); al cerrarlo, de vuelta en "Agregar producto".
  useEffect(() => {
    if (formAbierto && catalogo) enfocar(ID_CAMPO_PRECIO.productoId);
  }, [formAbierto, catalogo]);
  useEffect(() => {
    if (!formAbierto && volverAlBoton.current) {
      volverAlBoton.current = false;
      botonAgregar.current?.focus();
    }
  }, [formAbierto]);

  // Fila guardada: tras saltar a su página y resaltarla, se desplaza SOLO el `.pl-wrap` hasta dejarla a la vista
  // (la demo no lo hacía y la fila podía quedar fuera de vista). Cálculo a mano: no mueve la página ni el diálogo.
  useEffect(() => {
    if (guardados === 0) return;
    const fila = document.querySelector<HTMLElement>("#cli-pdlg .pl-wrap tr.flash");
    const caja = fila?.closest<HTMLElement>(".pl-wrap");
    if (!fila || !caja) return;
    const arriba = fila.getBoundingClientRect().top - caja.getBoundingClientRect().top + caja.scrollTop;
    caja.scrollTop = scrollTopParaVer(caja.scrollTop, caja.clientHeight, arriba, fila.offsetHeight);
  }, [guardados]);

  async function cargarCatalogo() {
    try {
      const r = await productosLigerosAction();
      if (r.ok) setCatalogo(r.datos);
      else setError({ campo: null, mensaje: r.mensaje || ERROR_CATALOGO });
    } catch {
      setError({ campo: null, mensaje: ERROR_CATALOGO });
    }
  }

  function abrirFormulario() {
    setError(null);
    setProducto(SIN_PRODUCTO);
    setPrecioLista("");
    setPrecioVenta("");
    setFormAbierto(true);
    if (!catalogo) void cargarCatalogo();
  }
  function cerrarFormulario() {
    volverAlBoton.current = true;
    setError(null);
    setFormAbierto(false);
  }
  function mostrarError(campo: CampoPrecio | null, mensaje: string) {
    setError({ campo, mensaje });
    if (campo) enfocar(ID_CAMPO_PRECIO[campo]);
  }

  function alElegirProducto(v: number | null) {
    const id = v ?? SIN_PRODUCTO;
    if (id === producto) return;
    setProducto(id);
    setError(null);
    // Producto que ya está en la lista: se precargan sus precios y el botón pasa a "Actualizar precio".
    const ex = lineaDeProducto(lineas, id);
    if (ex) {
      setPrecioLista(textoCampoPrecio(ex.precioLista));
      setPrecioVenta(textoCampoPrecio(ex.precioVenta));
    }
    if (id !== SIN_PRODUCTO) enfocar(ID_CAMPO_PRECIO.precioLista);
  }

  async function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (guardando) return;
    const entrada = { productoId: producto === SIN_PRODUCTO ? null : producto, precioLista: precioLista.trim(), precioVenta: precioVenta.trim() };
    const v = validarPrecio(entrada);
    if (!v.datos) {
      const campo = primerCampoConError(v.errores, ORDEN_ERRORES_PRECIO) as CampoPrecio | null;
      if (campo) mostrarError(campo, v.errores[campo]);
      return;
    }
    setGuardando(true);
    try {
      const r = await guardarPrecioAction({ listaId, productoId: v.datos.productoId, precioLista: entrada.precioLista, precioVenta: entrada.precioVenta || null });
      if (!r.ok) {
        const campo = primerCampoConError(r.errores, ORDEN_ERRORES_PRECIO) as CampoPrecio | null;
        if (campo && r.errores[campo]) mostrarError(campo, r.errores[campo]);
        else mostrarError(null, r.mensaje || Object.values(r.errores)[0] || ERROR_GUARDAR);
        return;
      }
      const { linea, actualizada } = r.datos;
      const nuevas = integrarLinea(lineas ?? [], linea);
      setLineas(nuevas);
      // Como la demo: se limpia el filtro, se salta a la página del producto y se resalta su fila.
      setConsulta("");
      setPagina(paginaDeLinea(nuevas, linea.id));
      setDestacada(linea.id);
      setGuardados((n) => n + 1);
      cerrarFormulario();
      alAviso(r.aviso ?? (actualizada ? AVISOS.precioActualizado : AVISOS.productoAgregado));
    } catch {
      mostrarError(null, ERROR_GUARDAR);
    } finally {
      setGuardando(false);
    }
  }

  // ---- Tabla
  const columnas = useMemo<Columna<FilaPrecio>[]>(
    () => [
      { clave: "codigo", titulo: "Cód. maestro", celda: (l) => <b>{l.codigo}</b> },
      { clave: "descripcion", titulo: "Descripción", celda: (l) => l.descripcion || <Sin />, completa: true },
      { clave: "precioLista", titulo: "Precio lista", alinear: "derecha", claseCelda: "num", celda: (l) => textoPrecio(l.precioLista) ?? <Sin /> },
      { clave: "precioVenta", titulo: "Precio venta", alinear: "derecha", claseCelda: "num", celda: (l) => textoPrecio(l.precioVenta) ?? <Sin /> },
    ],
    [],
  );

  const textosVacio = textosVacioLista((lineas?.length ?? 0) > 0);
  const vacio = errorCarga ? (
    <EstadoVacio
      titulo={errorCarga}
      accion={
        <Boton
          pequeno
          onClick={() => {
            setErrorCarga(null);
            setIntento((n) => n + 1);
          }}
        >
          Reintentar
        </Boton>
      }
    />
  ) : lineas === null ? (
    <EstadoVacio titulo="Cargando…" />
  ) : (
    <EstadoVacio titulo={textosVacio.titulo}>{textosVacio.detalle}</EstadoVacio>
  );

  return (
    <>
      <p className="pl-sub" id="cli-pl-sub">{subtituloLista(cliente.razonSocial, listaId, cliente.listaNombre)}</p>
      <div className="pl-bar">
        <Buscador
          id="cli-pl-q"
          etiqueta="Filtrar"
          placeholder="Código o descripción…"
          value={consulta}
          onChange={(e) => {
            setConsulta(e.target.value);
            setPagina(1);
            setDestacada(undefined);
          }}
          onKeyDown={(e) => {
            // La búsqueda nativa borra el texto con Esc; como la demo, aquí Esc cierra la ventana.
            if (e.key === "Escape") {
              e.preventDefault();
              alCerrar();
            }
          }}
        />
        {puedeEditar && (
          <button ref={botonAgregar} className="btn pri" type="button" id="cli-pl-add" data-oculto={formAbierto || undefined} onClick={abrirFormulario}>
            <Icono nombre="mas" />
            Agregar producto
          </button>
        )}
      </div>
      {puedeEditar && (
        <form className="pl-form" id="cli-pl-form" noValidate hidden={!formAbierto} onSubmit={alEnviar}>
          <div className="pl-fg">
            <div className="field pl-prod">
              <label htmlFor="cli-pl-p">
                Producto<span className="req" aria-hidden="true">*</span>
              </label>
              <Combobox<number>
                id="cli-pl-p"
                options={opciones}
                value={producto}
                onChange={alElegirProducto}
                disabled={!catalogo || guardando}
                abrirAlEnfocar
                valorVacio={SIN_PRODUCTO}
                maxHeight="hoja"
                aria-invalid={error?.campo === "productoId"}
              />
            </div>
            <div className="field">
              <label htmlFor="cli-pl-l">
                Precio lista<span className="req" aria-hidden="true">*</span>
              </label>
              <input
                className="input num"
                id="cli-pl-l"
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={precioLista}
                onChange={(e) => setPrecioLista(e.target.value)}
                aria-invalid={error?.campo === "precioLista" || undefined}
              />
            </div>
            <div className="field">
              <label htmlFor="cli-pl-v">Precio venta</label>
              <input
                className="input num"
                id="cli-pl-v"
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                placeholder="Igual al de lista"
                value={precioVenta}
                onChange={(e) => setPrecioVenta(e.target.value)}
                aria-invalid={error?.campo === "precioVenta" || undefined}
              />
            </div>
          </div>
          <p className="err" id="cli-pl-e" role="alert" hidden={!error}>{error?.mensaje}</p>
          <div className="pl-fa">
            <span className="req-note" id="cli-pl-note">{notaGuardaEnLista(listaId, cliente.listaNombre, clientesDeLaLista)}</span>
            <div className="grp">
              <button className="btn sec sm" type="button" id="cli-pl-cancel" onClick={cerrarFormulario}>Cancelar</button>
              <button className="btn pri sm" type="submit" id="cli-pl-ok" disabled={guardando}>{textoBotonPrecio(!!existente)}</button>
            </div>
          </div>
        </form>
      )}
      <Tabla<FilaPrecio>
        etiqueta="Precios de la lista"
        columnas={columnas}
        filas={visibles}
        idFila={(l) => l.id}
        porPagina={LINEAS_POR_PAGINA}
        umbralTarjetas={560}
        pagina={pagina}
        alCambiarPagina={(p) => {
          setPagina(p);
          setDestacada(undefined);
        }}
        filaDestacada={destacada}
        claseContenedor="pl-wrap"
        clasePie="pl-foot"
        vacio={vacio}
        textoConteo={({ desde, hasta, total }) =>
          errorCarga ? ERROR_CARGA : lineas === null ? "Cargando…" : textoConteoProductos(desde, hasta, total)
        }
        paginador={(i) => <PaginacionNumerada pagina={i.pagina} paginas={i.paginas} alCambiar={i.irA} />}
      />
    </>
  );
}

/** "—" de la demo (`DASH`): celda sin dato. */
function Sin() {
  return <span className="dash" aria-label="Sin dato">—</span>;
}
