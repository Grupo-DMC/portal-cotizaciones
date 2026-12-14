# DMC · Sistema de cotizaciones

Sistema web de cotizaciones de DMC. Reemplaza a la aplicación anterior (ASP.NET WebForms).

**Stack:** Next.js 16 (App Router, Turbopack, `proxy.ts`) · React 19 · Tailwind CSS 4 · TypeScript 5 · Zod 4 · pdf-lib · mssql (SQL Server, sin ORM).

## Módulos

| Módulo | Qué hace |
|---|---|
| Inicio | Indicadores, documentos recientes y recordatorio de seguimiento |
| Documentos | Listado; crear, editar, duplicar y eliminar cotizaciones; PDF; estados y seguimiento |
| Clientes | Clientes y constructoras, sucursales, precios por lista y exportación a CSV |
| Bodega | Inventario, movimientos por producto y maestro de productos (solo consulta) |
| Notificaciones | Avisos de lo que hacen otros usuarios, con preferencias propias |

No hay pantalla de usuarios ni de roles: con SQL Server se administran directamente en la base. «Mandar a despacho» y «Mandar a facturar» cambian el estado de la cotización, pero todavía no avisan a ningún otro sistema (`src/server/servicios/`).

## Datos: demostración o SQL Server

Lo decide `DATA_SOURCE`:

- `mock`: datos de ejemplo en memoria, que se pierden al reiniciar el servidor. Es el valor por defecto en desarrollo.
- `mssql`: base de datos SQL Server.

En producción es obligatorio definirlo. No uses `mock` en un sitio publicado: las cuentas de demostración quedan habilitadas.

## Requisitos

- Node.js 20.9 o superior y npm.
- Solo para `mssql`: SQL Server 2019 o 2022 con la base ya preparada (ver [Base de datos](#base-de-datos)).

## Correr en demostración

```bash
npm install
npm run dev -- -p 3100      # http://localhost:3100
```

No hace falta `.env`: en desarrollo se usa además una clave de sesión fija.

Contraseña de todos los usuarios de demostración: `Demo1234!` (no sirve con SQL Server). También se puede ingresar con su RUT o correo de ejemplo, definidos en `src/server/data/repositorios/demo/semilla.ts`.

| Usuario | Rol |
|---|---|
| aejemplo | Administrador |
| bdemo | Ejecutivo comercial |
| cprueba | Ejecutivo comercial |
| dficticio | Bodega |
| emodelo | Gerencia |

## Correr contra SQL Server

1. Tener preparada la base, la cuenta de la aplicación y las claves de los usuarios (ver [Base de datos](#base-de-datos)).
2. Copiar `.env.example` a `.env.local`, completar `DATA_SOURCE=mssql` y las variables `DB_*`, y ejecutar `npm run dev`.

## Variables de entorno

La referencia de formatos y valores por defecto está en [`.env.example`](.env.example).

| Variable | Para qué |
|---|---|
| `DATA_SOURCE` | Origen de los datos: `mock` o `mssql` |
| `SESSION_SECRET` | Firma de la cookie de sesión. Obligatoria en producción (32 caracteres o más) |
| `DB_SERVER`, `DB_PORT`, `DB_NAME` | Servidor, puerto y base |
| `DB_USER`, `DB_PASSWORD` | Cuenta de la aplicación |
| `DB_ENCRYPT`, `DB_TRUST_CERT` | Cifrado TLS y validación del certificado |
| `DB_CA_CERT`, `DB_TLS_SERVERNAME` | Certificado propio (opcionales) |
| `DB_POOL_MAX` | Conexiones por instancia (opcional) |
| `SEGUIMIENTO_DIAS_MAXIMO` | Antigüedad máxima del recordatorio de seguimiento (opcional) |
| `HERRAMIENTAS_DEMO` | `off` oculta las herramientas de demostración (opcional) |

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Compilación de producción |
| `npm start` | Sirve la compilación |
| `npm run lint` | ESLint |

Otros controles: `npx tsc --noEmit` y `npm audit --omit=dev`.

## Estructura

```
src/
  proxy.ts          CSP con nonce y redirección a /login (chequeo optimista de cookie)
  app/              Rutas: login, (app)/inicio, documentos, comercial, bodega y api
  components/       Interfaz y editor de cotizaciones
  lib/              Funciones puras: formatos, RUT, cálculo, estados, permisos
  server/
    actions/        Server Actions con validación Zod
    auth/           scrypt, sesión firmada, autorización y límite de intentos
    data/           queries (lecturas), commands (reglas de negocio) y repositorios/ (demo y mssql)
    db/mssql.ts     Conexión a SQL Server
    pdf/            PDF de cotización
    servicios/      Puntos de conexión de despacho y facturación
public/             Imágenes
```

## Base de datos

La aplicación no crea ni modifica tablas. Los scripts de base de datos, la asignación de claves y las notas de diseño son material interno que no se publica en este repositorio.

## Publicación

La aplicación se publica en Vercel. La guía de publicación es material interno; las variables necesarias están en [`.env.example`](.env.example).

## Seguridad

- Sesión: cookie `httpOnly`, `SameSite=Strict`, `Secure` en producción; 8 h (7 días con "Mantener sesión"). Cambiar la contraseña cierra las sesiones.
- Contraseñas con scrypt y sal propia.
- Ingreso: hasta 5 intentos por cuenta y 30 por IP cada 15 minutos (se cuentan en la base con `mssql`, en memoria en la demostración).
- Permisos verificados en el servidor en cada página, acción y ruta de API.
- Totales, IVA y folio calculados en el servidor.
- CSP con nonce, `X-Frame-Options: DENY`, `nosniff`, HSTS y `Permissions-Policy`.
- Entradas validadas en el servidor; imágenes comprobadas por su firma binaria; CSV protegido contra inyección de fórmulas.

## Datos sensibles y Git

- `.gitignore` excluye `.env*` (salvo `.env.example`), claves y certificados, respaldos de base de datos, exportaciones CSV/Excel, material interno, logs y archivos de compilación y herramientas.
- No protege datos escritos dentro del código o la documentación: no uses datos reales de clientes en ejemplos ni capturas.
- Nunca subas credenciales ni `SESSION_SECRET`.
- Si se sube un secreto por error, **cámbialo** (borrar el commit no basta).
