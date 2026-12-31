/**
 * The review of each import as the screen draws it, worked out from the catalog's live review of it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { recheckRow, review, ruleFixes } from "@inventory/catalog-domain/Review/Review.rules"
import { member } from "@inventory/client/Member.atoms"
import { readerFormatters, readerWording } from "@inventory/client/Reader.atoms"
import { hasRole } from "@inventory/kernel/Role"
import type { Problem } from "@inventory/review/Region/values/Problem.value"
import type { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"

import { linesAtOnce } from "../Draft/LeftOver.data.ts"
import { importReviewOf } from "../Import/Imports.atoms.ts"
import type { WordedReview } from "./ImportReview.rules.ts"
import {
  openAfterRecheck,
  readerColumns,
  readerRegionProblem,
  readerRegionRows,
  regionColumns,
  regionKindsFor,
  regionRivalGroups
} from "./ImportReview.rules.ts"
import { liveReviewDecisionsOf, liveReviewReadyOf } from "./LiveReview.atoms.ts"
import type { ReviewInput } from "./ReviewDraft.atoms.ts"
import { reviewInputOf } from "./ReviewDraft.atoms.ts"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

/** A review worked out and worded, with the suggestions and the columns it is drawn with. */
interface WorkedOut extends WordedReview {
  readonly suggestions: ReviewInput["suggestions"]
  readonly columns: ReadonlyArray<ReviewColumn>
}

/**
 * The review of every row with the decisions the catalog's live review holds: the same pure review the server runs at
 * the confirm, over what the model's read of the import says, with the suggestions it was worked out with.
 *
 * Every row is worked out and worded here, which holds the page for seconds on a large file. So it follows values only:
 * never the read itself, which also changes when it is asked for again and when it comes back the same.
 */
const workedOutOf = perKey((id: ImportId) =>
  Atom.readable((get): O.Option<WorkedOut> => {
    const input = get(reviewInputOf(id))
    const decisions = get(liveReviewDecisionsOf(id))
    if (O.isNone(input) || O.isNone(decisions)) return O.none()
    const before = O.flatten(get.self<O.Option<WorkedOut>>())
    const worded = {
      current: review({ ...input.value, decisions: decisions.value }),
      decisions: decisions.value,
      words: get(readerWording)
    }
    const { current } = worded
    return O.some({
      ...worded,
      rows: readerRegionRows({ ...worded, before }),
      suggestions: input.value.suggestions,
      columns: readerColumns({
        columns: regionColumns(current.mapping, current.unusedColumns, input.value.table),
        words: get(readerWording),
        formatters: get(readerFormatters)
      })
    })
  })
)

/** Who made each saved decision, by row: the same object while the read names the same people. */
const decidedByOf = perKey((id: ImportId) =>
  Atom.withEquality(
    Atom.readable((get): R.ReadonlyRecord<string, string> =>
      get(importReviewOf(id)).pipe(
        AsyncResult.value,
        O.match({
          onNone: () => ({}),
          onSome: ({ decisions, namesByChange }) =>
            R.fromEntries(
              A.filterMap(
                decisions,
                Filter.fromPredicateOption(({ row, holds }) =>
                  O.map(R.get(namesByChange, String(holds)), (name) => [row, name] as const)
                )
              )
            )
        })
      )
    ),
    Eq.asEquivalence()
  )
)

/** The review worked out, with the name of who decided put on the rows that have one. The other rows stay as they are. */
const reviewOf = (id: ImportId) =>
  Atom.readable((get) => {
    const names = get(decidedByOf(id))
    return O.map(get(workedOutOf(id)), (worked) =>
      Struct.assign(worked, {
        rows: A.map(worked.rows, (row) =>
          O.match(R.get(names, row.id), {
            onNone: () => row,
            onSome: (name) => ReviewRow.make(Struct.assign(row, { decidedBy: O.some(name) }))
          })
        )
      })
    )
  })

/**
 * Read the model-backed review for one import.
 *
 * @category constructors
 */
