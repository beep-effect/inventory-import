/**
 * The `checked` table of the fixture migration the migration fixture, declared with Drizzle beside its row schema, as a
 * host's table sits beside its row schema: the schema is the source, the table holds each column in its stored form.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { sql } from "drizzle-orm"
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

import { D1Instant } from "@beep/d1/D1Instant"
import { bigint, date } from "@beep/d1/DrizzleColumn"

import { $I } from "../../src/internal/identity.ts"

/** The `checked` table, as the migration fixture makes it: each default and check the migration has, named as it names them. */
export const checked = sqliteTable(
  "checked",
  {
    id: text("id").primaryKey(),
    body: text("body").notNull(),
    count: integer("count").notNull().default(0),
    at: date("at"),
    lastAt: bigint("lastAt")
  },
  (t) => [
    check("checked_body_nonempty", sql`length(${t.body}) > 0`),
    check("checked_count_count", sql`typeof(${t.count}) = 'integer' AND ${t.count} >= 0`)
  ]
)

/**
 * A row of the fixture table with named checks
 *
 * **Details**
 *
 * The fixture reads these rows from `checked`.
 *
 * @see {@link Checked.Encoded} for input fields such as `id` and `body`
 */
export class Checked extends S.Opaque<Checked, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The row's key" })),
    body: S.NonEmptyString.pipe(S.annotateKey({ description: "Text that may not be empty" })),
    count: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description: "A count, never negative" })),
    at: S.OptionFromNullOr(D1Instant).pipe(S.annotateKey({ description: "A moment, stored as ISO text, or none" })),
    lastAt: S.OptionFromNullOr(S.Int).pipe(
      S.annotateKey({ description: "Milliseconds since 1970, stored as a number, or none" })
    )
  }).pipe($I.annotate("Checked", { description: "A row of the fixture table with named checks" }))
) {}

/** The `checked` row as SQL answers it. */
export declare namespace Checked {
  /**
   * The input representation of `Checked`.
   *
   * @see {@link Checked} for the schema that checks input fields such as `id` and `body`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly body: string
    readonly count: number
    readonly at: D1Instant.Encoded | null
    readonly lastAt: number | null
  }
}

/**
 * A row to write that the table's checks may refuse
 *
 * **Details**
 *
 * What a test writes into `checked`: any text and any number, so a write can reach the table's checks.
 *
 * @see {@link CheckedInput.Encoded} for input fields such as `id` and `body`
 */
export class CheckedInput extends S.Opaque<CheckedInput, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The key to write, possibly too long for its check" })),
    body: S.String.pipe(S.annotateKey({ description: "The text to write, possibly empty" })),
    count: S.Finite.pipe(S.annotateKey({ description: "The count to write, possibly not an integer" }))
  }).pipe($I.annotate("CheckedInput", { description: "A row to write that the table's checks may refuse" }))
) {}

/** `CheckedInput` as it is bound. */
export declare namespace CheckedInput {
  /**
   * The input representation of `CheckedInput`.
   *
   * @see {@link CheckedInput} for the schema that checks input fields such as `id` and `body`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly body: string
    readonly count: number
  }
}
