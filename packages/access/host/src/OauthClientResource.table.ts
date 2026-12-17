/**
 * Better Auth's `oauthClientResource` table for MCP.
 *
 * @packageDocumentation
 */

import { index, sqliteTable, uniqueIndex } from "drizzle-orm/sqlite-core"

import { oauthClient } from "./OauthClient.table.ts"
import { oauthResource } from "./OauthResource.table.ts"
import { oauthClientResourceFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth model `oauthClientResource` linking an {@link oauthClient} to an {@link oauthResource}.
 *
 * @category models
 */
export const oauthClientResource = sqliteTable(
  "oauthClientResource",
  oauthClientResourceFields({ kinds: d1ColumnKinds, oauthClient, oauthResource }),
  (t) => [
    ...oauthChecks({ table: "oauthClientResource", columns: t }),
    index("oauthClientResource_clientId_idx").on(t.clientId),
    index("oauthClientResource_resourceId_idx").on(t.resourceId),
    uniqueIndex("oauthClientResource_clientId_resourceId_uidx").on(t.clientId, t.resourceId)
  ]
)
