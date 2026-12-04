import type PocketBase from "pocketbase";

/** `group = "a" || group = "b"…`, with each value escaped by PocketBase's filter(). */
export function anyOf(pb: PocketBase, values: string[], field = "group"): string {
  return values.map((value) => pb.filter(`${field} = {:value}`, { value })).join(" || ");
}
