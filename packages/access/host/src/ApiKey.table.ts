/**
 * Better Auth's `apikey` table: one organization key, stored hashed. The plaintext is returned only when the key
 * is created.
 *
 * @packageDocumentation
 */

import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * `apikey`: one organization key.
 *
 * @category models
 */
export const apikey = sqliteTable(
  "apikey",
  {
    id: text("id").primaryKey(),
    configId: text("configId").notNull(),
    name: text("name"),
    start: text("start"),
    referenceId: text("referenceId").notNull(),
    prefix: text("prefix"),
    key: text("key").notNull(),
    refillInterval: integer("refillInterval"),
    refillAmount: integer("refillAmount"),
    lastRefillAt: date("lastRefillAt"),
    enabled: integer("enabled"),
    rateLimitEnabled: integer("rateLimitEnabled"),
    rateLimitTimeWindow: integer("rateLimitTimeWindow"),
    rateLimitMax: integer("rateLimitMax"),
    requestCount: integer("requestCount"),
    remaining: integer("remaining"),
    lastRequest: date("lastRequest"),
    expiresAt: date("expiresAt"),
    createdAt: date("createdAt").notNull(),
    updatedAt: date("updatedAt").notNull(),
    permissions: text("permissions"),
    metadata: text("metadata")
  },
  (table) => [
    ...oauthChecks({ table: "apikey", columns: table }),
    index("apikey_configId_idx").on(table.configId),
    index("apikey_referenceId_idx").on(table.referenceId),
    index("apikey_key_idx").on(table.key)
  ]
)

/** The API key tables the Drizzle adapter addresses by model name. */
export const apiKeyTables = { apikey }
