"use client";

import { useActionState, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClienteDialogo } from "@/components/clientes/cliente-dialogo";
import { SucursalDialogo } from "@/components/clientes/sucursal-dialogo";
import { useArrastreLineas } from "@/components/documentos/editor/arrastre-lineas";
import { AvisoRevisaDlg, GuardadaDlg, VistaPreviaDlg, type LineaConAviso } from "@/components/documentos/editor/dialogos-editor";
import { FichaCliente } from "@/components/documentos/editor/ficha-cliente";
import { FilaLinea, SIN_PRODUCTO } from "@/components/documentos/editor/fila-linea";
import { useAviso } from "@/components/ui/avisos";
import { Combobox, type OpcionCombo } from "@/components/ui/combobox";
import { Icono } from "@/components/ui/icons";
import { rutMostrar, type FilaCliente, type ResultadoGuardarCliente, type SucursalGuardada } from "@/lib/clientes";
import { calcularTotales } from "@/lib/calculo";
import {
  aNum, avisosDeLineas, campoARevisar, erroresBloqueantes, iniciarLineas, lineaValida, primerError, reducirLineas, ubicarErrorDeLinea,
  type AvisoLinea, type ErroresEditor, type LineaInicial,
} from "@/lib/cotizacion-editor";
import { imprimibleDesdeBorrador, type DocumentoImprimible } from "@/lib/documento-imprimible";
import { formatCLP, formatNum } from "@/lib/format";
import { href } from "@/lib/urls";
import { guardarCotizacionAction, imagenesProductosAction } from "@/server/actions/documentos";
import type { TipoCliente, TipoDocumento } from "@/server/data/types";

export type { LineaInicial };

export interface SucursalOpc { id: number; nombre: string; direccion: string; casaMatriz: boolean }
export interface ClienteOpc {
  id: number; razonSocial: string; rut: string; direccion: string; comuna: string; contacto: string; email: string; region: string; telefono: string;
  tipo: TipoCliente; asociados: number[];
  listaPrecioId: number; listaNombre: string; sucursales: SucursalOpc[];
}
export interface ProductoOpc { id: number; codigo: string; descripcion: string; stock: number | null; activo: boolean }
export interface Inicial { clienteId: number | null; clienteFinalId: number | null; sucursalId: number | null; proyecto: string; observaciones: string; lineas: LineaInicial[] }

export type ModoEditor = "nueva" | "editar" | "duplicar";

interface PropsEditor {
  modo: ModoEditor;
  /** Editar: el documento. */
  documentoId?: number;
  /** Duplicar: el documento de origen (para la auditoría y el subtítulo). */
  clonadoDe?: number;
  /** Duplicar: folio del documento de origen. */
  folioOrigen?: number;
  /** Editar: nombre del estado actual ("Su estado (X) no cambia"). */
  estadoNombre?: string;
  /** Editar: tipo del documento (una nota de venta se edita como tal). Nueva y duplicar son siempre cotización. */
  tipoDocumento: TipoDocumento;
  /** Folio que se muestra: el siguiente al crear o duplicar, el propio al editar. El definitivo lo asigna el servidor. */
  folio: number;
  /** Fecha del documento (no editable): hoy al crear, la original al editar. */
  fecha: string;
  /** Quien firma el documento: el usuario conectado, o el ejecutivo original al editar. */
  ejecutivo: string;
  clientes: ClienteOpc[];
  productos: ProductoOpc[];
  precios: Record<number, Record<number, number>>;
  inicial?: Inicial;
  /** Permiso 201: "Nuevo cliente" y "Nueva sucursal" solo aparecen con él. */
  puedeCrearCliente: boolean;
}

/* --------------------------------------------------------------------------- Utilidades */
const porNombre = (a: { razonSocial: string }, b: { razonSocial: string }) => a.razonSocial.localeCompare(b.razonSocial, "es");
const matrizPrimero = (a: SucursalOpc, b: SucursalOpc) => Number(b.casaMatriz) - Number(a.casaMatriz) || a.nombre.localeCompare(b.nombre, "es");
const matrizDe = (c: ClienteOpc | null | undefined) => (c ? (c.sucursales.find((s) => s.casaMatriz) ?? c.sucursales[0])?.id ?? null : null);

/** Lo que el diálogo de cliente necesita saber del maestro (solo se leen id, RUT, razón social, tipo y activo). */
const aFila = (c: ClienteOpc): FilaCliente => ({
  id: c.id, rut: c.rut, razonSocial: c.razonSocial, contacto: c.contacto, telefono: c.telefono, email: c.email, direccion: c.direccion,
  comuna: c.comuna, region: c.region, ejecutivoId: null, ejecutivoNombre: "", listaPrecioId: c.listaPrecioId, listaNombre: c.listaNombre,
  activo: true, tipo: c.tipo, clientesAsociados: c.asociados, tieneFoto: false, fotoVersion: null,
});

/** Enfoca un control sin abrir su lista (un combo se abre solo al recibir el foco; al avisar un error taparía el mensaje). */
function enfocar(id: string, { sinAbrir = true } = {}) {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ block: "center" });
  if (sinAbrir) el.dataset.sinAbrir = "1";
  el.focus({ preventScroll: true });
  delete el.dataset.sinAbrir;
}

