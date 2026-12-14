import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  PDFDocument,
  PDFOperator,
  appendBezierCurve,
  clip,
  closePath,
  endPath,
  fill,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  setFillingRgbColor,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingRgbColor,
  stroke,
  LineCapStyle,
  LineJoinStyle,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import { EMPRESA, GARANTIA, TEXTOS_DOCUMENTO } from "@/lib/empresa";
import { nombreArchivoDocumento, textosDocumento, type DocumentoImprimible, type FilaFicha } from "@/lib/documento-imprimible";
import { aRgb, Tipografia, type Linea, type Peso, type Tramo } from "./tipografia";

/**
 * PDF de la cotización: la hoja `.pd` de la demo (docHTML + su CSS) dibujada con pdf-lib, igual al PDF de
 * referencia: carta, márgenes de 12 mm, hoja con marco de 726 px y contenido de 644 px.
 *
 * Todo se calcula en px de CSS (1 px = 0,75 pt) con las mismas reglas de caja que el navegador: alturas de
 * línea 1,45, columnas de tabla automáticas, rellenos y bordes de la demo. `generarPdfCotizacion` primero
 * reparte el contenido en páginas (filas y bloques indivisibles, encabezado de tabla repetido) y después lo dibuja.
 */

/* ------------------------------------------------------------------ Medidas y colores */

const PT = 0.75;
const PAG_H = 1056;
const PAG_H_PT = PAG_H * PT;
/** Marco de la hoja: 12 mm de margen (45 px), 1 px de borde, 36 px arriba y 28 abajo de relleno. */
const MARCO_X = 45;
const MARCO_W = 726;
const X0 = 86;
const CW = 644;
const TOP = 82;
const BOTTOM = PAG_H - MARCO_X - 1 - 28; // 982
const LH = 1.45;

const C = {
  tinta: "#1A1320",
  suave: "#5E5566",
  etiqueta: "#6B6272",
  apagado: "#8E8696",
  morado: "#6A1F7E",
  oscuro: "#2A0A36",
  lila: "#C39BD3",
  linea: "#E4DCE9",
  separador: "#EDE7F1",
  marco: "#D9D2DF",
  cabecera: "#F3EAF7",
  miniatura: "#F6F3F8",
  icono: "#B98AD0",
  garantia: "#FBF8FC",
  verde: "#1B7A4E",
  blanco: "#FFFFFF",
  /** Blancos con transparencia de la demo, ya mezclados con el morado oscuro de su fondo. */
  fecha: "#D0C9D3", // .78
};

/* ------------------------------------------------------------------ Lienzo */

type Radios = [number, number, number, number];
const redondo = (r: number): Radios => [r, r, r, r];
const K = 0.5523;

/** Dibuja en px con origen arriba a la izquierda sobre una página de pdf-lib. */
class Lienzo {
  readonly page: PDFPage;
  readonly tipo: Tipografia;
  constructor(page: PDFPage, tipo: Tipografia) {
    this.page = page;
    this.tipo = tipo;
  }

  private X = (v: number) => v * PT;
  private Y = (v: number) => PAG_H_PT - v * PT;

  /** Rectángulo (con esquinas) como operadores de trazado. */
  private ruta(x: number, y: number, w: number, h: number, [tl, tr, br, bl]: Radios): PDFOperator[] {
    const { X, Y } = this;
    const o: PDFOperator[] = [moveTo(X(x + tl), Y(y))];
    o.push(lineTo(X(x + w - tr), Y(y)));
    if (tr) o.push(appendBezierCurve(X(x + w - tr + tr * K), Y(y), X(x + w), Y(y + tr - tr * K), X(x + w), Y(y + tr)));
    o.push(lineTo(X(x + w), Y(y + h - br)));
    if (br) o.push(appendBezierCurve(X(x + w), Y(y + h - br + br * K), X(x + w - br + br * K), Y(y + h), X(x + w - br), Y(y + h)));
    o.push(lineTo(X(x + bl), Y(y + h)));
    if (bl) o.push(appendBezierCurve(X(x + bl - bl * K), Y(y + h), X(x), Y(y + h - bl + bl * K), X(x), Y(y + h - bl)));
    o.push(lineTo(X(x), Y(y + tl)));
    if (tl) o.push(appendBezierCurve(X(x), Y(y + tl - tl * K), X(x + tl - tl * K), Y(y), X(x + tl), Y(y)));
    o.push(closePath());
    return o;
  }

