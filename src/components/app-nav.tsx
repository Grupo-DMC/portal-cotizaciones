"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HerramientasDemo } from "@/components/demo/herramientas-demo";
import { Campana } from "@/components/notificaciones/campana";
import { Icono } from "@/components/ui/icons";
import { iniciales, type Bandeja } from "@/lib/notificaciones";

export interface ItemNav { href: string; label: string }
export interface GrupoNavItem { grupo: string; items: ItemNav[] }

const DESCRIPCIONES: Record<string, string> = {
  "/bodega/inventario": "Vistazo rápido de saldos",
  "/bodega/movimientos": "Entradas, salidas y ajustes",
  "/bodega/productos": "Fichas de producto",
  "/comercial/clientes": "Clientes y proyectos",
  "/documentos/cotizacion": "Emitir un documento",
  "/documentos": "Buscar, filtrar y descargar",
};

function activo(pathname: string, href: string, todos: string[]) {
  if (pathname === href) return true;
  if (!pathname.startsWith(href + "/")) return false;
  // Gana el enlace más específico (p. ej. /documentos/cotizacion sobre /documentos).
  return !todos.some((o) => o !== href && o.length > href.length && (pathname === o || pathname.startsWith(o + "/")));
}

/** Barra superior: marca, menú con desplegables (hamburguesa en pantallas angostas), demo, campana y usuario. */
export function AppNav({ grupos, nombre, rol, cerrarSesion, bandeja, demo }: {
  grupos: GrupoNavItem[];
  nombre: string;
  rol: string;
  cerrarSesion: ReactNode;
  bandeja: Bandeja;
  /** null = sin herramientas de demostración. */
  demo: { fecha: string; dias: number } | null;
}) {
  const pathname = usePathname();
  const raiz = useRef<HTMLElement>(null);
  /** El último gesto fue de puntero (clic o toque), no de teclado. */
  const conPuntero = useRef(false);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [grupoAbierto, setGrupoAbierto] = useState<string | null>(null);
  const [ruta, setRuta] = useState(pathname);
  if (ruta !== pathname) {
    // Al navegar (también con Atrás) se cierran el menú y el desplegable.
    setRuta(pathname);
    setMenuAbierto(false);
    setGrupoAbierto(null);
  }
  const todos = ["/inicio", ...grupos.flatMap((g) => g.items.map((i) => i.href))];
  const cerrarTodo = () => {
    setGrupoAbierto(null);
    setMenuAbierto(false);
  };

  useEffect(() => {
    if (!grupoAbierto && !menuAbierto) return;
    // `click` y no `pointerdown`: cerrar antes del clic movería el botón que se está tocando.
    const clic = (e: MouseEvent) => {
      const t = e.target as Element;
      if (!t.closest(".menu")) setGrupoAbierto(null);
      if (!raiz.current?.contains(t)) setMenuAbierto(false);
    };
    // Escape cierra primero el desplegable y después el menú; los diálogos abiertos tienen prioridad.
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      const dentro = raiz.current?.contains(document.activeElement);
      const volverA = grupoAbierto ? `[data-grupo="${grupoAbierto}"]` : ".menu-toggle";
      if (grupoAbierto) setGrupoAbierto(null);
      else setMenuAbierto(false);
      if (dentro) raiz.current?.querySelector<HTMLElement>(volverA)?.focus();
    };
    document.addEventListener("click", clic);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("click", clic);
      document.removeEventListener("keydown", tecla);
    };
  }, [grupoAbierto, menuAbierto]);

  const cuenta = (
    <span className="user-meta">
      <b>{nombre}</b>
      <span>{rol}</span>
    </span>
  );

  return (
    <header
      className="topbar"
      ref={raiz}
      onPointerDownCapture={() => { conPuntero.current = true; }}
      onKeyDownCapture={() => { conPuntero.current = false; }}
    >
      <div className="topbar-in">
        <Link href="/inicio" className="brand" onClick={cerrarTodo}>
          {/* `unoptimized`: se sirve el mismo PNG del prototipo, sin recomprimir. */}
          <Image src="/img/dmc-barra.png" alt="Grupo DMC, ir al inicio" width={561} height={199} preload unoptimized />
        </Link>
        <button
          type="button"
          className="menu-toggle"
          aria-label={menuAbierto ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={menuAbierto}
          aria-controls="menu"
          onClick={() => setMenuAbierto(!menuAbierto)}
        >
          <Icono nombre="menu" />
        </button>
        <nav aria-label="Menú principal" style={{ display: "contents" }}>
          <ul className={menuAbierto ? "menu open" : "menu"} id="menu">
            <li>
              <Link href="/inicio" className="menu-link" aria-current={pathname === "/inicio" ? "page" : undefined} onClick={cerrarTodo}>
                Inicio
              </Link>
            </li>
            {grupos.map((g) => {
              const abierto = grupoAbierto === g.grupo;
              const aqui = g.items.some((i) => activo(pathname, i.href, todos));
              const listaId = `dd-${g.grupo.toLowerCase()}`;
              return (
                <li
                  key={g.grupo}
                  // Salir del desplegable con Tab lo cierra.
                  onBlur={(e) => {
                    if (abierto && !conPuntero.current && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setGrupoAbierto(null);
                  }}
                >
                  <button
                    type="button"
                    className={aqui ? "menu-link here" : "menu-link"}
                    data-grupo={g.grupo}
                    aria-expanded={abierto}
                    aria-controls={listaId}
                    onClick={() => setGrupoAbierto(abierto ? null : g.grupo)}
                  >
                    {g.grupo}
                    <Icono nombre="chevronAbajo" />
                  </button>
                  <div className="dropdown" id={listaId} hidden={!abierto}>
                    {g.items.map((i) => (
                      <Link key={i.href} href={i.href} aria-current={activo(pathname, i.href, todos) ? "page" : undefined} onClick={cerrarTodo}>
                        {i.label}
                        {DESCRIPCIONES[i.href] && <span>{DESCRIPCIONES[i.href]}</span>}
                      </Link>
                    ))}
                  </div>
                </li>
              );
            })}
            {/* En celular "Salir" vive aquí: en la barra no cabe. */}
            <li className="menu-cuenta">
              {cuenta}
              {cerrarSesion}
            </li>
          </ul>
        </nav>
        <div className="user">
          {demo && <HerramientasDemo fecha={demo.fecha} dias={demo.dias} />}
          <Campana inicial={bandeja} />
          <span className="avatar" aria-hidden="true" title={nombre}>{iniciales(nombre)}</span>
          {cuenta}
          {cerrarSesion}
        </div>
      </div>
    </header>
  );
}
