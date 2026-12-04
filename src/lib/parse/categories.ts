import { fold } from "./normalize";

type Concept = { names: string[]; words: string[] };

/**
 * Keywords per topic. A topic maps to the group's category whose name is one
 * of its `names` (categories are free text, so «Compra» or «Súper» both work).
 */
const CONCEPTS: Concept[] = [
  {
    names: ["compra", "compras", "super", "supermercado", "mercado"],
    words: ["comprar", "compra", "super", "supermercado", "mercadona", "pan", "fruta", "leche", "huevos", "verdura", "carne", "pescado", "agua", "cerveza", "yogures", "cafe", "aceite de oliva"],
  },
  {
    names: ["coche", "coches", "auto", "vehiculo", "moto"],
    words: ["coche", "taller", "itv", "gasolina", "gasolinera", "rueda", "ruedas", "neumaticos", "aparcamiento"],
  },
  {
    names: ["casa", "hogar", "limpieza"],
    words: ["limpiar", "barrer", "fregar", "basura", "reciclaje", "lavadora", "lavavajillas", "plancha", "planchar", "persiana", "fontanero", "nevera", "bano", "ventanas", "aspirar", "sabanas", "tender", "ropa", "bombilla", "electricista"],
  },
  {
    names: ["papeleo", "papeles", "tramites", "facturas", "banco", "gestiones"],
    words: ["pagar", "factura", "recibo", "ibi", "banco", "hacienda", "renta", "dni", "pasaporte", "seguro", "impuesto", "gestoria", "contrato", "firmar", "multa", "luz", "gas"],
  },
  {
    names: ["planes", "ocio", "viaje", "viajes", "fiestas"],
    words: ["restaurante", "reservar", "reserva", "cumple", "cumpleanos", "regalo", "cine", "quedar", "fiesta", "entradas", "vacaciones", "hotel", "vuelo"],
  },
  {
    names: ["salud", "medicos", "medico"],
    words: ["medico", "farmacia", "dentista", "pediatra", "analisis", "vacuna", "receta", "pastillas"],
  },
  {
    names: ["mascotas", "perro", "gato", "animales"],
    words: ["perro", "gato", "veterinario", "pienso", "arena"],
  },
  {
    names: ["colegio", "cole", "ninos", "escuela"],
    words: ["cole", "colegio", "deberes", "tutoria", "excursion", "mochila", "uniforme", "guarderia"],
  },
];

export type CategoryRef = { id: string; name: string };
export type HistoryItem = { title: string; categoryId: string | null };

const tokens = (text: string) => fold(text).match(/[a-z0-9]+/g) ?? [];

/** Words that say something about the topic: not short, and not infinitives (generic verbs like «llamar»). */
const meaningful = (text: string) => tokens(text).filter((t) => t.length >= 4 && !/(ar|er|ir)$/.test(t));

/**
 * Category for a title, in order of priority:
 * 1. the category's name appears in the text;
 * 2. the latest task of the group sharing a meaningful word (last use);
 * 3. topic keywords, for the category whose name matches the topic.
 */
export function guessCategory(text: string, categories: CategoryRef[], history: HistoryItem[]): string | null {
  const textTokens = tokens(text);
  const folded = ` ${textTokens.join(" ")} `;

  for (const c of categories) {
    const name = fold(c.name).trim();
    if (name && (folded.includes(` ${name} `) || folded.includes(` ${name}s `))) return c.id;
  }

  const known = new Set(categories.map((c) => c.id));
  const mine = new Set(meaningful(text));
  for (const h of history) {
    if (h.categoryId && known.has(h.categoryId) && meaningful(h.title).some((t) => mine.has(t))) return h.categoryId;
  }

  for (const concept of CONCEPTS) {
    if (!concept.words.some((w) => folded.includes(` ${w} `))) continue;
    const match = categories.find((c) => concept.names.includes(fold(c.name).trim()));
    if (match) return match.id;
  }
  return null;
}
