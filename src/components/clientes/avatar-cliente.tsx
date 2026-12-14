import { iniciales, paletaDeRut } from "@/lib/cliente-avatar";
import { Icono } from "../ui/icons";

export type TamanoAvatar = "sm" | "md" | "lg";

/**
 * `span.av` del prototipo: 36 (sm), 48 (md) o 96 px (lg). Con foto, la imagen; sin foto, las iniciales
 * (clase `p0`…`p4` según el RUT) y, si el nombre no da iniciales, el ícono de persona (`p9`).
 * Las medidas, colores y la tipografía los pone la hoja del prototipo: solo vive dentro de `#p-cli`,
 * `#p-suc` (o sus ámbitos `.cli-scope` / `.suc-scope`).
 * `fotoUrl`: p. ej. `/api/clientes/{id}/foto?v=...` o una vista previa (data URL). `alt`: "" en filas, "Foto de X" en la ficha.
 */
export function AvatarCliente({
  razonSocial, rut, fotoUrl, tamano, alt = "",
}: {
  razonSocial: string;
  rut?: string | null;
  fotoUrl?: string | null;
  tamano: TamanoAvatar;
  alt?: string;
}) {
  const p = paletaDeRut(rut);
  if (fotoUrl) {
    return (
      <span className={`av ${tamano} p${p}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- foto de usuario servida por la app; next/image no aplica */}
        <img src={fotoUrl} alt={alt} />
      </span>
    );
  }
  const t = iniciales(razonSocial);
  return (
    <span className={`av ${tamano} ${t ? `p${p}` : "p9"}`} aria-hidden="true">
      {t || <Icono nombre="usuario" />}
    </span>
  );
}
