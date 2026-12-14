import "server-only";
import { normalizarRut, rutValidoPrototipo } from "@/lib/rut";
import { ahora } from "@/server/reloj";
import { leerFoto } from "../../foto";
import type {
  Bodega, Cliente, EstadoCodigo, EstadoItem, Familia, ListaPrecio, Movimiento, PrecioItem, Producto, Rol, Saldo,
  Subfamilia, Sucursal, TipoCliente, Usuario,
} from "../../types";
import type { Repositorios } from "../contratos";
import {
  binario, bit, codigo, decimal, entero, fecha, id, json, num, numONull, texto, type Db, type Fila, type Params,
} from "./conexion";

const s = (v: unknown) => (v == null ? "" : String(v));
const dataUrl = (bytes: unknown, mime: unknown) =>
  bytes && mime ? `data:${String(mime)};base64,${(bytes as Buffer).toString("base64")}` : null;

/* ------------------------------------------------------------------------ Usuarios */
const USUARIO = `SELECT id, nombre, ap_paterno, ap_materno, correo, usuario, rut, clave_hash, rol_id, activo FROM cotizaciones.usuario`;

const aUsuario = (f: Fila): Usuario => ({
  id: num(f.id), nombre: s(f.nombre), apPaterno: s(f.ap_paterno), apMaterno: s(f.ap_materno), correo: s(f.correo),
  usuario: s(f.usuario), rut: s(f.rut), claveHash: s(f.clave_hash), rolId: num(f.rol_id), activo: !!f.activo,
});

function usuarios(db: Db): Repositorios["usuarios"] {
  const uno = async (donde: string, params: Params) => {
    const [f] = await db.q(`${USUARIO} WHERE ${donde}`, params);
    return f ? aUsuario(f) : null;
  };
  return {
    listar: async () => (await db.q(`${USUARIO} ORDER BY id`)).map(aUsuario),
    porId: (n) => uno("id = @id", { id: id(n) }),
    porCorreo: async (correo) => (correo.trim() ? uno("correo = @v", { v: texto(correo.trim()) }) : null),
    porUsuario: async (usuario) => (usuario.trim() ? uno("usuario = @v", { v: texto(usuario.trim()) }) : null),
    porRut: async (rut) => {
      const v = normalizarRut(rut);
      return v ? uno("rut_normalizado = @v", { v: codigo(v, 20) }) : null;
    },
  };
}

function roles(db: Db): Repositorios["roles"] {
  return {
    async porId(n): Promise<Rol | null> {
      const [[r], paginas, estados] = await Promise.all([
        db.q(`SELECT id, nombre, activo FROM cotizaciones.rol WHERE id = @id`, { id: id(n) }),
        db.q(`SELECT pagina FROM cotizaciones.rol_pagina WHERE rol_id = @id AND activo = 1`, { id: id(n) }),
        db.q(`SELECT estado FROM cotizaciones.rol_estado WHERE rol_id = @id AND activo = 1`, { id: id(n) }),
      ]);
      if (!r) return null;
      return {
        id: num(r.id), nombre: s(r.nombre), activo: !!r.activo,
        paginas: paginas.map((x) => num(x.pagina)), estados: estados.map((x) => s(x.estado) as EstadoCodigo),
      };
    },
  };
}

/* ------------------------------------------------------------------------ Contactos */
/** Contacto principal de un cliente o de una sucursal: actualiza el vigente o lo crea si hay algo que guardar. */
async function guardarContacto(
  db: Db, dueno: "cliente_id" | "sucursal_id", duenoId: number,
  cambios: { nombre?: string; telefono?: string; email?: string },
) {
  if (cambios.nombre === undefined && cambios.telefono === undefined && cambios.email === undefined) return;
  // `dueno` es uno de dos nombres fijos de columna, nunca texto del usuario.
  await db.q(
    `UPDATE cotizaciones.contacto
        SET nombre = ISNULL(@nombre, nombre), telefono = ISNULL(@telefono, telefono), email = ISNULL(@email, email), modificado_app_en = @ahora
      WHERE ${dueno} = @dueno AND principal = 1 AND activo = 1;
     IF @@ROWCOUNT = 0 AND CONCAT(@nombre, @telefono, @email) <> N''
       INSERT INTO cotizaciones.contacto (${dueno}, nombre, telefono, email, principal, activo, origen, modificado_app_en)
       VALUES (@dueno, ISNULL(@nombre, N''), ISNULL(@telefono, N''), ISNULL(@email, N''), 1, 1, 'app', @ahora);`,
    {
      dueno: id(duenoId), ahora: fecha(ahora()),
      nombre: texto(cambios.nombre ?? null, 100), telefono: texto(cambios.telefono ?? null, 50), email: texto(cambios.email ?? null, 120),
    },
  );
}

