/** Records as PocketBase returns them (see pb/pb_migrations). Dates are PocketBase strings ("" = none). */
type Base = { id: string };

/** `avatar`: the profile photo's file name ("" = none: their initial). */
export type UserRecord = Base & { email: string; avatar?: string };

export type GroupRecord = Base & {
  name: string;
  icon: string;
  invite_code: string;
  created_by: string;
  /** Points only after someone else confirms the task (docs/premios.md). */
  confirm_points: boolean;
  created: string;
};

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
  /** "" = unassigned («Sin asignar»). */
  assignee: string;
  category: string;
  due_at: string;
  all_day: boolean;
  repeat_rule: "" | "daily" | "weekly" | "monthly";
  remind_minutes: number;
  /** 1, 3 or 5 (normal, big, very big). */
  points: number;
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
  type: "assigned" | "reminder" | "done" | "comment" | "daily_digest" | "reward_redeemed" | "reward_delivered" | "reward_price_changed" | "points_to_confirm";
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
  on_rewards: boolean;
  default_remind_minutes: number;
  quiet_from: string;
  quiet_to: string;
};

export type RewardRecord = Base & {
  group: string;
  title: string;
  /** 5–100, in steps of 5. */
  cost: number;
  /** "" = for everyone. */
  only_for: string;
  repeatable: boolean;
  color: string;
  created_by: string;
  archived: boolean;
  created: string;
};

/** The points ledger: a balance is the sum of a person's deltas in a group. Only hooks and routes write it. */
export type PointEventRecord = Base & {
  group: string;
  user: string;
  delta: number;
  reason: "task_done" | "task_undone" | "redeem" | "redeem_cancel" | "adjust";
  task: string;
  redemption: string;
  created: string;
};

export type RedemptionRecord = Base & {
  group: string;
  reward: string;
  user: string;
  title: string;
  cost: number;
  status: "pending" | "delivered" | "cancelled";
  delivered_by: string;
  delivered_at: string;
  created: string;
};
