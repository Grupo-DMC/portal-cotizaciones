import "server-only";
import { ahora, hoy } from "@/server/reloj";
import type {
  AccionSeguimiento, DocLinea, Documento, EstadoCodigo, NivelNotificacion, Notificacion, OrigenPrecio, Seguimiento,
  TipoDocumento, TipoNotificacion,
} from "../../types";
import type { Repositorios } from "../contratos";
import { bit, codigo, entero, fecha, id, json, num, numONull, texto, type Db, type Fila, type Params } from "./conexion";

const s = (v: unknown) => (v == null ? "" : String(v));

/* ------------------------------------------------------------------------ Documentos */
const COLUMNAS = `
  d.id, d.folio, d.tipo, CONVERT(varchar(10), d.fecha, 23) AS fecha, CONVERT(varchar(19), d.creado_en, 126) AS creado_en,
  d.estado, d.activo, d.cliente_id, d.razon_social, d.rut, d.direccion, d.telefono,
  d.cliente_final_id, d.cliente_final_razon_social, d.cliente_final_rut, d.sucursal_id, d.proyecto, d.ejecutivo_id,
  d.neto, d.iva, d.total, CONVERT(varchar(10), d.ultimo_seguimiento, 23) AS ultimo_seguimiento`;

// Los documentos antiguos pueden venir sin ejecutivo o sin cliente: 0 = "ninguno" (se muestra "—").
const aDocumento = (f: Fila, lineas: DocLinea[]): Documento => ({
  id: num(f.id), folio: num(f.folio), tipo: s(f.tipo) as TipoDocumento, fecha: s(f.fecha), creadoEn: s(f.creado_en),
  estado: s(f.estado) as EstadoCodigo, activo: !!f.activo, clienteId: num(f.cliente_id), razonSocial: s(f.razon_social), rut: s(f.rut),
  direccion: s(f.direccion), telefono: s(f.telefono), clienteFinalId: numONull(f.cliente_final_id),
  clienteFinalRazonSocial: s(f.cliente_final_razon_social), clienteFinalRut: s(f.cliente_final_rut), sucursalId: numONull(f.sucursal_id),
  proyecto: s(f.proyecto), ejecutivoId: num(f.ejecutivo_id), observaciones: s(f.observaciones), neto: num(f.neto), iva: num(f.iva),
  total: num(f.total), lineas, ultimoSeguimiento: f.ultimo_seguimiento ? s(f.ultimo_seguimiento) : null,
});

const aLinea = (f: Fila): DocLinea => ({
  linea: num(f.linea), productoId: numONull(f.producto_id), codigo: s(f.codigo), descripcion: s(f.descripcion), cantidad: num(f.cantidad),
  valorNeto: num(f.valor_neto), descuento: num(f.descuento), valorUnitario: num(f.valor_unitario), totalLinea: num(f.total_linea),
  origenPrecio: s(f.origen_precio) as OrigenPrecio,
});

const dosDigitos = (n: number) => String(n).padStart(2, "0");
const mayor = (xs: string[]) => xs.reduce((a, x) => (x > a ? x : a), "");

/** Columnas que acepta un documento nuevo o modificado: nombre en la app → [columna, parámetro]. */
const CAMPOS: { [K in keyof Documento]?: [string, (v: Documento[K]) => Params[string]] } = {
  tipo: ["tipo", (v) => codigo(v, 3)],
  fecha: ["fecha", fecha],
  creadoEn: ["creado_en", fecha],
  estado: ["estado", (v) => codigo(v, 2)],
  activo: ["activo", bit],
  clienteId: ["cliente_id", (v) => id(v || null)],
  razonSocial: ["razon_social", (v) => texto(v, 160)],
  rut: ["rut", (v) => texto(v, 20)],
  direccion: ["direccion", (v) => texto(v, 250)],
  telefono: ["telefono", (v) => texto(v, 100)],
  clienteFinalId: ["cliente_final_id", id],
  clienteFinalRazonSocial: ["cliente_final_razon_social", (v) => texto(v, 160)],
  clienteFinalRut: ["cliente_final_rut", (v) => texto(v, 20)],
  sucursalId: ["sucursal_id", id],
  proyecto: ["proyecto", (v) => texto(v, 120)],
  ejecutivoId: ["ejecutivo_id", (v) => id(v || null)],
  observaciones: ["observaciones", (v) => texto(v)],
  neto: ["neto", (v) => id(Math.round(v))],
  iva: ["iva", (v) => id(Math.round(v))],
  total: ["total", (v) => id(Math.round(v))],
  ultimoSeguimiento: ["ultimo_seguimiento", fecha],
};

