/**
 * The keys a catalog table holds to the import draft its rows belong to.
 *
 * @packageDocumentation
 */

import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"
import { foreignKey } from "drizzle-orm/sqlite-core"

import { importDraft } from "../ImportDraft.table.ts"
import { organizationLink } from "./organizationLinks.ts"

/**
 * The foreign keys that tie a row to its import draft and to the organization.
 *
 * @category constructors
 */
export const draftLinks = (t: { readonly organizationId: AnySQLiteColumn; readonly importId: AnySQLiteColumn }) => [
  foreignKey({
    columns: [t.organizationId, t.importId],
    foreignColumns: [importDraft.organizationId, importDraft.id]
  }),
  organizationLink(t)
]
