import { taskAttachmentMimeTypes } from "../../lib/task-attachment-types";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").primaryKey(),
    email: text("email").notNull().unique(),
    handle: text("handle").notNull().unique(),
    displayName: text("display_name").notNull(),
    avatarPath: text("avatar_path"),
    bannerPath: text("banner_path"),
    bannerPresetKey: text("banner_preset_key"),
    themePreference: text("theme_preference").notNull().default("dark"),
    timeZone: text("time_zone").notNull(),
    notificationsEnabled: boolean("notifications_enabled").notNull().default(true),
    dailyReminderEnabled: boolean("daily_reminder_enabled").notNull().default(true),
    dailyReminderTime: time("daily_reminder_time"),
    quietHoursStart: time("quiet_hours_start").notNull().default("22:00:00"),
    quietHoursEnd: time("quiet_hours_end").notNull().default("07:00:00"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("profiles_handle_idx").on(table.handle),
    index("profiles_lower_email_idx").on(sql`lower(${table.email})`),
    check(
      "profiles_handle_format",
      sql`${table.handle} = lower(${table.handle}) and length(${table.handle}) between 3 and 30 and ${table.handle} ~ '^[a-z0-9_-]+$'`,
    ),
    check(
      "profiles_display_name_length",
      sql`length(${table.displayName}) between 2 and 60`,
    ),
    check(
      "profiles_theme_preference",
      sql`${table.themePreference} in ('system', 'light', 'dark')`,
    ),
    check(
      "profiles_banner_preset_key",
      sql`${table.bannerPresetKey} is null or ${table.bannerPresetKey} in ('sunrise', 'trail', 'night')`,
    ),
  ],
);

export const profileAssetUploads = pgTable(
  "profile_asset_uploads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    path: text("path").notNull().unique(),
    kind: text("kind").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    committedAt: timestamp("committed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("profile_asset_uploads_user_idx").on(table.userId),
    index("profile_asset_uploads_pending_expiry_idx")
      .on(table.expiresAt)
      .where(sql`${table.committedAt} is null`),
    check("profile_asset_uploads_kind", sql`${table.kind} in ('avatar', 'banner')`),
  ],
);

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    budgetToman: bigint("budget_toman", { mode: "number" }),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => profiles.id),
    title: text("title").notNull(),
    description: text("description"),
    iconKey: text("icon_key").notNull(),
    colorKey: text("color_key").notNull(),
    timeZone: text("time_zone").notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "projects_budget_toman_check",
      sql`${table.budgetToman} between 0 and 9007199254740991`,
    ),
    index("projects_owner_idx").on(table.ownerId),
    check("projects_title_length", sql`length(${table.title}) between 2 and 60`),
    check(
      "projects_description_length",
      sql`${table.description} is null or length(${table.description}) <= 500`,
    ),
    check(
      "projects_color_key",
      sql`${table.colorKey} in ('orange','coral','red','ruby','rose','pink','magenta','plum','violet','indigo','blue','sky','cyan','teal','emerald','green','lime','yellow','amber','terracotta','brown','sand','slate','gray')`,
    ),
  ],
);

export const applicationAdmins = pgTable("application_admins", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
});

export const projectMemberships = pgTable(
  "project_memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("project_memberships_project_user_uidx").on(
      table.projectId,
      table.userId,
    ),
    index("project_memberships_project_user_idx").on(table.projectId, table.userId),
    index("project_memberships_user_idx").on(table.userId),
    uniqueIndex("project_one_owner_uidx")
      .on(table.projectId)
      .where(sql`${table.role} = 'OWNER'`),
    check(
      "project_memberships_role",
      sql`${table.role} in ('OWNER','SENIOR_MANAGER','ADMIN','TECH_LEAD','MEMBER','VIEWER')`,
    ),
  ],
);

