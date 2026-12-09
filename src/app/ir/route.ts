import { NextResponse, type NextRequest } from "next/server";
import { pbId } from "@/lib/pb/ids";

/**
 * `/ir?grupo=<id>&tarea=<id>`: where notifications pointed before groups had
 * their own URLs (pushes already sent still use it). Now: /<group>/tareas.
 * The group page checks I belong to it.
 */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const group = pbId.safeParse(params.get("grupo"));
  const task = pbId.safeParse(params.get("tarea"));
  if (!group.success) return NextResponse.redirect(new URL("/", request.url));
  const target = new URL(`/${group.data}/tareas`, request.url);
  if (task.success) target.searchParams.set("tarea", task.data);
  return NextResponse.redirect(target);
}