  /** Caja como en CSS: fondo en toda la caja y borde hacia adentro. Las aristas caen en píxeles enteros. */
  caja(x: number, y: number, w: number, h: number, o: { fondo?: string; borde?: string; radio?: number | Radios; grosor?: number }) {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const ww = Math.round(x + w) - x0;
    const hh = Math.round(y + h) - y0;
    const r = typeof o.radio === "number" ? redondo(o.radio) : (o.radio ?? redondo(0));
    const ops: PDFOperator[] = [];
    if (o.fondo) {
      const [cr, cg, cb] = aRgb(o.fondo);
      ops.push(pushGraphicsState(), setFillingRgbColor(cr, cg, cb), ...this.ruta(x0, y0, ww, hh, r), fill(), popGraphicsState());
    }
    if (o.borde) {
      const g = o.grosor ?? 1;
      const [cr, cg, cb] = aRgb(o.borde);
      const ri = r.map((v) => Math.max(0, v - g / 2)) as Radios;
      ops.push(
        pushGraphicsState(),
        setStrokingRgbColor(cr, cg, cb),
        setLineWidth(g * PT),
        ...this.ruta(x0 + g / 2, y0 + g / 2, ww - g, hh - g, ri),
        stroke(),
        popGraphicsState(),
      );
    }
    this.page.pushOperators(...ops);
  }

  /** Línea horizontal de 1 px (como un borde). */
  filete(x: number, y: number, w: number, color: string, grosor = 1) {
    this.caja(x, y, w, grosor, { fondo: color });
  }

  /** Una línea de texto. `alinear`: "d" = `x` es el borde derecho. */
  linea(l: Linea, x: number, base: number, estilo: { size: number; ls?: number; color: string }, alinear: "i" | "d" = "i") {
    this.tipo.texto(this.page, l, alinear === "d" ? x - l.ancho : x, base, estilo, PAG_H_PT);
  }

  /** Líneas apiladas con altura de línea `lh` desde `top`. */
  bloque(ls: Linea[], x: number, top: number, lh: number, size: number, color: string, extra: { ls?: number; alinear?: "i" | "d" } = {}) {
    ls.forEach((l, i) => {
      const peso = l.tramos[0]?.peso ?? "f400";
      this.linea(l, x, this.tipo.lineaBase(top + i * lh, lh, peso, size), { size, color, ls: extra.ls }, extra.alinear);
    });
  }

  /** Cubo isométrico de la demo (viewBox 24, trazo 1,6, uniones redondas, remates planos), 18 px. */
  caja3d(x: number, y: number, color: string) {
    const u = 18 / 24;
    const P = (a: number, b: number): [number, number] => [this.X(x + a * u), this.Y(y + b * u)];
    const trazo = (pts: [number, number][], cerrar = false) => {
      const o = [moveTo(...P(...pts[0]))];
      for (const p of pts.slice(1)) o.push(lineTo(...P(...p)));
      if (cerrar) o.push(closePath());
      return o;
    };
    const [r, g, b] = aRgb(color);
    this.page.pushOperators(
      pushGraphicsState(),
      setStrokingRgbColor(r, g, b),
      setLineWidth(1.6 * u * PT),
      setLineJoin(LineJoinStyle.Round),
      setLineCap(LineCapStyle.Butt),
      ...trazo([[21, 8], [12, 3], [3, 8], [3, 16], [12, 21], [21, 16]], true),
      stroke(),
      ...trazo([[3, 8], [12, 13], [21, 8]]),
      stroke(),
      ...trazo([[12, 13], [12, 21]]),
      stroke(),
      popGraphicsState(),
    );
  }

