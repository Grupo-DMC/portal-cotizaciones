import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import {
  PDFArray,
  PDFHexString,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  beginText,
  endText,
  popGraphicsState,
  pushGraphicsState,
  setCharacterSpacing,
  setFillingRgbColor,
  setFontAndSize,
  setTextMatrix,
  type PDFDocument,
  type PDFFont,
  type PDFName,
  type PDFPage,
} from "pdf-lib";

/**
 * Tipografía del PDF: Figtree (texto) y Outfit (títulos y cifras grandes), los mismos de la pantalla.
 * Los TTF estáticos se generan con docs/rediseno/herramientas/generar-fuentes-pdf.py a partir de las woff2
 * variables de src/app/fonts. Aquí se miden (con kerning, como el navegador), se parten en líneas y se dibujan.
 */

/** f = Figtree, o = Outfit, seguido del peso. Son los 5 que usa la hoja. */
export type Peso = "f400" | "f600" | "f700" | "o500" | "o600";

/** Rutas literales (no calculadas) para que el trazado de archivos de Next las encuentre; ver next.config.ts. */
function leerFuente(peso: Peso): Promise<Buffer> {
  switch (peso) {
    case "f400": return readFile(path.join(process.cwd(), "src", "app", "fonts", "figtree-400.ttf"));
    case "f600": return readFile(path.join(process.cwd(), "src", "app", "fonts", "figtree-600.ttf"));
    case "f700": return readFile(path.join(process.cwd(), "src", "app", "fonts", "figtree-700.ttf"));
    case "o500": return readFile(path.join(process.cwd(), "src", "app", "fonts", "outfit-500.ttf"));
    case "o600": return readFile(path.join(process.cwd(), "src", "app", "fonts", "outfit-600.ttf"));
  }
}

/** Ascenso y descenso (hhea) en fracción del tamaño. */
const METRICAS: Record<Peso, { asc: number; desc: number }> = {
  f400: { asc: 0.95, desc: 0.25 },
  f600: { asc: 0.95, desc: 0.25 },
  f700: { asc: 0.95, desc: 0.25 },
  o500: { asc: 1, desc: 0.26 },
  o600: { asc: 1, desc: 0.26 },
};

type Kit = ReturnType<typeof fontkit.create>;
const PESOS: Peso[] = ["f400", "f600", "f700", "o500", "o600"];
const cacheKits = new Map<Peso, Promise<{ kit: Kit; bytes: Buffer }>>();
function cargarKit(peso: Peso) {
  let p = cacheKits.get(peso);
  if (!p) {
    p = leerFuente(peso).then((bytes) => ({ kit: fontkit.create(bytes), bytes }));
    cacheKits.set(peso, p);
  }
  return p;
}

/* ------------------------------------------------------------------ Texto seguro */

/** Lo que las fuentes del subconjunto latino no tienen, pero que se puede escribir con otra cosa. */
const EQUIVALENTES: Record<string, string> = {
  "→": "->", "←": "<-", "↔": "<->", "⇒": "=>", "≤": "<=", "≥": ">=", "≈": "~", "≠": "!=", "″": '"', "′": "'",
  "⌀": "Ø", "№": "N°", "‐": "-", "‑": "-", "‒": "-", "―": "—", "‰": "%o", "✓": "v", "✔": "v", "✗": "x", "✘": "x",
  "ł": "l", "Ł": "L", "đ": "d", "Đ": "D", "ħ": "h", "Ħ": "H", "ı": "i", "ſ": "s", "ŧ": "t", "Ŧ": "T",
  "‹": "‹", "›": "›", "€": "€", " ": "\n", " ": "\n",
};
/** Espacios raros (finos, ideográfico, etc.) y marcas invisibles. */
const ESPACIOS = /[   -   　]/g;
const INVISIBLES = /[­​-‏‪-‮⁠-⁤︀-️﻿]/g;

/**
 * Texto que las fuentes pueden dibujar. Conserva \n y \t (los resuelve quien parte en líneas). Un carácter
 * que no existe se reemplaza por su equivalente, o por su letra sin tilde, o por "?" (nunca falla ni desaparece
 * en silencio).
 */
export function limpiarTexto(texto: string, tiene: (cp: number) => boolean): string {
  let salida = "";
  for (const ch of texto.replace(INVISIBLES, "").replace(/\r\n?/g, "\n").replace(ESPACIOS, " ").normalize("NFC")) {
    const cp = ch.codePointAt(0)!;
    if (ch === "\n" || ch === "\t") salida += ch;
    else if (cp < 32 || (cp >= 0x7f && cp < 0xa0)) continue;
    else if (tiene(cp)) salida += ch;
    else {
      const eq = EQUIVALENTES[ch];
      if (eq !== undefined) {
        salida += [...eq].every((c) => tiene(c.codePointAt(0)!) || c === "\n") ? eq : "?";
        continue;
      }
      const base = ch.normalize("NFKD").replace(/[̀-ͯ]/g, "");
      salida += base && [...base].every((c) => tiene(c.codePointAt(0)!)) ? base : "?";
    }
  }
  return salida;
}

