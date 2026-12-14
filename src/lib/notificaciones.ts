/** Catálogo de tipos de notificación del prototipo y sus niveles recomendados. */

export type NivelNotificacion = "avisar" | "mostrar" | "ocultar";

export const GRUPOS_NOTIFICACION = [
  {
    grupo: "Cotizaciones",
    etiqueta: "Documentos",
    /** Códigos de página: basta uno para recibir los avisos del grupo. */
    permisos: [301, 302],
    tipos: [
      ["doc_crea", "Crea una cotización", "mostrar"],
      ["doc_envia", "Envía una cotización", "mostrar"],
      ["doc_aprueba", "Aprueba una cotización", "avisar"],
      ["doc_rechaza", "Rechaza una cotización", "avisar"],
      ["doc_despacho", "Manda a despacho", "avisar"],
      ["doc_porfacturar", "Manda a facturar", "avisar"],
      ["doc_factura", "Factura un documento", "mostrar"],
      ["doc_edita", "Edita una cotización", "mostrar"],
      ["doc_anula", "Anula o elimina documentos", "avisar"],
    ],
  },
  {
    grupo: "Bodega",
    etiqueta: "Bodega",
    permisos: [101, 103, 104],
    tipos: [
      ["stk_cero", "Un producto queda sin stock", "avisar"],
      ["stk_bajo", "Un producto queda con stock bajo", "mostrar"],
      ["stk_mov", "Registra entradas, salidas o ajustes", "ocultar"],
    ],
  },
  {
    grupo: "Maestros y cuentas",
    etiqueta: "Comercial",
    permisos: [201, 202],
    tipos: [
      ["cli", "Crea o edita clientes", "mostrar"],
      ["suc", "Crea o edita sucursales", "mostrar"],
      ["precio", "Cambia listas de precios", "mostrar"],
    ],
  },
  {
    grupo: "Maestros y cuentas",
    etiqueta: "Comercial",
    // Avisos de cuentas: solo quien administra usuarios.
    permisos: [401],
    tipos: [
      ["usuario", "Crea o edita usuarios, roles y permisos", "mostrar"],
      ["clave", "Alguien pide una contraseña nueva", "avisar"],
    ],
  },
] as const satisfies readonly {
  grupo: string;
  etiqueta: string;
  permisos: readonly number[];
  tipos: readonly (readonly [string, string, NivelNotificacion])[];
}[];

export type TipoNotificacion = (typeof GRUPOS_NOTIFICACION)[number]["tipos"][number][0];

export const TIPOS_NOTIFICACION: TipoNotificacion[] = GRUPOS_NOTIFICACION.flatMap((g) => g.tipos.map((t) => t[0]));

export const nivelesRecomendados = () =>
  Object.fromEntries(GRUPOS_NOTIFICACION.flatMap((g) => g.tipos.map((t) => [t[0], t[2]]))) as Record<TipoNotificacion, NivelNotificacion>;

export const grupoDeNotificacion = (tipo: TipoNotificacion) =>
  GRUPOS_NOTIFICACION.find((g) => g.tipos.some((t) => t[0] === tipo))!;

export interface GrupoPreferencias {
  titulo: string;
  tipos: { clave: TipoNotificacion; texto: string }[];
}

/**
 * Filas de "Qué quiero ver" según los permisos del usuario. Los dos bloques "Maestros y cuentas"
 * (permisos distintos) se muestran bajo un solo título.
 */
export function gruposDePreferencias(paginas: readonly number[]): GrupoPreferencias[] {
  const salida: GrupoPreferencias[] = [];
  for (const g of GRUPOS_NOTIFICACION) {
    if (!g.permisos.some((p) => paginas.includes(p))) continue;
    const tipos = g.tipos.map(([clave, texto]) => ({ clave, texto }));
    const previo = salida.find((s) => s.titulo === g.grupo);
    if (previo) previo.tipos.push(...tipos);
    else salida.push({ titulo: g.grupo, tipos });
  }
  return salida;
}

/** Una notificación ya redactada para quien la mira. */
export interface ItemBandeja {
  id: number;
  etiqueta: string;
  actor: string;
  propia: boolean;
  sistema: boolean;
  verbo: string;
  referencia: string;
  detalle: string;
  lugar: string;
  /** "hoy HH:mm" o "4 dic 15:20", según el reloj de la aplicación. */
  cuando: string;
  esHoy: boolean;
  /** "" = sin destino. */
  href: string;
  /** De otra persona (o del sistema) y de nivel "avisar". */
  aviso: boolean;
  /** Aviso sin leer: es lo que cuenta la campana. */
  nueva: boolean;
}

/** Todo lo que necesitan la campana y su panel. */
export interface Bandeja {
  items: ItemBandeja[];
  grupos: GrupoPreferencias[];
  verMisCambios: boolean;
  niveles: Record<TipoNotificacion, NivelNotificacion>;
  /** Id más alto que el usuario puede recibir (también ocultas): sirve para detectar llegadas. */
  ultimoId: number;
}

/** "Bruno Demo" → "BD"; "Bodega" → "BO". */
export function iniciales(nombre: string) {
  const [a = "", b] = nombre.trim().split(/\s+/);
  return (b ? a.charAt(0) + b.charAt(0) : a.slice(0, 2)).toUpperCase();
}
