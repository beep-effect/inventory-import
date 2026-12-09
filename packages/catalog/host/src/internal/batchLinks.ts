/**
 * The keys a catalog table holds to the confirm that wrote its rows.
 *
 * @packageDocumentation
 */

import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"
import { foreignKey } from "drizzle-orm/sqlite-core"

import { importBatch } from "../ImportBatch.table.ts"
import { draftLinks } from "./draftLinks.ts"

/**
 * The foreign keys that tie a row to its confirm, to the confirm's import draft and to the organization.
 *
 * @category constructors
 */
export const batchLinks = (t: {
  readonly organizationId: AnySQLiteColumn
  readonly importId: AnySQLiteColumn
  readonly batchId: AnySQLiteColumn
}) => [
  foreignKey({
    columns: [t.organizationId, t.batchId],
    foreignColumns: [importBatch.organizationId, importBatch.id]
  }),
  ...draftLinks(t)
]
