"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";

export interface OpcionCombo<V extends string | number = number> {
  value: V;
  label: string;
  sub?: string;
}

const MAXIMO_VISIBLE = 80;
const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Lista desplegable con búsqueda (sin distinguir acentos ni mayúsculas).
 * Por defecto se abre con clic, flechas o al escribir; no al recibir el foco, para no tapar mensajes de error.
 *
 * Comportamiento del prototipo (`makeCombo`, para filtros de listados), con dos props opcionales:
 * - `abrirAlEnfocar`: abre la lista (completa) al recibir el foco, con el texto elegido seleccionado, y el campo
 *   muestra el rótulo elegido hasta que se escribe. Si no se pasa `placeholder`, usa "Escribe para buscar…".
 * - `maxHeight`: tope de alto de la lista en px (por defecto 280); se reduce si no hay espacio en pantalla.
 *   `"hoja"` = modo de diálogo del prototipo (Comercial): la lista NO es un popover; es el `ul.combo-list` de la hoja de estilos
 *   (`position:absolute` bajo el campo, `z-index:30`, `max-height:210px` en `.dlg`) dentro del cuerpo del diálogo, que hace su
 *   propio scroll. No se voltea hacia arriba ni se reposiciona por JavaScript: posición y alto los fija la hoja.
 *   También como la demo: el puntero no cambia la opción activa, las flechas dan la vuelta y tras elegir el cursor queda al final.
 * - `valorVacio`: valor centinela de "todas" (p. ej. `0` con la opción `{ value: 0, label: "Todas las familias" }`).
 *   Si el usuario deja el campo vacío al salir, se elige ese valor (`onChange(valorVacio)`).
 */
