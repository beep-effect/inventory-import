/**
 * Better Auth's `rateLimit` table, as the migrations store it: the requests counted for one key in the current window.
 * Workers keep no memory between isolates, so the counts live here. `lastRequest` is a {@link bigint} column holding
 * milliseconds since 1970.
 *
 * @packageDocumentation
 */

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { bigint } from "@beep/d1/DrizzleColumn"

import { authChecks } from "./internal/authChecks.ts"

/**
 * `rateLimit`: the count of one key's requests.
 *
 * @category models
 */
export const rateLimit = sqliteTable(
  "rateLimit",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull().unique(),
    count: integer("count").notNull(),
    lastRequest: bigint("lastRequest").notNull()
  },
  (t) => authChecks({ table: "rateLimit", columns: t })
)
