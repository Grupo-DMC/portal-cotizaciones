import type { ReactNode } from "react";

/**
 * Paginación numerada de la lista de precios (`nav.pgs`, P L3204-3216): "Anterior", páginas con "…" entre saltos,
 * "Siguiente". Muestra la primera, la última y la actual con sus vecinas; la actual lleva `aria-current="page"`.
 * Sin nada que pintar (una sola página) devuelve `null`. La hoja la alcanza solo dentro de `#p-cli` / `.cli-scope`.
 */
export function PaginacionNumerada({
  pagina, paginas, alCambiar, etiqueta = "Páginas de la lista",
}: {
  pagina: number;
  paginas: number;
  alCambiar: (pagina: number) => void;
  etiqueta?: string;
}) {
  if (paginas <= 1) return null;
  const numeros = [...new Set([1, paginas, pagina - 1, pagina, pagina + 1].filter((p) => p >= 1 && p <= paginas))].sort((a, b) => a - b);

  const elementos = [] as ReactNode[];
  let ultimo = 0;
  for (const p of numeros) {
    if (p - ultimo > 1) elementos.push(<span key={`gap${p}`} className="gap">…</span>);
    const actual = p === pagina;
    elementos.push(
      <button
        key={p}
        type="button"
        aria-current={actual ? "page" : undefined}
        aria-label={actual ? `Página ${p}, actual` : `Ir a la página ${p}`}
        onClick={() => alCambiar(p)}
      >
        {p}
      </button>,
    );
    ultimo = p;
  }

  return (
    <nav className="pgs" aria-label={etiqueta}>
      <button type="button" disabled={pagina <= 1} onClick={() => alCambiar(pagina - 1)}>Anterior</button>
      {elementos}
      <button type="button" disabled={pagina >= paginas} onClick={() => alCambiar(pagina + 1)}>Siguiente</button>
    </nav>
  );
}