export const projectInvitations = pgTable(
  "project_invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    invitedUserId: uuid("invited_user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    status: text("status").notNull(),
    invitedBy: uuid("invited_by")
      .notNull()
      .references(() => profiles.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("project_invitations_invited_user_idx").on(table.invitedUserId),
    index("project_invitations_invited_by_idx").on(table.invitedBy),
    index("project_invitations_project_user_status_idx").on(
      table.projectId,
      table.invitedUserId,
      table.status,
    ),
    index("project_invitations_pending_expires_idx")
      .on(table.expiresAt)
      .where(sql`${table.status} = 'PENDING'`),
    uniqueIndex("project_invitations_one_pending_uidx")
      .on(table.projectId, table.invitedUserId)
      .where(sql`${table.status} = 'PENDING'`),
    check(
      "project_invitations_role",
      sql`${table.role} in ('SENIOR_MANAGER','ADMIN','TECH_LEAD','MEMBER','VIEWER')`,
    ),
    check(
      "project_invitations_status",
      sql`${table.status} in ('PENDING','ACCEPTED','DECLINED','REVOKED','EXPIRED')`,
    ),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.id),
    additionalAssigneeIds: uuid("additional_assignee_ids")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    assigneeId: uuid("assignee_id").references(() => profiles.id),
    title: text("title").notNull(),
    description: text("description"),
    iconKey: text("icon_key"),
    taskType: text("task_type").notNull().default("TASK"),
    priority: text("priority").notNull().default("NONE"),
    difficulty: integer("difficulty").notNull().default(1),
    rewardId: uuid("reward_id").references((): AnyPgColumn => taskRewards.id),
    parentTaskId: uuid("parent_task_id").references((): AnyPgColumn => tasks.id, {
      onDelete: "cascade",
    }),
    status: text("status").notNull(),
    previousStatus: text("previous_status"),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }),
    position: bigint("position", { mode: "number" }).notNull().default(0),
    scheduledDate: date("scheduled_date").notNull(),
    scheduledTime: time("scheduled_time"),
    scheduledTimeZone: text("scheduled_time_zone").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("tasks_project_position_idx").on(
      table.projectId,
      table.status,
      table.position,
      table.createdAt,
      table.id,
    ),
    index("tasks_additional_assignees_idx").using("gin", table.additionalAssigneeIds),
    check(
      "valid_additional_assignees",
      sql`cardinality(additional_assignee_ids)=0 or (project_id is not null and assignee_id is not null and not (assignee_id=any(additional_assignee_ids)))`,
    ),
    index("tasks_project_assignee_idx").on(table.projectId, table.assigneeId),
    index("tasks_assignee_date_status_idx").on(
      table.assigneeId,
      table.scheduledDate,
      table.status,
    ),
    index("tasks_project_date_status_idx").on(
      table.projectId,
      table.scheduledDate,
      table.status,
    ),
    index("tasks_created_by_date_idx").on(table.createdBy, table.scheduledDate),
    index("tasks_archived_at_idx").on(table.archivedAt),
    index("tasks_parent_status_idx")
      .on(table.parentTaskId, table.archivedAt, table.status)
      .where(sql`${table.parentTaskId} is not null`),
    index("tasks_top_level_week_idx")
      .on(table.scheduledDate, table.projectId, table.status)
      .where(sql`${table.parentTaskId} is null and ${table.archivedAt} is null`),
    index("tasks_assignee_completed_at_idx")
      .on(table.assigneeId, table.completedAt)
      .where(sql`${table.status} = 'DONE' and ${table.archivedAt} is null`),
    check("tasks_title_length", sql`length(${table.title}) between 1 and 140`),
    check(
      "tasks_description_length",
      sql`${table.description} is null or length(${table.description}) <= 5000`,
    ),
    check(
      "tasks_status",
      sql`${table.status} in ('TODO','IN_PROGRESS','PENDING_REVIEW','DONE') or (${table.status} = 'COMPLETE' and ${table.projectId} is not null)`,
    ),
    check(
      "tasks_task_type",
      sql`${table.taskType} in ('TASK','STORY','FEATURE','BUG','TEST')`,
    ),
    check("tasks_difficulty", sql`${table.difficulty} between 1 and 5`),
    index("tasks_reward_idx").on(table.rewardId),
    check(
      "tasks_priority",
      sql`${table.priority} in ('NONE','LOW','MEDIUM','HIGH','URGENT')`,
    ),
    check(
      "tasks_parent_not_self",
      sql`${table.parentTaskId} is null or ${table.parentTaskId} <> ${table.id}`,
    ),
    check(
      "tasks_nested_story_forbidden",
      sql`${table.parentTaskId} is null or ${table.taskType} <> 'STORY'`,
    ),
    check(
      "tasks_previous_status",
      sql`${table.previousStatus} is null or ${table.previousStatus} in ('TODO','IN_PROGRESS','PENDING_REVIEW','COMPLETE')`,
    ),
    check(
      "tasks_personal_assignee_strict",
      sql`${table.projectId} is not null or (${table.assigneeId} is not null and ${table.assigneeId} = ${table.createdBy})`,
    ),
    check("tasks_version_positive", sql`${table.version} > 0`),
    check(
      "tasks_status_completion_consistency",
      sql`(${table.status} = 'DONE' and ${table.completedAt} is not null) or (${table.status} <> 'DONE' and ${table.completedAt} is null)`,
    ),
    foreignKey({
      columns: [table.projectId, table.assigneeId],
      foreignColumns: [projectMemberships.projectId, projectMemberships.userId],
      name: "tasks_assignee_membership_fk",
    }),
  ],
);

