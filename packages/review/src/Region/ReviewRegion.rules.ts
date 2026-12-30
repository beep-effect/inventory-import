/**
 * The caller's own forms the region takes (a cell's form, a row's answer, a total) and the unions that hold functions
 * (where the rows stand, how the region stands on its page, what a fix's "Why?" offers): they hold functions and React
 * nodes, so they are types and `Data.TaggedEnum`s, beside the region's code that makes and reads them. The region's
 * props are `ReviewRegionProps`, in its component's file.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"

import type * as React from "react"

import type { ImportResult } from "./values/ImportResult.value.ts"

/**
 * A sum the caller worked out, with its unit or currency in the value ("Purchase", "$12,480.20").
 *
 * @category models
 */
export type Total = { readonly label: string; readonly value: string }

export type LoadState = Data.TaggedEnum<{
  readonly Ready: {}
  readonly Loading: {}
  readonly Failed: { readonly error: string; readonly onRetry: O.Option<() => void> }
}>
/**
 * Builds and tells apart where the caller's rows stand.
 *
 * **Details**
 *
 * Where the caller's rows stand. `Ready`: the rows are here. `Loading`: they are on their way. `Failed`: they could
 * not be prepared, with one sentence that says so and what to try, and the press that tries again when there is one.
 * Holds a function, so a `Data.TaggedEnum` (SF-6); branch with `LoadState.$match`.
 *
 * @category constructors
 */
export const LoadState = Data.taggedEnum<LoadState>()

export type RegionMode = Data.TaggedEnum<{
  readonly Standalone: {
    readonly onImport: (result: ImportResult) => void
    /** Handles an import press that must stop before confirmation. Returns true when it handled the press. */
    readonly onImportBlocked?: () => boolean
    /** One sentence for the confirm step: what the import does to what is already there ("Each row becomes a new item."). */
    readonly importNote?: string
    /**
     * The button's words when no row is ready and none needs a decision, for a caller that can confirm with nothing
     * to add (an import reopened after it created its items). Without it the button says nothing is ready.
     */
    readonly closingLabel?: string
    /**
     * The sums that matter, worked out by the caller from the rows it will import, each with its unit or currency
     * ("Purchase $12,480.20"). Shown in the table's footer beside the counts. Never add different units in one.
     */
    readonly totals?: ReadonlyArray<Total>
    /** True while the caller is writing the import. */
    readonly importing?: boolean
    /** True while an import cannot be pressed for a moment: the button waits, and its words stay what a press would do. */
    readonly importHeld?: boolean
  }
  readonly Embedded: {}
}>
/**
 * Builds and tells apart how the region stands on its page.
 *
 * **Details**
 *
 * How the region stands on its page. `Standalone`: it has its own heading, counts and import button, and hands the
 * result to `onImport`. `Embedded`: inside a page that has its own heading, counts and import button (records with a
 * parent: the page's table of orders, the region for the questions on their lines); the title is an `h2`, and the
 * footer keeps Undo but shows neither the region's tally nor an import button: the page's counts decide. Holds
 * functions, so a `Data.TaggedEnum` (SF-6); branch with `RegionMode.$match`.
 *
 * @category constructors
 */
export const RegionMode = Data.taggedEnum<RegionMode>()

export type WhyActions = Data.TaggedEnum<{
  readonly Applied: { readonly onUndo: () => void }
  readonly Proposed: {
    readonly onAccept: () => void
    /** Present when other rows wait on the same fix. */
    readonly all: O.Option<{ readonly count: number; readonly onAccept: () => void }>
    readonly onPick: (value: string) => void
    /** The proposal is turned down: the file's value stands and the row waits for the person. One undo step. */
    readonly onReject: O.Option<() => void>
  }
}>
/**
 * Builds and tells apart what the "Why?" of a fix offers.
 *
 * **Details**
 *
 * What the "Why?" of a fix offers. `Applied`: the fix is in force, and this takes it out again (one undo step).
 * `Proposed`: the fix waits, and is taken on this row, on all the rows that wait on it, or by picking one of its
 * values; `onReject` turns it down, when the caller allows that. Holds functions, so a `Data.TaggedEnum` (SF-6);
 * branch with `WhyActions.$match`.
 *
 * @category constructors
 */
export const WhyActions = Data.taggedEnum<WhyActions>()

/**
 * The caller's form for one cell (`cellEditor`): the button's words, the panel's title, and the form itself.
 *
 * @category models
 */
export type CellEditor = {
  readonly label: string
  readonly title: string
  /** `save` takes the cell's new text ("" for none) and closes the panel. */
  readonly render: (save: (value: string) => void) => React.ReactNode
}

/**
 * The caller's own answer on one row (`rowAction`): its words in full, and what it does.
 *
 * @category models
 */
export type RowAction = { readonly label: string; readonly onSelect: () => void }

/**
 * The row count and first occurrence of each spelling of a facet choice, including reserved property names.
 *
 * @category models
 */
export type SpellingTally = HashMap.HashMap<string, { readonly count: number; readonly first: number }>

/**
 * Returns the tally with one more row of the given spelling. The first occurrence breaks ties when naming the choice.
 *
 * @category combinators
 */
export const tallySpelling: {
  /**
   * Data-last form.
   *
   * **Example** (Counting the next spelling in a pipe)
   *
   * ```ts
   * import * as HashMap from "effect/HashMap"
   * import type { SpellingTally } from "@inventory/review/Region/ReviewRegion.rules"
   * import { tallySpelling } from "@inventory/review/Region/ReviewRegion.rules"
   *
   * const empty: SpellingTally = HashMap.empty()
   * empty.pipe(tallySpelling("Blue"))
   * ```
   */
  (spelling: string): (tally: SpellingTally) => SpellingTally
  /**
   * Data-first form.
   *
   * **Example** (Counting the first spelling)
   *
   * ```ts
   * import * as HashMap from "effect/HashMap"
   * import type { SpellingTally } from "@inventory/review/Region/ReviewRegion.rules"
   * import { tallySpelling } from "@inventory/review/Region/ReviewRegion.rules"
   *
   * const empty: SpellingTally = HashMap.empty()
   * tallySpelling(empty, "Blue")
   * ```
   */
  (tally: SpellingTally, spelling: string): SpellingTally
} = dual(2, (tally: SpellingTally, spelling: string): SpellingTally =>
  HashMap.modifyAt(tally, spelling, (old) =>
    old.pipe(
      O.match({
        onNone: () => ({ count: 1, first: HashMap.size(tally) }),
        onSome: (entry) => ({ ...entry, count: entry.count + 1 })
      }),
      O.some
    )
  )
)

/**
 * The spelling most rows of a facet choice have, the first met winning a tie; `fallback` where none was counted.
 *
 * @category getters
 */
export const mostSpelled =
  (tally: SpellingTally) =>
  (fallback: string): string =>
    HashMap.reduce(tally, { spelling: fallback, count: 0, first: 0 }, (best, entry, spelling) =>
      entry.count > best.count || (entry.count === best.count && entry.first < best.first)
        ? { ...entry, spelling }
        : best
    ).spelling
