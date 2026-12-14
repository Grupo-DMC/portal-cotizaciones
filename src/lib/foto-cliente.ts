/**
 * Foto del cliente: reglas y reducción de la demo (`cotizaciones-dmc (1).html`, P L3020-3055).
 * Tipo `image/*`, hasta 10 MB, se reduce a 480 px por el lado mayor sobre fondo blanco y se entrega como JPEG
 * calidad .86 (data URL). Lo puro (`errorArchivoFoto`, `dimensionesFoto`) se puede probar sin navegador;
 * `reducirFoto` usa el DOM y solo se llama desde el navegador.
 */

export const TAMANO_MAXIMO_FOTO = 10 * 1024 * 1024;
export const LADO_MAXIMO_FOTO = 480;
export const CALIDAD_JPEG_FOTO = 0.86;

/** Textos exactos de la demo. */
export const MSG_FOTO = {
  noEsImagen: "Ese archivo no es una imagen. Usa JPG, PNG o WebP.",
  muyPesada: "La imagen pesa más de 10 MB. Prueba con una más liviana.",
  noSePudoLeer: "No se pudo leer la imagen. Prueba con otro archivo.",
} as const;

/** Mensaje de error del archivo elegido (tipo y peso), o null si se puede intentar leer. */
export function errorArchivoFoto(archivo: { type: string; size: number }): string | null {
  if (!/^image\//.test(archivo.type)) return MSG_FOTO.noEsImagen;
  if (archivo.size > TAMANO_MAXIMO_FOTO) return MSG_FOTO.muyPesada;
  return null;
}

/** Ancho y alto finales: lado mayor a 480 px como máximo (nunca amplía), mínimo 1 px por lado. */
export function dimensionesFoto(ancho: number, alto: number): { w: number; h: number } {
  const k = Math.min(1, LADO_MAXIMO_FOTO / Math.max(ancho, alto));
  return { w: Math.max(1, Math.round(ancho * k)), h: Math.max(1, Math.round(alto * k)) };
}

/** Lee la imagen, la reduce y la devuelve como data URL JPEG. Rechaza si el navegador no puede decodificarla. */
export function reducirFoto(archivo: File): Promise<string> {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(archivo);
    const im = new Image();
    im.onload = () => {
      const W = im.naturalWidth || im.width || 300;
      const H = im.naturalHeight || im.height || 300;
      const { w, h } = dimensionesFoto(W, H);
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      const g = cv.getContext("2d");
      if (!g) {
        URL.revokeObjectURL(url);
        no(new Error("canvas"));
        return;
      }
      g.fillStyle = "#fff";
      g.fillRect(0, 0, w, h);
      g.drawImage(im, 0, 0, w, h);
      URL.revokeObjectURL(url);
      ok(cv.toDataURL("image/jpeg", CALIDAD_JPEG_FOTO));
    };
    im.onerror = () => {
      URL.revokeObjectURL(url);
      no(new Error("img"));
    };
    im.src = url;
  });
}