/* ------------------------------------------------------------------------ Clientes */
/** Sin los bytes de la foto: solo su versión (para saber que existe y refrescar la caché del navegador). */
const CLIENTE = `
  SELECT c.id, c.rut, c.razon_social, c.telefono, c.email, c.direccion, c.comuna, c.region, c.ejecutivo_id, c.lista_precio_id,
         c.tipo, c.activo, k.nombre AS contacto,
         CASE WHEN c.foto IS NULL THEN NULL ELSE CONVERT(varchar(16), SUBSTRING(HASHBYTES('SHA2_256', c.foto), 1, 8), 2) END AS foto_version
    FROM cotizaciones.cliente AS c
    LEFT JOIN cotizaciones.contacto AS k ON k.cliente_id = c.id AND k.principal = 1 AND k.activo = 1`;

const aCliente = (f: Fila, asociados: number[], foto: string | null): Cliente => ({
  id: num(f.id), rut: s(f.rut), razonSocial: s(f.razon_social), contacto: s(f.contacto), telefono: s(f.telefono), email: s(f.email),
  direccion: s(f.direccion), comuna: s(f.comuna), region: s(f.region), ejecutivoId: numONull(f.ejecutivo_id),
  listaPrecioId: num(f.lista_precio_id), activo: !!f.activo, tipo: s(f.tipo) as TipoCliente, clientesAsociados: asociados,
  foto, fotoVersion: f.foto_version ? s(f.foto_version) : null,
});

/** RUT como lo calcula la columna rut_normalizado (no es la misma limpieza que normalizarRut). */
const rutComoEnBd = (rut: string) => rut.replace(/[.\- \t]/g, "").toUpperCase().replace(/^0+/, "");
const rutCuentaComoValido = (rut: string) => rutValidoPrototipo(rut) && /^[0-9K]{7,9}$/.test(rutComoEnBd(rut));

/** Deja como asociados exactamente `ids`: nada se borra, lo que sobra queda inactivo. */
async function guardarAsociados(db: Db, constructoraId: number, ids: number[]) {
  await db.q(
    `DECLARE @t TABLE (cliente_id bigint PRIMARY KEY, orden smallint NOT NULL);
     INSERT INTO @t (cliente_id, orden)
     SELECT CONVERT(bigint, value), CONVERT(smallint, MIN(CONVERT(int, [key]))) FROM OPENJSON(@ids) GROUP BY CONVERT(bigint, value);
     UPDATE a SET a.activo = 0 FROM cotizaciones.cliente_asociado AS a
      WHERE a.constructora_id = @c AND a.activo = 1 AND NOT EXISTS (SELECT 1 FROM @t AS t WHERE t.cliente_id = a.cliente_id);
     UPDATE a SET a.activo = 1, a.orden = t.orden FROM cotizaciones.cliente_asociado AS a
       JOIN @t AS t ON t.cliente_id = a.cliente_id WHERE a.constructora_id = @c;
     INSERT INTO cotizaciones.cliente_asociado (constructora_id, cliente_id, orden, activo)
     SELECT @c, t.cliente_id, t.orden, 1 FROM @t AS t
      WHERE t.cliente_id <> @c
        AND NOT EXISTS (SELECT 1 FROM cotizaciones.cliente_asociado AS a WHERE a.constructora_id = @c AND a.cliente_id = t.cliente_id);`,
    { c: id(constructoraId), ids: json(ids) },
  );
}

const paramsFoto = (foto: string | null) => {
  const x = leerFoto(foto);
  return { foto: binario(x?.bytes ?? null), fotoMime: codigo(x?.tipo ?? null, 20) };
};

