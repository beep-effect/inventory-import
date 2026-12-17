/**
 * The tenant, {@link organization}, as the migrations store it: shared with Better Auth's organization plugin, which reads
 * and writes its columns. Every table of customer data points at it.
 *
 * @packageDocumentation
 */

import { sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { authChecks } from "./internal/authChecks.ts"

/**
 * `organization`: one tenant.
 *
 * @category models
 */
export const organization = sqliteTable(
  "organization",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    logo: text("logo"),
    createdAt: date("createdAt").notNull(),
    metadata: text("metadata"),
    defaultLanguage: text("defaultLanguage"),
    stripeCustomerId: text("stripeCustomerId")
  },
  (t) => [...authChecks({ table: "organization", columns: t }), uniqueIndex("organization_slug_uidx").on(t.slug)]
)