export function Combobox<V extends string | number = number>({
  options, value, onChange, placeholder, disabled, ariaLabel, id, name, abrirAlEnfocar, valorVacio, maxHeight,
  "aria-invalid": invalido, "aria-describedby": descritoPor,
}: {
  options: readonly OpcionCombo<V>[];
  value: V | null;
  onChange: (v: V | null) => void;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  id?: string;
  /** Si se indica, el valor elegido viaja con el formulario. */
  name?: string;
  abrirAlEnfocar?: boolean;
  valorVacio?: V;
  maxHeight?: number | "hoja";
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  const uid = useId();
  const listId = `${uid}-list`;
  const opcionId = (i: number) => `${uid}-o${i}`;
  const seleccionada = options.find((o) => o.value === value) ?? null;
  const [abierto, setAbierto] = useState(false);
  // `null` = lista abierta sin que el usuario haya escrito (solo en el modo del prototipo: el campo muestra el rótulo elegido).
  const [texto, setTexto] = useState<string | null>("");
  const modoPrototipo = abrirAlEnfocar || valorVacio !== undefined;
  const recienEnfocado = useRef(false);
  const [activo, setActivo] = useState(0);
  const visible = abierto && !disabled;
  /** Modo de diálogo del prototipo: lista dentro del `.combo` (ver `maxHeight`), sin popover. */
  const enHoja = maxHeight === "hoja";
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);

  const coincidencias = useMemo(() => {
    const n = normalizar((texto ?? "").trim());
    return n ? options.filter((o) => normalizar(`${o.label} ${o.sub ?? ""}`).includes(n)) : options;
  }, [options, texto]);
  const filtradas = coincidencias.slice(0, MAXIMO_VISIBLE);

  // La lista va en la capa superior (popover): no la recortan diálogos ni contenedores con scroll.
  useLayoutEffect(() => {
    const input = campo.current;
    const ul = lista.current;
    if (!visible || !input || !ul || enHoja) return;
    ul.showPopover?.();
    const ventana = window.visualViewport;
    const ubicar = () => {
      const r = input.getBoundingClientRect();
      const finVisible = ventana ? ventana.offsetTop + ventana.height : window.innerHeight;
      const abajo = finVisible - r.bottom - 14;
      const arriba = r.top - 14;
      const haciaArriba = abajo < 200 && arriba > abajo;
      const ancho = Math.max(r.width, Math.min(240, window.innerWidth - 16));
      let tope = 280;
      if (typeof maxHeight === "number") tope = maxHeight;
      Object.assign(ul.style, {
        width: `${ancho}px`,
        left: `${Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8))}px`,
        top: haciaArriba ? "auto" : `${r.bottom + 6}px`,
        bottom: haciaArriba ? `${window.innerHeight - r.top + 6}px` : "auto",
        maxHeight: `${Math.max(120, Math.min(tope, haciaArriba ? arriba : abajo))}px`,
      });
    };
    ubicar();
    window.addEventListener("scroll", ubicar, true);
    window.addEventListener("resize", ubicar);
    ventana?.addEventListener("resize", ubicar);
    return () => {
      window.removeEventListener("scroll", ubicar, true);
      window.removeEventListener("resize", ubicar);
      ventana?.removeEventListener("resize", ubicar);
    };
  }, [visible, maxHeight, enHoja]);
  useEffect(() => {
    if (visible) document.getElementById(`${uid}-o${activo}`)?.scrollIntoView({ block: "nearest" });
  }, [visible, activo, uid]);

  function abrir() {
    if (disabled) return;
    setTexto(modoPrototipo ? null : "");
    setActivo(Math.max(options.slice(0, MAXIMO_VISIBLE).findIndex((o) => o.value === value), 0));
    setAbierto(true);
  }
  function cerrar() {
    setAbierto(false);
    setTexto("");
  }
  function elegir(o: OpcionCombo<V>) {
    onChange(o.value);
    cerrar();
    // Como la demo (`inp.value = label()`): tras elegir, el campo sigue enfocado con el cursor al final, sin el texto seleccionado.
    const el = campo.current;
    if (enHoja && el && document.activeElement === el) {
      el.setSelectionRange(el.value.length, el.value.length);
      // Y el texto sin desplazar (scrollLeft 0), para que en celular no se corte el principio del rótulo; el navegador puede reajustarlo al pintar.
      el.scrollLeft = 0;
      requestAnimationFrame(() => { el.scrollLeft = 0; });
    }
  }

  return (
    <div className="combo">
      <input
        ref={campo}
        id={id}
        className="input select combo-in"
        role="combobox"
        aria-expanded={visible}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-label={ariaLabel}
        aria-invalid={invalido || undefined}
        aria-describedby={descritoPor}
        aria-activedescendant={visible && filtradas[activo] ? opcionId(activo) : undefined}
        autoComplete="off"
        disabled={disabled}
        placeholder={visible && seleccionada && !modoPrototipo ? seleccionada.label : (placeholder ?? (abrirAlEnfocar ? "Escribe para buscar…" : undefined))}
        value={visible ? (texto ?? seleccionada?.label ?? "") : (seleccionada?.label ?? "")}
        onFocus={(e) => {
          e.target.select();
          // `data-sin-abrir`: un foco por programa (p. ej. al avisar un error) no abre la lista, que taparía el mensaje.
          if (abrirAlEnfocar && !e.target.dataset.sinAbrir) {
            recienEnfocado.current = true;
            abrir();
          }
        }}
        // Como el prototipo: el primer mouseup tras enfocar no deshace la selección del texto.
        onMouseUp={(e) => {
          if (recienEnfocado.current) {
            e.preventDefault();
            recienEnfocado.current = false;
          }
        }}
        onClick={() => { if (!visible) abrir(); }}
        onBlur={() => {
          recienEnfocado.current = false;
          // Campo vaciado a propósito: vuelve a la opción "todas".
          if (visible && valorVacio !== undefined && texto !== null && texto.trim() === "" && value !== valorVacio) onChange(valorVacio);
          cerrar();
        }}
        onChange={(e) => {
          let v = e.target.value;
          // Al escribir con la lista cerrada, se descarta el rótulo de la opción ya elegida.
          if (!visible && seleccionada && v.startsWith(seleccionada.label)) v = v.slice(seleccionada.label.length);
          setTexto(v);
          setActivo(0);
          setAbierto(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (!visible) abrir();
            else if (enHoja) {
              // Como la demo: las flechas dan la vuelta (↓ en la última vuelve a la primera, ↑ en la primera va a la última).
              const n = filtradas.length;
              if (n) setActivo((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + n) % n);
            } else setActivo((a) => Math.max(0, Math.min(a + (e.key === "ArrowDown" ? 1 : -1), filtradas.length - 1)));
          } else if (e.key === "Enter" && visible) {
            e.preventDefault();
            if (filtradas[activo]) elegir(filtradas[activo]);
          } else if (e.key === "Escape" && visible) {
            // Solo cierra la lista, no el diálogo que la contenga.
            e.preventDefault();
            e.stopPropagation();
            cerrar();
          }
        }}
      />
      {name && <input type="hidden" name={name} value={value ?? ""} />}
      {visible && (
        // preventDefault: pulsar la lista o su barra de desplazamiento no quita el foco del campo.
        <ul ref={lista} popover={enHoja ? undefined : "manual"} className="combo-list" role="listbox" id={listId} aria-label={ariaLabel} onMouseDown={(e) => e.preventDefault()}>
          {filtradas.map((o, i) => (
            <li
              key={o.value}
              id={opcionId(i)}
              className={i === activo ? "combo-opt act" : "combo-opt"}
              role="option"
              aria-selected={o.value === value}
              onClick={() => elegir(o)}
              // Como la demo, en modo "hoja" el puntero no cambia la opción activa (ni, por tanto, desplaza nada): solo se activa con teclado.
              onMouseEnter={() => { if (!enHoja) setActivo(i); }}
            >
              {o.label}
              {o.sub && <small>{o.sub}</small>}
            </li>
          ))}
          {filtradas.length === 0 && <li className="combo-empty" role="presentation">Sin coincidencias</li>}
          {coincidencias.length > MAXIMO_VISIBLE && (
            <li className="combo-empty" role="presentation">Se muestran {MAXIMO_VISIBLE} de {coincidencias.length}. Escribe para filtrar.</li>
          )}
        </ul>
      )}
    </div>
  );
}