  /** Foto del producto con `object-fit: cover` dentro de un recorte redondeado. */
  foto(img: PDFImage, x: number, y: number, lado: number, radio: number) {
    const s = Math.max(lado / img.width, lado / img.height);
    const w = img.width * s;
    const h = img.height * s;
    this.page.pushOperators(pushGraphicsState(), ...this.ruta(x, y, lado, lado, redondo(radio)), clip(), endPath());
    this.page.drawImage(img, { x: this.X(x + (lado - w) / 2), y: this.Y(y + (lado + h) / 2), width: w * PT, height: h * PT });
    this.page.pushOperators(popGraphicsState());
  }

  logo(img: PDFImage, x: number, y: number, w: number, h: number) {
    this.page.drawImage(img, { x: this.X(x), y: this.Y(y + h), width: w * PT, height: h * PT });
  }
}

/* ------------------------------------------------------------------ Páginas */

type Orden = (l: Lienzo) => void;
interface Pag {
  ordenes: Orden[];
  /** Borde inferior del marco (px); null = hasta el margen de la página. */
  cierre: number | null;
}

class Paginador {
  paginas: Pag[] = [{ ordenes: [], cierre: null }];
  y = TOP;
  get actual() {
    return this.paginas[this.paginas.length - 1];
  }
  nueva() {
    this.paginas.push({ ordenes: [], cierre: null });
    this.y = TOP;
  }
  /** Espacio entre bloques: no se deja arriba de una página. */
  margen(px: number) {
    if (this.y > TOP) this.y += px;
  }
  poner(o: Orden) {
    this.actual.ordenes.push(o);
  }
}

/** Sombra del marco: 0 2px 10px rgba(42,10,54,.08), como capas de color ya mezcladas con el blanco. */
function erf(x: number) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x >= 0 ? y : -y;
}
function dibujarMarco(l: Lienzo, bajo: number) {
  const sombra = [42, 10, 54];
  for (let d = 12; d >= -1; d--) {
    const dist = d - 0.5;
    const a = 0.0784 * 0.5 * (1 - erf(dist / 5 / Math.SQRT2));
    const mezcla = sombra.map((c) => Math.round(255 * (1 - a) + c * a));
    const hex = "#" + mezcla.map((v) => v.toString(16).padStart(2, "0")).join("");
    l.caja(MARCO_X - d, MARCO_X + 2 - d, MARCO_W + 2 * d, bajo - MARCO_X + 2 * d, { fondo: hex, radio: Math.max(0, d) });
  }
  l.caja(MARCO_X, MARCO_X, MARCO_W, bajo - MARCO_X, { fondo: C.blanco, borde: C.marco });
}

/* ------------------------------------------------------------------ Contenido */

const t = (texto: string, peso: Peso = "f400", tnum = false): Tramo => ({ texto, peso, tnum });

function celdaFicha(f: FilaFicha): Tramo[] {
  const tramos = [t(f.valor, f.fuerte ? "f700" : "f400")];
  if (f.resto) tramos.push(t(f.resto));
  return tramos;
}

/** Imágenes de producto que pdf-lib puede incrustar (JPEG y PNG); WebP u otra cosa → null (ícono de caja). */
async function incrustarImagenes(pdf: PDFDocument, urls: (string | null)[]): Promise<Map<string, PDFImage | null>> {
  const mapa = new Map<string, PDFImage | null>();
  for (const url of urls) {
    if (!url || mapa.has(url)) continue;
    const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(url);
    let img: PDFImage | null = null;
    if (m) {
      try {
        const bytes = Buffer.from(m[2], "base64");
        img = m[1] === "png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
      } catch {
        img = null;
      }
    }
    mapa.set(url, img);
  }
  return mapa;
}