function clientes(db: Db): Repositorios["clientes"] {
  const porId = async (n: number): Promise<Cliente | null> => {
    const [[f], asociados, [img]] = await Promise.all([
      db.q(`${CLIENTE} WHERE c.id = @id`, { id: id(n) }),
      db.q(`SELECT cliente_id FROM cotizaciones.cliente_asociado WHERE constructora_id = @id AND activo = 1 ORDER BY orden, cliente_id`, { id: id(n) }),
      db.q(`SELECT foto, foto_mime FROM cotizaciones.cliente WHERE id = @id`, { id: id(n) }),
    ]);
    return f ? aCliente(f, asociados.map((a) => num(a.cliente_id)), dataUrl(img?.foto, img?.foto_mime)) : null;
  };
  return {
    porId,
    async listar() {
      const [filas, asociados] = await Promise.all([
        db.q(`${CLIENTE} ORDER BY c.id`),
        db.q(`SELECT constructora_id, cliente_id FROM cotizaciones.cliente_asociado WHERE activo = 1 ORDER BY constructora_id, orden, cliente_id`),
      ]);
      const de = new Map<number, number[]>();
      for (const a of asociados) {
        const k = num(a.constructora_id);
        if (!de.has(k)) de.set(k, []);
        de.get(k)!.push(num(a.cliente_id));
      }
      return filas.map((f) => aCliente(f, de.get(num(f.id)) ?? [], null));
    },
    crear: (d) =>
      db.atomico(async (tx) => {
        const [r] = await tx.q(
          `INSERT INTO cotizaciones.cliente (rut, rut_valido, razon_social, telefono, email, direccion, comuna, region,
                   ejecutivo_id, lista_precio_id, tipo, activo, foto, foto_mime, origen, modificado_app_en)
           OUTPUT INSERTED.id
           VALUES (@rut, @rutValido, @razon, @telefono, @email, @direccion, @comuna, @region,
                   @ejecutivo, @lista, @tipo, @activo, @foto, @fotoMime, 'app', @ahora);`,
          {
            rut: codigo(d.rut, 20), rutValido: bit(rutCuentaComoValido(d.rut)), razon: texto(d.razonSocial, 160), telefono: texto(d.telefono, 50),
            email: texto(d.email, 120), direccion: texto(d.direccion, 200), comuna: texto(d.comuna, 80), region: texto(d.region || null),
            ejecutivo: id(d.ejecutivoId), lista: id(d.listaPrecioId), tipo: codigo(d.tipo, 12), activo: bit(d.activo),
            ...paramsFoto(d.foto), ahora: fecha(ahora()),
          },
        );
        const nuevo = num(r.id);
        await guardarContacto(tx, "cliente_id", nuevo, { nombre: d.contacto });
        if (d.clientesAsociados.length) await guardarAsociados(tx, nuevo, d.clientesAsociados);
        return (await clientes(tx).porId(nuevo))!;
      }),
    actualizar: (n, c) =>
      db.atomico(async (tx) => {
        // Las columnas salen de esta lista fija; los valores van siempre como parámetros.
        const set: string[] = ["modificado_app_en = @ahora"];
        const p: Params = { id: id(n), ahora: fecha(ahora()) };
        const col = (columna: string, nombre: string, valor: Params[string] | undefined) => {
          if (valor === undefined) return;
          set.push(`${columna} = @${nombre}`);
          p[nombre] = valor;
        };
        if (c.rut !== undefined) {
          // Si el RUT no cambia se respeta la marca que dejó la carga (RUT repetidos o mal escritos).
          set.push("rut = @rut", "rut_valido = CASE WHEN rut_normalizado = @rutN THEN rut_valido ELSE @rutValido END");
          p.rut = codigo(c.rut, 20);
          p.rutN = codigo(rutComoEnBd(c.rut), 20);
          p.rutValido = bit(rutCuentaComoValido(c.rut));
        }
        col("razon_social", "razon", c.razonSocial === undefined ? undefined : texto(c.razonSocial, 160));
        col("telefono", "telefono", c.telefono === undefined ? undefined : texto(c.telefono, 50));
        col("email", "email", c.email === undefined ? undefined : texto(c.email, 120));
        col("direccion", "direccion", c.direccion === undefined ? undefined : texto(c.direccion, 200));
        col("comuna", "comuna", c.comuna === undefined ? undefined : texto(c.comuna, 80));
        col("region", "region", c.region === undefined ? undefined : texto(c.region || null));
        col("ejecutivo_id", "ejecutivo", c.ejecutivoId === undefined ? undefined : id(c.ejecutivoId));
        col("lista_precio_id", "lista", c.listaPrecioId === undefined ? undefined : id(c.listaPrecioId));
        col("tipo", "tipo", c.tipo === undefined ? undefined : codigo(c.tipo, 12));
        col("activo", "activo", c.activo === undefined ? undefined : bit(c.activo));
        if (c.foto !== undefined) {
          set.push("foto = @foto", "foto_mime = @fotoMime");
          Object.assign(p, paramsFoto(c.foto));
        }
        const filas = await tx.q(`UPDATE cotizaciones.cliente SET ${set.join(", ")} OUTPUT INSERTED.id WHERE id = @id;`, p);
        if (!filas.length) throw new Error(`No existe el cliente ${n}.`);
        if (c.contacto !== undefined) await guardarContacto(tx, "cliente_id", n, { nombre: c.contacto });
        if (c.clientesAsociados !== undefined) await guardarAsociados(tx, n, c.clientesAsociados);
      }),
  };
}

