import { getUser } from "@/lib/auth";
import { getInbox } from "@/lib/inbox";
import { NotificationsPopover } from "./NotificationsPopover";

/** The header bell, with my latest notifications (streams in: it reads the session). */
export async function NotificationsBell() {
  const [user, inbox] = await Promise.all([getUser(), getInbox()]);
  return <NotificationsPopover inbox={inbox} me={user.id} nowIso={new Date().toISOString()} />;
}