/** Solo nombres de columna de CAMPOS llegan al texto SQL; los valores van como parámetros. */
function columnasDe(cambios: Partial<Documento>) {
  const columnas: string[] = [];
  const params: Params = {};
  for (const [campo, def] of Object.entries(CAMPOS)) {
    const valor = cambios[campo as keyof Documento];
    if (valor === undefined) continue;
    const [columna, aParam] = def as [string, (v: unknown) => Params[string]];
    columnas.push(columna);
    params[columna] = aParam(valor);
  }
  return { columnas, params };
}

async function insertarLineas(db: Db, documentoId: number, lineas: DocLinea[]) {
  if (!lineas.length) return;
  await db.q(
    `INSERT INTO cotizaciones.documento_linea (documento_id, linea, producto_id, codigo, descripcion, cantidad, valor_neto, descuento,
             valor_unitario, total_linea, origen_precio, activo, origen, modificado_app_en)
     SELECT @doc, j.linea, j.productoId, ISNULL(j.codigo, N''), ISNULL(j.descripcion, N''), j.cantidad, j.valorNeto, j.descuento,
            j.valorUnitario, j.totalLinea, j.origenPrecio, 1, 'app', @ahora
       FROM OPENJSON(@lineas) WITH (linea int, productoId bigint, codigo nvarchar(50), descripcion nvarchar(200), cantidad decimal(18, 2),
            valorNeto decimal(19, 4), descuento decimal(9, 4), valorUnitario decimal(19, 4), totalLinea decimal(19, 4), origenPrecio varchar(12)) AS j;`,
    { doc: id(documentoId), lineas: json(lineas), ahora: fecha(ahora()) },
  );
}