/* ------------------------------------------------------------------------ Sucursales */
const SUCURSAL = `
  SELECT su.id, su.cliente_id, su.nombre, su.direccion, su.comuna, su.region, su.casa_matriz, su.activo,
         k.nombre AS encargado, k.telefono AS telefono_encargado, k.email AS email_encargado
    FROM cotizaciones.sucursal AS su
    LEFT JOIN cotizaciones.contacto AS k ON k.sucursal_id = su.id AND k.principal = 1 AND k.activo = 1`;

const aSucursal = (f: Fila): Sucursal => ({
  id: num(f.id), clienteId: num(f.cliente_id), nombre: s(f.nombre), direccion: s(f.direccion), comuna: s(f.comuna), region: s(f.region),
  encargado: s(f.encargado), telefonoEncargado: s(f.telefono_encargado), emailEncargado: s(f.email_encargado),
  casaMatriz: !!f.casa_matriz, activo: !!f.activo,
});

function sucursales(db: Db): Repositorios["sucursales"] {
  const porId = async (n: number) => {
    const [f] = await db.q(`${SUCURSAL} WHERE su.id = @id`, { id: id(n) });
    return f ? aSucursal(f) : null;
  };
  return {
    porId,
    listar: async () => (await db.q(`${SUCURSAL} ORDER BY su.id`)).map(aSucursal),
    deCliente: async (clienteId) => (await db.q(`${SUCURSAL} WHERE su.cliente_id = @c ORDER BY su.id`, { c: id(clienteId) })).map(aSucursal),
    crear: (d) =>
      db.atomico(async (tx) => {
        const [r] = await tx.q(
          `INSERT INTO cotizaciones.sucursal (cliente_id, nombre, direccion, comuna, region, casa_matriz, activo, origen, modificado_app_en)
           OUTPUT INSERTED.id
           VALUES (@cliente, @nombre, @direccion, @comuna, @region, @matriz, @activo, 'app', @ahora);`,
          {
            cliente: id(d.clienteId), nombre: texto(d.nombre, 100), direccion: texto(d.direccion, 200), comuna: texto(d.comuna, 80),
            region: texto(d.region || null), matriz: bit(d.casaMatriz), activo: bit(d.activo), ahora: fecha(ahora()),
          },
        );
        const nuevo = num(r.id);
        await guardarContacto(tx, "sucursal_id", nuevo, { nombre: d.encargado, telefono: d.telefonoEncargado, email: d.emailEncargado });
        return (await sucursales(tx).porId(nuevo))!;
      }),
    actualizar: (n, c) =>
      db.atomico(async (tx) => {
        const set: string[] = ["modificado_app_en = @ahora"];
        const p: Params = { id: id(n), ahora: fecha(ahora()) };
        const col = (columna: string, valor: Params[string] | undefined) => {
          if (valor === undefined) return;
          set.push(`${columna} = @${columna}`);
          p[columna] = valor;
        };
        col("cliente_id", c.clienteId === undefined ? undefined : id(c.clienteId));
        col("nombre", c.nombre === undefined ? undefined : texto(c.nombre, 100));
        col("direccion", c.direccion === undefined ? undefined : texto(c.direccion, 200));
        col("comuna", c.comuna === undefined ? undefined : texto(c.comuna, 80));
        col("region", c.region === undefined ? undefined : texto(c.region || null));
        col("casa_matriz", c.casaMatriz === undefined ? undefined : bit(c.casaMatriz));
        col("activo", c.activo === undefined ? undefined : bit(c.activo));
        const filas = await tx.q(`UPDATE cotizaciones.sucursal SET ${set.join(", ")} OUTPUT INSERTED.id WHERE id = @id;`, p);
        if (!filas.length) throw new Error(`No existe la sucursal ${n}.`);
        await guardarContacto(tx, "sucursal_id", n, { nombre: c.encargado, telefono: c.telefonoEncargado, email: c.emailEncargado });
      }),
  };
}

