/**
 * Carries the row's review status and cell text, including the original values for comparison.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Cells } from "../../Region/values/Cells.value.ts"
import { Problem } from "../../Region/values/Problem.value.ts"
import { ReviewColumn } from "../../Region/values/ReviewColumn.value.ts"
import { ReviewRow } from "../../Region/values/ReviewRow.value.ts"
import { $I } from "../../internal/identity.ts"
import { CellMark } from "./CellMark.value.ts"
import { ColumnKey } from "./ColumnKey.value.ts"
import { Decided } from "./Decided.value.ts"
import { TotalCells } from "./TotalCells.value.ts"

/**
 * Where a row stands: it needs the person, cannot be fixed here, is ready, left out or already stored.
 *
 * **Details**
 *
 * `Cannot`: the row's problem is of a kind nothing on this screen can settle (`ProblemKind.fixable: false`).
 *
 * @see {@link RowStatus.Encoded} for the input alternatives including `"Needs"` and `"Cannot"`
 * @category models
 */
export const RowStatus = LiteralKit(["Needs", "Cannot", "Ready", "Out", "Stored"]).pipe(
  $I.annotate("RowStatus", {
    description: "Where a row stands: it needs the person, cannot be fixed here, is ready, left out or already stored."
  })
)

export type RowStatus = typeof RowStatus.Type
export declare namespace RowStatus {
  /**
   * The encoded value of `RowStatus`, written out.
   *
   * @see {@link RowStatus} for the schema that distinguishes the cases including `"Needs"` and `"Cannot"`
   * @category models
   */
  export type Encoded = "Needs" | "Cannot" | "Ready" | "Out" | "Stored"
}

/** What every row view holds, whatever its status. */
const viewFields = {
  row: ReviewRow,
  cells: S.suspend(() => TotalCells).pipe(S.annotateKey({ description: "Complete text for every region column" })),
  original: S.suspend(() => TotalCells).pipe(
    S.annotateKey({ description: "Complete original file text for drawing before and after" })
  ),
  written: Cells.pipe(S.annotateKey({ description: "Sparse values handed to the caller and imported unchanged" })),
  marks: S.Record(ColumnKey, CellMark).pipe(
    S.annotateKey({ description: "How each changed cell differs from the file, by column id" })
  )
}

/**
 * A row as it stands after the person's decisions
 *
 * **Details**
 *
 * A row as it stands after the person's decisions: the values that would be imported and what is still open, by
 * where it stands now. `Needs`: the person can settle its problem here; `blocked` counts it under `words.cannot`
 * (it cannot be imported as written) while it still offers its answers. `Cannot`: nothing here can settle its
 * problem. `Ready`: it will be imported, and `decided` says why when something happened to it. `Out`: left out, by
 * the person or by a kept row. `Stored`: already in the system. Branch with `RowView.match`, test with
 * `RowView.guards` and `RowView.isAnyOf`.
 *
 * The members are plain structs, written as objects: a view is worked out again on every press, and the grid redraws
 * a row only when its view is a new object.
 *
 * @see {@link RowView.Encoded} for the input alternatives including `Needs.Encoded` and `Cannot.Encoded`
 * @category models
 */
