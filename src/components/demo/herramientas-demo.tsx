"use client";

import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { cerrarSesion } from "@/app/login/actions";
import { useAviso } from "@/components/ui/avisos";
import { Icono } from "@/components/ui/icons";
import { pasarDiasDemoAction, restablecerDemoAction, volverAHoyDemoAction } from "@/server/actions/demo";
import type { ActionState } from "@/server/actions/helpers";

/**
 * Botón "Demo" y su ventana. Solo se monta cuando el servidor lo permite (administrador, fuera de
 * producción); las acciones lo vuelven a comprobar.
 */
export function HerramientasDemo({ fecha, dias }: { fecha: string; dias: number }) {
  const pathname = usePathname();
  const avisar = useAviso();
  const [abierta, setAbierta] = useState(false);
  const [ruta, setRuta] = useState(pathname);
  if (ruta !== pathname) {
    setRuta(pathname);
    setAbierta(false);
  }
  const [armado, setArmado] = useState(false);
  const [ocupado, transicion] = useTransition();
  const dialogo = useRef<HTMLDialogElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const pulsoEnFondo = useRef(false);

  useLayoutEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierta && !d.open) {
      d.showModal();
      titulo.current?.focus();
    } else if (!abierta && d.open) d.close();
  }, [abierta]);

  // "Restablecer" pide un segundo toque durante 4 segundos.
  useEffect(() => {
    if (!armado) return;
    const t = setTimeout(() => setArmado(false), 4000);
    return () => clearTimeout(t);
  }, [armado]);

  function cerrar() {
    setAbierta(false);
    setArmado(false);
    boton.current?.focus();
  }

  const ejecutar = (accion: () => Promise<ActionState | undefined>, aviso?: string) =>
    transicion(async () => {
      const r = await accion();
      if (r?.error) avisar(r.error);
      else if (aviso) avisar(aviso);
    });

  return (
    <>
      <button
        ref={boton}
        type="button"
        className="demo-btn"
        title="Herramientas para probar los flujos"
        aria-haspopup="dialog"
        onClick={() => {
          setArmado(false);
          setAbierta(true);
        }}
      >
        Demo
      </button>
      <dialog
        ref={dialogo}
        className="fu demo"
        aria-labelledby="demo-t"
        onCancel={(e) => {
          e.preventDefault();
          cerrar();
        }}
        onClose={() => {
          if (!dialogo.current?.open && abierta) cerrar();
        }}
        onMouseDown={(e) => {
          pulsoEnFondo.current = e.target === dialogo.current;
        }}
        onClick={(e) => {
          if (pulsoEnFondo.current && e.target === dialogo.current) cerrar();
        }}
      >
        <div className="fu-head">
          <div className="fu-ic demo-ic">
            <Icono nombre="herramienta" />
          </div>
          <div className="gr">
            <h2 id="demo-t" ref={titulo} tabIndex={-1}>Herramientas de la demo</h2>
            <p>Solo existen en este prototipo para recorrer los flujos. Lo que hagas queda guardado y afecta a todos.</p>
          </div>
          <button type="button" className="fu-x" aria-label="Cerrar" onClick={cerrar}>
            <Icono nombre="cerrar" />
          </button>
        </div>
        <div className="fu-list">
          <div className="demo-row">
            <div>
              <b>Pasar el tiempo</b>
              <span>
                Hoy simulado: <strong>{fecha} {dias ? `(+${dias} días)` : "(hoy real)"}</strong>
              </span>
            </div>
            <div className="demo-acts">
              <button type="button" className="btn pri" disabled={ocupado} onClick={() => ejecutar(pasarDiasDemoAction)}>
                Pasar 3 días y volver a entrar
              </button>
              <button type="button" className="btn sec" disabled={ocupado || !dias} onClick={() => ejecutar(volverAHoyDemoAction, "Volviste a la fecha real")}>
                Volver a hoy
              </button>
            </div>
          </div>
          <div className="demo-row">
            <div>
              <b>Iniciar sesión de nuevo</b>
              <span>Como al llegar en la mañana: verás el recordatorio de seguimiento.</span>
            </div>
            <form className="demo-acts" action={cerrarSesion}>
              <button type="submit" className="btn sec">Cerrar sesión</button>
            </form>
          </div>
          <div className="demo-row">
            <div>
              <b>Datos de ejemplo</b>
              <span>Borra lo que creaste y vuelve a los datos iniciales.</span>
            </div>
            <div className="demo-acts">
              <button
                type="button"
                className={armado ? "btn danger" : "btn sec"}
                disabled={ocupado}
                onClick={() => {
                  if (!armado) return setArmado(true);
                  cerrar();
                  ejecutar(restablecerDemoAction);
                }}
              >
                {armado ? "Toca de nuevo para borrar" : "Restablecer"}
              </button>
            </div>
          </div>
        </div>
        <div className="fu-foot">
          <span />
          <button type="button" className="btn pri" onClick={cerrar}>Listo</button>
        </div>
      </dialog>
    </>
  );
}
