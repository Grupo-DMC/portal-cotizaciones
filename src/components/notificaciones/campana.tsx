"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAviso } from "@/components/ui/avisos";
import { Icono } from "@/components/ui/icons";
import { iniciales, nivelesRecomendados, type Bandeja, type ItemBandeja, type NivelNotificacion, type TipoNotificacion } from "@/lib/notificaciones";
import { guardarPreferenciasAction, marcarNotificacionesLeidasAction } from "@/server/actions/notificaciones";
import { avisosPermitidos, emitirAvisos, equipoQuiereAvisos, guardarEquipo, leerEquipo, pedirPermiso, SIN_PERMISO } from "./equipo";

const CADA_MS = 30_000;
const PESTANAS = [["todo", "Todo"], ["avisos", "Avisos"], ["mios", "Mis cambios"]] as const;
type Pestana = (typeof PESTANAS)[number][0];
const NIVELES: [NivelNotificacion, string, string][] = [["avisar", "Avisar", "a"], ["mostrar", "Mostrar", "m"], ["ocultar", "Ocultar", "o"]];

/** Lo que se edita en "Qué quiero ver" hasta pulsar Guardar. */
interface Borrador {
  mine: boolean;
  desk: boolean;
  sound: boolean;
  lv: Record<TipoNotificacion, NivelNotificacion>;
}

