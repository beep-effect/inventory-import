/**
 * The keys a catalog table holds to its organization and to the member who made its row.
 *
 * @packageDocumentation
 */

import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core"
import { foreignKey, primaryKey } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"
import { organization } from "@inventory/access-host/Organization.table"

/**
 * The foreign key that ties a row to the organization it belongs to.
 *
 * @category constructors
 */
export const organizationLink = (t: { readonly organizationId: AnySQLiteColumn }) =>
  foreignKey({ columns: [t.organizationId], foreignColumns: [organization.id] })

/**
 * The keys of a table whose row is one member's: its id within the organization, the member who made it, and the
 * organization.
 *
 * @category constructors
 */
export const actorKeys = (t: {
  readonly organizationId: AnySQLiteColumn
  readonly id: AnySQLiteColumn
  readonly actorId: AnySQLiteColumn
}) => [
  primaryKey({ columns: [t.organizationId, t.id] }),
  foreignKey({ columns: [t.organizationId, t.actorId], foreignColumns: [member.organizationId, member.id] }),
  organizationLink(t)
]