export const RowView = RowStatus.toTaggedUnion("status")({
  Needs: {
    ...viewFields,
    problem: S.suspend(() => Problem).pipe(S.annotateKey({ description: "What is still open on the row" })),
    blocked: S.Boolean.pipe(
      S.annotateKey({
        description:
          "The row cannot be imported as written: counted and listed under `words.cannot`, with its answers (type " +
          "the value, leave out)."
      })
    )
  },
  Cannot: {
    ...viewFields,
    problem: S.suspend(() => Problem).pipe(S.annotateKey({ description: "What nothing on this screen can settle" }))
  },
  Ready: {
    ...viewFields,
    decided: S.Option(Decided).pipe(
      S.annotateKey({
        description: "Why the row is ready, when something happened to it: the rules fixed it, or the person decided."
      })
    )
  },
  Out: {
    ...viewFields,
    problem: S.Option(S.suspend(() => Problem)).pipe(
      S.annotateKey({ description: "The problem the row had when the person left it out" })
    ),
    keptBy: S.Option(S.String).pipe(
      S.annotateKey({ description: "The row name when a fresh keep generated this reason" })
    ),
    leftOut: S.Option(S.String).pipe(
      S.annotateKey({
        description:
          "Why the row is left out when nobody left it out themselves: another row with its key was kept, and the " +
          "sentence names that row. Nothing is written on such a row, so there is nothing to put back. None for a " +
          "row the person left out."
      })
    ),
    rival: S.Option(S.suspend(() => Problem)).pipe(
      S.annotateKey({
        description:
          "What a row left out for a kept row still offers: the problem it shared with that row, with the kept row " +
          "as its one rival (see the two side by side) and its column and `ask` (type another value, which makes " +
          "it its own row again). It is not asked and not counted. None wherever `leftOut` is none."
      })
    )
  },
  Stored: { ...viewFields }
}).pipe(
  $I.annotate("RowView", { description: "A row as it stands after the person's decisions" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    is: S.is(schema),
    /** The problem still open on a row, or the one a row left out had. */
    openProblem: schema.match({
      Needs: (view) => O.some(view.problem),
      Cannot: (view) => O.some(view.problem),
      Ready: () => O.none(),
      Out: (view) => view.problem,
      Stored: () => O.none()
    }),
    /** Why a ready row is ready, when something happened to it. */
    decidedOf: schema.matchOrElse({ Ready: (ready) => ready.decided }, () => O.none()),
    /** Why a row is left out when nobody left it out themselves. */
    leftOutReasonOf: schema.matchOrElse({ Out: (out) => out.leftOut }, () => O.none()),
    /** What a row left out for a kept row still offers. */
    rivalOf: schema.matchOrElse({ Out: (out) => out.rival }, () => O.none()),
    /** Whether this row cannot be settled or is blocked. */
    countedCannot: schema.match({
      Needs: (view) => view.blocked,
      Cannot: () => true,
      Ready: () => false,
      Out: () => false,
      Stored: () => false
    })
  }))
)

export type RowView = typeof RowView.Type
/**
 * The proposed mark for the column the caller is showing, if it has one.
 *
 * @category getters
 */
export const proposedMark: {
  /**
   * Data-last. Ignoring marks when no column is selected.
   *
   * **Example** (Ignoring marks when no column is selected)
   *
   * ```ts
   * import { type RowView, proposedMark } from "@inventory/review/Draft/values/RowView.value"
   * import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   * import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
   * import * as O from "effect/Option"
   *
   * const row = ReviewRow.make({ id: "row-4", line: 4, cells: { sku: "Q-12" } })
   * const cells = totalCells([{ id: "sku" }], row.cells)
   * const view: RowView = { status: "Ready", decided: O.none(), row, cells, original: cells, written: row.cells, marks: {} }
   *
   * O.isNone(proposedMark(O.none())(view)) // => true
   * ```
   */
  (column: O.Option<ColumnKey>): (view: RowView) => O.Option<CellMark.Proposed>
  /**
   * Data-first. Reading an unmarked cell.
   *
   * **Example** (Reading an unmarked cell)
   *
   * ```ts
   * import { type RowView, proposedMark } from "@inventory/review/Draft/values/RowView.value"
   * import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   * import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
   * import * as O from "effect/Option"
   *
   * const row = ReviewRow.make({ id: "row-4", line: 4, cells: { sku: "Q-12" } })
   * const cells = totalCells([{ id: "sku" }], row.cells)
   * const view: RowView = { status: "Ready", decided: O.none(), row, cells, original: cells, written: row.cells, marks: {} }
   *
   * O.isNone(proposedMark(view, O.some("sku"))) // => true
   * ```
   */
  (view: RowView, column: O.Option<ColumnKey>): O.Option<CellMark.Proposed>
} = dual(2, (view: RowView, column: O.Option<ColumnKey>): O.Option<CellMark.Proposed> =>
  column.pipe(
    O.flatMap((key) => R.get(view.marks, key)),
    O.filter(CellMark.guards.Proposed)
  )
)

/**
 * The current first-column value when it can name the row.
 *
 * @category getters
 */
