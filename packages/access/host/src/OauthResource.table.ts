/**
 * Better Auth's `oauthResource` table for MCP.
 *
 * @packageDocumentation
 */

import { sqliteTable } from "drizzle-orm/sqlite-core"

import { oauthResourceFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * Better Auth model `oauthResource`. {@link oauthResourceFields} builds the columns with {@link d1ColumnKinds} and
 * {@link oauthChecks} supplies the table constraints.
 *
 * @category models
 */
export const oauthResource = sqliteTable("oauthResource", oauthResourceFields({ kinds: d1ColumnKinds }), (table) =>
  oauthChecks({ table: "oauthResource", columns: table })
)
