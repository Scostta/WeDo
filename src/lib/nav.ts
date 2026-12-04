export type Tab = { href: string; label: string };

/** The 4 tabs of the bottom bar. The "+" sits in the middle slot, between Timeline and Resumen. */
export const TABS = [
  { href: "/tareas", label: "Tareas" },
  { href: "/timeline", label: "Timeline" },
  { href: "/resumen", label: "Resumen" },
  { href: "/grupo", label: "Grupo" },
] as const satisfies readonly Tab[];

export function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