/** Campana de la barra superior y su panel lateral de notificaciones. */
export function Campana({ inicial }: { inicial: Bandeja }) {
  const pathname = usePathname();
  const router = useRouter();
  const avisar = useAviso();

  // La bandeja llega del layout (que se revalida tras cada cambio propio) y de la consulta periódica.
  const [datos, setDatos] = useState(inicial);
  const [delServidor, setDelServidor] = useState(inicial);
  if (delServidor !== inicial) {
    setDelServidor(inicial);
    setDatos(inicial);
  }

  const [abierto, setAbierto] = useState(false);
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [ruta, setRuta] = useState(pathname);
  if (ruta !== pathname) {
    // Al navegar (también con Atrás) el panel se cierra.
    setRuta(pathname);
    setAbierto(false);
    setBorrador(null);
  }
  const [pestana, setPestana] = useState<Pestana>("todo");
  const [sinPermiso, setSinPermiso] = useState("");
  const [error, setError] = useState("");
  const [guardando, guardarTransicion] = useTransition();

  const dialogo = useRef<HTMLDialogElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const volver = useRef<HTMLButtonElement>(null);
  const ajustes = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const opciones = useRef<HTMLDivElement>(null);
  const pulsoEnFondo = useRef(false);
  /** Cambia con cada escritura: una consulta pedida antes no debe pisar lo recién guardado. */
  const version = useRef(0);
  /** Id más alto ya visto: lo posterior es una llegada. */
  const ultimo = useRef(inicial.ultimoId);
  const enPreferencias = borrador !== null;
  const veniaDePreferencias = useRef(false);

  const consultar = useCallback(async () => {
    // Con la pestaña oculta solo se consulta si este equipo pidió aviso del navegador o sonido.
    if (document.visibilityState !== "visible" && !equipoQuiereAvisos()) return;
    const alPedir = version.current;
    try {
      const r = await fetch("/api/notificaciones", { cache: "no-store" });
      if (!r.ok) return; // sin sesión: no se interrumpe a quien está escribiendo
      const nueva = (await r.json()) as Bandeja;
      if (alPedir !== version.current) return;
      setDatos((actual) => (JSON.stringify(actual) === JSON.stringify(nueva) ? actual : nueva));
    } catch {
      /* sin red: se reintenta en la próxima vuelta */
    }
  }, []);

  // Consulta discreta; en pausa con la pestaña oculta (salvo avisos activados) y al volver se pone al día.
  useEffect(() => {
    const reloj = setInterval(consultar, CADA_MS);
    document.addEventListener("visibilitychange", consultar);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", consultar);
    };
  }, [consultar]);

  // Sonido y aviso del navegador: solo para avisos que no se habían visto.
  useEffect(() => {
    const llegadas = datos.items.filter((n) => n.id > ultimo.current && n.nueva);
    ultimo.current = datos.ultimoId;
    if (llegadas.length) emitirAvisos(llegadas);
  }, [datos]);

  useLayoutEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierto && !d.open) {
      d.showModal();
      titulo.current?.focus();
    } else if (!abierto && d.open) d.close();
  }, [abierto]);

  useEffect(() => {
    if (enPreferencias) {
      if (opciones.current) opciones.current.scrollTop = 0;
      volver.current?.focus();
    } else if (veniaDePreferencias.current && dialogo.current?.open) ajustes.current?.focus();
    veniaDePreferencias.current = enPreferencias;
  }, [enPreferencias]);

  function abrir() {
    setBorrador(null);
    setAbierto(true);
    void consultar();
  }
  /** Cerrar descarta lo que no se haya guardado. */
  function cerrar() {
    veniaDePreferencias.current = false;
    setBorrador(null);
    setAbierto(false);
    boton.current?.focus();
  }

  function abrirPreferencias() {
    const equipo = leerEquipo();
    const desk = equipo.desk && avisosPermitidos();
    setSinPermiso(equipo.desk && !desk ? SIN_PERMISO : "");
    setError("");
    setBorrador({ mine: datos.verMisCambios, desk, sound: equipo.sound, lv: { ...datos.niveles } });
  }

  const editar = (cambios: Partial<Borrador>) => setBorrador((b) => b && { ...b, ...cambios });

  async function cambiarAvisosNavegador(marcado: boolean) {
    setSinPermiso("");
    editar({ desk: marcado });
    if (!marcado) return;
    const motivo = await pedirPermiso();
    // Si el navegador no lo concede, la casilla no puede quedar marcada.
    if (motivo) {
      editar({ desk: false });
      setSinPermiso(motivo);
    }
  }

  function guardar() {
    if (!borrador) return;
    setError("");
    version.current++;
    guardarTransicion(async () => {
      try {
        const nueva = await guardarPreferenciasAction({ verMisCambios: borrador.mine, niveles: borrador.lv });
        guardarEquipo({ desk: borrador.desk, sound: borrador.sound });
        setDatos(nueva);
        setBorrador(null);
      } catch {
        setError("No se pudo guardar. Inténtalo de nuevo.");
      }
    });
  }

  function marcarLeidas(ids?: number[]) {
    const antes = datos;
    version.current++;
    setDatos((d) => ({ ...d, items: d.items.map((n) => (!ids || ids.includes(n.id) ? { ...n, nueva: false } : n)) }));
    marcarNotificacionesLeidasAction(ids)
      .then(setDatos)
      .catch(() => {
        setDatos(antes);
        avisar("No se pudo marcar como leído");
      });
  }

  function abrirItem(n: ItemBandeja) {
    marcarLeidas([n.id]);
    if (!n.href) return;
    cerrar();
    router.push(n.href);
  }

  const sinLeer = datos.items.filter((n) => n.nueva).length;
  const visibles = datos.items.filter((n) => pestana === "todo" || (pestana === "avisos" ? n.aviso : n.propia));
  const grupos = [["Hoy", visibles.filter((n) => n.esHoy)], ["Antes", visibles.filter((n) => !n.esHoy)]] as const;
  const contador: Record<Pestana, number | null> = { todo: datos.items.length, avisos: sinLeer, mios: null };

  return (
    <div className="bell">
      <button
        ref={boton}
        type="button"
        className="bell-btn"
        aria-haspopup="dialog"
        aria-expanded={abierto}
        aria-controls="nd"
        aria-label={sinLeer ? `Notificaciones, ${sinLeer} sin leer` : "Notificaciones"}
        title="Notificaciones"
        onClick={abrir}
      >
        <Icono nombre="campana" />
        {sinLeer > 0 && <span className="bell-badge" aria-hidden="true">{sinLeer > 9 ? "9+" : sinLeer}</span>}
      </button>

      <dialog
        ref={dialogo}
        id="nd"
        className="nd"
        aria-labelledby="nd-t"
        onCancel={(e) => {
          e.preventDefault();
          // Como en el prototipo: Escape cierra todo el panel y descarta lo no guardado.
          cerrar();
        }}
        onClose={() => {
          if (!dialogo.current?.open && abierto) cerrar();
        }}
        onMouseDown={(e) => {
          pulsoEnFondo.current = e.target === dialogo.current;
        }}
        onClick={(e) => {
          if (pulsoEnFondo.current && e.target === dialogo.current) cerrar();
        }}
      >
        <div className="nd-view" hidden={enPreferencias}>
          <div className="nd-head">
            <div className="gr">
              <h2 id="nd-t" ref={titulo} tabIndex={-1}>Notificaciones</h2>
              <div className="nd-sub">
                <span aria-live="polite">{sinLeer ? `${sinLeer} ${sinLeer === 1 ? "aviso" : "avisos"} sin leer` : "Estás al día"}</span>
                {sinLeer > 0 && (
                  <button
                    type="button"
                    className="nd-all"
                    onClick={() => {
                      marcarLeidas();
                      titulo.current?.focus();
                    }}
                  >
                    Marcar todo como leído
                  </button>
                )}
              </div>
            </div>
            <button ref={ajustes} type="button" className="nd-ib" aria-label="Qué quiero ver" title="Qué quiero ver" onClick={abrirPreferencias}>
              <Icono nombre="ajustes" />
            </button>
            <button type="button" className="nd-ib" aria-label="Cerrar" title="Cerrar" onClick={cerrar}>
              <Icono nombre="cerrar" />
            </button>
          </div>
          <div className="nd-tabs" role="group" aria-label="Filtrar notificaciones">
            {PESTANAS.map(([clave, texto]) => (
              <button
                key={clave}
                type="button"
                aria-pressed={pestana === clave}
                onClick={() => {
                  setPestana(clave);
                  if (lista.current) lista.current.scrollTop = 0;
                }}
              >
                {texto}
                {contador[clave] !== null && <em>{contador[clave]}</em>}
              </button>
            ))}
          </div>
          <div className="nd-scroll" ref={lista}>
            {visibles.length === 0 ? (
              <div className="nd-empty">
                <b>Nada por aquí</b>
                {pestana === "mios" && !datos.verMisCambios
                  ? 'Tus cambios están ocultos en "Qué quiero ver".'
                  : "Cuando pase algo, aparecerá en esta lista."}
              </div>
            ) : (
              grupos.map(([nombre, items]) =>
                items.length === 0 ? null : (
                  <Fragment key={nombre}>
                    <h3 className="nd-group">{nombre}</h3>
                    {items.map((n) => (
                      <Item key={n.id} n={n} alAbrir={abrirItem} />
                    ))}
                  </Fragment>
                ),
              )
            )}
          </div>
        </div>

        <div className="nd-view" hidden={!enPreferencias}>
          <div className="nd-head centrada">
            <button ref={volver} type="button" className="nd-ib box" aria-label="Volver sin guardar" title="Volver" onClick={() => setBorrador(null)}>
              <Icono nombre="chevronIzquierda" />
            </button>
            <div className="gr">
              <h2>Qué quiero ver</h2>
            </div>
            <button type="button" className="nd-ib" aria-label="Cerrar" title="Cerrar" onClick={cerrar}>
              <Icono nombre="cerrar" />
            </button>
          </div>
          <div className="nd-scroll" ref={opciones}>
            {borrador && (
              <>
                <p className="nd-legend">
                  <i className="a">Avisar</i> suma al número rojo. <i className="m">Mostrar</i> lo deja en la lista sin avisar. <i>Ocultar</i> no lo
                  muestra. Vale para lo que hacen los demás.
                </p>
                <div className="nd-checks">
                  <Casilla
                    titulo="Mostrar mis propios cambios"
                    detalle={'Lo que creas, editas o eliminas, en "Mis cambios". Nunca suma al número.'}
                    marcada={borrador.mine}
                    alCambiar={(v) => editar({ mine: v })}
                  />
                  <Casilla
                    titulo="Avisos del navegador en este equipo"
                    detalle={'Un aviso en pantalla con lo que es "Avisar", aunque estés en otra pestaña.'}
                    marcada={borrador.desk}
                    alCambiar={cambiarAvisosNavegador}
                  />
                  {sinPermiso && <p className="nd-alerta" role="alert">{sinPermiso}</p>}
                  <Casilla
                    titulo="Sonido al llegar un aviso"
                    detalle={'Un "ding" corto con lo que es "Avisar".'}
                    marcada={borrador.sound}
                    alCambiar={(v) => editar({ sound: v })}
                  />
                </div>
                {datos.grupos.map((g) => (
                  <Fragment key={g.titulo}>
                    <h3 className="nd-group">{g.titulo}</h3>
                    {g.tipos.map((t) => (
                      <div className="nd-row" role="group" aria-label={t.texto} key={t.clave}>
                        <span>{t.texto}</span>
                        <span className="nd-seg">
                          {NIVELES.map(([nivel, texto, v]) => (
                            <button
                              key={nivel}
                              type="button"
                              data-v={v}
                              aria-pressed={borrador.lv[t.clave] === nivel}
                              onClick={() => setBorrador((b) => b && { ...b, lv: { ...b.lv, [t.clave]: nivel } })}
                            >
                              {texto}
                            </button>
                          ))}
                        </span>
                      </div>
                    ))}
                  </Fragment>
                ))}
              </>
            )}
          </div>
          {error && <p className="nd-alerta pie" role="alert">{error}</p>}
          <div className="nd-foot">
            <button
              type="button"
              className="btn sec"
              onClick={() => {
                setSinPermiso("");
                editar({ mine: true, desk: false, sound: false, lv: nivelesRecomendados() });
              }}
            >
              Volver a lo recomendado
            </button>
            <button type="button" className="btn pri" onClick={guardar} disabled={guardando} aria-busy={guardando}>
              {guardando ? "Guardando…" : "Guardar"}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

function Item({ n, alAbrir }: { n: ItemBandeja; alAbrir: (n: ItemBandeja) => void }) {
  const tono = n.sistema ? " warn" : n.propia ? "" : n.aviso ? " strong" : " other";
  return (
    <button type="button" className={n.nueva ? "nd-item unread" : "nd-item"} onClick={() => alAbrir(n)}>
      <span className={`nd-av${tono}`} aria-hidden="true">{n.propia ? "TÚ" : iniciales(n.actor)}</span>
      <span className="nd-tx">
        <span>
          {!n.sistema && <><b>{n.propia ? "Tú" : n.actor}</b> </>}
          {n.verbo}
          {n.referencia && <> <b>{n.referencia}</b></>}
          {n.detalle && ` ${n.detalle}`}
        </span>
        {n.lugar && <span className="nd-where">{n.lugar}</span>}
        <span className="nd-meta">
          {n.cuando}
          <span className="nd-tag">{n.etiqueta}</span>
          {n.nueva && <span className="nd-tag new">Nuevo</span>}
        </span>
      </span>
    </button>
  );
}

function Casilla({ titulo, detalle, marcada, alCambiar }: { titulo: string; detalle: string; marcada: boolean; alCambiar: (v: boolean) => void }) {
  return (
    <label className="nd-chk">
      <input type="checkbox" checked={marcada} onChange={(e) => alCambiar(e.target.checked)} />
      <span>
        <b>{titulo}</b>
        <span>{detalle}</span>
      </span>
    </label>
  );
}
