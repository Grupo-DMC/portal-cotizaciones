import "server-only";

/**
 * Fotos de cliente (data URL): versión barata para cachear y lectura de los bytes.
 * No es un hash de seguridad: solo cambia cuando cambia la foto (largo + muestra repartida de caracteres).
 */
export function versionFoto(foto: string | null | undefined): string | null {
  if (!foto) return null;
  const paso = Math.max(1, Math.floor(foto.length / 4096));
  let h = 0x811c9dc5;
  for (let i = 0; i < foto.length; i += paso) h = Math.imul(h ^ foto.charCodeAt(i), 0x01000193);
  return `${foto.length.toString(36)}${(h >>> 0).toString(36)}`;
}

/** Bytes y tipo de una data URL de imagen (jpeg/png/webp en base64), o null si no es una. */
export function leerFoto(dataUrl: string | null | undefined): { tipo: string; bytes: Buffer } | null {
  const m = dataUrl ? /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl) : null;
  return m ? { tipo: m[1], bytes: Buffer.from(m[2], "base64") } : null;
}