export const taskAttachments = pgTable(
  "task_attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.id),
    kind: text("kind").notNull(),
    label: text("label").notNull(),
    url: text("url"),
    storagePath: text("storage_path"),
    fileName: text("file_name"),
    mimeType: text("mime_type"),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("task_attachments_task_created_idx").on(
      table.taskId,
      table.createdAt,
      table.id,
    ),
    uniqueIndex("task_attachments_storage_path_uidx")
      .on(table.storagePath)
      .where(sql`${table.storagePath} is not null`),
    check("task_attachments_kind", sql`${table.kind} in ('FILE','LINK')`),
    check("task_attachments_label_length", sql`length(${table.label}) between 1 and 140`),
    check(
      "task_attachments_url_length",
      sql`${table.url} is null or length(${table.url}) <= 2048`,
    ),
    check(
      "task_attachments_url_protocol",
      sql`${table.url} is null or ${table.url} ~* '^https?://'`,
    ),
    check(
      "task_attachments_file_name_length",
      sql`${table.fileName} is null or length(${table.fileName}) between 1 and 255`,
    ),
    check(
      "task_attachments_size",
      sql`${table.sizeBytes} is null or ${table.sizeBytes} between 1 and 10485760`,
    ),
    check(
      "task_attachments_payload",
      sql`(
        ${table.kind} = 'LINK'
        and ${table.url} is not null
        and ${table.storagePath} is null
        and ${table.fileName} is null
        and ${table.mimeType} is null
        and ${table.sizeBytes} is null
      ) or (
        ${table.kind} = 'FILE'
        and ${table.url} is null
        and ${table.storagePath} is not null
        and ${table.fileName} is not null
        and ${table.mimeType} is not null
        and ${table.sizeBytes} is not null
      )`,
    ),
  ],
);

export const taskAttachmentUploads = pgTable(
  "task_attachment_uploads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    storagePath: text("storage_path").notNull().unique(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    committedAt: timestamp("committed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("task_attachment_uploads_task_user_idx").on(table.taskId, table.userId),
    index("task_attachment_uploads_pending_expiry_idx")
      .on(table.expiresAt)
      .where(sql`${table.committedAt} is null`),
    check(
      "task_attachment_uploads_file_name_length",
      sql`length(${table.fileName}) between 1 and 255`,
    ),
    check(
      "task_attachment_uploads_mime",
      sql`${table.mimeType} in (${sql.join(
        taskAttachmentMimeTypes.map((t) => sql.raw(`'${t}'`)),
        sql`, `,
      )})`,
    ),
    check("task_attachment_uploads_size", sql`${table.sizeBytes} between 1 and 10485760`),
  ],
);

export const activityEvents = pgTable(
  "activity_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => profiles.id),
    projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "cascade" }),
    eventType: text("event_type").notNull(),
    metadata: jsonb("metadata").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("activity_events_actor_created_idx").on(table.actorId, table.createdAt),
    index("activity_events_project_created_idx").on(table.projectId, table.createdAt),
    index("activity_events_task_created_idx").on(table.taskId, table.createdAt),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    recipientId: uuid("recipient_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body"),
    href: text("href"),
    dedupeKey: text("dedupe_key"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("notifications_recipient_created_idx").on(
      table.recipientId,
      table.createdAt,
      table.id,
    ),
    index("notifications_recipient_read_created_idx").on(
      table.recipientId,
      table.readAt,
      table.createdAt,
    ),
    uniqueIndex("notifications_dedupe_key_uidx")
      .on(table.dedupeKey)
      .where(sql`${table.dedupeKey} is not null`),
  ],
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
  },
  (table) => [index("push_subscriptions_user_idx").on(table.userId)],
);