function documentos(db: Db): Repositorios["documentos"] {
  return {
    async listar({ anio, mes, clienteId, tipo, ejecutivoId, desde, estados, actividadDesde, limite } = {}) {
      const donde = ["d.activo = 1"];
      const p: Params = {};
      // Rangos de fecha (y no YEAR/MONTH sobre la columna) para que se use el índice.
      if (anio) {
        // El año llega de la URL: fuera del rango de una fecha no hay nada que buscar.
        if (!(anio >= 1 && anio <= 9999)) return [];
        const primerDia = (a: number, m: number) => `${String(a).padStart(4, "0")}-${dosDigitos(m)}-01`;
        donde.push("d.fecha >= @fechaIni");
        p.fechaIni = fecha(primerDia(anio, mes || 1));
        // Después de diciembre de 9999 no existe fecha: ahí no hace falta tope.
        const [anioFin, mesFin] = !mes || mes === 12 ? [anio + 1, 1] : [anio, mes + 1];
        if (anioFin <= 9999) {
          donde.push("d.fecha < @fechaFin");
          p.fechaFin = fecha(primerDia(anioFin, mesFin));
        }
      } else if (mes) {
        donde.push("MONTH(d.fecha) = @mes");
        p.mes = entero(mes);
      }
      if (clienteId) { donde.push("(d.cliente_id = @cliente OR d.cliente_final_id = @cliente)"); p.cliente = id(clienteId); }
      if (tipo) { donde.push("d.tipo = @tipo"); p.tipo = codigo(tipo, 3); }
      if (ejecutivoId) { donde.push("d.ejecutivo_id = @ejecutivo"); p.ejecutivo = id(ejecutivoId); }
      if (desde) { donde.push("d.fecha >= @desde"); p.desde = fecha(desde); }
      if (estados) { donde.push("d.estado IN (SELECT CONVERT(varchar(2), value) FROM OPENJSON(@estados))"); p.estados = json(estados); }
      if (actividadDesde) { donde.push("ISNULL(d.ultimo_seguimiento, d.fecha) >= @actividad"); p.actividad = fecha(actividadDesde); }
      let top = "";
      if (limite) { top = "TOP (@limite) "; p.limite = entero(limite); }
      const filas = await db.q(
        `SELECT ${top}${COLUMNAS} FROM cotizaciones.documento AS d WHERE ${donde.join(" AND ")} ORDER BY d.folio DESC, d.id DESC`,
        p,
      );
      // Sin líneas ni observaciones: los listados no las usan (porId() sí las trae).
      return filas.map((f) => aDocumento(f, []));
    },

    async resumenFiltros() {
      const [periodos, clientes] = await Promise.all([
        db.q(`SELECT YEAR(fecha) AS anio, MONTH(fecha) AS mes, CONVERT(varchar(10), MAX(fecha), 23) AS ultima,
                     CONVERT(varchar(10), MAX(CASE WHEN fecha <= @hoy THEN fecha END), 23) AS ultima_vigente
                FROM cotizaciones.documento WHERE activo = 1 GROUP BY YEAR(fecha), MONTH(fecha)`, { hoy: fecha(hoy()) }),
        // Nombre de cada cliente (o cliente final) tal como aparece en su documento más reciente.
        db.q(`SELECT id, razon_social FROM (
                SELECT x.id, x.razon_social, ROW_NUMBER() OVER (PARTITION BY x.id ORDER BY x.fecha DESC, x.folio DESC) AS n
                  FROM (SELECT cliente_id AS id, razon_social, fecha, folio FROM cotizaciones.documento WHERE activo = 1 AND cliente_id IS NOT NULL
                        UNION ALL
                        SELECT cliente_final_id, cliente_final_razon_social, fecha, folio FROM cotizaciones.documento WHERE activo = 1 AND cliente_final_id IS NOT NULL) AS x
              ) AS y WHERE n = 1`),
      ]);
      return {
        periodos: periodos.map((f) => ({ anio: num(f.anio), mes: num(f.mes) })),
        clientes: clientes.map((f) => ({ id: num(f.id), razonSocial: s(f.razon_social) })),
        // El listado abre en el mes de este documento: una fecha futura mal digitada no lo secuestra.
        ultimaFecha: mayor(periodos.map((f) => s(f.ultima_vigente))) || mayor(periodos.map((f) => s(f.ultima))) || null,
      };
    },

    async porId(n) {
      const [[f], lineas] = await Promise.all([
        db.q(`SELECT ${COLUMNAS}, d.observaciones FROM cotizaciones.documento AS d WHERE d.id = @id`, { id: id(n) }),
        db.q(
          `SELECT linea, producto_id, codigo, descripcion, cantidad, valor_neto, descuento, valor_unitario, total_linea, origen_precio
             FROM cotizaciones.documento_linea WHERE documento_id = @id AND activo = 1 ORDER BY linea, id`,
          { id: id(n) },
        ),
      ]);
      return f ? aDocumento(f, lineas.map(aLinea)) : null;
    },

    async siguienteFolio() {
      const [f] = await db.q(
        `SELECT COALESCE(CONVERT(bigint, last_used_value) + 1, CONVERT(bigint, current_value)) AS folio
           FROM sys.sequences WHERE object_id = OBJECT_ID(N'cotizaciones.seq_folio')`,
      );
      if (f?.folio != null) return num(f.folio);
      const [m] = await db.q(`SELECT ISNULL(MAX(folio), 0) + 1 AS folio FROM cotizaciones.documento`);
      return num(m.folio);
    },

    crear: (datos) =>
      db.atomico(async (tx) => {
        const { columnas, params } = columnasDe(datos);
        // El folio sale de la secuencia; si quedara alguno ya usado (documentos traídos después), se salta.
        const [r] = await tx.q(
          `DECLARE @folio bigint = NEXT VALUE FOR cotizaciones.seq_folio;
           WHILE EXISTS (SELECT 1 FROM cotizaciones.documento WHERE tipo IN ('COT', 'NV') AND folio = @folio)
             SET @folio = NEXT VALUE FOR cotizaciones.seq_folio;
           INSERT INTO cotizaciones.documento (folio, origen, modificado_app_en, ${columnas.join(", ")})
           OUTPUT INSERTED.id, INSERTED.folio
           VALUES (@folio, 'app', @ahora, ${columnas.map((c) => `@${c}`).join(", ")});`,
          { ...params, ahora: fecha(ahora()) },
        );
        const nuevo = num(r.id);
        await insertarLineas(tx, nuevo, datos.lineas);
        return { ...datos, id: nuevo, folio: num(r.folio) };
      }),

    actualizar: (n, cambios) =>
      db.atomico(async (tx) => {
        const { columnas, params } = columnasDe(cambios);
        const set = ["modificado_app_en = @ahora", ...columnas.map((c) => `${c} = @${c}`)];
        // Al rehacer las líneas los totales vuelven a cuadrar.
        if (cambios.lineas) set.push("cuadra = 1");
        const filas = await tx.q(
          `UPDATE cotizaciones.documento SET ${set.join(", ")} OUTPUT INSERTED.id WHERE id = @id;`,
          { ...params, id: id(n), ahora: fecha(ahora()) },
        );
        if (!filas.length) throw new Error(`No existe el documento ${n}.`);
        if (cambios.lineas) {
          // Las líneas anteriores no se borran: quedan inactivas.
          await tx.q(
            `UPDATE cotizaciones.documento_linea SET activo = 0, modificado_app_en = @ahora WHERE documento_id = @id AND activo = 1;`,
            { id: id(n), ahora: fecha(ahora()) },
          );
          await insertarLineas(tx, n, cambios.lineas);
        }
      }),
  };
}