/* ------------------------------------------------------------------------ Precios */
const aLista = (f: Fila): ListaPrecio => ({ id: num(f.id), nombre: s(f.nombre), activo: !!f.activo });
const aPrecio = (f: Fila): PrecioItem => ({
  id: num(f.id), listaId: num(f.lista_id), productoId: numONull(f.producto_id), codigo: s(f.codigo), descripcion: s(f.descripcion),
  precioLista: num(f.precio_lista), precioVenta: num(f.precio_venta),
});
const PRECIO = `
  SELECT pi.id, pi.lista_id, pi.producto_id, p.codigo, p.descripcion, pi.precio_lista, pi.precio_venta
    FROM cotizaciones.precio_item AS pi JOIN cotizaciones.producto AS p ON p.id = pi.producto_id
   WHERE pi.activo = 1`;

function precios(db: Db): Repositorios["precios"] {
  return {
    listas: async () => (await db.q(`SELECT id, nombre, activo FROM cotizaciones.lista_precio ORDER BY id`)).map(aLista),
    async listaPorId(n) {
      const [f] = await db.q(`SELECT id, nombre, activo FROM cotizaciones.lista_precio WHERE id = @id`, { id: id(n) });
      return f ? aLista(f) : null;
    },
    lineas: async (listaId) =>
      (await (listaId === undefined
        ? db.q(`${PRECIO} ORDER BY pi.id`)
        : db.q(`${PRECIO} AND pi.lista_id = @l ORDER BY pi.id`, { l: id(listaId) }))).map(aPrecio),
    async crearLinea(d) {
      // (lista, producto) es único aunque la fila esté inactiva: si existe, se reactiva.
      const [r] = await db.q(
        `DECLARE @r TABLE (id bigint);
         UPDATE cotizaciones.precio_item SET precio_lista = @pl, precio_venta = @pv, activo = 1, modificado_app_en = @ahora
         OUTPUT INSERTED.id INTO @r WHERE lista_id = @lista AND producto_id = @producto;
         IF NOT EXISTS (SELECT 1 FROM @r)
           INSERT INTO cotizaciones.precio_item (lista_id, producto_id, precio_lista, precio_venta, activo, origen, modificado_app_en)
           OUTPUT INSERTED.id INTO @r VALUES (@lista, @producto, @pl, @pv, 1, 'app', @ahora);
         SELECT id FROM @r;`,
        { lista: id(d.listaId), producto: id(d.productoId), pl: decimal(d.precioLista), pv: decimal(d.precioVenta), ahora: fecha(ahora()) },
      );
      return { ...d, id: num(r.id) };
    },
    async actualizarLinea(n, c) {
      const filas = await db.q(
        `UPDATE cotizaciones.precio_item
            SET precio_lista = ISNULL(@pl, precio_lista), precio_venta = ISNULL(@pv, precio_venta), activo = 1, modificado_app_en = @ahora
         OUTPUT INSERTED.id WHERE id = @id;`,
        {
          id: id(n), ahora: fecha(ahora()),
          pl: decimal(c.precioLista ?? null), pv: decimal(c.precioVenta ?? null),
        },
      );
      if (!filas.length) throw new Error(`No existe la línea de precio ${n}.`);
    },
  };
}

/* ------------------------------------------------------------------------ Productos */
const PRODUCTO = `SELECT id, codigo, descripcion, cantidad, formato, familia_id, subfamilia_id, estado, activo, saldo_critico FROM cotizaciones.producto`;
const IDS = `(SELECT CONVERT(bigint, value) FROM OPENJSON(@ids))`;

/** Sin imagen: se pide aparte con imagenes(). */
const aProducto = (f: Fila): Producto => ({
  id: num(f.id), codigo: s(f.codigo), descripcion: s(f.descripcion), cantidad: num(f.cantidad), formato: s(f.formato),
  familiaId: num(f.familia_id), subfamiliaId: numONull(f.subfamilia_id), estado: s(f.estado) as EstadoItem,
  activo: !!f.activo, saldoCritico: num(f.saldo_critico), imagen: null,
});

