/**
 * `Counts`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as HashMap from "effect/HashMap"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { Count } from "./Count.value.ts"

const CountsData = S.Struct({
  total: Count.pipe(S.annotateKey({ description: "The rows in the file" })),
  needs: Count.pipe(S.annotateKey({ description: "Rows that need the person" })),
  cannot: Count.pipe(
    S.annotateKey({
      description:
        "Rows nothing on this screen can settle (`ProblemKind.fixable: false`): not imported, never decisions."
    })
  ),
  blocked: Count.pipe(
    S.annotateKey({
      description: "The part of `cannot` an answer on this screen can still settle (`RowView.blocked`)."
    })
  ),
  ready: Count.pipe(S.annotateKey({ description: "Rows that would be imported" })),
  out: Count.pipe(S.annotateKey({ description: "Rows the person left out" })),
  stored: Count.pipe(
    S.annotateKey({
      description:
        "Rows already in the system (`row.stored`): nothing is written for them. Needs + cannot + ready + out + " +
        "stored = total."
    })
  ),
  kinds: S.HashMap(S.String, Count).pipe(
    S.annotateKey({
      description:
        "Undecided rows per problem kind. They add up to `needs`: rows that cannot be fixed here are not decisions."
    })
  ),
  applied: Count.pipe(S.annotateKey({ description: "Rule fixes in force." }))
})
  .check(
    S.makeFilter(({ needs, cannot, ready, out, stored, total }) => needs + cannot + ready + out + stored === total, {
      title: "Review outcome total",
      description: "The five outcome counts add up to the file's total"
    }),
    S.makeFilter(({ blocked, cannot }) => blocked <= cannot, {
      title: "Fixable blockers",
      description: "Rows with a fixable blocker are a subset of rows that cannot import"
    }),
    S.makeFilter(({ kinds, needs }) => HashMap.reduce(kinds, 0, (sum, count) => sum + count) === needs, {
      title: "Review problem-kind subtotal",
      description: "The kind counts add up to the rows that need a decision"
    })
  )
  .pipe(
    withStatics((schema) => ({
      is: S.is(schema)
    }))
  )

/**
 * Completes the outcome counts from the tallies collected independently.
 *
 * @category constructors
 */
export const completeCounts = ({
  unfixable,
  ...parts
}: Omit<Counts.Encoded, "needs" | "cannot" | "total"> & { readonly unfixable: number }): Counts.Encoded => {
  const needs = HashMap.reduce(parts.kinds, 0, (sum, count) => sum + count)
  const cannot = parts.blocked + unfixable
  return { ...parts, needs, cannot, total: needs + cannot + parts.ready + parts.out + parts.stored }
}

/**
 * How many rows stand where; the statuses add up to the total
 *
 * **Details**
 *
 * How many rows stand where. Needs + cannot + ready + out + stored = total.
 *
 * @see {@link Counts.Encoded} for fields such as `total` and `needs`
 * @category models
 */
export const Counts = CountsData.pipe(
  S.decodeTo(
    S.declare(CountsData.is, {
      toCodecArbitrary: () =>
        S.link<Counts.Encoded>()(
          S.Struct({
            blocked: CountsData.fields.blocked,
            ready: CountsData.fields.ready,
            out: CountsData.fields.out,
            stored: CountsData.fields.stored,
            kinds: CountsData.fields.kinds,
            applied: CountsData.fields.applied,
            unfixable: Count
          }),
          {
            decode: SchemaGetter.transform(completeCounts),
            encode: SchemaGetter.forbiddenEncoding
          }
        )
    })
  ),
  $I.annotate("Counts", { description: "How many rows stand where; the statuses add up to the total" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * Rows from the file that this import will skip, including rows already stored.
 *
 * @category getters
 */
export const notImported = (counts: Pick<Counts, "needs" | "cannot" | "out" | "stored">): number =>
  counts.needs + counts.cannot + counts.out + counts.stored

export type Counts = typeof Counts.Type
export declare namespace Counts {
  /**
   * `Counts` as it is encoded.
   *
   * @see {@link Counts} for the schema that checks fields such as `total` and `needs`
   * @category models
   */
  export interface Encoded {
    readonly total: number
    readonly needs: number
    readonly cannot: number
    readonly blocked: number
    readonly ready: number
    readonly out: number
    readonly stored: number
    readonly kinds: HashMap.HashMap<string, number>
    readonly applied: number
  }
}