/** Medidas de la tabla `.pd-items` (disposición automática de columnas del navegador). */
function columnasTabla(T: Tipografia, cab: string[], filas: { numero: string; codigo: string; descripcion: string; cantidad: string; precio: string; descuento: string; total: string }[]) {
  const PAD = 20;
  const wCab = (i: number) => T.ancho(cab[i].toUpperCase(), "f700", 10, 0.7);
  const max = (xs: number[]) => xs.reduce((a, b) => Math.max(a, b), 0);
  const num = (peso: Peso, size = 12.5) => (s: string) => T.ancho(s, peso, size, 0, true);
  // # (ancho 26 pedido), imagen (36 + relleno): fijas.
  const c0 = Math.max(26, max([wCab(0), ...filas.map((f) => num("f400")(f.numero))]) + PAD);
  const c1 = 36 + PAD;
  const codigos = max([wCab(2), ...filas.map((f) => T.ancho(f.codigo, "f600", 12.5))]) + PAD;
  const cod = Math.min(codigos, 110 + PAD);
  const descMax = max([wCab(3), ...filas.map((f) => T.ancho(f.descripcion.replace(/\s+/g, " ").trim(), "f400", 12.5))]) + PAD;
  const palabras = filas.flatMap((f) => f.descripcion.split(/\s+/).map((p) => T.ancho(p, "f400", 12.5)));
  const descMin = Math.min(max([wCab(3), ...palabras]) + PAD, descMax);
  const cant = max([wCab(4), ...filas.map((f) => num("f400")(f.cantidad))]) + PAD;
  const precio = max([wCab(5), ...filas.map((f) => num("f400")(f.precio))]) + PAD;
  const desc = max([wCab(6), ...filas.map((f) => num("f400")(f.descuento))]) + PAD;
  const total = max([wCab(7), ...filas.map((f) => num("f600")(f.total))]) + PAD;
  const auto = [cod, descMax, cant, precio, desc, total];
  const libre = CW - c0 - c1;
  let w: number[];
  const sumaAuto = auto.reduce((a, b) => a + b, 0);
  if (sumaAuto <= libre) {
    const k = libre / sumaAuto; // el sobrante se reparte en proporción al ancho máximo
    w = auto.map((v) => v * k);
  } else {
    const otros = sumaAuto - descMax;
    const dd = Math.max(Math.min(descMax, libre - otros), Math.min(descMin, 90));
    w = [cod, dd, cant, precio, desc, total];
    const exceso = c0 + c1 + w.reduce((a, b) => a + b, 0) - CW;
    if (exceso > 0) w = w.map((v, i) => (i === 1 ? v : v - (exceso * v) / (w.reduce((a, b) => a + b, 0) - w[1])));
  }
  return [c0, c1, ...w];
}

