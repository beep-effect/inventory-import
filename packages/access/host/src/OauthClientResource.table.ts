/**
 * Better Auth's `oauthClientResource` table for MCP.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"

import { date } from "@beep/d1/DrizzleColumn"

import { oauthClient } from "./OauthClient.table.ts"
import { oauthResource } from "./OauthResource.table.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth model `oauthClientResource`.
 *
 * @category models
 */
export const oauthClientResource = sqliteTable(
  "oauthClientResource",
  {
    id: text("id").primaryKey(),
    clientId: text("clientId")
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: "cascade" }),
    resourceId: text("resourceId")
      .notNull()
      .references(() => oauthResource.identifier, { onDelete: "cascade" }),
    metadata: text("metadata"),
    createdAt: date("createdAt")
  },
  (t) => [
    ...oauthChecks({ table: "oauthClientResource", columns: t }),
    index("oauthClientResource_clientId_idx").on(t.clientId),
    index("oauthClientResource_resourceId_idx").on(t.resourceId),
    uniqueIndex("oauthClientResource_clientId_resourceId_uidx").on(t.clientId, t.resourceId)
  ]
)