/* ------------------------------------------------------------------------ Seguimiento */
const SEGUIMIENTO = `
  SELECT id, documento_id, CONVERT(varchar(19), fecha, 126) AS fecha, usuario_id, accion, estado_anterior, estado_nuevo, nota
    FROM cotizaciones.seguimiento`;

const aSeguimiento = (f: Fila): Seguimiento => ({
  id: num(f.id), documentoId: num(f.documento_id), fecha: s(f.fecha), usuarioId: num(f.usuario_id),
  accion: s(f.accion) as AccionSeguimiento, estadoAnterior: (f.estado_anterior as EstadoCodigo | null) ?? null,
  estadoNuevo: (f.estado_nuevo as EstadoCodigo | null) ?? null, nota: s(f.nota),
});

function seguimientos(db: Db): Repositorios["seguimientos"] {
  return {
    deDocumento: async (documentoId) =>
      (await db.q(`${SEGUIMIENTO} WHERE documento_id = @d ORDER BY id`, { d: id(documentoId) })).map(aSeguimiento),
    delDia: async (dia) =>
      (await db.q(`${SEGUIMIENTO} WHERE fecha >= @dia AND fecha < DATEADD(day, 1, CONVERT(date, @dia)) ORDER BY id`, { dia: fecha(dia) }))
        .map(aSeguimiento),
    async agregar(d) {
      await db.q(
        `INSERT INTO cotizaciones.seguimiento (documento_id, fecha, usuario_id, accion, estado_anterior, estado_nuevo, nota, origen, modificado_app_en)
         VALUES (@doc, @fecha, @usuario, @accion, @anterior, @nuevo, @nota, 'app', @fecha);`,
        {
          doc: id(d.documentoId), fecha: fecha(d.fecha), usuario: id(d.usuarioId || null), accion: codigo(d.accion, 20),
          anterior: codigo(d.estadoAnterior, 2), nuevo: codigo(d.estadoNuevo, 2), nota: texto(d.nota, 500),
        },
      );
    },
  };
}

/* ------------------------------------------------------------------------ Notificaciones */
/** La bandeja muestra las más recientes: no se cargan todas las que se acumulen. */
const MAX_NOTIFICACIONES = 300;