export const notificationDeliveries = pgTable(
  "notification_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => pushSubscriptions.id, { onDelete: "cascade" }),
    status: text("status").notNull(),
    attemptCount: integer("attempt_count").notNull().default(0),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    failedAt: timestamp("failed_at", { withTimezone: true }),
    failureReason: text("failure_reason"),
    nextRetryAt: timestamp("next_retry_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("notification_deliveries_notification_subscription_uidx").on(
      table.notificationId,
      table.subscriptionId,
    ),
    index("notification_deliveries_subscription_idx").on(table.subscriptionId),
    index("notification_deliveries_retry_idx")
      .on(table.nextRetryAt, table.createdAt)
      .where(sql`${table.status} in ('PENDING', 'RETRYING', 'FAILED')`),
    check(
      "notification_deliveries_status_check",
      sql`${table.status} in ('PENDING', 'SENT', 'FAILED', 'RETRYING')`,
    ),
    check("notification_deliveries_attempt_count_check", sql`${table.attemptCount} >= 0`),
  ],
);

export const githubInstallationStates = pgTable(
  "github_installation_states",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    nonce: text("nonce").notNull().unique(),
    encryptedUserToken: text("encrypted_user_token"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("github_installation_states_user_idx").on(table.userId)],
);

export const githubInstallations = pgTable(
  "github_installations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    githubInstallationId: bigint("github_installation_id", { mode: "number" })
      .notNull()
      .unique(),
    githubAccountLogin: text("github_account_login").notNull(),
    githubAccountType: text("github_account_type").notNull(),
    installedBy: uuid("installed_by")
      .notNull()
      .references(() => profiles.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("github_installations_installed_by_idx").on(table.installedBy)],
);

export const projectRepositories = pgTable(
  "project_repositories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    githubInstallationId: uuid("github_installation_id")
      .notNull()
      .references(() => githubInstallations.id),
    repositoryId: bigint("repository_id", { mode: "number" }).notNull(),
    repositoryFullName: text("repository_full_name").notNull(),
    repositoryUrl: text("repository_url").notNull(),
    defaultBranch: text("default_branch"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("project_repositories_project_uidx").on(table.projectId),
    uniqueIndex("project_repositories_installation_repo_uidx").on(
      table.githubInstallationId,
      table.repositoryId,
    ),
    uniqueIndex("project_repositories_repository_uidx").on(table.repositoryId),
  ],
);

export const taskRewards = pgTable(
  "task_rewards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.id),
    title: text("title").notNull(),
    allocations: jsonb("allocations").$type<Record<string, number>>(),
    perTask: boolean("per_task").notNull().default(false),
    amountToman: bigint("amount_toman", { mode: "number" }).notNull(),
    deadline: timestamp("deadline", { withTimezone: true }).notNull(),
    taskIds: uuid("task_ids").array().notNull(),
    status: text("status").notNull().default("ACTIVE"),
    version: integer("version").notNull().default(1),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    approvedBy: uuid("approved_by").references(() => profiles.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("task_rewards_project_idx").on(table.projectId, table.createdAt),
    check(
      "task_rewards_amount",
      sql`${table.amountToman} > 0 and ${table.amountToman} <= 1000000000000`,
    ),
    check(
      "task_rewards_status",
      sql`${table.status} in ('ACTIVE','APPROVED','CANCELLED')`,
    ),
    check("task_rewards_count", sql`cardinality(${table.taskIds}) between 1 and 100`),
  ],
);

export const taskRewardEntries = pgTable(
  "task_reward_entries",
  {
    taskId: uuid("task_id")
      .primaryKey()
      .references(() => tasks.id, { onDelete: "cascade" }),
    rewardId: uuid("reward_id")
      .notNull()
      .references(() => taskRewards.id),
    amountToman: bigint("amount_toman", { mode: "number" }).notNull(),
    beneficiaryId: uuid("beneficiary_id").references(() => profiles.id),
    approvedBy: uuid("approved_by")
      .notNull()
      .references(() => profiles.id),
    earnedAt: timestamp("earned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("task_reward_entries_reward_idx").on(table.rewardId),
    check("task_reward_entries_amount_toman_check", sql`${table.amountToman} > 0`),
  ],
).enableRLS();

export const taskRewardAdjustments = pgTable(
  "task_reward_adjustments",
  {
    id: uuid("id").primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => taskRewardEntries.taskId, { onDelete: "cascade" }),
    actorId: uuid("actor_id")
      .notNull()
      .references(() => profiles.id),
    deltaToman: bigint("delta_toman", { mode: "number" }).notNull(),
    reason: text("reason").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("task_reward_adjustments_task_idx").on(t.taskId),
    check("task_reward_adjustments_delta_toman_check", sql`${t.deltaToman}<>0`),
    check(
      "task_reward_adjustments_reason_check",
      sql`length(${t.reason}) between 1 and 500`,
    ),
  ],
).enableRLS();
