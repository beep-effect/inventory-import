/**
 * The stored columns and constraints of `uploadAttempt`.
 *
 * @packageDocumentation
 */

import { foreignKey, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { member } from "@inventory/access-host/Member.table"

import { catalogChecks } from "./internal/catalogChecks.ts"
import { organizationLink } from "./internal/organizationLinks.ts"

/**
 * The upload each member's key is bound to. It holds no key to `importUpload`: a binding outlives the pending upload
 * and the import it became.
 *
 * @category models
 */
export const uploadAttempt = sqliteTable(
  "uploadAttempt",
  {
    organizationId: text("organizationId").notNull(),
    memberId: text("memberId").notNull(),
    key: text("key").notNull(),
    uploadId: text("uploadId").notNull(),
    digest: text("digest").notNull()
  },
  (t) => [
    ...catalogChecks({ table: "uploadAttempt", columns: t }),
    primaryKey({ columns: [t.organizationId, t.memberId, t.key] }),
    foreignKey({ columns: [t.organizationId, t.memberId], foreignColumns: [member.organizationId, member.id] }),
    organizationLink(t)
  ]
)
