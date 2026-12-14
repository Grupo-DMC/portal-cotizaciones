import { formatCLP } from "@/lib/format";

/** Millones con un decimal: "$20,4 M" (`fm` del prototipo). Recibe millones. */
export const enMillones = (m: number) => `$${m.toFixed(1).replace(".", ",")} M`;

/** Pesos abreviados desde un millón (`mm` del prototipo). Recibe pesos. */
export const pesosCortos = (v: number) => (v >= 1e6 ? enMillones(v / 1e6) : formatCLP(v));