function productos(db: Db): Repositorios["productos"] {
  return {
    listar: async () => (await db.q(`${PRODUCTO} ORDER BY id`)).map(aProducto),
    async porId(n) {
      const [f] = await db.q(`${PRODUCTO} WHERE id = @id`, { id: id(n) });
      return f ? aProducto(f) : null;
    },
    porIds: async (ids) => (ids.length ? (await db.q(`${PRODUCTO} WHERE id IN ${IDS} ORDER BY id`, { ids: json(ids) })).map(aProducto) : []),
    async imagenes(ids) {
      if (!ids.length) return {};
      const filas = await db.q(
        `SELECT id, imagen, imagen_mime FROM cotizaciones.producto WHERE id IN ${IDS} AND imagen IS NOT NULL`,
        { ids: json(ids) },
      );
      return Object.fromEntries(filas.map((f) => [num(f.id), dataUrl(f.imagen, f.imagen_mime)!]));
    },
    async versionesImagen(ids) {
      if (!ids.length) return {};
      const filas = await db.q(
        `SELECT id, CONVERT(varchar(16), SUBSTRING(HASHBYTES('SHA2_256', imagen), 1, 8), 2) AS v
           FROM cotizaciones.producto WHERE id IN ${IDS} AND imagen IS NOT NULL`,
        { ids: json(ids) },
      );
      return Object.fromEntries(filas.map((f) => [num(f.id), s(f.v)]));
    },
    familias: async () =>
      (await db.q(`SELECT id, codigo, descripcion, activo FROM cotizaciones.familia ORDER BY id`)).map(
        (f): Familia => ({ id: num(f.id), codigo: s(f.codigo), descripcion: s(f.descripcion), activo: !!f.activo }),
      ),
    subfamilias: async () =>
      (await db.q(`SELECT id, codigo, descripcion, familia_id, activo FROM cotizaciones.subfamilia ORDER BY id`)).map(
        (f): Subfamilia => ({ id: num(f.id), codigo: s(f.codigo), descripcion: s(f.descripcion), familiaId: num(f.familia_id), activo: !!f.activo }),
      ),
  };
}

/* ------------------------------------------------------------------------ Bodega */
function bodegas(db: Db): Repositorios["bodegas"] {
  return {
    listar: async () =>
      (await db.q(`SELECT id, codigo, nombre, activo FROM cotizaciones.bodega ORDER BY id`)).map(
        (f): Bodega => ({ id: num(f.id), codigo: s(f.codigo), nombre: s(f.nombre), activo: !!f.activo }),
      ),
    async saldos(productoId) {
      const base = `SELECT producto_id, bodega_id, entradas, salidas, saldo FROM cotizaciones.saldo WHERE activo = 1`;
      const filas = await (productoId === undefined ? db.q(base) : db.q(`${base} AND producto_id = @p`, { p: id(productoId) }));
      return filas.map((f): Saldo => ({
        productoId: num(f.producto_id), bodegaId: num(f.bodega_id), entradas: num(f.entradas), salidas: num(f.salidas), saldo: num(f.saldo),
      }));
    },
    async movimientos({ productoId, bodegaId, desde, hasta } = {}) {
      const donde = ["activo = 1"];
      const p: Params = {};
      if (productoId) { donde.push("producto_id = @producto"); p.producto = id(productoId); }
      if (bodegaId) { donde.push("bodega_id = @bodega"); p.bodega = entero(bodegaId); }
      if (desde) { donde.push("fecha >= @desde"); p.desde = fecha(desde); }
      if (hasta && hasta < "9999-12-31") { donde.push("fecha < DATEADD(day, 1, CONVERT(date, @hasta))"); p.hasta = fecha(hasta); }
      const filas = await db.q(
        `SELECT id, CONVERT(varchar(19), fecha, 126) AS fecha, bodega_id, producto_id, tipo_documento, numero_documento,
                entrada, salida, observacion, usuario_id
           FROM cotizaciones.movimiento WHERE ${donde.join(" AND ")} ORDER BY id`,
        p,
      );
      return filas.map((f): Movimiento => ({
        id: num(f.id), fecha: s(f.fecha), bodegaId: num(f.bodega_id), productoId: num(f.producto_id), tipoDocumento: s(f.tipo_documento),
        numeroDocumento: s(f.numero_documento), entrada: num(f.entrada), salida: num(f.salida), observacion: s(f.observacion),
        usuarioId: numONull(f.usuario_id),
      }));
    },
  };
}

export const maestros = (db: Db) => ({
  usuarios: usuarios(db),
  roles: roles(db),
  clientes: clientes(db),
  sucursales: sucursales(db),
  precios: precios(db),
  productos: productos(db),
  bodegas: bodegas(db),
});
