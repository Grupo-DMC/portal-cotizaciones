import "server-only";
import { calcularTotales } from "@/lib/calculo";
import type { ClaveHistorial } from "@/lib/estados";
import { formatearRut } from "@/lib/rut";
import { diasEntre } from "@/lib/seguimiento";
import { hashPassword } from "@/server/auth/password";
import { ahora, hoy } from "@/server/reloj";
import type {
  Cliente, Documento, EstadoCodigo, Movimiento, Notificacion, PrecioItem, Producto,
  Seguimiento, Sucursal, TipoDocumento, Usuario,
} from "../../types";
import type { Almacen } from "./almacen";

/**
 * Datos de demostración, sin referencias rotas. Personas, empresas, RUT, correos, teléfonos, direcciones
 * proyectos, productos y precios son inventados (dominio ejemplo.cl) y solo existen con DATA_SOURCE=mock.
 */

/** Contraseña de todos los usuarios de demostración. Nunca es una credencial real. */
export const DEMO_PASSWORD = "Demo1234!";

/** "Hoy" del prototipo: todas las fechas se desplazan para quedar igual de lejos del hoy actual. */
const HOY_PROTOTIPO = "2026-12-08";

export function crearSemilla(): Almacen {
  const dia = hoy();
  const desfase = dia >= HOY_PROTOTIPO ? diasEntre(HOY_PROTOTIPO, dia) : -diasEntre(dia, HOY_PROTOTIPO);
  const fecha = (f: string) => {
    const d = new Date(`${f}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + desfase);
    return d.toISOString().slice(0, 10);
  };
  const instante = (f: string, hora: string) => `${fecha(f)}T${hora}:00`;

  /* ------------------------------------------------------- Roles y usuarios */
  const todos: EstadoCodigo[] = ["P", "E", "A", "PD", "PF", "F", "R", "AN"];
  const roles: Almacen["roles"] = [
    { id: 1, nombre: "Administrador", paginas: [101, 102, 103, 104, 105, 106, 107, 108, 201, 202, 301, 302, 401, 402], estados: todos, activo: true },
    { id: 2, nombre: "Ejecutivo comercial", paginas: [201, 202, 301, 302], estados: todos, activo: true },
    { id: 3, nombre: "Bodega", paginas: [101, 102, 103, 104, 105, 106, 107, 108], estados: [], activo: true },
    { id: 4, nombre: "Gerencia", paginas: [101, 103, 201, 202, 302], estados: todos, activo: true },
  ];

  // Se calcula una vez por proceso: "Restablecer" no debe cerrar las sesiones abiertas.
  const g = globalThis as unknown as { __dmcDemoHash?: string };
  const claveHash = (g.__dmcDemoHash ??= hashPassword(DEMO_PASSWORD));
  const usuario = (id: number, nombre: string, apPaterno: string, apMaterno: string, correo: string, rolId: number, login: string, rut: string): Usuario =>
    ({ id, nombre, apPaterno, apMaterno, correo, usuario: login, rut: formatearRut(rut), claveHash, rolId, activo: true });
  const ANA = 1, BRUNO = 2, CARLA = 3;
  const usuarios: Usuario[] = [
    usuario(ANA, "Ana", "Ejemplo", "", "admin@ejemplo.cl", 1, "aejemplo", "11111111-1"),
    usuario(BRUNO, "Bruno", "Demo", "", "bdemo@ejemplo.cl", 2, "bdemo", "22222222-2"),
    usuario(CARLA, "Carla", "Prueba", "", "cprueba@ejemplo.cl", 2, "cprueba", "33333333-3"),
    usuario(4, "Diego", "Ficticio", "Muestra", "dficticio@ejemplo.cl", 3, "dficticio", "44444444-4"),
    usuario(5, "Elena", "Modelo", "Ensayo", "emodelo@ejemplo.cl", 4, "emodelo", "55555555-5"),
  ];

  /* ----------------------------------------------------------------- Bodega */
  const familias: Almacen["familias"] = [
    { id: 1, codigo: "MD", descripcion: "Materiales demo", activo: true },
    { id: 2, codigo: "DD", descripcion: "Dispositivos demo", activo: true },
    { id: 3, codigo: "FG", descripcion: "Figuras", activo: true },
    { id: 4, codigo: "LE", descripcion: "Línea Ejemplo", activo: true },
    { id: 5, codigo: "SV", descripcion: "Servicios", activo: true },
  ];
  const subfamilias: Almacen["subfamilias"] = [
    { id: 1, codigo: "Figuras25", descripcion: "Figuras25", familiaId: 3, activo: true },
    { id: 2, codigo: "Figuras37", descripcion: "Figuras37", familiaId: 3, activo: true },
    { id: 3, codigo: "Figura50", descripcion: "Figura50", familiaId: 3, activo: true },
    { id: 4, codigo: "Linea77", descripcion: "Linea77", familiaId: 4, activo: true },
  ];

  const productos: Producto[] = [];
  const producto = (codigo: string, descripcion: string, familiaId: number, activo = true, subfamiliaId: number | null = null, cantidad = 1) => {
    productos.push({
      id: productos.length + 1, codigo, descripcion, cantidad, formato: "Un", familiaId, subfamiliaId,
      estado: "OK", activo, saldoCritico: 10, imagen: null,
    });
  };
  producto("MD01 Lámina", "Lámina de ejemplo para reposición", 1);
  producto("MD01 10", "MD01 10 - 10 CM", 1, false);
  producto("MD01 20", "MD01 20 - 20 CM", 1, false);
  producto("MD01 30", "MD01 30 - 30 CM", 1, false);
  producto("MD01 40", "MD01 40 - 40 CM", 1, false);
  producto("MD01 Costados", "MD01 Costados - 11X22 CM", 1, false);
  producto("MD01 Costados", "MD01 Costados - 33X44 CM", 1, false);
  producto("Placa 1", "Placa 1 - 1 MM", 1, false, null, 11);
  producto("Placa 2", "Placa 2 - 2 MM", 1, false);
  producto("Placa 5", "Placa 5 - 5 mm", 1);
  producto("Placa 7", "Placa 7 - 7 MM", 1, false);
  producto("DEM01", "DEM01 - Soporte de Muestra", 1);
  producto("EJ01", "EJ01 - Dispensador Ficticio", 1);
  producto("Z0100", "Imán demo de prueba", 2);
  producto("X004", "X004 - CINTA DE PRUEBA", 2);
  producto("TR007", "TR007 --TRABA DEMO 9MM", 2);
  producto("MOD 100", "MODELO METAL 3 PUNTAS DE EJEMPLO", 2);
  producto("PRB-01", "PRB-01- LLAVE DE PRUEBA DEMO", 2);
  producto("ZZ-01", "Z999 ROTULO-DEMO BLACK", 2);
  producto("TRB06", "TRB06-TRABA DEMO BLANCA 8MM", 2);
  producto("FIG-25", "Figura 25 cms", 3, true, 1);
  producto("FIG-37", "Figura 37 cms", 3, true, 2);
  producto("FIG-50", "Figura 50 cms", 3, true, 3);
  producto("LEJ-77", "Línea ejemplo de 9mm", 4, true, 4);
  // Productos que aparecen en listas y cotizaciones.
  producto("CAB01", "CONECTOR -CABLE DE EJEMPLO TIPO Z", 2);
  producto("MuestraCaja", "Muestra para cajas", 2);
  producto("ETQ01", "ROTULO DE PRUEBA", 2);
  producto("ETQ02", "ROTULO DE PRUEBA NEGRO", 2);
  producto("ETQ03", "ROTULO DE PRUEBA ROJO", 2);
  producto("ETQ05", "ROTULO DE PRUEBA", 2);
  producto("REP2H3", "PIEZAS DE REPUESTO DEMO ( REP2H3)", 2);
  producto("ZZ01", "Rótulo Demo ZZ", 2);
  producto("MX-51", "Módulo Principal de Ejemplo", 2);
  producto("MX-52", "Módulo Secundario de Ejemplo", 2);
  producto("Prb-02", "Sensor ficticio", 2);
  producto("Z004", "Z004 --liberador demo", 2);
  producto("SRV - 01", "INSTALACIÓN DE EJEMPLO", 5);

  /** Los códigos no son únicos: con descripción se distingue entre dos iguales. */
  const idProducto = (codigo: string, descripcion?: string) => {
    const p = productos.find((x) => x.codigo === codigo && (descripcion === undefined || x.descripcion === descripcion));
    if (!p) throw new Error(`Semilla: no existe el producto ${codigo}.`);
    return p.id;
  };

  const bodegas: Almacen["bodegas"] = [{ id: 1, codigo: "B01", nombre: "Bodega Central", activo: true }];

  const movimientos: Movimiento[] = [];
  const mov = (codigo: string, f: string, doc: string, entrada: number, salida: number, observacion: string, usuarioId: number | null) => {
    movimientos.push({
      id: movimientos.length + 1, fecha: instante(f, "09:00"), bodegaId: 1, productoId: idProducto(codigo),
      tipoDocumento: "", numeroDocumento: doc, entrada, salida, observacion, usuarioId,
    });
  };
  // Saldo inicial de la lámina MD01: sin él, saldrían más unidades de las que entran.
  mov("MD01 Lámina", "2025-01-02", "INVENTARIO", 25, 0, "Saldo inicial", BRUNO);
  mov("MD01 Lámina", "2025-01-24", "0002", 0, 1, "Salida de 1 Total 10", null);
  mov("MD01 Lámina", "2025-01-24", "0001", 1, 0, "Total 11", null);
  mov("MD01 Lámina", "2025-01-24", "Prueba", 0, 0, "Esta vez nada", null);
  mov("MD01 Lámina", "2025-01-27", "INVENTARIO", 75, 0, "AJUSTE", BRUNO);
  mov("MD01 Lámina", "2025-01-27", "90001", 0, 53, "TIENDA DEMO CENTRO", BRUNO);
  mov("MD01 Lámina", "2025-01-27", "90001", 0, 12, "TIENDA DEMO CENTRO", BRUNO);
  mov("MD01 Lámina", "2025-01-27", "90002", 0, 20, "TIENDA DEMO SUR", BRUNO);
  mov("MD01 Lámina", "2025-01-28", "90003", 50, 0, "TIENDA DEMO NORTE", BRUNO);
  mov("MD01 Lámina", "2025-01-28", "90003", 0, 50, "TIENDA DEMO NORTE", BRUNO);
  mov("MD01 Lámina", "2025-02-26", "90004", 170, 0, "EXPRESS EJEMPLO", BRUNO);
  mov("MD01 Lámina", "2025-02-26", "90004", 0, 170, "EXPRESS EJEMPLO", BRUNO);
  mov("MD01 Lámina", "2025-03-28", "90005", 0, 15, "TIENDA DEMO OESTE", BRUNO);
  for (const [codigo, stock] of [["X004", 460], ["MOD 100", 107], ["PRB-01", 48], ["TRB06", 3500]] as const) {
    mov(codigo, "2025-01-02", "INVENTARIO", stock, 0, "Saldo inicial", BRUNO);
  }

  // Productos con control de stock: el saldo sale de sus movimientos (los demás quedan en 0).
  const saldos: Almacen["saldos"] = ["MD01 Lámina", "DEM01", "EJ01", "Placa 5", "Z0100", "X004", "TR007", "MOD 100", "PRB-01", "ZZ-01", "TRB06"].map((codigo) => {
    const productoId = idProducto(codigo);
    const suyos = movimientos.filter((m) => m.productoId === productoId);
    return {
      productoId, bodegaId: 1,
      entradas: suyos.reduce((t, m) => t + m.entrada, 0),
      salidas: suyos.reduce((t, m) => t + m.salida, 0),
    };
  });

  /* ----------------------------------------------------------------- Precios */
  const listas: Almacen["listas"] = [
    { id: 1, nombre: "Lista General", activo: true },
    { id: 2, nombre: "Lista Demo Dos", activo: true },
  ];
  const precios: PrecioItem[] = (
    [
      ["MD01 10", "MD01 10 - 10 CM", 9000, 9000], ["MD01 20", "MD01 20 - 20 CM", 5000, 5000],
      ["MD01 30", "MD01 30 - 30 CM", 5000, 5000], ["MD01 40", "MD01 40 - 40 CM", 5000, 5000],
      ["MD01 Lámina", "Lámina de ejemplo para reposición", 8000, 8000],
      ["MD01 Costados", "MD01 Costados - 11X22 CM", 12000, 12000], ["MD01 Costados", "MD01 Costados - 33X44 CM", 9000, 9000],
      ["CAB01", "CONECTOR -CABLE DE EJEMPLO TIPO Z", 0, 0], ["MuestraCaja", "Muestra para cajas", 100, 100],
      ["ETQ01", "ROTULO DE PRUEBA", 10, 20], ["ETQ02", "ROTULO DE PRUEBA NEGRO", 10, 20], ["ETQ03", "ROTULO DE PRUEBA ROJO", 30, 40],
      ["ETQ05", "ROTULO DE PRUEBA", 50, 60], ["REP2H3", "PIEZAS DE REPUESTO DEMO ( REP2H3)", 0, 0], ["ZZ01", "Rótulo Demo ZZ", 500, 500],
    ] as const
  ).map(([codigo, descripcion, precioLista, precioVenta], i) => ({
    id: i + 1, listaId: 1, productoId: idProducto(codigo, descripcion), codigo, descripcion, precioLista, precioVenta,
  }));

  /* ---------------------------------------------------------------- Clientes */
  const RM = "R Metropolitana";
  const clientes: Cliente[] = [];
  const cliente = (rut: string, razonSocial: string, extra: Partial<Cliente> = {}) => {
    clientes.push({
      id: clientes.length + 1, rut: formatearRut(rut), razonSocial, contacto: "", telefono: "", email: "", direccion: "",
      comuna: "", region: "", ejecutivoId: null, listaPrecioId: 1, activo: true, foto: null, tipo: "cliente",
      clientesAsociados: [], ...extra,
    });
  };
  cliente("90001001-K", "Zeta Ejemplo ingeniería", { contacto: "Fabián Ficticio", telefono: "9 0000 0101", email: "fficticio@ejemplo.cl", direccion: "Calle Ficticia 263. 100", comuna: "VIÑA DEL MAR", region: "Valparaiso" });
  cliente("90002002-3", "ZONA FICTICIA");
  cliente("90003003-7", "ZODEMO");
  cliente("90004004-0", "Zinc Demo Spa", { email: "contacto.zinc@ejemplo.cl", direccion: "Av Inventada 3154", comuna: "Maipú", region: RM });
  cliente("90005005-4", "ZENIT FICTICIO SPA", { direccion: "Pasaje de Prueba 1771", comuna: "Conchalí", region: RM, listaPrecioId: 2 });
  cliente("90006006-8", "Zumo Ejemplo Market SpA", { email: "compras_zumo@ejemplo.cl", direccion: "Volcán Inventado 01590", comuna: "TEMUCO", region: "Araucania" });
  cliente("90007007-1", "ZORRO DEMO SPA", { email: "zorrodemo2020@ejemplo.cl", direccion: "6 oriente n 0000 local 2 talca", comuna: "talca", region: "Maule" });
  cliente("90008008-5", "ZAFIRO MUESTRA SPA", { email: "ventas2@ejemplo.cl", direccion: "Avenida de la Muestra 13163", comuna: "Las Condes", region: RM });
  cliente("90009009-9", "XIMULADA", { email: "v-contactoprueba@ejemplo.cl" });
  cliente("90010010-8", "Constructora Ficticia SpA", { contacto: "Patricio Prueba", telefono: "9 0000 0202", email: "pprueba@ejemplo.cl", direccion: "Av. Ejemplo 4500", comuna: "Las Condes", region: RM, ejecutivoId: ANA, tipo: "constructora", clientesAsociados: [9, 11] });
  cliente("90011011-1", "Farmacias de Ejemplo S.A.", { email: "compras@ejemplo.cl", direccion: "Calle Demo 850", comuna: "Santiago", region: RM, ejecutivoId: ANA });
  // Clientes con datos mínimos (casi sin ficha), solo con sus cotizaciones.
  cliente("90012012-5", "Ong desarrollo Villa Ficticia", { direccion: "lo inventado", ejecutivoId: BRUNO });
  cliente("90013013-9", "Marea and Demo", { ejecutivoId: BRUNO });
  cliente("90014014-2", "JUEGOS EJEMPLO SPA", { ejecutivoId: BRUNO });
  cliente("90015015-6", "CLUB DE MUESTRA SPA", { ejecutivoId: BRUNO });
  cliente("90016016-K", "Comercializadora Selección Ficticia Spa", { ejecutivoId: BRUNO });

  const sucursales: Sucursal[] = [
    { id: 1, clienteId: 1, nombre: "CASA MATRIZ", direccion: "Calle Ficticia 263. 100", comuna: "VIÑA DEL MAR", region: "Valparaiso", encargado: "Fabián Ficticio", telefonoEncargado: "9 0000 0101", emailEncargado: "fficticio@ejemplo.cl", casaMatriz: true, activo: true },
    { id: 2, clienteId: 9, nombre: "Centro Comercial Mirador", direccion: "Av. de la Prueba 2425, local 3120", comuna: "Providencia", region: RM, encargado: "Carmen Muestra", telefonoEncargado: "9 0000 0303", emailEncargado: "", casaMatriz: false, activo: true },
    { id: 3, clienteId: 9, nombre: "Paseo Los Ejemplos", direccion: "Av. Modelo 7110", comuna: "La Florida", region: RM, encargado: "", telefonoEncargado: "", emailEncargado: "", casaMatriz: true, activo: true },
  ];

  /* -------------------------------------------------------------- Documentos */
  /** [código, descripción, cantidad, precio]; código "" = línea libre sin producto. */
  type Item = [codigo: string, descripcion: string, cantidad: number, precio: number];
  const libre = (descripcion: string, precio: number): Item[] => [["", descripcion, 1, precio]];
  const documentos: Documento[] = [];
  const documento = (
    folio: number, f: string, clienteId: number, proyecto: string, estado: EstadoCodigo, ejecutivoId: number, items: Item[],
    extra: { tipo?: TipoDocumento; direccion?: string; observaciones?: string; clienteFinalId?: number; sucursalId?: number; fechaFija?: boolean } = {},
  ) => {
    const c = clientes.find((x) => x.id === clienteId)!;
    const final = clientes.find((x) => x.id === extra.clienteFinalId);
    const base = items.map(([codigo, descripcion, cantidad, valorNeto], i) => ({
      linea: i + 1, productoId: codigo ? idProducto(codigo, descripcion) : null, codigo, descripcion, cantidad,
      valorNeto, descuento: 0, origenPrecio: "editado" as const,
    }));
    const t = calcularTotales(base);
    const emision = extra.fechaFija ? f : fecha(f);
    documentos.push({
      id: documentos.length + 1, folio, tipo: extra.tipo ?? "COT", fecha: emision, creadoEn: `${emision}T10:00:00`, estado, activo: true,
      clienteId, razonSocial: c.razonSocial, rut: c.rut, direccion: extra.direccion ?? [c.direccion, c.comuna].filter(Boolean).join(", "), telefono: c.telefono,
      clienteFinalId: final?.id ?? null, clienteFinalRazonSocial: final?.razonSocial ?? "", clienteFinalRut: final?.rut ?? "",
      sucursalId: extra.sucursalId ?? null, proyecto, ejecutivoId, observaciones: extra.observaciones ?? "",
      neto: t.neto, iva: t.iva, total: t.total,
      lineas: base.map((l, i) => ({ ...l, ...t.detalle[i] })),
      ultimoSeguimiento: null,
    });
  };
  documento(21102, "2025-11-18", 5, "Trabas bodega", "AN", BRUNO, libre("Trabas bodega", 60000));
  documento(21303, "2026-11-28", 10, "Sensores tienda Mirador", "P", ANA, libre("Sensores tienda Mirador", 800000), { clienteFinalId: 9, sucursalId: 2 });
  documento(21304, "2026-12-02", 11, "Equipos perimetrales bodega", "P", ANA, libre("Equipos perimetrales bodega", 1300000));
  documento(21305, "2026-11-05", 9, "Instalación Paseo Los Ejemplos", "F", ANA, libre("Instalación Paseo Los Ejemplos", 1200000));
  documento(21306, "2026-11-12", 1, "Kit de cintas", "F", BRUNO, libre("Kit de cintas", 80000), { tipo: "NV" });
  documento(21307, "2026-11-20", 7, "Sensores tienda Talca", "R", CARLA, libre("Sensores tienda Talca", 123456));
  documento(21308, "2026-11-27", 8, "Sensores locales mall", "A", ANA, libre("Sensores locales mall", 400000), { observaciones: "Despacho incluido en Región Metropolitana." });
  documento(21309, "2026-12-03", 16, "Ejemploland - PASEO LOS FICTICIOS", "P", BRUNO, libre("Ejemploland - PASEO LOS FICTICIOS", 111111));
  documento(21310, "2026-12-03", 15, "insumos", "P", BRUNO, libre("insumos", 100000));
  documento(21311, "2026-12-04", 14, "LINEA EJEMPLO", "P", BRUNO, libre("LINEA EJEMPLO", 900000));
  documento(21312, "2026-12-04", 13, "MareaDemo Outlet Temuco", "P", BRUNO, libre("MareaDemo Outlet Temuco", 1600000));
  documento(21313, "2026-12-04", 13, "Outlet Ejemplo Temuco", "P", BRUNO, libre("Outlet Ejemplo Temuco", 1400000));
  documento(21314, "2026-12-04", 12, "MÓDULOS DEMO", "P", BRUNO, [
    ["MX-51", "Módulo Principal de Ejemplo", 1, 200000],
    ["MX-52", "Módulo Secundario de Ejemplo", 1, 180000],
    ["Prb-02", "Sensor ficticio", 1000, 100],
    ["Z004", "Z004 --liberador demo", 1, 20000],
    ["SRV - 01", "INSTALACIÓN DE EJEMPLO", 1, 50000],
  ]);


  /*
   * Historia de ventas facturadas para el gráfico de 6 meses del Inicio. Se fecha por MESES hacia
   * atrás desde el mes en curso (no por días) para que no cambie de mes al pasar los días.
   * Netos por mes, del 5º al 1º anterior: 8 · 26 · 19 · 21 · 17 millones (más los documentos fechados arriba).
   */
  const historica = (mesesAtras: number, diaDelMes: number, folio: number, clienteId: number, proyecto: string, ejecutivoId: number, neto: number) => {
    const f = new Date(Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1 - mesesAtras, diaDelMes)).toISOString().slice(0, 10);
    documento(folio, f, clienteId, proyecto, "F", ejecutivoId, libre(proyecto, neto), { fechaFija: true });
  };
  historica(5, 8, 21121, 11, "Sensores locales centro", ANA, 5000000);
  historica(5, 22, 21138, 1, "Reposición de láminas", BRUNO, 3000000);
  historica(4, 5, 21156, 3, "Módulos sector comercial", CARLA, 10000000);
  historica(4, 14, 21171, 8, "Sistema demo tienda", ANA, 9000000);
  historica(4, 25, 21184, 13, "Figuras temporada", BRUNO, 7000000);
  historica(3, 4, 21199, 2, "Equipos locales sur", CARLA, 8000000);
  historica(3, 15, 21213, 14, "Línea ejemplo para juegos", BRUNO, 6000000);
  historica(3, 24, 21227, 11, "Rótulos de prueba", ANA, 5000000);
  historica(2, 6, 21241, 15, "Módulos tiendas de ropa", BRUNO, 8000000);
  historica(2, 16, 21254, 9, "Sensores tiendas Santiago", ANA, 7000000);
  historica(2, 27, 21266, 6, "Instalación minimarket", CARLA, 6000000);
  historica(1, 3, 21278, 16, "Módulos paseo comercial", BRUNO, 7000000);
  historica(1, 10, 21289, 8, "Ampliación de sistema", ANA, 6000000);
  historica(1, 18, 21297, 1, "Cintas y liberadores", BRUNO, 4000000);

  /*
   * Cotizaciones en TODOS los estados del catálogo (P, E, A, PD, PF, R, F, AN), con el historial que dejaría cada acción de
   * seguimiento. Las Enviadas y Aprobadas de Bruno y de Carla llevan 3 días o más sin seguimiento (con "hoy" del
   * prototipo = 8 dic): sirven para probar el recordatorio, junto con las Pendientes atrasadas de arriba.
   */
  documento(21315, "2026-12-01", 14, "Alarmas locales Plaza Ficticia", "E", BRUNO, libre("Alarmas locales Plaza Ficticia", 760000));
  documento(21316, "2026-11-30", 3, "Módulos bodega Iquique", "E", CARLA, [
    ["MX-51", "Módulo Principal de Ejemplo", 2, 200000],
    ["MX-52", "Módulo Secundario de Ejemplo", 2, 180000],
    ["SRV - 01", "INSTALACIÓN DE EJEMPLO", 1, 100000],
  ]);
  documento(21317, "2026-11-26", 15, "Rótulos de prueba temporada", "A", BRUNO, [["ETQ01", "ROTULO DE PRUEBA", 40000, 10], ["ETQ03", "ROTULO DE PRUEBA ROJO", 20000, 30]]);
  documento(21318, "2026-11-25", 2, "Sistema demo Punta Arenas", "A", CARLA, libre("Sistema demo Punta Arenas", 2000000));
  documento(21319, "2026-11-24", 1, "Reposición de láminas", "PD", BRUNO, [["MD01 10", "MD01 10 - 10 CM", 20, 9000], ["MD01 Costados", "MD01 Costados - 11X22 CM", 10, 12000]]);
  documento(21320, "2026-11-23", 11, "Equipos sucursal Providencia", "PF", CARLA, libre("Equipos sucursal Providencia", 1700000));
  documento(21321, "2026-11-22", 8, "Sensores mall zona norte", "PF", ANA, libre("Sensores mall zona norte", 900000));
  documento(21322, "2026-12-05", 4, "Rótulos demo tienda Maipú", "E", ANA, libre("Rótulos demo tienda Maipú", 300000));

  /** Historial (después de CREAR) y `ultimoSeguimiento` = fecha del último paso. */
  const pasos: Omit<Seguimiento, "id">[] = [];
  const paso = (
    folio: number, accion: ClaveHistorial, f: string, hora: string, usuarioId: number,
    antes: EstadoCodigo | null, nuevo: EstadoCodigo | null, nota = "",
  ) => {
    const d = documentos.find((x) => x.folio === folio)!;
    pasos.push({ documentoId: d.id, fecha: instante(f, hora), usuarioId, accion, estadoAnterior: antes, estadoNuevo: nuevo, nota });
    if (!d.ultimoSeguimiento || fecha(f) > d.ultimoSeguimiento) d.ultimoSeguimiento = fecha(f);
  };
  // Los que ya estaban: se completa lo que su estado actual implica.
  paso(21307, "RECHAZAR", "2026-12-03", "09:15", CARLA, "P", "R", "Compró en otro lado.");
  paso(21308, "APROBAR", "2026-12-04", "12:05", BRUNO, "P", "A");
  // Enviadas.
  paso(21315, "ENVIAR", "2026-12-02", "11:30", BRUNO, "P", "E", "Se la mandé por correo al encargado de compras.");
  paso(21316, "ENVIAR", "2026-12-01", "16:10", CARLA, "P", "E", "Enviada por correo a ZODEMO.");
  paso(21322, "ENVIAR", "2026-12-06", "09:40", ANA, "P", "E");
  // Aprobadas.
  paso(21317, "ENVIAR", "2026-11-27", "10:20", BRUNO, "P", "E");
  paso(21317, "APROBAR", "2026-12-04", "17:05", BRUNO, "E", "A", "Aprobó por correo, OC 4512.");
  paso(21318, "APROBAR", "2026-12-03", "14:30", CARLA, "P", "A", "Aprobó por teléfono, falta la OC.");
  // Por despachar.
  paso(21319, "ENVIAR", "2026-11-25", "09:50", BRUNO, "P", "E");
  paso(21319, "APROBAR", "2026-11-30", "15:00", BRUNO, "E", "A", "Aprobó por correo.");
  paso(21319, "DESPACHO", "2026-12-02", "10:10", BRUNO, "A", "PD", "Entregar en casa matriz Viña del Mar, preguntar por Fabián.");
  // Por facturar.
  paso(21320, "APROBAR", "2026-11-28", "11:45", CARLA, "P", "A", "Aprobó con OC 7781.");
  paso(21320, "FACTURAR", "2026-12-03", "10:25", CARLA, "A", "PF", "Facturar a nombre de Farmacias de Ejemplo S.A.");
  paso(21321, "APROBAR", "2026-11-26", "12:30", ANA, "P", "A");
  paso(21321, "DESPACHO", "2026-11-29", "09:15", ANA, "A", "PD", "Entrega en bodega del mall.");
  paso(21321, "FACTURAR", "2026-12-04", "16:00", ANA, "PD", "PF", "Ya se entregó; facturar con 30 días.");

  const seguimientos: Seguimiento[] = [
    ...documentos.map((d, i): Seguimiento => ({
      id: i + 1, documentoId: d.id, fecha: d.creadoEn, usuarioId: d.ejecutivoId, accion: "CREAR",
      estadoAnterior: null, estadoNuevo: "P", nota: "",
    })),
    ...pasos.map((p, i): Seguimiento => ({ id: documentos.length + i + 1, ...p })),
  ];

  /* ---------------------------------------------------------- Notificaciones */
  const todosLosUsuarios = usuarios.map((u) => u.id);
  const notificaciones: Notificacion[] = [];
  const aviso = (n: Pick<Notificacion, "tipo" | "actorId" | "verbo" | "fecha"> & Partial<Notificacion>, sinLeer = false) => {
    notificaciones.push({
      id: notificaciones.length + 1, verboPropio: n.verbo, referencia: "", detalle: "", lugar: "", href: "",
      leidaPor: sinLeer ? [] : todosLosUsuarios, ...n,
    });
  };
  const mov_ = (codigo: string) => `/bodega/movimientos?producto=${idProducto(codigo)}`;
  aviso({ tipo: "stk_cero", actorId: null, verbo: "El producto", referencia: "ZZ-01", detalle: "quedó sin stock", lugar: "Z999 ROTULO-DEMO BLACK · Bodega Central", fecha: ahora(12), href: mov_("ZZ-01") }, true);
  aviso({ tipo: "doc_crea", actorId: ANA, verbo: "creó la cotización", verboPropio: "creaste la cotización", referencia: "21314", lugar: "Ong desarrollo Villa Ficticia · MÓDULOS DEMO", fecha: ahora(55), href: "/documentos" });
  aviso({ tipo: "clave", actorId: CARLA, verbo: "pidió una contraseña nueva", verboPropio: "pediste una contraseña nueva", fecha: ahora(110) }, true);
  aviso({ tipo: "doc_crea", actorId: BRUNO, verbo: "creó la cotización", verboPropio: "creaste la cotización", referencia: "21313", lugar: "Marea and Demo · Outlet Ejemplo Temuco", fecha: instante("2026-12-04", "15:20"), href: "/documentos" });
  aviso({ tipo: "doc_aprueba", actorId: BRUNO, verbo: "aprobó la cotización", verboPropio: "aprobaste la cotización", referencia: "21308", lugar: "ZAFIRO MUESTRA SPA · Sensores locales mall", fecha: instante("2026-12-04", "12:05"), href: "/documentos" });
  aviso({ tipo: "stk_bajo", actorId: null, verbo: "El producto", referencia: "PRB-01", detalle: "quedó con stock bajo (48)", lugar: "PRB-01- LLAVE DE PRUEBA DEMO · Bodega Central", fecha: instante("2026-12-04", "09:41"), href: mov_("PRB-01") });
  aviso({ tipo: "cli", actorId: ANA, verbo: "editó el cliente", verboPropio: "editaste el cliente", lugar: "ZENIT FICTICIO SPA", fecha: instante("2026-12-03", "10:52"), href: "/comercial/clientes" });
  aviso({ tipo: "doc_rechaza", actorId: CARLA, verbo: "rechazó la cotización", verboPropio: "rechazaste la cotización", referencia: "21307", lugar: "ZORRO DEMO SPA · Sensores tienda Talca", fecha: instante("2026-12-03", "09:15"), href: "/documentos" });
  aviso({ tipo: "doc_factura", actorId: BRUNO, verbo: "facturó el documento", verboPropio: "facturaste el documento", referencia: "21306", lugar: "Zeta Ejemplo ingeniería · Kit de cintas", fecha: instante("2026-12-02", "16:34"), href: "/documentos" });

  aviso({ tipo: "doc_envia", actorId: BRUNO, verbo: "envió al cliente la cotización", verboPropio: "enviaste al cliente la cotización", referencia: "21315", lugar: "JUEGOS EJEMPLO SPA · Alarmas locales Plaza Ficticia", fecha: instante("2026-12-02", "11:30"), href: "/documentos" });
  aviso({ tipo: "doc_despacho", actorId: BRUNO, verbo: "mandó a despacho la cotización", verboPropio: "mandaste a despacho la cotización", referencia: "21319", lugar: "Zeta Ejemplo ingeniería · Reposición de láminas", fecha: instante("2026-12-02", "10:10"), href: "/documentos" });
  aviso({ tipo: "doc_porfacturar", actorId: CARLA, verbo: "mandó a facturar la cotización", verboPropio: "mandaste a facturar la cotización", referencia: "21320", lugar: "Farmacias de Ejemplo S.A. · Equipos sucursal Providencia", fecha: instante("2026-12-03", "10:25"), href: "/documentos" });

  const maximo = (ns: number[]) => Math.max(0, ...ns);
  return {
    roles, usuarios, clientes, sucursales, listas, precios, familias, subfamilias, productos, bodegas,
    saldos, movimientos, documentos, seguimientos, notificaciones, preferencias: [],
    seq: {
      cliente: clientes.length, sucursal: sucursales.length, precio: precios.length,
      documento: documentos.length, folio: maximo(documentos.map((d) => d.folio)),
      seguimiento: seguimientos.length, notificacion: notificaciones.length,
    },
  };
}