export const firstCellName: {
  /**
   * Data-last. Leaving a row unnamed when no column is visible.
   *
   * **Example** (Leaving a row unnamed when no column is visible)
   *
   * ```ts
   * import { type RowView, firstCellName } from "@inventory/review/Draft/values/RowView.value"
   * import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   * import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
   * import * as O from "effect/Option"
   *
   * const row = ReviewRow.make({ id: "row-4", line: 4, cells: { sku: "Q-12" } })
   * const cells = totalCells([{ id: "sku" }], row.cells)
   * const view: RowView = { status: "Ready", decided: O.none(), row, cells, original: cells, written: row.cells, marks: {} }
   *
   * O.isNone(firstCellName(O.none())(view)) // => true
   * ```
   */
  (first: O.Option<ReviewColumn>): (view: RowView) => O.Option<string>
  /**
   * Data-first. Naming the row by its first visible column.
   *
   * **Example** (Naming the row by its first visible column)
   *
   * ```ts
   * import { type RowView, firstCellName } from "@inventory/review/Draft/values/RowView.value"
   * import { totalCells } from "@inventory/review/Draft/values/TotalCells.value"
   * import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
   * import * as O from "effect/Option"
   * import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
   *
   * const row = ReviewRow.make({ id: "row-4", line: 4, cells: { sku: "Q-12" } })
   * const cells = totalCells([{ id: "sku" }], row.cells)
   * const view: RowView = { status: "Ready", decided: O.none(), row, cells, original: cells, written: row.cells, marks: {} }
   *
   * const column = ReviewColumn.make({ display: (s) => s, id: "sku", label: "SKU", core: true })
   * O.getOrNull(firstCellName(view, O.some(column))) // => "Q-12"
   * ```
   */
  (view: RowView, first: O.Option<ReviewColumn>): O.Option<string>
} = dual(2, (view: RowView, first: O.Option<ReviewColumn>): O.Option<string> =>
  first.pipe(
    O.map((column) => TotalCells.textOrEmpty(view.cells, column.id)),
    O.filter(Str.isNonEmpty)
  )
)

export declare namespace RowView {
  /**
   * The person can settle its problem here.
   *
   * @category models
   */
  export type Needs = Extract<RowView, { readonly status: "Needs" }>
  /**
   * Nothing here can settle its problem.
   *
   * @category models
   */
  export type Cannot = Extract<RowView, { readonly status: "Cannot" }>
  /**
   * It will be imported.
   *
   * @category models
   */
  export type Ready = Extract<RowView, { readonly status: "Ready" }>
  /**
   * Left out.
   *
   * @category models
   */
  export type Out = Extract<RowView, { readonly status: "Out" }>
  /**
   * Already stored.
   *
   * @category models
   */
  export type Stored = Extract<RowView, { readonly status: "Stored" }>
  /**
   * The encoded form accepted by the `RowView` schema.
   *
   * @see {@link RowView} for the schema that distinguishes the cases including `Needs.Encoded` and `Cannot.Encoded`
   * @category models
   */
  export type Encoded = Needs.Encoded | Cannot.Encoded | Ready.Encoded | Out.Encoded | Stored.Encoded
  interface Common {
    readonly row: ReviewRow.Encoded
    readonly cells: TotalCells
    readonly original: TotalCells
    readonly written: { readonly [column: string]: string }
    readonly marks: { readonly [column: string]: CellMark.Encoded }
  }
  /**
   * The serialized Needs case of RowView, available as `Encoded`.
   *
   * @category models
   */
  export namespace Needs {
    /**
     * The `Needs` case of `RowView` in its serialized form, with `status`, `problem`, `blocked`.
     *
     * @category models
     */
    export interface Encoded extends Common {
      readonly status: "Needs"
      readonly problem: Problem.Encoded
      readonly blocked: boolean
    }
  }
  /**
   * The serialized Cannot case of RowView, available as `Encoded`.
   *
   * @category models
   */
  export namespace Cannot {
    /**
     * The `Cannot` case of `RowView` in its serialized form, with `status`, `problem`.
     *
     * @category models
     */
    export interface Encoded extends Common {
      readonly status: "Cannot"
      readonly problem: Problem.Encoded
    }
  }
  /**
   * The serialized Ready case of RowView, available as `Encoded`.
   *
   * @category models
   */
  export namespace Ready {
    /**
     * The `Ready` case of `RowView` in its serialized form, with `status`, `decided`.
     *
     * @category models
     */
    export interface Encoded extends Common {
      readonly status: "Ready"
      readonly decided: O.Option<Decided.Encoded>
    }
  }
  /**
   * The serialized Out case of RowView, available as `Encoded`.
   *
   * @category models
   */
  export namespace Out {
    /**
     * The `Out` case of `RowView` in its serialized form.
     *
     * @category models
     */
    export interface Encoded extends Common {
      readonly status: "Out"
      readonly problem: O.Option<Problem.Encoded>
      readonly keptBy: O.Option<string>
      readonly leftOut: O.Option<string>
      readonly rival: O.Option<Problem.Encoded>
    }
  }
  /**
   * The serialized Stored case of RowView, available as `Encoded`.
   *
   * @category models
   */
  export namespace Stored {
    /**
     * The `Stored` case of `RowView` in its serialized form, with `status`.
     *
     * @category models
     */
    export interface Encoded extends Common {
      readonly status: "Stored"
    }
  }
}