function notificaciones(db: Db): Repositorios["notificaciones"] {
  return {
    async listar() {
      const [filas, lecturas] = await Promise.all([
        db.q(
          `SELECT TOP (@max) id, tipo, actor_id, verbo, verbo_propio, referencia, detalle, lugar, CONVERT(varchar(19), fecha, 126) AS fecha, href
             FROM cotizaciones.notificacion ORDER BY fecha DESC, id DESC`,
          { max: entero(MAX_NOTIFICACIONES) },
        ),
        db.q(
          `SELECT l.notificacion_id, l.usuario_id FROM cotizaciones.notificacion_lectura AS l
            WHERE l.notificacion_id IN (SELECT TOP (@max) id FROM cotizaciones.notificacion ORDER BY fecha DESC, id DESC)`,
          { max: entero(MAX_NOTIFICACIONES) },
        ),
      ]);
      const leidas = new Map<number, number[]>();
      for (const l of lecturas) {
        const k = num(l.notificacion_id);
        if (!leidas.has(k)) leidas.set(k, []);
        leidas.get(k)!.push(num(l.usuario_id));
      }
      return filas.map((f): Notificacion => ({
        id: num(f.id), tipo: s(f.tipo) as TipoNotificacion, actorId: numONull(f.actor_id), verbo: s(f.verbo), verboPropio: s(f.verbo_propio),
        referencia: s(f.referencia), detalle: s(f.detalle), lugar: s(f.lugar), fecha: s(f.fecha), href: s(f.href),
        leidaPor: leidas.get(num(f.id)) ?? [],
      }));
    },
    async agregar(d) {
      await db.q(
        `INSERT INTO cotizaciones.notificacion (tipo, actor_id, verbo, verbo_propio, referencia, detalle, lugar, fecha, href)
         VALUES (@tipo, @actor, @verbo, @propio, @referencia, @detalle, @lugar, @fecha, @href);`,
        {
          tipo: codigo(d.tipo, 20), actor: id(d.actorId), verbo: texto(d.verbo, 200), propio: texto(d.verboPropio, 200),
          referencia: texto(d.referencia, 50), detalle: texto(d.detalle, 200), lugar: texto(d.lugar, 300), fecha: fecha(d.fecha), href: texto(d.href, 200),
        },
      );
    },
    async marcarLeidas(usuarioId, ids) {
      if (!ids.length) return;
      // Con el turno de escritura: dos pestañas a la vez no insertan la misma lectura dos veces.
      await db.atomico((tx) =>
        tx.q(
          `INSERT INTO cotizaciones.notificacion_lectura (notificacion_id, usuario_id)
           SELECT n.id, @usuario FROM cotizaciones.notificacion AS n
            WHERE n.id IN (SELECT CONVERT(bigint, value) FROM OPENJSON(@ids))
              AND NOT EXISTS (SELECT 1 FROM cotizaciones.notificacion_lectura AS l WHERE l.notificacion_id = n.id AND l.usuario_id = @usuario);`,
          { usuario: id(usuarioId), ids: json(ids) },
        ),
      );
    },
    async preferencias(usuarioId) {
      const [[p], niveles] = await Promise.all([
        db.q(`SELECT ver_mis_cambios FROM cotizaciones.preferencia WHERE usuario_id = @u`, { u: id(usuarioId) }),
        db.q(`SELECT tipo, nivel FROM cotizaciones.preferencia_nivel WHERE usuario_id = @u`, { u: id(usuarioId) }),
      ]);
      if (!p) return null;
      return {
        usuarioId,
        verMisCambios: !!p.ver_mis_cambios,
        niveles: Object.fromEntries(niveles.map((n) => [s(n.tipo), s(n.nivel)])) as Record<TipoNotificacion, NivelNotificacion>,
      };
    },
    guardarPreferencias: (p) =>
      db.atomico(async (tx) => {
        await tx.q(
          `UPDATE cotizaciones.preferencia SET ver_mis_cambios = @ver WHERE usuario_id = @u;
           IF @@ROWCOUNT = 0 INSERT INTO cotizaciones.preferencia (usuario_id, ver_mis_cambios) VALUES (@u, @ver);
           UPDATE n SET n.nivel = j.value COLLATE DATABASE_DEFAULT
             FROM cotizaciones.preferencia_nivel AS n
             JOIN OPENJSON(@niveles) AS j ON j.[key] COLLATE DATABASE_DEFAULT = n.tipo
            WHERE n.usuario_id = @u;
           INSERT INTO cotizaciones.preferencia_nivel (usuario_id, tipo, nivel)
           SELECT @u, j.[key], j.value FROM OPENJSON(@niveles) AS j
            WHERE NOT EXISTS (SELECT 1 FROM cotizaciones.preferencia_nivel AS n
                               WHERE n.usuario_id = @u AND n.tipo = j.[key] COLLATE DATABASE_DEFAULT);`,
          { u: id(p.usuarioId), ver: bit(p.verMisCambios), niveles: json(p.niveles) },
        );
      }),
  };
}

export const operativos = (db: Db) => ({
  documentos: documentos(db),
  seguimientos: seguimientos(db),
  notificaciones: notificaciones(db),
});
