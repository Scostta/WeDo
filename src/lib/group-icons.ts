/**
 * Icons a group can have (stored by key in `groups.icon`; empty = its
 * initial). Keep in sync with the migration 1796800000_group_icons.js.
 */
export const GROUP_ICONS = [
  "house",
  "users",
  "heart",
  "baby",
  "dog",
  "cat",
  "plane",
  "luggage",
  "tent",
  "mountain",
  "palm",
  "car",
  "ship",
  "bike",
  "briefcase",
  "school",
  "food",
  "cart",
  "sport",
  "music",
  "games",
  "book",
  "plants",
  "party",
] as const;

export type GroupIcon = (typeof GROUP_ICONS)[number];

/** Spoken names for the picker («Icono: casa»). */
export const GROUP_ICON_LABELS: Record<GroupIcon, string> = {
  house: "Casa",
  users: "Personas",
  heart: "Corazón",
  baby: "Bebé",
  dog: "Perro",
  cat: "Gato",
  plane: "Avión",
  luggage: "Maleta",
  tent: "Tienda de campaña",
  mountain: "Montaña",
  palm: "Playa",
  car: "Coche",
  ship: "Barco",
  bike: "Bici",
  briefcase: "Trabajo",
  school: "Estudios",
  food: "Comida",
  cart: "Compra",
  sport: "Deporte",
  music: "Música",
  games: "Juegos",
  book: "Libros",
  plants: "Plantas",
  party: "Fiesta",
};

export function isGroupIcon(value: unknown): value is GroupIcon {
  return typeof value === "string" && (GROUP_ICONS as readonly string[]).includes(value);
}