/* ------------------------------------------------------------------ Estructuras de texto */

export interface Tramo {
  texto: string;
  peso: Peso;
  /** Cifras de ancho fijo (clase `num` de la hoja). */
  tnum?: boolean;
}
export interface Linea {
  tramos: Tramo[];
  /** Ancho en px, incluido el espaciado entre letras final (como el navegador). */
  ancho: number;
}
export interface Estilo {
  /** px */
  size: number;
  /** Espaciado entre letras en px. */
  ls?: number;
  /** Color #rrggbb. */
  color: string;
}

const PT = 0.75;
export const aRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export class Tipografia {
  private fuentes = new Map<string, PDFFont>();
  private diccionarios = new WeakMap<PDFPage, Map<PDFFont, PDFName>>();
  private disponibles = new Set<number>();
  private pdf: PDFDocument;
  private kits: Map<Peso, Kit>;

  private constructor(pdf: PDFDocument, kits: Map<Peso, Kit>) {
    this.pdf = pdf;
    this.kits = kits;
    // Solo se dibuja lo que existe en TODAS las fuentes (así da igual cuál se use).
    const [primero, ...resto] = PESOS.map((p) => new Set(kits.get(p)!.characterSet));
    for (const cp of primero) if (resto.every((s) => s.has(cp))) this.disponibles.add(cp);
  }

  static async crear(pdf: PDFDocument): Promise<Tipografia> {
    pdf.registerFontkit(fontkit);
    const kits = new Map<Peso, Kit>();
    for (const peso of PESOS) kits.set(peso, (await cargarKit(peso)).kit);
    return new Tipografia(pdf, kits);
  }

  limpiar = (texto: string) => limpiarTexto(texto, (cp) => this.disponibles.has(cp));

  /** Incrusta (una vez por documento) la fuente y su variante de cifras tabulares. */
  private async incrustar(peso: Peso, tnum: boolean): Promise<PDFFont> {
    const clave = `${peso}${tnum ? "+t" : ""}`;
    let f = this.fuentes.get(clave);
    if (!f) {
      f = await this.pdf.embedFont((await cargarKit(peso)).bytes, { subset: true, features: tnum ? { tnum: true } : undefined });
      this.fuentes.set(clave, f);
    }
    return f;
  }

  /** Incrusta de antemano todo lo que usa la hoja (dibujar es síncrono). */
  async precargar(variantes: [Peso, boolean][]) {
    for (const [p, t] of variantes) await this.incrustar(p, t);
  }

  private posicionar(peso: Peso, texto: string, tnum: boolean) {
    const kit = this.kits.get(peso)!;
    const run = kit.layout(texto, tnum ? { tnum: true } : undefined);
    return { run, upm: kit.unitsPerEm };
  }

  /** Ancho en px del texto (con kerning y espaciado entre letras). */
  ancho(texto: string, peso: Peso, size: number, ls = 0, tnum = false): number {
    const t = this.limpiar(texto);
    if (!t) return 0;
    const { run, upm } = this.posicionar(peso, t, tnum);
    let u = 0;
    for (const p of run.positions) u += p.xAdvance;
    return (u * size) / upm + ls * run.glyphs.length;
  }

  /**
   * Línea de texto: la línea base cae a `top + (lh − (A+D))/2 + A` con A y D redondeados, como Chromium
   * (media interlínea truncada y base al píxel).
   */
  lineaBase(top: number, lh: number, peso: Peso, size: number): number {
    const m = METRICAS[peso];
    const A = Math.round(m.asc * size);
    const D = Math.round(m.desc * size);
    return Math.round(top + Math.floor((lh - (A + D)) / 2) + A);
  }

  /* ------------------------------------------------------------- Partir en líneas */

  /**
   * Parte en líneas como el navegador: por espacios, sin espacios al borde; la palabra más ancha que la
   * columna se corta por letras. `preservar` = `white-space: pre-wrap` (saltos y espacios se respetan).
   */
  envolver(tramos: Tramo[], size: number, ancho: number, opciones: { ls?: number; preservar?: boolean } = {}): Linea[] {
    const { ls = 0, preservar = false } = opciones;
    const lineas: Linea[] = [];
    let actual: Tramo[] = [];
    let w = 0;
    let pendiente: Tramo[] = []; // espacios entre palabras: solo se dibujan si la línea sigue
    let wPendiente = 0;
    let vacia = true;
    const medir = (t: Tramo) => this.ancho(t.texto, t.peso, size, ls, t.tnum);
    const cerrar = () => {
      lineas.push({ tramos: actual, ancho: w });
      actual = [];
      w = 0;
      pendiente = [];
      wPendiente = 0;
      vacia = true;
    };
    const agregar = (t: Tramo, wt: number) => {
      const ultimo = actual[actual.length - 1];
      if (ultimo && ultimo.peso === t.peso && !!ultimo.tnum === !!t.tnum) actual[actual.length - 1] = { ...ultimo, texto: ultimo.texto + t.texto };
      else actual.push(t);
      w += wt;
    };

    for (const tramo of tramos) {
      const texto = this.limpiar(tramo.texto).replace(/\t/g, "    ");
      const piezas = preservar ? texto.split(/(\n| +)/) : texto.split(/(\s+)/);
      for (const pieza of piezas) {
        if (pieza === "") continue;
        const t: Tramo = { ...tramo, texto: pieza };
        if (preservar && pieza === "\n") {
          cerrar();
        } else if (/^\s+$/.test(pieza)) {
          const esp: Tramo = { ...tramo, texto: preservar ? pieza : " " };
          if (preservar || !vacia) {
            pendiente.push(esp);
            wPendiente += medir(esp);
          }
        } else {
          let resto = pieza;
          while (resto) {
            // Más caracteres que píxeles de columna no puede caber: no se mide (una palabra enorme sería lentísima).
            const wp = resto.length > ancho ? Infinity : medir({ ...t, texto: resto });
            if (w + wPendiente + wp <= ancho + 0.01) {
              for (const e of pendiente) agregar(e, medir(e));
              pendiente = [];
              wPendiente = 0;
              agregar({ ...t, texto: resto }, wp);
              vacia = false;
              resto = "";
            } else if (!vacia) {
              cerrar(); // pasa a la línea siguiente
            } else {
              // Palabra sola más ancha que la columna: se corta por letras.
              const letras = [...resto];
              const cabe = (k: number) => medir({ ...t, texto: letras.slice(0, k).join("") }) <= ancho;
              // Mayor prefijo que cabe: se dobla hasta pasarse y luego se busca por mitades.
              const tope = letras.length - 1;
              let n = 1;
              while (n * 2 <= tope && cabe(n * 2)) n *= 2;
              for (let alto = Math.min(n * 2 - 1, tope); n < alto; ) {
                const medio = Math.ceil((n + alto) / 2);
                if (cabe(medio)) n = medio;
                else alto = medio - 1;
              }
              const trozo = letras.slice(0, Math.max(1, n)).join("");
              agregar({ ...t, texto: trozo }, medir({ ...t, texto: trozo }));
              vacia = false;
              resto = letras.slice(Math.max(1, n)).join("");
              if (resto) cerrar();
            }
          }
        }
      }
    }
    if (!vacia || preservar || !lineas.length) cerrar();
    if (preservar) while (lineas.length > 1 && lineas[lineas.length - 1].tramos.length === 0) lineas.pop(); // salto final: sin línea de más
    return lineas;
  }

  /* --------------------------------------------------------------------- Dibujo */

  private nombre(page: PDFPage, f: PDFFont): PDFName {
    let m = this.diccionarios.get(page);
    if (!m) this.diccionarios.set(page, (m = new Map()));
    let n = m.get(f);
    if (!n) m.set(f, (n = page.node.newFontDictionary(f.name, f.ref)));
    return n;
  }

  /**
   * Dibuja una línea con su kerning. (`x`, `base`) en px desde la esquina superior izquierda de la página.
   * La fuente debe estar precargada.
   */
  texto(page: PDFPage, linea: Linea, x: number, base: number, estilo: Estilo, altoPagina: number): void {
    let cx = x;
    for (const tramo of linea.tramos) {
      const t = this.limpiar(tramo.texto);
      if (!t) continue;
      const clave = `${tramo.peso}${tramo.tnum ? "+t" : ""}`;
      const fuente = this.fuentes.get(clave);
      if (!fuente) throw new Error(`Fuente sin precargar: ${clave}`);
      const { run, upm } = this.posicionar(tramo.peso, t, !!tramo.tnum);
      const hex = fuente.encodeText(t).asString();
      const n = run.glyphs.length;
      const items: (PDFHexString | PDFNumber)[] = [];
      if (hex.length === n * 4) {
        let acumulado = "";
        for (let i = 0; i < n; i++) {
          acumulado += hex.slice(i * 4, i * 4 + 4);
          const kern = run.positions[i].xAdvance - run.glyphs[i].advanceWidth;
          if (i < n - 1 && Math.abs(kern) > 0.5) {
            items.push(PDFHexString.of(acumulado), PDFNumber.of(Math.round((-kern * 1000) / upm * 100) / 100));
            acumulado = "";
          }
        }
        if (acumulado) items.push(PDFHexString.of(acumulado));
      } else {
        items.push(PDFHexString.of(hex));
      }
      const matriz = PDFArray.withContext(page.doc.context);
      for (const it of items) matriz.push(it);
      const [r, g, b] = aRgb(estilo.color);
      const ops = [
        pushGraphicsState(),
        beginText(),
        setFillingRgbColor(r, g, b),
        setFontAndSize(this.nombre(page, fuente), estilo.size * PT),
        ...(estilo.ls ? [setCharacterSpacing(estilo.ls * PT)] : []),
        setTextMatrix(1, 0, 0, 1, cx * PT, altoPagina - base * PT),
        PDFOperator.of(PDFOperatorNames.ShowTextAdjusted, [matriz]),
        endText(),
        popGraphicsState(),
      ];
      page.pushOperators(...ops);
      cx += this.ancho(t, tramo.peso, estilo.size, estilo.ls ?? 0, !!tramo.tnum);
    }
  }
}
