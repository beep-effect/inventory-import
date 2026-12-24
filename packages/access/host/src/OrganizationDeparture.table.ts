/**
 * A departure stays closed through a retry, until the final cleanup transaction.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { checksForRow } from "@beep/d1/ViolationRules"

import { DepartureRequest } from "@inventory/kernel/OrganizationRecords"

import { organization } from "./Organization.table.ts"

const checks = checksForRow({
  table: "organizationDeparture",
  row: S.Struct({
    ...DepartureRequest.fields,
    holder: S.NullOr(S.NonEmptyString).pipe(S.annotateKey({ description: "Unique claim for this attempt" })),
    expiresAt: S.Natural.pipe(S.annotateKey({ description: "Claim deadline in D1 epoch seconds" })),
    unresolved: S.NullOr(S.Natural).pipe(S.annotateKey({ description: "Unknown owners at the completed fill" })),
    abandoned: S.Natural.pipe(S.annotateKey({ description: "Abandoned writer tickets at closing" })),
    repositoryId: S.NullOr(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The private Git repository to purge" })
    ),
    recorded: S.Literals([0, 1]).pipe(S.annotateKey({ description: "The operator command has committed" }))
  })
})

/**
 * The operator's confirmation, kept until the organization is deleted.
 *
 * @category models
 */
export const organizationDeparture = sqliteTable(
  "organizationDeparture",
  {
    organizationId: text("organizationId")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    holder: text("holder"),
    expiresAt: integer("expiresAt").notNull(),
    unresolved: integer("unresolved"),
    abandoned: integer("abandoned").notNull(),
    repositoryId: text("repositoryId"),
    recorded: integer("recorded").notNull()
  },
  (t) => [...checks(t), primaryKey({ columns: [t.organizationId] })]
)
