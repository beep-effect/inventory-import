/**
 * An organization's subscription, as the migrations store it: the row Stripe's webhook updates. The organization is
 * the customer. The plan name is whatever a later decision records; this table holds the state the webhook sends.
 *
 * @packageDocumentation
 */

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { subscriptionFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * `subscription`: one organization's plan state. {@link subscriptionFields} builds its columns using the D1
 * mappings in {@link d1ColumnKinds}.
 *
 * @category models
 */
export const subscription = sqliteTable(
  "subscription",
  subscriptionFields({
    kinds: d1ColumnKinds,
    status: text("status").notNull().default("incomplete"),
    cancelAtPeriodEnd: integer("cancelAtPeriodEnd").notNull().default(0)
  }),
  (table) => oauthChecks({ table: "subscription", columns: table })
)
