"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  AccionesSeguimiento, armarPasos, claseConfirmar, ejecutarSeguimiento, notasDe, NotasPorAccion, textoConfirmar, textoHecho,
  type NotasAccion, type ResultadoOk,
} from "@/components/seguimiento/acciones-seguimiento";
import { MandarADlg, type DocumentoMandar } from "@/components/seguimiento/mandar-a-dlg";
import { useAviso } from "@/components/ui/avisos";
import { Icono } from "@/components/ui/icons";
import { EstadoPill } from "@/components/ui/server";
import { alternarEleccion, defAccion, esCombinable, OFRECE_MANDAR, PREGUNTA_ESTADO, type AccionId, type PasoAccion } from "@/lib/estados";
import { formatCLP } from "@/lib/format";
import { DIAS_SEGUIMIENTO, esUrgente, haceDias, type DatosSeguimiento, type TarjetaSeguimiento } from "@/lib/seguimiento";
import { href } from "@/lib/urls";
import { cargarSeguimientoAction } from "@/server/actions/documentos";

/**
 * Recordatorio de seguimiento del Inicio: el aviso fijo y su ventana (`<dialog class="fu">` del prototipo).
 *
 * La ventana se abre sola UNA vez por inicio de sesión (si hay cotizaciones propias sin seguimiento) y siempre desde el
 * botón "Actualizar ahora" del aviso. "Una vez por inicio de sesión" = el servidor entrega un identificador que cambia en
 * cada ingreso (`sesionId`) y el navegador recuerda el último con el que la mostró (`localStorage`: vale para todas las
 * pestañas del mismo ingreso, y un ingreso nuevo, aunque sea el mismo usuario, no coincide con el guardado). Se anota
 * DESPUÉS de que la ventana se abrió de verdad (nunca antes de mostrarla ni en un efecto que se cancela).
 */

const CLAVE_VISTO = "dmc-recordatorio-sesion";
const ESPERA_APERTURA_MS = 300;

/** Si el navegador no deja usar `localStorage`, al menos no se repite mientras no se recargue la página. */
let vistoEnMemoria: string | null = null;

function yaMostrado(sesionId: string) {
  if (vistoEnMemoria === sesionId) return true;
  try {
    return localStorage.getItem(CLAVE_VISTO) === sesionId;
  } catch {
    return false;
  }
}

function marcarMostrado(sesionId: string) {
  vistoEnMemoria = sesionId;
  try {
    localStorage.setItem(CLAVE_VISTO, sesionId);
  } catch {
    /* sin almacenamiento: queda la marca en memoria */
  }
}

type Alcance = "mias" | "equipo";

interface Hecha { id: number; folio: number; cliente: string; propia: boolean; texto: string }

/** Lo elegido en una tarjeta: una acción, o despacho y facturación juntos (solo con la cotización Aprobada). */
interface Eleccion { id: number; acciones: AccionId[] }

/** La ventana "¿A dónde la mandamos?" abierta sobre esta tarjeta recién aprobada. */
interface Mandar { tarjeta: TarjetaSeguimiento; documento: DocumentoMandar }

export interface AvisoSeguimientoDatos { propio: boolean; cantidad: number; diasMax: number }

