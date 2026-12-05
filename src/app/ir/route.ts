import { NextResponse, type NextRequest } from "next/server";
import { activeGroupCookie, getMyGroups } from "@/lib/groups";
import { pbId } from "@/lib/pb/ids";

/**
 * `/ir?grupo=<id>&tarea=<id>`: where notifications (popover and push) point.
 * Switches to the task's group first, so a «Viaje» notice opens while «Casa»
 * is the active group. Only to groups I belong to.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const group = pbId.safeParse(params.get("grupo"));
  const task = pbId.safeParse(params.get("tarea"));

  const target = new URL("/tareas", request.url);
  if (task.success) target.searchParams.set("tarea", task.data);
  const response = NextResponse.redirect(target);

  if (group.success) {
    const mine = await getMyGroups();
    if (mine.some((g) => g.id === group.data)) response.cookies.set(activeGroupCookie(group.data));
  }
  return response;
}