/** Genera el PDF de un documento. Una página carta por cada ~3 filas largas; el resto se reparte solo. */
export async function generarPdfCotizacion(d: DocumentoImprimible): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const T = await Tipografia.crear(pdf);
  await T.precargar([
    ["f400", false], ["f400", true], ["f600", false], ["f600", true], ["f700", false], ["o500", true], ["o500", false], ["o600", false],
  ]);
  const nombre = nombreArchivoDocumento(d.tipo, d.folio);
  pdf.setTitle(nombre);
  pdf.setAuthor(EMPRESA.nombre);
  pdf.setCreator("Sistema de cotizaciones DMC");
  pdf.setProducer("pdf-lib");
  pdf.setLanguage("es-CL");

  const x = textosDocumento(d);
  let logo: PDFImage | null = null;
  try {
    logo = await pdf.embedPng(await readFile(path.join(process.cwd(), "public", "img", "dmc-barra.png")));
  } catch {
    logo = null; // sin logo: se omite
  }
  const imagenes = await incrustarImagenes(pdf, x.lineas.map((l) => l.imagen));

  const P = new Paginador();
  const lhDe = (size: number) => size * LH;

  /* ------------------------------------------------------------ Encabezado */
  {
    const y0 = P.y;
    const lh115 = lhDe(11.5);
    const hCo = lhDe(14) + 2 + 3 * lh115;
    const titulo = T.envolver([t(x.titulo, "f700")], 10.5, 1e6, { ls: 1.68 })[0];
    const folio = T.envolver([t(x.folio, "o500", true)], 28, 1e6, { ls: -0.28 })[0];
    const fecha = T.envolver([t(x.fecha)], 11.5, 1e6)[0];
    const wId = Math.max(200, Math.max(titulo.ancho, folio.ancho, fecha.ancho) + 40);
    const hId = 28 + lhDe(10.5) + 28 * 1.15 + lh115;
    const H = Math.max(hCo, hId);
    const logoW = (46 * EMPRESA.logoAncho) / EMPRESA.logoAlto;
    const xTexto = X0 + logoW + 18;
    const yTexto = y0 + (H - hCo) / 2;
    const nombreEmp = T.envolver([t(EMPRESA.nombre, "o600")], 14, 1e6, { ls: 0.28 })[0];
    const lineasEmp = [`R.U.T. ${EMPRESA.rut}`, EMPRESA.direccion, TEXTOS_DOCUMENTO.contacto].map((s) => T.envolver([t(s)], 11.5, 1e6)[0]);
    const xId = X0 + CW - wId;
    const yId = y0 + (H - hId) / 2 + 14 + (hId - 28 - (lhDe(10.5) + 32.2 + lh115)) / 2;
    P.poner((l) => {
      if (logo) l.logo(logo, X0, Math.round(y0 + (H - 46) / 2), logoW, 46);
      l.linea(nombreEmp, xTexto, T.lineaBase(yTexto, lhDe(14), "o600", 14), { size: 14, ls: 0.28, color: C.tinta });
      l.bloque(lineasEmp, xTexto, yTexto + lhDe(14) + 2, lh115, 11.5, C.suave);
      l.caja(xId, y0, wId, H, { fondo: C.oscuro, radio: 12 });
      const dcha = xId + wId - 20;
      l.linea(titulo, dcha, T.lineaBase(yId, lhDe(10.5), "f700", 10.5), { size: 10.5, ls: 1.68, color: C.lila }, "d");
      l.linea(folio, dcha, T.lineaBase(yId + lhDe(10.5), 32.2, "o500", 28), { size: 28, ls: -0.28, color: C.blanco }, "d");
      l.linea(fecha, dcha, T.lineaBase(yId + lhDe(10.5) + 32.2, lh115, "f400", 11.5), { size: 11.5, color: C.fecha }, "d");
      l.caja(X0, y0 + H + 18, CW, 3, { fondo: C.morado });
    });
    P.y = y0 + H + 18 + 3;
  }

  /* ---------------------------------------------------------------- Fichas */
  {
    P.y += 18;
    const y0 = P.y;
    const ancho = (CW - 14) / 2; // 315
    const wValor = ancho - 2 - 32 - 94;
    const lhDt = lhDe(11.5);
    const lhDd = lhDe(12.5);
    const armar = (filas: FilaFicha[]) =>
      filas.map((f) => {
        const lineas = T.envolver(celdaFicha(f), 12.5, wValor);
        return { etiqueta: T.envolver([t(f.etiqueta)], 11.5, 1e6)[0], lineas, alto: Math.max(lhDt, lineas.length * lhDd) };
      });
    const fichas = [
      { titulo: "Cliente", filas: armar(x.cliente), x: X0 },
      { titulo: "Detalle", filas: armar(x.detalle), x: X0 + ancho + 14 },
    ];
    const altoFilas = (f: ReturnType<typeof armar>) => f.reduce((a, r) => a + r.alto, 0) + 5 * Math.max(0, f.length - 1);
    const H = 2 + 28 + lhDe(10.5) + 8 + Math.max(...fichas.map((f) => altoFilas(f.filas)));
    for (const f of fichas) {
      const h3 = T.envolver([t(f.titulo.toUpperCase(), "o600")], 10.5, 1e6, { ls: 1.26 })[0];
      P.poner((l) => {
        l.caja(f.x, y0, ancho, H, { borde: C.linea, radio: 12 });
        const xi = f.x + 1 + 16;
        const top = y0 + 1 + 14;
        l.linea(h3, xi, T.lineaBase(top, lhDe(10.5), "o600", 10.5), { size: 10.5, ls: 1.26, color: C.morado });
        let yf = top + lhDe(10.5) + 8;
        for (const r of f.filas) {
          l.linea(r.etiqueta, xi, T.lineaBase(yf, lhDt, "f400", 11.5), { size: 11.5, color: C.etiqueta });
          l.bloque(r.lineas, xi + 94, yf, lhDd, 12.5, C.tinta);
          yf += r.alto + 5;
        }
      });
    }
    P.y = y0 + H;
  }

  /* ----------------------------------------------------------------- Tabla */
  {
    P.y += 18;
    const cab = ["#", "", "Código", "Descripción", "Cant.", "Precio neto", "Desc.", "Total neto"];
    const cols = columnasTabla(T, cab, x.lineas);
    const xs = cols.reduce<number[]>((acc, w, i) => [...acc, (acc[i] ?? X0) + w], [X0]); // bordes de columna
    const lhTd = lhDe(12.5);
    const altoCab = 16 + lhDe(10);
    const cabezas = cab.map((s) => (s ? T.envolver([t(s.toUpperCase(), "f700")], 10, 1e6, { ls: 0.7 })[0] : null));
    const derecha = [false, false, false, false, true, true, true, true];

    const dibujarCabecera = (y: number) =>
      P.poner((l) => {
        l.caja(X0, y, CW, altoCab, { fondo: C.cabecera, radio: 8 });
        cabezas.forEach((h, i) => {
          if (!h) return;
          const base = T.lineaBase(y + 8, lhDe(10), "f700", 10);
          if (derecha[i]) l.linea(h, xs[i + 1] - 10, base, { size: 10, ls: 0.7, color: C.morado }, "d");
          else l.linea(h, xs[i] + 10, base, { size: 10, ls: 0.7, color: C.morado });
        });
      });

    const filas = x.lineas.map((f) => {
      const desc = T.envolver([t(f.descripcion)], 12.5, cols[3] - 20);
      const codigoLineas = T.envolver([t(f.codigo, "f600")], 12.5, cols[2] - 20);
      const contenido = Math.max(36, desc.length * lhTd, codigoLineas.length * lhTd);
      return {
        f,
        desc,
        codigo: codigoLineas,
        alto: 18 + contenido + 1,
        contenido,
        numero: T.envolver([t(f.numero)], 12.5, 1e6)[0],
        cant: T.envolver([t(f.cantidad, "f400", true)], 12.5, 1e6)[0],
        precio: T.envolver([t(f.precio, "f400", true)], 12.5, 1e6)[0],
        dsc: T.envolver([t(f.descuento, "f400", true)], 12.5, 1e6)[0],
        total: T.envolver([t(f.total, "f600", true)], 12.5, 1e6)[0],
      };
    });

    const primera = filas[0]?.alto ?? 0;
    if (P.y + altoCab + primera > BOTTOM) P.nueva();
    dibujarCabecera(P.y);
    P.y += altoCab;
    for (const r of filas) {
      if (P.y + r.alto > BOTTOM) {
        P.nueva();
        dibujarCabecera(P.y);
        P.y += altoCab;
      }
      const y0 = P.y;
      const centro = (alto: number) => y0 + 9 + (r.contenido - alto) / 2;
      const img = r.f.imagen ? (imagenes.get(r.f.imagen) ?? null) : null;
      P.poner((l) => {
        const una = (ln: Linea, i: number, color: string, alinear: "i" | "d") => {
          const top = centro(lhTd);
          const base = T.lineaBase(top, lhTd, ln.tramos[0]?.peso ?? "f400", 12.5);
          if (alinear === "d") l.linea(ln, xs[i + 1] - 10, base, { size: 12.5, color }, "d");
          else l.linea(ln, xs[i] + 10, base, { size: 12.5, color });
        };
        una(r.numero, 0, C.apagado, "i");
        // Miniatura 36x36: caja con borde, foto o cubo.
        const mx = xs[1] + 10;
        const my = centro(36);
        l.caja(mx, my, 36, 36, { fondo: C.miniatura, borde: C.linea, radio: 8 });
        if (img) l.foto(img, mx + 1, my + 1, 34, 7);
        else l.caja3d(mx + 9, my + 9, C.icono);
        l.bloque(r.codigo, xs[2] + 10, centro(r.codigo.length * lhTd), lhTd, 12.5, C.tinta);
        l.bloque(r.desc, xs[3] + 10, centro(r.desc.length * lhTd), lhTd, 12.5, C.tinta);
        una(r.cant, 4, C.tinta, "d");
        una(r.precio, 5, C.tinta, "d");
        una(r.dsc, 6, C.tinta, "d");
        una(r.total, 7, C.tinta, "d");
        l.filete(X0, y0 + r.alto - 1, CW, C.separador);
      });
      P.y += r.alto;
    }
  }

  /* ---------------------------------------------- Observaciones y totales */
  {
    const lhObs = lhDe(12);
    const sinObs = !x.observaciones;
    const lineasObs = sinObs
      ? T.envolver([t(TEXTOS_DOCUMENTO.sinObservaciones)], 12, 330)
      : T.envolver([t(x.observaciones)], 12, 330, { preservar: true });
    const anchoObs = CW - 270 - 18; // 356
    const xSum = X0 + anchoObs + 18;
    const altoTitulo = lhDe(10.5) + 8;
    const h3 = T.envolver([t("OBSERVACIONES", "o600")], 10.5, 1e6, { ls: 1.26 })[0];

    // Totales: filas de 8 + línea + 8 + 1 de borde y la fila TOTAL de 53.
    const lhFila = lhDe(12.5);
    const filasSum = x.totales.map((f) => ({
      etiqueta: T.envolver([t(f.etiqueta)], 12.5, 1e6)[0],
      valor: T.envolver([t(f.valor, "f600", true)], 12.5, 1e6)[0],
      rebaja: f.rebaja,
    }));
    const hFila = 8 + lhFila + 8 + 1;
    const hSum = 1 + filasSum.length * hFila + 53 + 1;
    const etqTotal = T.envolver([t("TOTAL", "f600")], 11, 1e6, { ls: 0.66 })[0];
    const valTotal = T.envolver([t(x.total, "o500", true)], 20, 1e6)[0];

    const dibujarSuma = (y0: number) =>
      P.poner((l) => {
        let yf = y0 + 1;
        for (const f of filasSum) {
          l.linea(f.etiqueta, xSum + 15, T.lineaBase(yf + 8, lhFila, "f400", 12.5), { size: 12.5, color: C.suave });
          l.linea(f.valor, xSum + 270 - 15, T.lineaBase(yf + 8, lhFila, "f600", 12.5), { size: 12.5, color: f.rebaja ? C.verde : C.tinta }, "d");
          l.filete(xSum + 1, yf + hFila - 1, 268, C.separador);
          yf += hFila;
        }
        l.caja(xSum + 1, yf, 268, 53, { fondo: C.oscuro, radio: [0, 0, 11, 11] });
        l.linea(etqTotal, xSum + 15, yf + 12 + 22, { size: 11, ls: 0.66, color: C.blanco });
        l.linea(valTotal, xSum + 270 - 15, yf + 12 + 22, { size: 20, color: C.blanco }, "d");
        l.caja(xSum, y0, 270, hSum, { borde: C.linea, radio: 12 });
      });

    const dibujarObs = (y0: number, lineas: Linea[], conTitulo: boolean, altoCaja: number) =>
      P.poner((l) => {
        if (conTitulo) l.linea(h3, X0, T.lineaBase(y0, lhDe(10.5), "o600", 10.5), { size: 10.5, ls: 1.26, color: C.morado });
        const yc = y0 + (conTitulo ? altoTitulo : 0);
        l.caja(X0, yc, anchoObs, altoCaja, { borde: C.linea, radio: 10 });
        l.bloque(lineas, X0 + 13, yc + 11, lhObs, 12, sinObs ? C.apagado : C.tinta);
      });

    P.margen(18);
    const altoCajaTotal = Math.max(88, 2 + 20 + lineasObs.length * lhObs);
    const hBloque = Math.max(altoTitulo + altoCajaTotal, hSum);
    if (hBloque <= BOTTOM - TOP) {
      if (P.y + hBloque > BOTTOM) P.nueva();
      dibujarObs(P.y, lineasObs, true, altoCajaTotal);
      dibujarSuma(P.y);
      P.y += hBloque;
    } else {
      // Observaciones más largas que una página: se parten por líneas (nunca se recortan).
      const capacidad = (top: number) => Math.floor((BOTTOM - top - 22) / lhObs);
      if (P.y + hSum > BOTTOM || capacidad(P.y + altoTitulo) < 3) P.nueva();
      let resto = lineasObs;
      let primera = true;
      while (resto.length) {
        const top = P.y;
        const cajaTop = top + (primera ? altoTitulo : 0);
        const n = Math.min(resto.length, capacidad(cajaTop));
        const trozo = resto.slice(0, n);
        resto = resto.slice(n);
        const alto = 22 + n * lhObs;
        dibujarObs(top, trozo, primera, alto);
        if (primera) dibujarSuma(top);
        P.y = Math.max(cajaTop + alto, primera ? top + hSum : 0);
        primera = false;
        if (resto.length) P.nueva();
      }
    }
  }

  /* -------------------------------------------------------- Garantía y pie */
  {
    const lhP = 10.5 * 1.5;
    const parrafos = GARANTIA.map((p) => T.envolver([t(p)], 10.5, CW - 2 - 32));
    const hTerms = 2 + 24 + lhDe(10.5) + 8 + parrafos.reduce((a, p) => a + p.length * lhP, 0) + 4 * (parrafos.length - 1);
    const h3 = T.envolver([t(TEXTOS_DOCUMENTO.tituloGarantia.toUpperCase(), "o600")], 10.5, 1e6, { ls: 1.26 })[0];
    const izq = T.envolver([t(TEXTOS_DOCUMENTO.pieMoneda)], 10.5, 1e6)[0];
    const der = T.envolver([t(TEXTOS_DOCUMENTO.pieEmpresa)], 10.5, 1e6)[0];
    const juntas = izq.ancho + 12 + der.ancho <= CW;
    const hPie = 1 + 10 + lhDe(10.5) * (juntas ? 1 : 2);

    P.margen(18);
    if (P.y + hTerms + 14 + hPie > BOTTOM) P.nueva();
    const yT = P.y;
    P.poner((l) => {
      l.caja(X0, yT, CW, hTerms, { fondo: C.garantia, borde: C.linea, radio: 12 });
      l.linea(h3, X0 + 17, T.lineaBase(yT + 13, lhDe(10.5), "o600", 10.5), { size: 10.5, ls: 1.26, color: C.morado });
      let yp = yT + 13 + lhDe(10.5) + 8;
      for (const p of parrafos) {
        l.bloque(p, X0 + 17, yp, lhP, 10.5, C.suave);
        yp += p.length * lhP + 4;
      }
    });
    const yP = yT + hTerms + 14;
    P.poner((l) => {
      l.filete(X0, yP, CW, C.linea);
      const top = yP + 1 + 10;
      const base = (n: number) => T.lineaBase(top + n * lhDe(10.5), lhDe(10.5), "f400", 10.5);
      l.linea(izq, X0, base(0), { size: 10.5, color: C.apagado });
      if (juntas) l.linea(der, X0 + CW, base(0), { size: 10.5, color: C.apagado }, "d");
      else l.linea(der, X0, base(1), { size: 10.5, color: C.apagado });
    });
    P.y = yP + hPie;
    P.actual.cierre = P.y + 28 + 1;
  }

  /* ---------------------------------------------------------------- Dibujo */
  for (const pag of P.paginas) {
    const page = pdf.addPage([612, 792]);
    const l = new Lienzo(page, T);
    dibujarMarco(l, pag.cierre ?? PAG_H - MARCO_X);
    for (const o of pag.ordenes) o(l);
  }
  return pdf.save();
}
