import type { ClienteOpc } from "@/components/cotizacion-editor";
import { nombreRegion, rutMostrar } from "@/lib/clientes";

const dato = (v: string) => (v ? v : <span className="mut">Sin dato</span>);

/**
 * Ficha del cliente elegido (`.nc-cli`, `paintClient` de la demo): nombre, RUT, etiquetas y cinco datos; si es
 * constructora, también a quién le trabaja y, con cliente final elegido, para quién es esta cotización.
 */
export function FichaCliente({
  cliente, trabajaPara, final,
}: {
  cliente: ClienteOpc;
  /** Nombres de los clientes asociados a la constructora (los de la base y los asociados en esta pantalla). */
  trabajaPara: string[];
  final: ClienteOpc | null;
}) {
  const constructora = cliente.tipo === "constructora";
  const filas: [string, string][] = [
    ["Dirección", [cliente.direccion, cliente.comuna].filter(Boolean).join(", ")],
    ["Región", nombreRegion(cliente.region)],
    ["Contacto", cliente.contacto],
    ["Email", cliente.email],
    ["Teléfono", cliente.telefono],
  ];
  return (
    <div className="nc-cli" id="nc-cli">
      <div className="hd">
        <div>
          <b>{cliente.razonSocial}</b>
          <span className="num">RUT {cliente.rut ? rutMostrar(cliente.rut) : "sin dato"}</span>
        </div>
        <span className="tags">
          {constructora && <span className="pill desp">Constructora</span>}
          {cliente.listaPrecioId > 0 && (
            <span className="pill out">Lista {cliente.listaPrecioId}{cliente.listaNombre ? ` · ${cliente.listaNombre}` : ""}</span>
          )}
        </span>
      </div>
      {filas.map(([k, v]) => (
        <div key={k}>
          <span className="k">{k}</span>
          <span className="v">{dato(v)}</span>
        </div>
      ))}
      {constructora && (
        <div className="wide">
          <span className="k">Trabaja para</span>
          <span className="v">{trabajaPara.length ? trabajaPara.join(", ") : <span className="mut">Sin clientes asociados</span>}</span>
        </div>
      )}
      {constructora && final && (
        <div className="wide fin">
          <span className="k">Esta cotización es para</span>
          <span className="v"><b>{final.razonSocial}</b> · RUT {rutMostrar(final.rut)}</span>
        </div>
      )}
    </div>
  );
}
