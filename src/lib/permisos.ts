/**
 * Catálogo de páginas y permisos.
 *
 * Reemplaza los permisos en CSV y el mapa ID → página fijo del sistema anterior.
 * Los códigos se conservan (101-402) para poder
 * migrar los roles existentes tal cual.
 */
export interface PaginaDef { codigo: number; href: string; label: string; grupo: GrupoNav }
export type GrupoNav = "Bodega" | "Comercial" | "Documentos";

export const PAGINAS: PaginaDef[] = [
  { codigo: 101, href: "/bodega/inventario", label: "Inventario", grupo: "Bodega" },
  { codigo: 103, href: "/bodega/movimientos", label: "Movimientos por producto", grupo: "Bodega" },
  { codigo: 104, href: "/bodega/productos", label: "Maestro de productos", grupo: "Bodega" },
  { codigo: 201, href: "/comercial/clientes", label: "Maestro de clientes", grupo: "Comercial" },
  { codigo: 301, href: "/documentos/cotizacion", label: "Nueva cotización", grupo: "Documentos" },
  { codigo: 302, href: "/documentos", label: "Listado de documentos", grupo: "Documentos" },
];

/** Cualquiera de los dos da acceso a las cotizaciones (como Cotizacion.aspx.cs del antiguo). */
export const PERMISOS_COTIZACION = [301, 302] as const;

export const GRUPOS: GrupoNav[] = ["Bodega", "Comercial", "Documentos"];

/**
 * Regiones. `value` es el dato GUARDADO (heredado del sistema antiguo: no se migra y la validación lo acepta tal cual);
 * `label` es el nombre que se MUESTRA, el de la demo (16 nombres y orden del prototipo).
 */
export const REGIONES = [
  { value: "Arica y Parinacota", label: "Arica y Parinacota" },
  { value: "Tarapaca", label: "Tarapacá" },
  { value: "Antofagasta", label: "Antofagasta" },
  { value: "Atacama", label: "Atacama" },
  { value: "Coquimbo", label: "Coquimbo" },
  { value: "Valparaiso", label: "Valparaíso" },
  { value: "R Metropolitana", label: "Metropolitana de Santiago" },
  { value: "Libertador General Bernardo O'Hiiggins", label: "O'Higgins" },
  { value: "Maule", label: "Maule" },
  { value: "Ñuble", label: "Ñuble" },
  { value: "BioBio", label: "Biobío" },
  { value: "Araucania", label: "La Araucanía" },
  { value: "Los Rios", label: "Los Ríos" },
  { value: "Los Lagos", label: "Los Lagos" },
  { value: "Aysen", label: "Aysén" },
  { value: "Magallanes", label: "Magallanes y de la Antártica Chilena" },
] as const;
