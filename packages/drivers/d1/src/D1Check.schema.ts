/**
 * The name of a table's check, as the tables standard writes it (TB-10): `<table>_<column>_<rule>`, in our camelCase,
 * as `item_uom_known` or `importBatchRow_takeBack_together`. D1 names a refused check in the message of the error it
 * throws, and that message is the only place the name is: `refusedCheck` reads it from there and keeps the name alone,
 * never the message's other text and never a bound value. A check with no name, or one of another form, is not read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/** One part of a check's name: a letter, then letters and digits, as a camelCase table or column name is written. */
const Segment = S.String.check(
  S.isPattern(/^[A-Za-z][A-Za-z0-9]*$/, {
    title: "A camelCase name",
    description: "A letter, then letters and digits",
    expected: "a letter, then letters and digits"
  })
)

/**
 * The table, the column and the rule a check's name is made of
 *
 * **Details**
 *
 * For a check spanning several columns, the column part names the first one guarded.
 *
 * @see {@link CheckParts.Encoded} for fields such as `table` and `column`
 * @see {@link CheckName} for the name decoded into these parts
 * @category models
 */
export class CheckParts extends S.Opaque<CheckParts, { readonly brand: unique symbol }>()(
  S.Struct({
    table: Segment.pipe(S.annotateKey({ description: "The table the check is declared on, as stored" })),
    column: Segment.pipe(S.annotateKey({ description: "The column the check guards, or the first of several" })),
    rule: Segment.pipe(S.annotateKey({ description: "What the check holds: known, count, together, nonempty" }))
  }).pipe($I.annotate("CheckParts", { description: "The table, the column and the rule a check's name is made of" }))
) {}

export declare namespace CheckParts {
  /**
   * The table, guarded column and rule used to construct a check name.
   *
   * @see {@link CheckParts} for the schema that checks fields such as `table` and `column`
   * @category models
   */
  export interface Encoded {
    readonly table: string
    readonly column: string
    readonly rule: string
  }
}

/** The name as it is written: three segments joined by `_`, read into the five parts of the text. */
const WrittenName = S.TemplateLiteralParser([Segment, "_", Segment, "_", Segment])
type WrittenName = typeof WrittenName.Type

/**
 * A check's name, <table>_<column>_<rule>, as its table, column and rule
 *
 * **Details**
 *
 * The decoder splits SQLite's reported name into its three parts. The encoder joins the parts with underscores.
 *
 * **Example** (The name D1 gives a refused check)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { CheckName } from "@beep/d1/D1Check"
 *
 * const parts = (await Effect.runPromise(S.decodeEffect(CheckName)("item_uom_known")))
 * ;[parts.table, parts.column, parts.rule] // => ["item", "uom", "known"]
 * ```
 *
 * @see {@link CheckName.Encoded} for the three parts of a check name separated by underscores
 * @see {@link CheckParts} for the three parts returned by decoding
 * @category models
 */
export const CheckName = WrittenName.pipe(
  S.decodeTo(
    CheckParts,
    SchemaTransformation.transform({
      decode: ([table, , column, , rule]): CheckParts.Encoded => ({ table, column, rule }),
      encode: ({ table, column, rule }: CheckParts.Encoded): WrittenName => [table, "_", column, "_", rule]
    })
  ),
  $I.annotate("CheckName", {
    description: "A check's name, <table>_<column>_<rule>, as its table, column and rule"
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type CheckName = typeof CheckName.Type

export declare namespace CheckName {
  /**
   * The check name written in migrations and reported by SQLite for a refused check.
   *
   * @see {@link CheckName} for the schema that checks the three parts of a check name separated by underscores
   * @category models
   */
  export type Encoded = `${string}_${string}_${string}`
}

/** What SQLite writes before the name of the check that refused a write; the name ends at the next `:` or the end. */
const refusal = /CHECK constraint failed: ([^\s:]+)(?::|$)/

/**
 * The parts of a name, when it is a check's name of ours: how the driver reads a refused check's name, and how the
 * check helper (`misnamedChecks`) reads the names it wrote, so the two read the same form.
 *
 * @category converting
 */
export const checkNameOf: (name: string) => O.Option<CheckName> = CheckName.decodeUnknownOption

/** The check a message names, if it names one of ours. */
const namedIn = (message: string): O.Option<CheckName> =>
  O.flatMap(O.fromNullishOr(refusal.exec(message)?.[1]), checkNameOf)

/** How far down a chain of causes the reader looks: D1's own error sits four links below `D1Error`. */
const deepest = 8

/** The errors one link of a chain leads to: a `Cause`'s failures and defects, an error's `cause`, a `SqlError`'s `reason`. */
const linksOf = (value: unknown): ReadonlyArray<unknown> =>
  Cause.isCause(value)
    ? A.flatMap(value.reasons, (reason) =>
        Cause.isFailReason(reason) ? [reason.error] : Cause.isDieReason(reason) ? [reason.defect] : []
      )
    : A.appendAll(
        P.hasProperty(value, "cause") ? [value.cause] : [],
        P.hasProperty(value, "reason") ? [value.reason] : []
      )

/** The name the error at `value` gives, or the first one a link below it gives, `depth` links down already. */
const readAt = ({ value, depth }: { readonly value: unknown; readonly depth: number }): O.Option<CheckName> => {
  const here =
    P.hasProperty(value, "message") && P.isString(value.message) ? namedIn(value.message) : O.none<CheckName>()
  return O.isSome(here) || depth >= deepest
    ? here
    : A.findFirst(linksOf(value), (link) => readAt({ value: link, depth: depth + 1 }))
}

/**
 * The named check D1 refused a write by, read from a failure: a `D1Error`, a `SqlError`, an
 * `EffectDrizzleQueryError` or a `Cause` of one. It follows each `cause` (and a `SqlError`'s `reason`) down to the
 * error D1 threw, whose message reads `CHECK constraint failed: <name>: SQLITE_CONSTRAINT …`, and keeps the name when
 * it decodes as a `CheckName`. Anything else is `None`: an unnamed check (D1 gives its expression instead), a name of
 * another form, a `UNIQUE` or a `FOREIGN KEY` failure, an outage. Nothing else of the message is kept.
 *
 * @category getters
 */
export const refusedCheck = (failure: unknown): O.Option<CheckName> => readAt({ value: failure, depth: 0 })