export const currentLiveReviewOf = perKey(reviewOf)

// What the region is given that never changes, each as the atom it takes.
/**
 * The review region’s problem kinds in the reader’s language.
 *
 * @category constants
 */
export const kinds = Atom.map(readerWording, regionKindsFor)
/**
 * The reader’s labels and actions for the review region.
 *
 * @category constants
 */
export const words = Atom.make((get) => {
  const say = get(readerWording).say(reviewScreen)
  return {
    needs: say(ReviewScreen.cases.Needs.make({})),
    cannot: say(ReviewScreen.cases.Cannot.make({})),
    ready: say(ReviewScreen.cases.Ready.make({})),
    out: say(ReviewScreen.cases.Out.make({})),
    all: say(ReviewScreen.cases.All.make({})),
    stored: say(ReviewScreen.cases.Stored.make({})),
    auto: say(ReviewScreen.cases.Auto.make({})),
    accepted: say(ReviewScreen.cases.Accepted.make({})),
    kept: say(ReviewScreen.cases.Kept.make({})),
    edited: say(ReviewScreen.cases.Edited.make({})),
    chosen: say(ReviewScreen.cases.Chosen.make({})),
    nothingNew: say(ReviewScreen.cases.NothingNew.make({})),
    nothingToImport: say(ReviewScreen.cases.NothingToImport.make({}))
  }
})
/**
 * The rule fixes offered by the review region.
 *
 * @category constants
 */
export const ruleFixesShown = Atom.make(ruleFixes)
/**
 * True while the person signed in may look at an import but not decide on it: the page's own rule, as an atom.
 *
 * @category constants
 */
export const lookingOnly = Atom.map(member, (signedIn) => !O.exists(signedIn, (actor) => hasRole(actor.role, "editor")))

const noRows: ReadonlyArray<ReviewRow> = []
const noColumns: ReadonlyArray<ReviewColumn> = []

/**
 * Read rows from the live review, returning an empty list until it is available.
 *
 * @category constructors
 */
export const liveRowsOf = perKey((id: ImportId) =>
  Atom.map(currentLiveReviewOf(id), (worked) => O.match(worked, { onNone: () => noRows, onSome: (now) => now.rows }))
)
/**
 * Read columns from the live review, returning an empty list until it is available.
 *
 * @category constructors
 */
export const liveColumnsOf = perKey((id: ImportId) =>
  Atom.map(currentLiveReviewOf(id), (worked) =>
    O.match(worked, { onNone: () => noColumns, onSome: (now) => now.columns })
  )
)
/**
 * Whether the review is read-only while the member lacks editing rights or the live review is loading.
 *
 * @category constructors
 */
export const modelLookingOnlyOf = perKey((id: ImportId) =>
  Atom.readable((get) => get(lookingOnly) || !get(liveReviewReadyOf(id)))
)

/**
 * Build a row recheck from the import’s current input and the reader’s wording.
 *
 * @category constructors
 */
export const recheckOf = perKey((id: ImportId) =>
  Atom.readable((get) =>
    O.map(get(reviewInputOf(id)), (input) => {
      const check = recheckRow(input)
      const words = get(readerWording)
      return (asked: {
        readonly row: ReviewRow
        readonly cells: R.ReadonlyRecord<string, string>
      }): O.Option<Problem> => {
        // The check never asks keep-or-replace (`recheckRow`), so no stored values are named here. Its problem comes
        // with the one group of rows it names, made here once for this row.
        const checked = O.map(check({ id: asked.row.id, values: asked.cells }), ({ problem, rivalGroups }) =>
          readerRegionProblem({
            problem,
            withoutRivals: false,
            groups: regionRivalGroups(rivalGroups),
            stored: [],
            words
          })
        )
        return openAfterRecheck({ checked, row: asked.row, cells: asked.cells })
      }
    })
  )
)

/**
 * How many lines of one kind are shown on one import's review, until it is left.
 *
 * @category constructors
 */
export const linesShownOf = perKey((_key: string) => Atom.make(linesAtOnce))