export function SeguimientoInicio({
  aviso, datos, sesionId, verListado,
}: {
  /** Lo que dice el aviso fijo; null si no hay nada pendiente (el aviso no se pinta). */
  aviso: AvisoSeguimientoDatos | null;
  /** Lo pendiente al cargar la página (con esto se abre sola; el botón del aviso pide datos nuevos). */
  datos: DatosSeguimiento;
  sesionId: string;
  /** Puede abrir el listado de documentos (permiso 302). */
  verListado: boolean;
}) {
  const router = useRouter();
  const avisar = useAviso();
  const [abierta, setAbierta] = useState(false);
  const [alcance, setAlcance] = useState<Alcance>("mias");
  const [lista, setLista] = useState(datos);
  /** Aprobadas desde esta ventana: siguen a la vista, con las acciones de Aprobada, para mandarlas a despacho o a facturar. */
  const [abiertas, setAbiertas] = useState<TarjetaSeguimiento[]>([]);
  const [hechas, setHechas] = useState<Hecha[]>([]);
  const [conf, setConf] = useState<Eleccion | null>(null);
  const [notas, setNotas] = useState<NotasAccion>({});
  const [mandar, setMandar] = useState<Mandar | null>(null);
  const [ocupado, setOcupado] = useState<number | null>(null);
  const [fallo, setFallo] = useState<{ id: number; texto: string } | null>(null);
  const [cargando, setCargando] = useState(false);

  const dialogo = useRef<HTMLDialogElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const pulsoEnFondo = useRef(false);
  /** Hubo cambios guardados: al cerrar se recarga el Inicio. */
  const cambio = useRef(false);
  /** Selector del control que debe recibir el foco tras el próximo dibujo. */
  const foco = useRef<string | null>(null);

  function abrir(sc: Alcance) {
    setAlcance(sc);
    setConf(null);
    setNotas({});
    setMandar(null);
    setAbiertas([]);
    setHechas([]);
    setFallo(null);
    setAbierta(true);
  }

  const abrirRef = useRef(abrir);
  useEffect(() => {
    abrirRef.current = abrir;
  });

  // Layout: `close()` debe correr antes de quitar el contenido para que el navegador devuelva el foco a su origen.
  useLayoutEffect(() => {
    const d = dialogo.current;
    if (!d || !abierta) return;
    const origen = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!d.open) d.showModal();
    titulo.current?.focus();
    // Recién ahora se anota: la ventana ya está abierta.
    marcarMostrado(sesionId);
    return () => {
      if (d.open) d.close();
      if (origen?.isConnected && (!document.activeElement || document.activeElement === document.body)) origen.focus();
    };
  }, [abierta, sesionId]);

  // Apertura automática: una vez por inicio de sesión y solo si hay cotizaciones propias sin seguimiento.
  const hayPropias = datos.mias.length > 0;
  const recientes = useRef(datos);
  useEffect(() => {
    recientes.current = datos;
  });
  useEffect(() => {
    if (!hayPropias || yaMostrado(sesionId)) return;
    // Da tiempo a que se pinte el Inicio (como la demo). Si se sale antes de la página, no se abre ni se anota.
    const t = setTimeout(() => {
      setLista(recientes.current);
      abrirRef.current("mias");
    }, ESPERA_APERTURA_MS);
    return () => clearTimeout(t);
  }, [hayPropias, sesionId]);

  // Foco pedido por una acción (después de que el contenido nuevo está dibujado).
  useEffect(() => {
    const selector = foco.current;
    if (!selector) return;
    foco.current = null;
    // Sin control al que ir (se terminó la última tarjeta: "¡Listo, estás al día!") el foco va al título de la ventana.
    const poner = () => (dialogo.current?.querySelector<HTMLElement>(selector) ?? titulo.current)?.focus();
    poner();
    // Tras cerrar "¿A dónde la mandamos?" el navegador puede devolver el foco al botón que ya no existe y pisar el pedido:
    // si el foco no quedó dentro de la ventana, se pide de nuevo (pronto y otra vez más tarde). Sin limpieza: otro dibujo
    // no debe cancelarlo.
    for (const espera of [0, 60]) {
      setTimeout(() => {
        if (dialogo.current?.open && !dialogo.current.contains(document.activeElement)) poner();
      }, espera);
    }
  });

  /** `navega`: se cierra para ir a otra página (esa carga ya trae datos nuevos). */
  function cerrar(navega = false) {
    setAbierta(false);
    setConf(null);
    setNotas({});
    setMandar(null);
    setFallo(null);
    if (cambio.current && !navega) {
      cambio.current = false;
      router.refresh();
    }
  }

  async function actualizarAhora() {
    if (cargando) return;
    setCargando(true);
    let fresca = datos;
    try {
      fresca = await cargarSeguimientoAction();
    } catch {
      avisar("No se pudo actualizar la lista. Se muestra la última cargada.");
    }
    setLista(fresca);
    setCargando(false);
    abrir(fresca.mias.length || !fresca.equipo ? "mias" : "equipo");
  }

  const delAlcance = (sc: Alcance) => (t: { propia: boolean }) => sc === "equipo" || t.propia;
  const pendientesDe = (sc: Alcance) => {
    const base = sc === "mias" ? lista.mias : (lista.equipo ?? []);
    return [...base.filter((t) => !abiertas.some((a) => a.id === t.id)), ...abiertas.filter(delAlcance(sc))];
  };
  const pendientes = pendientesDe(alcance);
  const terminadas = hechas.filter(delAlcance(alcance));

  /**
   * Lo que pasa en la lista cuando una o varias acciones se guardaron bien (las mismas reglas para el clic de la tarjeta y para
   * la ventana "¿A dónde la mandamos?"): la tarjeta pasa a "Actualizadas ahora" con el texto de lo hecho. Al aprobar, en cambio,
   * se queda (ya como Aprobada) para decidir qué sigue y encima salta "¿A dónde la mandamos?".
   */
  function aplicarResultado(t: TarjetaSeguimiento, ids: AccionId[], r: ResultadoOk) {
    cambio.current = true;
    setLista(r.datos);
    setConf(null);
    setNotas({});
    const nueva = OFRECE_MANDAR && ids.length === 1 && ids[0] === "aprobar" && r.actual?.estado === "A" ? r.actual : null;
    setAbiertas((xs) => [...xs.filter((x) => x.id !== t.id), ...(nueva ? [nueva] : [])]);
    if (nueva) {
      const final = nueva.clienteFinal && ` · para ${nueva.clienteFinal}`;
      setMandar({ tarjeta: nueva, documento: { id: nueva.id, folio: nueva.folio, cliente: nueva.cliente, detalle: `${nueva.proyecto}${final}`, monto: nueva.total } });
    } else {
      setHechas((xs) => [...xs.filter((x) => x.id !== t.id), { id: t.id, folio: t.folio, cliente: t.cliente, propia: t.propia, texto: textoHecho(ids) }]);
      foco.current = ".fu-card .fu-b";
    }
  }

  async function guardar(t: TarjetaSeguimiento, pasos: PasoAccion[]) {
    if (ocupado !== null || pasos.length === 0) return;
    setOcupado(t.id);
    setFallo(null);
    try {
      const r = await ejecutarSeguimiento(t.id, pasos);
      if ("error" in r) {
        setFallo({ id: t.id, texto: r.error });
        if (r.datos) setLista(r.datos);
        return;
      }
      aplicarResultado(t, pasos.map((p) => p.accion), r);
    } finally {
      setOcupado(null);
    }
  }

  function elegir(t: TarjetaSeguimiento, accion: AccionId) {
    // Sin pregunta (Sin novedades): un clic y se guarda.
    if (defAccion(accion)?.pregunta === null) return void guardar(t, [{ accion, nota: "" }]);
    const actuales = conf && conf.id === t.id ? conf.acciones : [];
    const propia = actuales.length > 0;
    // Despacho y facturación se suman o se quitan entre sí; cualquier otro botón reemplaza la elección (y si ya era la única, la cierra).
    const siguientes = !esCombinable(t.estado, accion) && actuales.length === 1 && actuales[0] === accion ? [] : alternarEleccion(t.estado, actuales, accion);
    setFallo(null);
    setConf(siguientes.length > 0 ? { id: t.id, acciones: siguientes } : null);
    setNotas((n) => notasDe(propia ? n : {}, siguientes));
    foco.current = siguientes.includes(accion) ? `#fu-note-${accion}` : `.fu-card[data-f="${t.folio}"] [data-a="${accion}"]`;
  }

  /** La ventana "¿A dónde la mandamos?" mandó bien: la tarjeta pasa a "Actualizadas ahora". */
  function mandado(r: ResultadoOk, pasos: PasoAccion[]) {
    if (!mandar) return;
    const { tarjeta } = mandar;
    setMandar(null);
    aplicarResultado(tarjeta, pasos.map((p) => p.accion), r);
  }

  /** "Ahora no", Escape o la X: la tarjeta se queda Aprobada, con sus botones, y el foco vuelve a ella. */
  function cerrarMandar() {
    if (mandar) foco.current = `.fu-card[data-f="${mandar.tarjeta.folio}"] .fu-b`;
    setMandar(null);
  }

  const hayPendientes = pendientes.length > 0;
  const quien = alcance === "mias" ? "Tienes " : "El equipo tiene ";
  const contar = (sc: Alcance) => pendientesDe(sc).length;

  return (
    <>
      {aviso && (
        <section className="fu-banner" aria-label="Seguimiento pendiente">
          <div className="fu-ic"><Icono nombre="reloj" /></div>
          <div className="gr">
            <b>
              {aviso.propio
                ? `${aviso.cantidad} ${aviso.cantidad === 1 ? "cotización tuya espera" : "cotizaciones tuyas esperan"}`
                : `El equipo tiene ${aviso.cantidad} ${aviso.cantidad === 1 ? "cotización que espera" : "cotizaciones que esperan"}`}{" "}
              seguimiento
            </b>
            <span>La más antigua lleva {aviso.diasMax} días sin novedades.</span>
          </div>
          <button type="button" className="btn pri" aria-haspopup="dialog" aria-busy={cargando || undefined} disabled={cargando} onClick={actualizarAhora}>
            Actualizar ahora
          </button>
        </section>
      )}

      <dialog
        ref={dialogo}
        className="fu"
        id="fu"
        aria-labelledby="fu-t"
        onCancel={(e) => {
          e.preventDefault();
          cerrar();
        }}
        onClose={() => {
          if (abierta && !dialogo.current?.open) cerrar();
        }}
        onMouseDown={(e) => {
          pulsoEnFondo.current = e.target === dialogo.current;
        }}
        onClick={(e) => {
          if (pulsoEnFondo.current && e.target === dialogo.current) cerrar();
        }}
      >
        {abierta && (
          <>
            <div className="fu-head">
              <div className={hayPendientes ? "fu-ic" : "fu-ic ok"} id="fu-ic">
                <Icono nombre={hayPendientes ? "reloj" : "check"} />
              </div>
              <div className="gr">
                <h2 id="fu-t" ref={titulo} tabIndex={-1}>
                  {hayPendientes
                    ? `${quien}${pendientes.length} ${pendientes.length === 1 ? "cotización sin seguimiento" : "cotizaciones sin seguimiento"}`
                    : alcance === "mias" ? "¡Listo, estás al día!" : "El equipo está al día"}
                </h2>
                <p id="fu-p">
                  {hayPendientes
                    ? `Llevan ${DIAS_SEGUIMIENTO} días o más sin novedades. Cuéntanos qué dijo el cliente para que ninguna quede olvidada.`
                    : `Te avisaremos cuando alguna lleve ${DIAS_SEGUIMIENTO} días sin novedades.`}
                </p>
              </div>
              <button type="button" className="fu-x" id="fu-x" aria-label="Cerrar" title="Cerrar" onClick={() => cerrar()}>
                <Icono nombre="cerrar" />
              </button>
            </div>

            {lista.equipo && (
              <div className="fu-tabs" id="fu-tabs" role="group" aria-label="Qué cotizaciones ver">
                {([["mias", "Mías"], ["equipo", "Todo el equipo"]] as const).map(([sc, texto]) => (
                  <button
                    key={sc}
                    type="button"
                    data-scope={sc}
                    aria-pressed={alcance === sc}
                    onClick={() => {
                      setAlcance(sc);
                      setConf(null);
                      setFallo(null);
                    }}
                  >
                    {texto} <em>{contar(sc)}</em>
                  </button>
                ))}
              </div>
            )}

            <div className="fu-list" id="fu-list">
              {pendientes.map((t) => (
                <Tarjeta
                  key={t.id}
                  t={t}
                  reciente={abiertas.some((a) => a.id === t.id)}
                  equipo={alcance === "equipo"}
                  conf={conf && conf.id === t.id ? conf.acciones : []}
                  notas={notas}
                  alCambiarNota={(id, texto) => setNotas((n) => ({ ...n, [id]: texto }))}
                  ocupado={ocupado === t.id}
                  error={fallo?.id === t.id ? fallo.texto : ""}
                  alElegir={(a) => elegir(t, a)}
                  alCancelar={() => {
                    setConf(null);
                    setNotas({});
                    foco.current = `.fu-card[data-f="${t.folio}"] .fu-b`;
                  }}
                  alConfirmar={() => conf && guardar(t, armarPasos(conf.acciones, notas))}
                  alEditar={() => cerrar(true)}
                />
              ))}
              {!hayPendientes && (
                <div className="fu-clear">
                  <b>Nada pendiente por ahora</b>Buen trabajo.
                </div>
              )}
              {terminadas.length > 0 && (
                <>
                  <p className="fu-sec">Actualizadas ahora</p>
                  {terminadas.map((h) => (
                    <div key={h.id} className="fu-done">
                      <Icono nombre="check" />
                      <span><b className="num">Folio {h.folio}</b> · {h.cliente} — {h.texto}</span>
                    </div>
                  ))}
                </>
              )}
            </div>

            <div className="fu-foot">
              <button type="button" className="btn sec" id="fu-later" onClick={() => cerrar()}>
                {hayPendientes ? "Recordarme más tarde" : "Cerrar"}
              </button>
              {verListado && (
                <Link className="btn sec" id="fu-go" href={href("/documentos", { anio: "todos", mes: "todos" })} onClick={() => cerrar(true)}>
                  <Icono nombre="lista" />Ver listado de documentos
                </Link>
              )}
            </div>
          </>
        )}
      </dialog>

      {/* Fuera del `<dialog class="fu">`: así sus eventos (Escape, clics) no llegan a la ventana de abajo. `#p-docs` da los estilos de `.dlg` y `.st-*`. */}
      <div id="p-docs" style={{ display: "contents" }}>
        <MandarADlg
          documento={mandar?.documento ?? null}
          alCerrar={cerrarMandar}
          alTerminar={mandado}
          alFallar={(r) => {
            if (r.datos) setLista(r.datos);
          }}
        />
      </div>
    </>
  );
}

