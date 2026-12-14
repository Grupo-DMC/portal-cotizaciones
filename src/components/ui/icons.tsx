/**
 * Íconos del prototipo (mismos trazos, viewBox 24). Sin librerías.
 * Se dibujan con `svg.i` (16 px, trazo 2); los tamaños de cada sitio los fija la hoja del prototipo.
 */
const TRAZOS = {
  ojo: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  /** Acciones de fila y botón PDF. */
  descargar: <><path d="M12 3v12m0 0 4-4m-4 4-4-4" /><path d="M4 21h16" /></>,
  /** "Exportar" de Inventario y Movimientos (Clientes usa `descargar`). */
  exportar: <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />,
  editar: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  duplicar: <><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  eliminar: <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6" />,
  actualizar: <><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></>,
  reactivar: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
  desactivar: <><path d="M12 3v9" /><path d="M18.4 6.6a9 9 0 1 1-12.8 0" /></>,
  lista: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  sucursales: <><path d="M3 21h18" /><path d="M5 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17" /><path d="M15 9h3a1 1 0 0 1 1 1v11" /><path d="M9 7h2M9 11h2M9 15h2" /></>,
  usuario: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  mas: <path d="M12 5v14M5 12h14" />,
  cerrar: <path d="M18 6 6 18M6 6l12 12" />,
  buscar: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  chevronAbajo: <path d="m6 9 6 6 6-6" />,
  chevronIzquierda: <path d="m15 18-6-6 6-6" />,
  chevronDerecha: <path d="m9 18 6-6-6-6" />,
  /** Mover líneas de la cotización (no están en la demo): manilla de 6 puntos y flechas. */
  manilla: <><circle cx="9" cy="5" r="1" /><circle cx="9" cy="12" r="1" /><circle cx="9" cy="19" r="1" /><circle cx="15" cy="5" r="1" /><circle cx="15" cy="12" r="1" /><circle cx="15" cy="19" r="1" /></>,
  flechaArriba: <path d="M12 19V5M5 12l7-7 7 7" />,
  flechaAbajo: <path d="M12 5v14M19 12l-7 7-7-7" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  campana: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
  reloj: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  /** Acciones de seguimiento (catálogo en lib/estados.ts): Enviado (avión de papel), Mandar a despacho (camión), Mandar a facturar (boleta). */
  enviar: <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z" />,
  despacho: <><path d="M2 5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v12H2V5Z" /><path d="M14 9h4l4 4v4h-8" /><circle cx="6.5" cy="18" r="2" /><circle cx="17.5" cy="18" r="2" /></>,
  facturar: <><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z" /><path d="M9 8h6M9 12h6" /></>,
  alerta: <><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></>,
  /** La caja del documento: miniatura de un producto sin foto. */
  producto: <path d="M21 8 12 3 3 8v8l9 5 9-5V8ZM3 8l9 5 9-5M12 13v8" />,
  movimientos: <path d="M7 7h13m0 0-3-3m3 3-3 3M17 17H4m0 0 3-3m-3 3 3 3" />,
  ajustes: <><path d="M4 8h9M17 8h3M4 16h3M11 16h9" /><circle cx="15" cy="8" r="2" /><circle cx="9" cy="16" r="2" /></>,
  herramienta: <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.8 3.8Z" />,
} as const;

export type NombreIcono = keyof typeof TRAZOS;

/**
 * Decorativo: el texto accesible lo pone el control que lo contiene.
 * `sinClase`: omite la clase `i` (solo la miniatura sin imagen de la vista previa del documento, donde el
 * prototipo estiliza el svg con `.pd .th svg`: 18 px, trazo 1.6, sin `linecap` redondo).
 * El tamaño de cada sitio lo fija la clase del contenedor (`.go`, `.ph`, `.search`...), nunca width/height en línea.
 */
export function Icono({ nombre, className, sinClase }: { nombre: NombreIcono; className?: string; sinClase?: boolean }) {
  const clase = sinClase ? className : className ? `i ${className}` : "i";
  return (
    <svg className={clase} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {TRAZOS[nombre]}
    </svg>
  );
}
