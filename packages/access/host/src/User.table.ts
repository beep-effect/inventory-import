/**
 * Better Auth's `user` table, as the migrations store it: a sign-in account. Its moments are {@link date}
 * columns holding ISO text. The index on `lower(email)` is the app's own, for finding a person by email whatever
 * its case.
 *
 * @packageDocumentation
 */

import { sql } from "drizzle-orm"
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { authChecks } from "./internal/authChecks.ts"

/**
 * `user`: one sign-in account.
 *
 * @category models
 */
export const user = sqliteTable(
  "user",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: integer("emailVerified").notNull(),
    image: text("image"),
    createdAt: date("createdAt").notNull(),
    updatedAt: date("updatedAt").notNull(),
    language: text("language"),
    timeZone: text("timeZone"),
    username: text("username"),
    role: text("role"),
    banned: integer("banned").default(0),
    banReason: text("banReason"),
    banExpires: date("banExpires"),
    stripeCustomerId: text("stripeCustomerId")
  },
  (t) => [
    ...authChecks({ table: "user", columns: t }),
    index("user_email_lower_idx").on(sql`lower(${t.email})`),
    uniqueIndex("user_username_unique").on(t.username)
  ]
)