function descargarPdf(id: number) {
  const a = document.createElement("a");
  a.href = `/api/documentos/${id}/pdf`;
  a.download = "";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Nueva cotización / Editar / Duplicar. Una sola pantalla (`#p-new`).
 * Envoltura: "Hacer otra" vuelve a montar el formulario vacío (estado del formulario y de la acción incluidos).
 */
export function CotizacionEditor(props: PropsEditor) {
  const router = useRouter();
  const [otra, setOtra] = useState(0);
  const vacio = otra > 0;
  return (
    <EditorInterno
      key={otra}
      {...props}
      {...(vacio
        ? { modo: "nueva" as const, documentoId: undefined, clonadoDe: undefined, folioOrigen: undefined, estadoNombre: undefined, tipoDocumento: "COT" as const, inicial: undefined }
        : {})}
      alHacerOtra={() => {
        // Desde un duplicado se vuelve a la pantalla en blanco (sin `?clonar=`); el formulario nuevo no depende de esa URL.
        if (props.modo === "duplicar") router.replace("/documentos/cotizacion");
        setOtra((n) => n + 1);
        window.scrollTo(0, 0);
        setTimeout(() => document.getElementById("nc-client")?.focus(), 50);
      }}
    />
  );
}

function EditorInterno({
  modo, documentoId, clonadoDe, folioOrigen, estadoNombre, tipoDocumento, folio, fecha, ejecutivo, clientes, productos, precios, inicial,
  puedeCrearCliente, alHacerOtra,
}: PropsEditor & { alHacerOtra: () => void }) {
  const router = useRouter();
  const avisar = useAviso();
  const [state, action, pendiente] = useActionState(guardarCotizacionAction, undefined);
  const guardado = state?.guardado;

  /* ------------------------------------------------------------------------ Estado */
  const [clienteId, setClienteId] = useState<number | null>(inicial?.clienteId ?? null);
  const [clienteFinalId, setClienteFinalId] = useState<number | null>(inicial?.clienteFinalId ?? null);
  const [sucursalId, setSucursalId] = useState<number | null>(inicial?.sucursalId ?? null);
  const [proyecto, setProyecto] = useState(inicial?.proyecto ?? "");
  const [observaciones, setObservaciones] = useState(inicial?.observaciones ?? "");
  const [{ lineas, siguiente }, despachar] = useReducer(reducirLineas, inicial?.lineas, iniciarLineas);
  const [errores, setErrores] = useState<ErroresEditor>({});
  const limpiarError = (k: keyof ErroresEditor) => setErrores((e) => (e[k] ? { ...e, [k]: undefined } : e));

  // Lo creado desde esta pantalla (clientes y sucursales) se puede elegir al instante, sin esperar la respuesta del servidor.
  const [clientesNuevos, setClientesNuevos] = useState<ClienteOpc[]>([]);
  const [sucursalesNuevas, setSucursalesNuevas] = useState<(SucursalOpc & { clienteId: number })[]>([]);
  // Cliente final elegido que no estaba asociado a la constructora: se asocia al guardar (el servidor lo hace).
  const [asociadosLocales, setAsociadosLocales] = useState<Record<number, number[]>>({});

  const [dlgCliente, setDlgCliente] = useState<"cliente" | "final" | null>(null);
  const [dlgSucursal, setDlgSucursal] = useState(false);
  const [avisos, setAvisos] = useState<AvisoLinea[] | null>(null);
  const [previa, setPrevia] = useState(false);
  const [imagenes, setImagenes] = useState<Record<number, string | null>>({});
  const [saliendo, setSaliendo] = useState(false);

  const avisoOk = useRef(false);
  const formulario = useRef<HTMLFormElement>(null);
  const refsLinea = useRef(new Map<number, HTMLDivElement>());
  const cajaLineas = useRef<HTMLDivElement>(null);
  const foco = useRef<{ id: number | null; campo: "producto" | "cantidad" | "quitar" | "agregar" | "manilla" | "subir" | "bajar" | "elemento"; el?: HTMLElement } | null>(null);
  // Anuncio a lectores de pantalla (región propia: `useAviso` además pinta un aviso visible). El espacio final alterna para que
  // el mismo texto dos veces seguidas se vuelva a leer.
  const [anuncio, setAnuncio] = useState({ texto: "", n: 0 });
  const anunciar = useCallback((texto: string) => setAnuncio((a) => ({ texto, n: a.n + 1 })), []);
  const vivo = useRef(lineas);
  useLayoutEffect(() => {
    vivo.current = lineas;
  });

  /* ---------------------------------------------------------------- Datos derivados */
  const todos = useMemo(() => {
    const base = new Map(clientes.map((c) => [c.id, c]));
    for (const c of clientesNuevos) if (!base.has(c.id)) base.set(c.id, c);
    const lista = [...base.values()].map((c) => {
      const nuevas = sucursalesNuevas.filter((s) => s.clienteId === c.id);
      const extra = asociadosLocales[c.id];
      if (!nuevas.length && !extra) return c;
      const hayMatriz = nuevas.some((s) => s.casaMatriz);
      const sucursales = [
        ...c.sucursales.filter((s) => !nuevas.some((n) => n.id === s.id)).map((s) => (hayMatriz ? { ...s, casaMatriz: false } : s)),
        ...nuevas.map(({ id, nombre, direccion, casaMatriz }) => ({ id, nombre, direccion, casaMatriz })),
      ].sort(matrizPrimero);
      return { ...c, sucursales, asociados: extra ? [...new Set([...c.asociados, ...extra])] : c.asociados };
    });
    return clientesNuevos.length ? lista.sort(porNombre) : lista;
  }, [clientes, clientesNuevos, sucursalesNuevas, asociadosLocales]);

  const cliente = todos.find((c) => c.id === clienteId) ?? null;
  const esConstructora = cliente?.tipo === "constructora";
  const clienteFinal = esConstructora ? todos.find((c) => c.id === clienteFinalId) ?? null : null;
  /** De quién son las sucursales: del cliente final cuando cotiza una constructora. */
  const dueno = esConstructora ? clienteFinal : cliente;
  const sucursales = useMemo(() => dueno?.sucursales ?? [], [dueno]);
  const sucursal = sucursales.find((s) => s.id === sucursalId) ?? null;

  const stockDe = useMemo(() => new Map(productos.map((p) => [p.id, p.stock])), [productos]);
  const productoPorId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const opcionesProducto = useMemo<OpcionCombo<number>[]>(
    () => [
      { value: SIN_PRODUCTO, label: "Elige un producto…" },
      ...productos.map((p) => ({ value: p.id, label: `${p.codigo}${p.descripcion ? ` · ${p.descripcion}` : ""}${p.activo ? "" : " (inactivo)"}` })),
    ],
    [productos],
  );
  const opcionesCliente = useMemo<OpcionCombo<number>[]>(
    () => [
      { value: 0, label: "Elige un cliente…" },
      ...todos.map((c) => ({ value: c.id, label: `${c.razonSocial}${c.rut ? ` · ${rutMostrar(c.rut)}` : ""}${c.tipo === "constructora" ? " · constructora" : ""}` })),
    ],
    [todos],
  );
  // Clientes que pueden ser finales: primero los que le trabajan a la constructora, luego por nombre.
  const opcionesFinal = useMemo<OpcionCombo<number>[]>(() => {
    const para = new Set(cliente?.asociados ?? []);
    return [
      { value: 0, label: "Elige para qué cliente es…" },
      ...todos
        .filter((c) => c.tipo !== "constructora")
        .sort((a, b) => Number(para.has(b.id)) - Number(para.has(a.id)) || porNombre(a, b))
        .map((c) => ({ value: c.id, label: `${c.razonSocial}${para.has(c.id) ? " · le trabaja" : ""}` })),
    ];
  }, [todos, cliente]);
  const opcionesSucursal = useMemo<OpcionCombo<number>[]>(
    () => [
      {
        value: 0,
        label: sucursales.length
          ? "Sin sucursal"
          : dueno
            ? "Sin sucursales: agrega una con «Nueva sucursal»"
            : esConstructora
              ? "Elige primero el cliente final"
              : "Elige primero un cliente",
      },
      ...sucursales.map((s) => ({ value: s.id, label: `${s.nombre}${s.casaMatriz ? " (casa matriz)" : ""}` })),
    ],
    [sucursales, dueno, esConstructora],
  );
  const trabajaPara = useMemo(
    () => (cliente?.asociados ?? []).flatMap((id) => todos.find((c) => c.id === id)?.razonSocial ?? []),
    [cliente, todos],
  );

  const validas = useMemo(() => lineas.filter(lineaValida), [lineas]);
  const totales = useMemo(
    () => calcularTotales(validas.map((l) => ({ cantidad: aNum(l.cantidad), valorNeto: aNum(l.valorNeto), descuento: aNum(l.descuento) }))),
    [validas],
  );
  const unidades = useMemo(() => validas.reduce((t, l) => t + aNum(l.cantidad), 0), [validas]);

  /* --------------------------------------------------------------------- Encabezado */
  const tipo: TipoDocumento = modo === "editar" ? tipoDocumento : "COT";
  const nombreTipo = tipo === "NV" ? "nota de venta" : "cotización";
  const titulo = modo === "editar" ? `Editar ${nombreTipo}` : modo === "duplicar" ? "Duplicar cotización" : "Nueva cotización";
  const subtitulo =
    modo === "editar"
      ? `Estás editando el folio ${folio}. Su estado (${estadoNombre ?? ""}) no cambia.`
      : modo === "duplicar"
        ? `Copia del folio ${folioOrigen}. Se guarda como un documento nuevo, en estado Pendiente.`
        : "Elige el cliente, agrega los productos y guarda. Los totales se calculan solos.";
  const nota = modo === "editar" ? "Se mantiene la fecha y el estado del documento." : "Se guarda en estado Pendiente, con fecha de hoy.";
  const etiquetaGuardar = modo === "editar" ? "Guardar cambios" : "Guardar cotización";

  /* --------------------------------------------------------------- Foco y referencias */
  const registrar = useCallback((id: number, el: HTMLDivElement | null) => {
    if (el) refsLinea.current.set(id, el);
    else refsLinea.current.delete(id);
  }, []);
  // Tras agregar, quitar o elegir un producto, el foco va donde la demo lo deja.
  useLayoutEffect(() => {
    const f = foco.current;
    if (!f) return;
    foco.current = null;
    if (f.campo === "agregar") return void document.getElementById("nc-add")?.focus();
    const fila = f.id != null ? refsLinea.current.get(f.id) : null;
    if (!fila) return;
    // Tras mover una línea, el foco sigue a la línea (mover un nodo del DOM lo desenfoca): al mismo control que lo pidió.
    if (f.campo === "manilla" || f.campo === "subir" || f.campo === "bajar" || f.campo === "elemento") {
      const el = f.el?.isConnected ? f.el : fila.querySelector<HTMLElement>(`[data-mover="${f.campo === "elemento" ? "manilla" : f.campo}"]`);
      if (!el) return;
      // Sin abrir la lista si el control es el campo de producto (el foco por programa no debe desplegarla).
      el.dataset.sinAbrir = "1";
      el.focus({ preventScroll: true });
      delete el.dataset.sinAbrir;
      fila.scrollIntoView({ block: "nearest" });
      return;
    }
    if (f.campo === "producto") return void fila.querySelector<HTMLInputElement>("input.combo-in")?.focus();
    if (f.campo === "quitar") return void fila.querySelector<HTMLButtonElement>(".del")?.focus();
    const q = fila.querySelector<HTMLInputElement>('[data-f="qty"]');
    q?.focus();
    q?.select();
  });

  /* ------------------------------------------------------------------ Cliente y líneas */
  function aplicarCliente(c: ClienteOpc | null) {
    setClienteId(c?.id ?? null);
    setClienteFinalId(null);
    setSucursalId(c && c.tipo !== "constructora" ? matrizDe(c) : null);
    setErrores((e) => ({ ...e, cliente: undefined, final: undefined }));
    if (c) {
      despachar({ tipo: "cliente", lista: precios[c.listaPrecioId] ?? {} });
      despachar({ tipo: "asegurarUna" });
    }
  }
  function elegirCliente(id: number | null) {
    aplicarCliente(todos.find((c) => c.id === id) ?? null);
  }
  function elegirFinal(id: number | null) {
    const f = todos.find((c) => c.id === id) ?? null;
    setClienteFinalId(f?.id ?? null);
    setSucursalId(matrizDe(f));
    limpiarError("final");
    if (cliente && f && !cliente.asociados.includes(f.id)) {
      setAsociadosLocales((a) => ({ ...a, [cliente.id]: [...(a[cliente.id] ?? []), f.id] }));
      avisar(`${f.razonSocial} quedó asociado a ${cliente.razonSocial}`);
    }
  }

  const elegirProducto = useCallback(
    (id: number, valor: number) => {
      const p = valor ? productoPorId.get(valor) : undefined;
      const precio = p && cliente ? precios[cliente.listaPrecioId]?.[p.id] ?? null : null;
      despachar({ tipo: "producto", id, producto: p ? { id: p.id, codigo: p.codigo, descripcion: p.descripcion } : null, precio });
      setErrores((e) => (e.lineas ? { ...e, lineas: undefined } : e));
      if (p) foco.current = { id, campo: "cantidad" };
    },
    [productoPorId, cliente, precios],
  );
  const cambiarCampo = useCallback<React.ComponentProps<typeof FilaLinea>["onCampo"]>((id, campo, valor) => despachar({ tipo: "campo", id, campo, valor }), []);
  const quitarLinea = useCallback((id: number) => {
    const ls = vivo.current;
    const i = ls.findIndex((l) => l.id === id);
    const vecina = ls[i + 1] ?? ls[i - 1];
    foco.current = vecina ? { id: vecina.id, campo: "quitar" } : { id: null, campo: "agregar" };
    despachar({ tipo: "quitar", id });
  }, []);
  function agregarLinea() {
    foco.current = { id: siguiente, campo: "producto" };
    despachar({ tipo: "agregar" });
    limpiarError("lineas");
  }
  /** El botón de arriba del paso 2: la línea nueva queda PRIMERA, con el foco en su producto. */
  function agregarLineaArriba() {
    foco.current = { id: siguiente, campo: "producto" };
    despachar({ tipo: "agregar", al: "inicio" });
    limpiarError("lineas");
    anunciar(`Línea agregada al inicio. Ahora hay ${lineas.length + 1} líneas.`);
  }

  /* ----------------------------------------------------------------- Mover líneas */
  /** Cierra la lista de producto que esté abierta (si no, su popover quedaría suelto sobre otra línea). */
  const cerrarListas = () => {
    const a = document.activeElement;
    if (a instanceof HTMLInputElement && a.getAttribute("aria-expanded") === "true") a.blur();
  };
  /** Lleva la línea a la posición `hasta` (0 = primera). Es una sola acción del reductor: la línea se mueve completa. */
  const moverA = useCallback(
    (id: number, hasta: number, origen: "manilla" | "subir" | "bajar" | HTMLElement) => {
      const ls = vivo.current;
      const desde = ls.findIndex((l) => l.id === id);
      if (desde < 0) return;
      const destino = Math.max(0, Math.min(hasta, ls.length - 1));
      cerrarListas();
      if (destino === desde) {
        // Nada cambia de lugar (primera o última): el foco se queda donde estaba (aria-disabled no lo quita).
        anunciar(hasta < desde ? `La línea ${desde + 1} ya es la primera.` : hasta > desde ? `La línea ${desde + 1} ya es la última.` : `La línea ${desde + 1} sigue en la posición ${desde + 1}.`);
        const el = typeof origen === "string" ? refsLinea.current.get(id)?.querySelector<HTMLElement>(`[data-mover="${origen}"]`) : origen;
        el?.focus({ preventScroll: true });
        return;
      }
      foco.current = typeof origen === "string" ? { id, campo: origen } : { id, campo: "elemento", el: origen };
      despachar({ tipo: "mover", id, a: destino });
      anunciar(`Línea ${desde + 1} movida a la posición ${destino + 1}`);
    },
    [anunciar],
  );
  const moverPaso = useCallback(
    (id: number, paso: -1 | 1, origen: "manilla" | "subir" | "bajar" | HTMLElement) => {
      const i = vivo.current.findIndex((l) => l.id === id);
      if (i >= 0) moverA(id, i + paso, origen);
    },
    [moverA],
  );
  const manilla = useArrastreLineas({
    contenedor: cajaLineas,
    refs: refsLinea,
    ids: () => vivo.current.map((l) => l.id),
    alTerminar: (id, _desde, hasta) => moverA(id, hasta, "manilla"),
    alCancelar: (id) => {
      anunciar("Movimiento cancelado.");
      refsLinea.current.get(id)?.querySelector<HTMLElement>('[data-mover="manilla"]')?.focus({ preventScroll: true });
    },
  });

  /* ---------------------------------------------------------- Nuevo cliente / sucursal */
  function alGuardarCliente(r: ResultadoGuardarCliente) {
    const nuevos = [r.cliente, ...r.creados];
    setClientesNuevos((ls) => [...ls.filter((x) => !nuevos.some((n) => n.id === x.id)), ...nuevos]);
    const opc: ClienteOpc = r.cliente;
    if (dlgCliente === "final") {
      if (opc.tipo === "constructora") {
        avisar("Cliente creado. Una constructora no puede ser cliente final.");
        return;
      }
      if (cliente) setAsociadosLocales((a) => ({ ...a, [cliente.id]: [...new Set([...(a[cliente.id] ?? []), opc.id])] }));
      setClienteFinalId(opc.id);
      setSucursalId(matrizDe(opc));
      limpiarError("final");
      avisar("Cliente creado y asociado a la constructora");
      return;
    }
    aplicarCliente(opc);
    avisar("Cliente creado y elegido");
    setTimeout(() => document.getElementById("nc-proj")?.focus(), 60);
  }
  function alGuardarSucursal(s: SucursalGuardada) {
    if (!dueno) return;
    setSucursalesNuevas((ls) => [...ls.filter((x) => x.id !== s.id), { id: s.id, clienteId: dueno.id, nombre: s.nombre, direccion: s.direccion, casaMatriz: s.casaMatriz }]);
    setSucursalId(s.id);
    avisar("Sucursal creada y elegida");
    setTimeout(() => document.getElementById("nc-proj")?.focus(), 60);
  }
  function nuevaSucursal() {
    if (!cliente) {
      avisar("Elige primero el cliente");
      enfocar("nc-client");
    } else if (esConstructora && !clienteFinal) {
      avisar("Elige primero el cliente final");
      enfocar("nc-final");
    } else setDlgSucursal(true);
  }

  /* ----------------------------------------------------------------- Guardar y avisos */
  // El número ("Línea N") sale de la posición ACTUAL de la línea, en el orden en que se ven.
  const lineasConAviso = (a: AvisoLinea[]): LineaConAviso[] =>
    a
      .flatMap((x) => {
        const i = lineas.findIndex((l) => l.id === x.id);
        return i < 0 ? [] : [{ numero: i + 1, codigo: lineas[i].codigo, descripcion: lineas[i].descripcion, motivos: x.motivos }];
      })
      .sort((x, y) => x.numero - y.numero);

  function alEnviar(e: FormEvent<HTMLFormElement>) {
    const errs = erroresBloqueantes({
      hayCliente: !!cliente, necesitaFinal: esConstructora, hayFinal: !!clienteFinal, proyecto, lineasValidas: validas.length,
    });
    setErrores(errs);
    const primero = primerError(errs);
    if (primero) {
      e.preventDefault();
      enfocar(primero === "cliente" ? "nc-client" : primero === "final" ? "nc-final" : primero === "proyecto" ? "nc-proj" : "nc-add", { sinAbrir: primero !== "proyecto" && primero !== "lineas" });
      return;
    }
    if (!avisoOk.current) {
      const w = avisosDeLineas(lineas, (id) => stockDe.get(id) ?? null);
      if (w.length) {
        e.preventDefault();
        setAvisos(w);
        return;
      }
    }
    avisoOk.current = false;
  }
  function revisar() {
    // La primera con problema según el orden de ahora.
    const primero = avisos?.map((x) => ({ x, i: lineas.findIndex((l) => l.id === x.id) })).filter((y) => y.i >= 0).sort((a, b) => a.i - b.i)[0]?.x;
    setAvisos(null);
    if (!primero) return;
    const l = lineas.find((x) => x.id === primero.id);
    if (!l) return;
    const campo = campoARevisar(l, primero.motivos) === "cantidad" ? "qty" : "price";
    // Después de que la ventana se cierre y devuelva el foco a su origen.
    setTimeout(() => {
      const el = refsLinea.current.get(primero.id)?.querySelector<HTMLInputElement>(`[data-f="${campo}"]`);
      if (!el) return;
      el.scrollIntoView({ block: "center" });
      el.focus({ preventScroll: true });
      el.select();
    }, 0);
  }
  function guardarIgual() {
    avisoOk.current = true;
    setAvisos(null);
    formulario.current?.requestSubmit();
  }

  // Un error del servidor (cliente inactivo, folio, etc.) no se pierde en un aviso pasajero.
  // Con el número que la línea tiene en pantalla (el servidor cuenta solo las válidas), y el foco en su cantidad.
  useEffect(() => {
    if (!state?.error) return;
    const { linea, texto } = ubicarErrorDeLinea(state.error, vivo.current);
    avisar(texto);
    const q = linea ? refsLinea.current.get(linea.id)?.querySelector<HTMLInputElement>('[data-f="qty"]') : null;
    if (q) {
      q.scrollIntoView({ block: "center" });
      q.focus({ preventScroll: true });
    }
  }, [state, avisar]);

  /* -------------------------------------------------------------------- Vista previa */
  const documentoPrevia = useMemo<DocumentoImprimible | null>(() => {
    if (!previa || !cliente) return null;
    return imprimibleDesdeBorrador({
      tipo,
      folio,
      fecha,
      ejecutivo,
      cliente: { razonSocial: cliente.razonSocial, rut: cliente.rut, direccion: cliente.direccion, comuna: cliente.comuna },
      clienteFinal: clienteFinal ? { razonSocial: clienteFinal.razonSocial, rut: clienteFinal.rut } : null,
      sucursal: sucursal ? { nombre: sucursal.nombre, direccion: sucursal.direccion } : null,
      proyecto,
      observaciones,
      lineas: validas.map((l) => ({
        productoId: l.productoId, codigo: l.codigo, descripcion: l.descripcion, cantidad: aNum(l.cantidad), valorNeto: aNum(l.valorNeto), descuento: aNum(l.descuento),
      })),
      imagenes,
    });
  }, [previa, cliente, clienteFinal, sucursal, proyecto, observaciones, validas, imagenes, tipo, folio, fecha, ejecutivo]);

  async function abrirPrevia() {
    if (!cliente) {
      avisar("Elige un cliente para ver la vista previa");
      enfocar("nc-client");
      return;
    }
    setPrevia(true);
    const ids = [...new Set(validas.flatMap((l) => (l.productoId != null && !(l.productoId in imagenes) ? [l.productoId] : [])))];
    if (!ids.length) return;
    try {
      const r = await imagenesProductosAction(ids);
      setImagenes((m) => ({ ...m, ...Object.fromEntries(ids.map((id) => [id, null])), ...r }));
    } catch {
      /* sin imágenes: la hoja dibuja la caja */
    }
  }

  /* ---------------------------------------------------------- Ventana "Listo, … guardada" */
  const datosGuardada = guardado && !saliendo ? { folio: guardado.folio, cliente: guardado.cliente, proyecto: guardado.proyecto, total: guardado.total } : null;
  function verCotizaciones() {
    if (!guardado) return;
    setSaliendo(true);
    router.push(href("/documentos", { destacar: guardado.id }));
  }

  const descuentosTexto = totales.descuentos > 0 ? `−${formatCLP(totales.descuentos)}` : formatCLP(0);
  const errorServidor = !errores.lineas && state?.error ? ubicarErrorDeLinea(state.error, lineas).texto : "";
  const botonGuardar = pendiente ? "Guardando…" : etiquetaGuardar;

  return (
    <div className="page" id="p-new">
      <div className="page-head">
        <div>
          <p className="eyebrow">
            <Link href="/inicio">Inicio</Link><i>/</i><Link href="/documentos">Documentos</Link><i>/</i><span id="nc-crumb">{titulo}</span>
          </p>
          <h1><span id="nc-title">{titulo}</span><span className="nc-folio num" id="nc-folio">N° {folio}</span></h1>
          <p className="sub" id="nc-sub">{subtitulo}</p>
        </div>
        <div className="actions"><Link className="btn sec" href="/documentos">Cancelar</Link></div>
      </div>

      <form
        id="nc-form"
        ref={formulario}
        className="nc-grid"
        action={action}
        onSubmit={alEnviar}
        noValidate
        // React reinicia el formulario tras la acción; si el servidor responde con error se conserva lo elegido.
        onReset={(e) => e.preventDefault()}
        // Enter dentro de un campo no guarda la cotización (la demo sí lo hacía).
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
        }}
      >
        <input type="hidden" name="modo" value={modo === "editar" ? "editar" : "nueva"} />
        <input type="hidden" name="documentoId" value={documentoId ?? ""} />
        <input type="hidden" name="clonadoDe" value={clonadoDe ?? ""} />
        <input type="hidden" name="clienteId" value={clienteId ?? ""} />
        <input type="hidden" name="clienteFinalId" value={esConstructora ? clienteFinalId ?? "" : ""} />
        <input type="hidden" name="sucursalId" value={sucursal?.id ?? ""} />
        <input
          type="hidden"
          name="lineas"
          value={JSON.stringify(
            validas.map((l) => ({
              productoId: l.productoId, codigo: l.codigo, descripcion: l.descripcion, cantidad: aNum(l.cantidad), valorNeto: aNum(l.valorNeto),
              descuento: aNum(l.descuento), origenPrecio: l.origenPrecio,
            })),
          )}
        />

        <div className="nc-main">
          <section className="panel" aria-labelledby="nc-s1">
            <div className="nc-step">
              <span aria-hidden="true">1</span>
              <div><h2 id="nc-s1">Cliente y proyecto</h2><p className="panel-sub">Los precios salen de la lista de precios del cliente.</p></div>
            </div>
            <div className="nc-fields">
              <div className="field">
                <div className="nc-lab">
                  <label htmlFor="nc-client">Cliente<span className="req" aria-hidden="true">*</span></label>
                  {puedeCrearCliente && (
                    <button type="button" className="nc-newcli" id="nc-newcli" onClick={() => setDlgCliente("cliente")}><Icono nombre="mas" />Nuevo cliente</button>
                  )}
                </div>
                <Combobox<number>
                  id="nc-client"
                  options={opcionesCliente}
                  value={clienteId ?? 0}
                  onChange={(v) => elegirCliente(v || null)}
                  abrirAlEnfocar
                  valorVacio={0}
                  aria-invalid={!!errores.cliente}
                  aria-describedby="nc-e-client"
                />
                <p className="err" id="nc-e-client" role="alert" hidden={!errores.cliente}>{errores.cliente}</p>
              </div>
              {esConstructora && (
                <div className="field" id="nc-final-f">
                  <div className="nc-lab">
                    <label htmlFor="nc-final">Cliente final<span className="req" aria-hidden="true">*</span></label>
                    {puedeCrearCliente && (
                      <button type="button" className="nc-newcli" id="nc-newfinal" onClick={() => setDlgCliente("final")}><Icono nombre="mas" />Nuevo cliente</button>
                    )}
                  </div>
                  <Combobox<number>
                    id="nc-final"
                    options={opcionesFinal}
                    value={clienteFinalId ?? 0}
                    onChange={(v) => elegirFinal(v || null)}
                    abrirAlEnfocar
                    valorVacio={0}
                    aria-invalid={!!errores.final}
                    aria-describedby="nc-e-final"
                  />
                  <p className="err" id="nc-e-final" role="alert" hidden={!errores.final}>{errores.final}</p>
                  <span className="nc-help">La cotización va a nombre de la constructora, pero el trabajo es para este cliente.</span>
                </div>
              )}
              <div className="field">
                <div className="nc-lab">
                  <label htmlFor="nc-suc">Sucursal</label>
                  {puedeCrearCliente && (
                    <button type="button" className="nc-newcli" id="nc-newsuc" onClick={nuevaSucursal}><Icono nombre="mas" />Nueva sucursal</button>
                  )}
                </div>
                <Combobox<number> id="nc-suc" options={opcionesSucursal} value={sucursal?.id ?? 0} onChange={(v) => setSucursalId(v || null)} abrirAlEnfocar valorVacio={0} />
              </div>
              <div className="field">
                <label htmlFor="nc-proj">Proyecto<span className="req" aria-hidden="true">*</span></label>
                <input
                  className="input"
                  id="nc-proj"
                  name="proyecto"
                  maxLength={120}
                  autoComplete="off"
                  placeholder="Ej: Equipos tienda sector poniente"
                  aria-describedby="nc-e-proj"
                  aria-invalid={errores.proyecto ? true : undefined}
                  value={proyecto}
                  onChange={(e) => {
                    setProyecto(e.target.value);
                    limpiarError("proyecto");
                  }}
                />
                <p className="err" id="nc-e-proj" hidden={!errores.proyecto}>{errores.proyecto}</p>
              </div>
              <div className="field">
                <label id="nc-tl">Tipo de documento</label>
                <div className="seg" role="group" aria-labelledby="nc-tl">
                  <button type="button" data-t="Cotización" aria-pressed={tipo === "COT"}>Cotización</button>
                  <button type="button" data-t="Nota de venta" aria-pressed={tipo === "NV"} aria-disabled="true" onClick={() => avisar("La nota de venta no está disponible por el momento")}>
                    Nota de venta<em>Pronto</em>
                  </button>
                </div>
              </div>
            </div>
            {cliente && <FichaCliente cliente={cliente} trabajaPara={trabajaPara} final={clienteFinal} />}
          </section>

          <section className="panel" aria-labelledby="nc-s2">
            <div className="nc-step">
              <span aria-hidden="true">2</span>
              <div><h2 id="nc-s2">Detalle</h2><p className="panel-sub" id="nc-s2-sub">Productos, cantidades y descuentos.</p></div>
              {/* Sin cliente el paso está bloqueado y este botón no existe. */}
              {cliente && (
                <button type="button" className="btn sec sm nc-add-top" id="nc-add-top" title="Agregar una línea al inicio" aria-label="Agregar línea al inicio" onClick={agregarLineaArriba}>
                  <Icono nombre="mas" />Agregar línea
                </button>
              )}
            </div>
            {!cliente && <div className="nc-lock" id="nc-lock"><b>Primero elige el cliente</b>Así se cargan sus precios al elegir cada producto.</div>}
            {cliente && (
              <div id="nc-body">
                <div className="nc-lines" id="nc-lines-box">
                  <div className="ln-head" aria-hidden="true">
                    <span>N°</span><span>Producto</span><span className="r">Cantidad</span><span className="r">Precio base</span><span className="r">Desc. %</span>
                    <span className="r">Precio unit.</span><span className="r">Total neto</span><span></span>
                  </div>
                  <p className="sr-only" id="nc-mover-ayuda">Arrastra la manilla, o pulsa Alt más flecha arriba o abajo, para mover la línea.</p>
                  <div id="nc-lines" ref={cajaLineas}>
                    {lineas.map((l, i) => (
                      <FilaLinea
                        key={l.id}
                        linea={l}
                        numero={i + 1}
                        total={lineas.length}
                        stock={l.productoId != null ? stockDe.get(l.productoId) ?? null : null}
                        opciones={opcionesProducto}
                        onProducto={elegirProducto}
                        onCampo={cambiarCampo}
                        onQuitar={quitarLinea}
                        onMover={moverPaso}
                        manilla={manilla}
                        registrar={registrar}
                      />
                    ))}
                    {lineas.length === 0 && <p className="nc-empty-l">No hay líneas. Agrega un producto para empezar.</p>}
                    {/* Línea morada de 2 px: dónde caerá la línea que se arrastra (solo se ve durante el arrastre). */}
                    <span className="ln-drop" aria-hidden="true" />
                  </div>
                </div>
                <button type="button" className="nc-add" id="nc-add" onClick={agregarLinea}><Icono nombre="mas" />Agregar línea</button>
                <p className="err" id="nc-e-lines" role="alert" hidden={!errores.lineas && !errorServidor} style={{ marginTop: 8 }}>{errores.lineas ?? errorServidor}</p>
                <div className="field" style={{ marginTop: 20 }}>
                  <label htmlFor="nc-obs">Observaciones</label>
                  <textarea
                    className="input"
                    id="nc-obs"
                    name="observaciones"
                    rows={4}
                    // Las observaciones antiguas pueden pasar de 1.000: se respeta su largo.
                    maxLength={Math.max(1000, inicial?.observaciones.length ?? 0)}
                    placeholder="Condiciones, plazo de entrega, validez de la oferta…"
                    value={observaciones}
                    onChange={(e) => setObservaciones(e.target.value)}
                  />
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="nc-side">
          <section className="panel nc-sum" aria-labelledby="nc-st">
            <h2 id="nc-st">Resumen</h2>
            <dl className="nc-kv">
              <div><dt>Cliente</dt><dd id="nc-k-client">{cliente?.razonSocial ?? "—"}</dd></div>
              {clienteFinal && <div id="nc-k-final-r"><dt>Cliente final</dt><dd id="nc-k-final">{clienteFinal.razonSocial}</dd></div>}
              <div><dt>Líneas</dt><dd className="num" id="nc-k-lines">{validas.length}</dd></div>
              <div><dt>Unidades</dt><dd className="num" id="nc-k-units">{formatNum(unidades)}</dd></div>
            </dl>
            <div className="nc-tt" aria-live="polite">
              <div><span>Precio base</span><b className="num" id="nc-t-base">{formatCLP(totales.base)}</b></div>
              <div><span>Descuentos</span><b className="num" id="nc-t-disc">{descuentosTexto}</b></div>
              <div><span>Total neto</span><b className="num" id="nc-t-net">{formatCLP(totales.neto)}</b></div>
              <div><span>IVA (19%)</span><b className="num" id="nc-t-iva">{formatCLP(totales.iva)}</b></div>
              <div className="big"><span>Total</span><b className="num" id="nc-t-total">{formatCLP(totales.total)}</b></div>
            </div>
            <button className="btn pri" type="submit" id="nc-save" disabled={pendiente} aria-busy={pendiente}>{botonGuardar}</button>
            <button className="btn sec" type="button" id="nc-prev" onClick={() => void abrirPrevia()}><Icono nombre="ojo" />Vista previa</button>
            <p className="nc-note" id="nc-note">{nota}</p>
          </section>
        </aside>
      </form>

      <div className="nc-bar">
        <div><span>Total con IVA</span><b className="num" id="nc-bar-total">{formatCLP(totales.total)}</b></div>
        <button className="btn pri" type="submit" form="nc-form" id="nc-bar-save" disabled={pendiente} aria-busy={pendiente}>Guardar</button>
      </div>

      <div className="sr-only" role="status" aria-live="polite">{anuncio.texto}{anuncio.n % 2 ? "\u00a0" : ""}</div>

      <AvisoRevisaDlg lineas={avisos ? lineasConAviso(avisos) : null} alCerrar={() => setAvisos(null)} alRevisar={revisar} alGuardarIgual={guardarIgual} />
      <VistaPreviaDlg documento={documentoPrevia} alCerrar={() => setPrevia(false)} />
      <GuardadaDlg
        datos={datosGuardada}
        alDescargar={() => {
          if (!guardado) return;
          descargarPdf(guardado.id);
          avisar(`Preparando el documento ${guardado.folio}…`);
        }}
        alVerCotizaciones={verCotizaciones}
        alHacerOtra={() => {
          setSaliendo(true);
          alHacerOtra();
        }}
      />

      {/* Los diálogos de Comercial tienen su propio ámbito de estilos (sin `contents` la caja vacía agregaría un hueco a la página). */}
      {puedeCrearCliente && (
        <div className="cli-scope suc-scope" style={{ display: "contents" }}>
          <ClienteDialogo abierto={dlgCliente !== null} cliente={null} filas={todos.map(aFila)} alCerrar={() => setDlgCliente(null)} onGuardado={alGuardarCliente} />
          <SucursalDialogo
            abierto={dlgSucursal}
            clienteId={dueno?.id ?? 0}
            clienteNombre={dueno?.razonSocial}
            otras={sucursales}
            sinEstado
            alCerrar={() => setDlgSucursal(false)}
            onGuardado={alGuardarSucursal}
          />
        </div>
      )}
    </div>
  );
}
