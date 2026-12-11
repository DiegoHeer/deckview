import {
  type AnySQLiteColumn,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  unique,
} from "drizzle-orm/sqlite-core";
import { DECK_KINDS } from "../lib/formats/registry";

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const timestamp = () => integer({ mode: "timestamp_ms" });
const createdAt = () =>
  timestamp()
    .notNull()
    .$defaultFn(() => new Date());
const updatedAt = () =>
  timestamp()
    .notNull()
    .$defaultFn(() => new Date())
    .$onUpdateFn(() => new Date());
const flag = () => integer({ mode: "boolean" }).notNull().default(false);

// Better Auth core tables (fields as in better-auth 1.7 getAuthTables),
// plus DeckView's role, status and invitedBy on user.
export const user = sqliteTable("user", {
  id: id(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: flag(),
  image: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  role: text({ enum: ["admin", "member"] })
    .notNull()
    .default("member"),
  status: text({ enum: ["invited", "active"] })
    .notNull()
    .default("invited"),
  invitedBy: text().references((): AnySQLiteColumn => user.id, {
    onDelete: "set null",
  }),
});

export const session = sqliteTable("session", {
  id: id(),
  expiresAt: timestamp().notNull(),
  token: text().notNull().unique(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  ipAddress: text(),
  userAgent: text(),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const account = sqliteTable("account", {
  id: id(),
  accountId: text().notNull(),
  providerId: text().notNull(),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: timestamp(),
  refreshTokenExpiresAt: timestamp(),
  scope: text(),
  password: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const verification = sqliteTable("verification", {
  id: id(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const deck = sqliteTable(
  "deck",
  {
    id: id(),
    // Null when the owner was removed: the admin reassigns or deletes it.
    ownerId: text().references(() => user.id, { onDelete: "set null" }),
    title: text().notNull(),
    kind: text({ enum: DECK_KINDS }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("deck_owner_idx").on(t.ownerId)],
);

export const deckVersion = sqliteTable(
  "deck_version",
  {
    id: id(),
    deckId: text()
      .notNull()
      .references(() => deck.id, { onDelete: "cascade" }),
    number: integer().notNull(),
    // The default only fills old rows when the column is added; the app
    // always sets the kind.
    kind: text({ enum: DECK_KINDS }).notNull().default("html"),
    filePath: text().notNull(),
    originalName: text().notNull(),
    sizeBytes: integer().notNull(),
    sha256: text().notNull(),
    note: text(),
    uploadedBy: text().references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    restoredFrom: text().references((): AnySQLiteColumn => deckVersion.id, {
      onDelete: "set null",
    }),
    // Mirrors the thumbnail file's mtime, so the deck list needs no disk reads.
    thumbStamp: integer(),
    // Largest slide count a public viewer reported; null until the first visit.
    slideCount: integer(),
  },
  (t) => [unique("deck_version_number_uq").on(t.deckId, t.number)],
);

export const deckShare = sqliteTable(
  "deck_share",
  {
    deckId: text()
      .notNull()
      .references(() => deck.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    access: text({ enum: ["view", "upload"] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.deckId, t.userId] }),
    index("deck_share_user_idx").on(t.userId),
  ],
);

export const publicLink = sqliteTable("public_link", {
  id: id(),
  // Null once the deck is deleted: the row stays so its name is never reused.
  deckId: text().references(() => deck.id, { onDelete: "set null" }),
  name: text().notNull().unique(),
  requireEmail: flag(),
  verifyEmail: flag(),
  allowDownload: flag(),
  allowOldVersions: flag(),
  allowComments: flag(),
  expiresAt: timestamp(),
  revokedAt: timestamp(),
  createdAt: createdAt(),
  label: text(),
  // scrypt hash; null = no password asked.
  passwordHash: text(),
  passwordSetAt: timestamp(),
});

export const linkVisit = sqliteTable(
  "link_visit",
  {
    id: id(),
    linkId: text()
      .notNull()
      .references(() => publicLink.id, { onDelete: "cascade" }),
    email: text(),
    userAgent: text(),
    createdAt: createdAt(),
    deckId: text().references(() => deck.id, { onDelete: "cascade" }),
    // The dv_vid browser cookie: tells unknown visitors apart.
    visitorId: text(),
    // Fixed at creation, so removing a user later does not rewrite history.
    team: flag(),
    emailVerified: flag(),
  },
  (t) => [index("link_visit_deck_idx").on(t.deckId, t.createdAt)],
);

// Total time per slide, per visit and version.
export const slideTime = sqliteTable(
  "slide_time",
  {
    visitId: text()
      .notNull()
      .references(() => linkVisit.id, { onDelete: "cascade" }),
    versionId: text()
      .notNull()
      .references(() => deckVersion.id, { onDelete: "cascade" }),
    slideKey: text().notNull(),
    slideIndex: integer(),
    ms: integer().notNull().default(0),
    updatedAt: updatedAt(),
  },
  (t) => [unique("slide_time_uq").on(t.visitId, t.versionId, t.slideKey)],
);

export const downloadEvent = sqliteTable(
  "download_event",
  {
    id: id(),
    visitId: text().references(() => linkVisit.id, { onDelete: "set null" }),
    deckId: text()
      .notNull()
      .references(() => deck.id, { onDelete: "cascade" }),
    versionId: text()
      .notNull()
      .references(() => deckVersion.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [index("download_event_deck_idx").on(t.deckId)],
);

// A comment pinned to a slide (x, y in 0-1) or a reply (parentId set).
export const comment = sqliteTable(
  "comment",
  {
    id: id(),
    deckId: text()
      .notNull()
      .references(() => deck.id, { onDelete: "cascade" }),
    versionId: text()
      .notNull()
      .references(() => deckVersion.id, { onDelete: "cascade" }),
    slideKey: text().notNull(),
    slideIndex: integer(),
    x: real(),
    y: real(),
    w: real(),
    h: real(),
    parentId: text().references((): AnySQLiteColumn => comment.id, {
      onDelete: "cascade",
    }),
    authorUserId: text().references(() => user.id, { onDelete: "set null" }),
    authorEmail: text(),
    authorVisitorId: text(),
    authorVerified: flag(),
    linkId: text().references(() => publicLink.id, { onDelete: "set null" }),
    visitId: text().references(() => linkVisit.id, { onDelete: "set null" }),
    body: text().notNull(),
    createdAt: createdAt(),
    editedAt: timestamp(),
    resolvedAt: timestamp(),
    resolvedBy: text(),
    deletedAt: timestamp(),
  },
  (t) => [
    index("comment_deck_version_idx").on(t.deckId, t.versionId),
    index("comment_parent_idx").on(t.parentId),
    index("comment_visit_idx").on(t.visitId),
  ],
);

export type Comment = typeof comment.$inferSelect;

// When a user last opened a deck's analytics page: drives the "new views" chip.
export const analyticsSeen = sqliteTable(
  "analytics_seen",
  {
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    deckId: text()
      .notNull()
      .references(() => deck.id, { onDelete: "cascade" }),
    seenAt: timestamp().notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.deckId] })],
);

// One emailed code per row. codeHash: HMAC of the code; the code itself is never stored here.
export const linkCode = sqliteTable(
  "link_code",
  {
    id: id(),
    linkId: text()
      .notNull()
      .references(() => publicLink.id, { onDelete: "cascade" }),
    email: text().notNull(),
    codeHash: text().notNull(),
    attempts: integer().notNull().default(0),
    expiresAt: timestamp().notNull(),
    usedAt: timestamp(),
    createdAt: createdAt(),
  },
  (t) => [index("link_code_lookup_idx").on(t.linkId, t.email, t.createdAt)],
);

export const MAIL_KINDS = [
  "invite",
  "share",
  "link_opened",
  "link_code",
  "comment",
] as const;

// Written by the app, sent by the mail worker (src/mailer/).
export const emailOutbox = sqliteTable(
  "email_outbox",
  {
    id: id(),
    kind: text({ enum: MAIL_KINDS }).notNull(),
    to: text().notNull(),
    subject: text().notNull(),
    text: text().notNull(),
    html: text().notNull(),
    refKey: text(),
    status: text({ enum: ["pending", "sent", "failed"] })
      .notNull()
      .default("pending"),
    attempts: integer().notNull().default(0),
    nextAttemptAt: timestamp().notNull(),
    lastError: text(),
    sentAt: timestamp(),
    createdAt: createdAt(),
  },
  (t) => [
    index("email_outbox_due_idx").on(t.status, t.nextAttemptAt),
    index("email_outbox_ref_idx").on(t.kind, t.refKey, t.createdAt),
  ],
);

// App-wide settings an admin changes in the app. A missing row means the default.
export const appSetting = sqliteTable("app_setting", {
  key: text().primaryKey(),
  value: text().notNull(),
  updatedAt: updatedAt(),
});

export type User = typeof user.$inferSelect;
export type Deck = typeof deck.$inferSelect;
export type DeckVersion = typeof deckVersion.$inferSelect;
export type PublicLink = typeof publicLink.$inferSelect;
export type LinkVisit = typeof linkVisit.$inferSelect;
export type LinkCode = typeof linkCode.$inferSelect;