function Tarjeta({
  t, reciente, equipo, conf, notas, ocupado, error, alCambiarNota, alElegir, alCancelar, alConfirmar, alEditar,
}: {
  t: TarjetaSeguimiento;
  /** Aprobada desde esta ventana. */
  reciente: boolean;
  /** Pestaña "Todo el equipo": se agrega el ejecutivo. */
  equipo: boolean;
  /** Lo elegido en esta tarjeta (vacío = nada). */
  conf: AccionId[];
  notas: NotasAccion;
  ocupado: boolean;
  error: string;
  alCambiarNota: (id: AccionId, texto: string) => void;
  alElegir: (a: AccionId) => void;
  alCancelar: () => void;
  alConfirmar: () => void;
  alEditar: () => void;
}) {
  const tarde = esUrgente(t.dias) && !reciente;
  const pregunta = PREGUNTA_ESTADO[t.estado];

  return (
    <article className={tarde ? "fu-card late" : "fu-card"} data-f={t.folio}>
      <div className="fu-top">
        <div className="fu-who">
          <b className="num">Folio {t.folio}</b>
          <EstadoPill codigo={t.estado} />
          <span className="fu-cli">{t.cliente}</span>
          <span className="fu-proj">
            {t.proyecto}{t.clienteFinal && ` · para ${t.clienteFinal}`}{equipo && ` · ${t.ejecutivo}`}
          </span>
        </div>
        <div className="fu-amt">
          <b className="num">{formatCLP(t.total)}</b>
          <span className={tarde ? "fu-age late" : "fu-age"}>
            {reciente ? "Actualizada recién" : `${t.creada ? "Creada " : "Último seguimiento "}${haceDias(t.dias)}`}
          </span>
        </div>
      </div>
      {pregunta && <p className="fu-q">{pregunta}</p>}
      <AccionesSeguimiento
        estado={t.estado}
        variante="botones"
        elegidas={conf}
        alElegir={alElegir}
        deshabilitado={ocupado}
        editar={{ href: href("/documentos/cotizacion", { editar: t.id }), alNavegar: alEditar }}
      />
      {error && <p className="fu-err" role="alert">{error}</p>}
      {conf.length > 0 && (
        <div className="fu-conf">
          <NotasPorAccion ids={conf} notas={notas} alCambiar={alCambiarNota} idBase="fu-note" />
          <div className="row">
            <button type="button" className="btn sec sm" onClick={alCancelar} disabled={ocupado}>Cancelar</button>
            <button type="button" className={`btn sm ${claseConfirmar(conf)}`} onClick={alConfirmar} disabled={ocupado} aria-busy={ocupado || undefined}>
              {textoConfirmar(conf)}
            </button>
          </div>
        </div>
      )}
    </article>
  );
}
