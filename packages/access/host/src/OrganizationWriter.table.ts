/**
 * One admission per in-flight operation. An interrupted host cannot silently reopen a partially applied write.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { checksForRow } from "@beep/d1/ViolationRules"

import { Writer } from "./internal/organizationWriter.ts"

const checks = checksForRow({
  table: "organizationWriter",
  row: S.Struct({
    ...Writer.fields,
    admittedAt: S.NullOr(S.Natural).pipe(
      S.annotateKey({ description: "D1 admission time for a bounded write, or null until a decision can be settled" })
    )
  })
})

/**
 * A departure cannot begin while its organization has any admitted writers.
 *
 * @category models
 */
export const organizationWriter = sqliteTable(
  "organizationWriter",
  {
    // A verified founding may hold a ticket before the organization anchor exists.
    organizationId: text("organizationId").notNull(),
    ticket: text("ticket").notNull(),
    admittedAt: integer("admittedAt")
  },
  (t) => [...checks(t), primaryKey({ columns: [t.organizationId, t.ticket] })]
)
