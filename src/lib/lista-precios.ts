/**
 * Lógica PURA de la ventana "Lista de precios" del Maestro de clientes (filtrar, ordenar, integrar una línea guardada,
 * página de una línea y textos exactos de la demo). Sin `server-only` ni React: la usa `lista-precios-dialogo.tsx`
 * y se prueba con Node (docs/rediseno/herramientas/pruebas-clientes.mjs).
 */
import { listaEtiqueta, type FilaPrecio, type ProductoLigero } from "./clientes";

/** Líneas por página de la ventana (`SIZE` de la demo). */
export const LINEAS_POR_PAGINA = 10;

/** `norm` de la demo: sin acentos ni mayúsculas. */
export const normalizarBusqueda = (s: string | null | undefined) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Filtro en vivo "Código o descripción…": la consulta (sin recortar, como la demo) contra `código + " " + descripción`. */
export function filtrarLineas(lineas: readonly FilaPrecio[], consulta: string): readonly FilaPrecio[] {
  const q = normalizarBusqueda(consulta);
  return q ? lineas.filter((l) => normalizarBusqueda(`${l.codigo} ${l.descripcion}`).includes(q)) : lineas;
}

/** Mismo orden que entrega el servidor (`lineasDePrecio`): código y luego descripción, colación "es" con números naturales. */
export const compararLineas = (a: FilaPrecio, b: FilaPrecio) =>
  a.codigo.localeCompare(b.codigo, "es", { numeric: true }) || a.descripcion.localeCompare(b.descripcion, "es", { numeric: true });

/** Línea del producto dentro de la lista (la identidad es el producto, como en el servidor). */
export const lineaDeProducto = (lineas: readonly FilaPrecio[] | null, productoId: number): FilaPrecio | undefined =>
  productoId > 0 ? lineas?.find((l) => l.productoId === productoId) : undefined;

/** Lista tras guardar: la línea existente se reemplaza (mismo `id`); una nueva se inserta y la lista queda ordenada. */
export function integrarLinea(lineas: readonly FilaPrecio[], linea: FilaPrecio): FilaPrecio[] {
  if (lineas.some((l) => l.id === linea.id)) return lineas.map((l) => (l.id === linea.id ? linea : l));
  return [...lineas, linea].sort(compararLineas);
}

/** Página (1…) donde queda la línea en la lista completa (sin filtro). Si no está, 1. */
export function paginaDeLinea(lineas: readonly FilaPrecio[], idLinea: number, tam: number = LINEAS_POR_PAGINA): number {
  const i = lineas.findIndex((l) => l.id === idLinea);
  return i < 0 ? 1 : Math.floor(i / tam) + 1;
}

/** "$1.234" con miles es-CL; precio 0 = sin precio = null (la UI pone "—"). */
export const textoPrecio = (n: number): string | null => (n ? `$${n.toLocaleString("es-CL")}` : null);

/** Valor con que se precarga un campo de precio del formulario al elegir un producto que ya está en la lista (0 = vacío). */
export const textoCampoPrecio = (n: number): string => (n ? String(n) : "");

/** Pie: "Mostrando 1–10 de 15 productos" / "Sin productos" (la demo no singulariza; guion largo; miles es-CL). */
export const textoConteoProductos = (desde: number, hasta: number, total: number) =>
  total ? `Mostrando ${desde}–${hasta} de ${total.toLocaleString("es-CL")} productos` : "Sin productos";

/** "{razón social} · Lista 1 — Lista General" */
export const subtituloLista = (razonSocial: string, listaId: number, listaNombre: string) =>
  `${razonSocial} · Lista ${listaEtiqueta(listaId, listaNombre)}`;

/** Nota del formulario: "Se guarda en la lista 1 — Lista General, que usan 3 clientes." (o terminada en "." si lo usa 1 o ninguno). */
export const notaGuardaEnLista = (listaId: number, listaNombre: string, clientes: number) =>
  `Se guarda en la lista ${listaEtiqueta(listaId, listaNombre)}${clientes > 1 ? `, que usan ${clientes} clientes.` : "."}`;

/** Botón de enviar del formulario: "Actualizar precio" si el producto ya está en la lista. */
export const textoBotonPrecio = (yaEstaEnLista: boolean) => (yaEstaEnLista ? "Actualizar precio" : "Agregar a la lista");

/** Texto de la opción del combo de productos: "{código} · {descripción}". */
export const etiquetaProducto = (p: Pick<ProductoLigero, "codigo" | "descripcion">) =>
  p.descripcion ? `${p.codigo} · ${p.descripcion}` : p.codigo;

/** Estado vacío de la tabla: sin líneas en la lista / sin coincidencias del filtro. */
export const textosVacioLista = (hayLineas: boolean) =>
  hayLineas
    ? { titulo: "Sin resultados", detalle: "Prueba con otro código o descripción." }
    : { titulo: "Esta lista aún no tiene productos", detalle: "Agrega el primero con «Agregar producto»." };

/** Campo del formulario al que pertenece cada clave de error (`ORDEN_ERRORES_PRECIO`) y su `id` en el DOM. */
export const ID_CAMPO_PRECIO = { productoId: "cli-pl-p", precioLista: "cli-pl-l", precioVenta: "cli-pl-v" } as const;

/**
 * `scrollIntoView({block:"nearest"})` calculado a mano para el contenedor `.pl-wrap` (no arrastra la página ni el diálogo).
 * `filaArriba` = posición de la fila medida desde el inicio del CONTENIDO del contenedor (no de lo visible).
 * Devuelve el nuevo `scrollTop`: el mismo si la fila ya se ve entera; el mínimo desplazamiento que la deja a la vista si no.
 */
export function scrollTopParaVer(scrollTop: number, altoVisible: number, filaArriba: number, filaAlto: number): number {
  if (filaArriba < scrollTop) return Math.max(0, filaArriba);
  if (filaArriba + filaAlto > scrollTop + altoVisible) return Math.max(0, filaArriba + filaAlto - altoVisible);
  return scrollTop;
}
