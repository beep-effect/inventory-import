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
    running: S.Literals([0, 1]).pipe(S.annotateKey({ description: "One coordinator holds the departure" })),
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
    running: integer("running").notNull(),
    repositoryId: text("repositoryId"),
    recorded: integer("recorded").notNull()
  },
  (t) => [...checks(t), primaryKey({ columns: [t.organizationId] })]
)
