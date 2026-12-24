/**
 * What the Result step's numbers are for an import, as `ImportResultCounts` answers them: no confirm yet, a confirm
 * whose items are still being written, or the counts of what its items came to, with who confirmed and when. The one
 * thing not to break: nothing is counted before it is stored, so a confirm being written carries no count at all, never
 * zeros; and a written answer's counts add up to its rows, as the contract's `ImportResult` refuses one that does not
 * (`addsUp`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Instant } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * No confirm is recorded yet, the confirm's items are being written, or they are written and counted
 *
 * **Details**
 *
 *
 *
 * @see {@link ResultCountsKind.Encoded} for the input alternatives including `"NotConfirmed"` and `"Writing"`
 * @category models
 */
export const ResultCountsKind = LiteralKit(["NotConfirmed", "Writing", "Written"]).pipe(
  $I.annotate("ResultCountsKind", {
    description: "No confirm is recorded yet, the confirm's items are being written, or they are written and counted"
  })
)
export type ResultCountsKind = typeof ResultCountsKind.Type
export declare namespace ResultCountsKind {
  /**
   * The `ResultCountsKind` shape as it is encoded.
   *
   * @see {@link ResultCountsKind} for the schema that distinguishes the cases including `"NotConfirmed"` and `"Writing"`
   * @category models
   */
  export type Encoded = "NotConfirmed" | "Writing" | "Written"
}

const importedBy = S.String.check(S.isMinLength(1)).pipe(
  S.annotateKey({ description: 'Who confirmed, as the member record held it when it was stored, or "A former member"' })
)
const importedAt = Instant.pipe(S.annotateKey({ description: "When the confirm was recorded" }))

class NotConfirmed extends S.Opaque<NotConfirmed, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("NotConfirmed") }).pipe(
    $I.annotate("NotConfirmed", {
      description: "No confirm of the import is recorded: there is no result to show"
    })
  )
) {}

class Writing extends S.Opaque<Writing, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Writing"), importedBy, importedAt }).pipe(
    $I.annotate("Writing", {
      description: "The confirm is recorded and its items are being written: who and when, and no count until they are"
    })
  )
) {}

const count = (description: string) => S.Natural.pipe(S.annotateKey({ description }))

class Written extends S.Opaque<Written, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Written"),
    importedBy,
    importedAt,
    created: count("Rows whose item this import created and still has"),
    updated: count("Rows that replaced a stored item with the same SKU, because the person chose to"),
    already: count("Rows whose SKU the organization already had: nothing was written for them"),
    notImported: count("Rows left out, by a person or because nobody had settled them"),
    takenBack: count("Rows whose item a take-back removed, or whose replace of a stored item it undid"),
    rows: count("The rows of the file, each with one outcome: the five counts add up to it"),
    fixedRows: count("Rows written with at least one value a form-only rule changed"),
    fixedCells: count("Values a form-only rule changed, in all: never fewer than the rows they are in")
  })
    .check(
      S.makeFilter(
        (written) =>
          written.created + written.updated + written.already + written.notImported + written.takenBack ===
            written.rows && written.fixedRows <= written.fixedCells,
        {
          description: "The five counts add up to the rows, and the values a rule changed fill at least their rows",
          expected: "counts that add up to the rows, and fixed cells at least the fixed rows"
        }
      )
    )
    .pipe(
      $I.annotate("Written", {
        description: "The confirm's items are written: what each row came to, counted from what is stored"
      })
    )
) {}

/**
 * The Result step's numbers: none before a confirm, none while its items are written, then the counts
 *
 * **Details**
 *
 * The Result step's numbers for an import, read back from what is stored.
 *
 * @see {@link ResultCounts.Encoded} for the cases tagged `NotConfirmed` and `Writing` among others
 * @category models
 */
export const ResultCounts = ResultCountsKind.mapMembers(() => Tuple.make(NotConfirmed, Writing, Written)).pipe(
  $I.annotate("ResultCounts", {
    description: "The Result step's numbers: none before a confirm, none while its items are written, then the counts"
  }),
  S.toTaggedUnion("kind"),
  withStatics((schema) => ({
    decodeExit: S.decodeExit(schema)
  }))
)
export type ResultCounts = typeof ResultCounts.Type
export declare namespace ResultCounts {
  /**
   * The `ResultCounts` shape as it is encoded.
   *
   * @see {@link ResultCounts} for the schema that checks the cases tagged `NotConfirmed` and `Writing` among others
   * @category models
   */
  export type Encoded =
    | { readonly kind: "NotConfirmed" }
    | { readonly kind: "Writing"; readonly importedBy: string; readonly importedAt: string }
    | {
        readonly kind: "Written"
        readonly importedBy: string
        readonly importedAt: string
        readonly created: number
        readonly updated: number
        readonly already: number
        readonly notImported: number
        readonly takenBack: number
        readonly rows: number
        readonly fixedRows: number
        readonly fixedCells: number
      }
}

/**
 * No confirm of the import is recorded.
 *
 * @category constructors
 */
export const notConfirmed: ResultCounts = NotConfirmed.make({})

/**
 * A confirm recorded whose items are being written: who and when, no count.
 *
 * @category constructors
 */
export const writing = (who: Omit<Writing, "kind" | "brand">): ResultCounts => Writing.make(who)

/**
 * A confirm whose items are written, with its counts. It is refused unless the counts add up to the rows.
 *
 * @category constructors
 */
export const written = (counts: Omit<Written, "kind" | "brand">): ResultCounts => Written.make(counts)
