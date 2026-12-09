/** Records as PocketBase returns them (see pb/pb_migrations). Dates are PocketBase strings ("" = none). */
type Base = { id: string };

export type UserRecord = Base & { email: string };

export type GroupRecord = Base & { name: string; icon: string; invite_code: string; created_by: string; created: string };

export type MemberRecord = Base & {
  group: string;
  user: string;
  role: "admin" | "member";
  display_name: string;
  /** "" = a participant nobody has taken yet from a device. */
  joined_at: string;
  created: string;
};

export type DeviceLinkRecord = Base & { user: string; code_hash: string; used_at: string; created: string };

export type CategoryRecord = Base & { group: string; name: string; color: string; position: number; created: string };

export type TaskRecord = Base & {
  group: string;
  title: string;
  assignee: string;
  category: string;
  due_at: string;
  all_day: boolean;
  repeat_rule: "" | "daily" | "weekly" | "monthly";
  remind_minutes: number;
  done_at: string;
  position: number;
  created_by: string;
  repeat_of: string;
  created: string;
};

export type StepRecord = Base & { task: string; text: string; done: boolean; position: number };

export type CommentRecord = Base & { task: string; user: string; body: string; created: string };

export type NotificationRecord = Base & {
  user: string;
  group: string;
  type: "assigned" | "reminder" | "done" | "comment" | "daily_digest";
  task: string;
  payload: Record<string, unknown> | null;
  read_at: string;
  responded_at: string;
  pushed_at: string;
  dedupe_key: string;
  created: string;
};

export type PushSubscriptionRecord = Base & { user: string; endpoint: string; p256dh: string; auth: string };

export type PrefsRecord = Base & {
  user: string;
  on_assign: boolean;
  on_remind: boolean;
  on_done: boolean;
  on_comment: boolean;
  daily_digest: boolean;
  default_remind_minutes: number;
  quiet_from: string;
  quiet_to: string;
};
