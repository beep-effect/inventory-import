/**
 * The name a member record holds, read inside the statement that writes it.
 *
 * @packageDocumentation
 */

import type { SQL } from "drizzle-orm"
import { and, eq, sql } from "drizzle-orm"

import type { DrizzleBuilders } from "@beep/d1/Drizzle"

import { member } from "@inventory/access-host/Member.table"

/**
 * The name the member record of `by` in `organizationId` holds now, as a subquery a write reads as it commits. `by` is
 * an id, or the SQL that reads one from the row being written.
 *
 * **Gotchas**
 *
 * A member removed from the organization keeps their record (`removedAt` marks it), so the name is still read. No
 * record at all reads as null.
 *
 * @category getters
 */
export const memberNameOf = ({
  db,
  organizationId,
  by
}: {
  readonly db: DrizzleBuilders
  readonly organizationId: string
  readonly by: string | SQL
}): SQL =>
  sql`(${db
    .select({ name: member.name })
    .from(member)
    .where(and(eq(member.organizationId, organizationId), eq(member.id, by)))})`
