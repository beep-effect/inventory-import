/**
 * Better Auth's `apikey` table: one organization or personal key, stored hashed. The plaintext is returned only when the key
 * is created.
 *
 * @packageDocumentation
 */

import { index, sqliteTable } from "drizzle-orm/sqlite-core"

import { apikeyFields } from "./internal/authColumns.ts"
import { d1ColumnKinds } from "./internal/d1ColumnKinds.ts"
import { oauthChecks } from "./internal/oauthChecks.ts"

/**
 * `apikey`: one organization or personal key, stored hashed with columns from {@link apikeyFields} using
 * {@link d1ColumnKinds} and constraints from {@link oauthChecks}.
 *
 * @category models
 */
export const apikey = sqliteTable("apikey", apikeyFields({ kinds: d1ColumnKinds }), (table) => [
  ...oauthChecks({ table: "apikey", columns: table }),
  index("apikey_configId_idx").on(table.configId),
  index("apikey_referenceId_idx").on(table.referenceId),
  index("apikey_key_idx").on(table.key)
])
