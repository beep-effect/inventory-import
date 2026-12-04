/**
 * The review reads each import from its own draft. A region keeps its last rows when its draft epoch ends.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey.runtime"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { recheckRow, review, ruleFixes } from "@inventory/catalog-domain/Review/Review.rules"
import { ProblemKindId } from "@inventory/catalog-domain/Review/values/ProblemKindId.value"
import { member } from "@inventory/client/Member.atoms"
import { readerFormatters, readerWording } from "@inventory/client/Reader.atoms"
import { hasRole } from "@inventory/kernel/Role"
import type { Problem } from "@inventory/review/Region/values/Problem.value"
import type { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"

import { linesAtOnce } from "../Draft/LeftOver.data.ts"
import { importViewOf } from "../Import/ImportView.atoms.ts"
import { importReviewOf } from "../Import/Imports.atoms.ts"
import { storedChoice } from "./ImportReview.data.ts"
import {
  readerColumns,
  readerRegionProblem,
  readerRegionRows,
  regionColumns,
  regionKindsFor
} from "./ImportReview.rules.ts"
import { liveReviewDecisionsOf, liveReviewReadyOf } from "./LiveReview.atoms.ts"
import { regionStateOf, reviewInputOf, reviewUntickedOf, shownDecisionsOf, whileCurrent } from "./ReviewDraft.atoms.ts"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"
import { isStoredAnswer } from "./values/StoredAnswer.value.ts"

/** The review of every row with the decisions shown: the same pure review the server runs at the confirm. */
export const reviewFor = ({ id, modeled }: { readonly id: ImportId; readonly modeled: boolean }) =>
  Atom.readable((get) => {
    const source = get(reviewInputOf(id))
    const saved = modeled ? AsyncResult.value(get(importReviewOf(id))) : O.none()
    const input = modeled
      ? O.map(O.all({ input: source, at: saved }), ({ input, at }) => ({
          ...input,
          choices: at.choices,
          storedItems: at.storedItems,
          createdIds: at.createdIds,
          suggestions: at.suggestions
        }))
      : source
    const decisions = get(modeled ? liveReviewDecisionsOf(id) : shownDecisionsOf(id))
    if (O.isNone(input) || O.isNone(decisions)) return O.none()
    const current = review({ ...input.value, decisions: decisions.value })
    const rows = readerRegionRows({ current, decisions: decisions.value, words: get(readerWording) })
    return O.some({
      current,
      rows: O.match(saved, {
        onNone: () => rows,
        onSome: ({ decisions, namesByChange }) => {
          const names: Readonly<Record<string, string>> = R.fromEntries(
            A.filterMap(
              decisions,
              Filter.fromPredicateOption(({ row, holds }) =>
                O.map(R.get(namesByChange, String(holds)), (name) => [row, name] as const)
              )
            )
          )
          return A.map(rows, (row) => ReviewRow.make({ ...row, decidedBy: R.get(names, row.id) }))
        }
      }),
      columns: readerColumns({
        columns: regionColumns(current.mapping, current.unusedColumns, input.value.table),
        words: get(readerWording),
        formatters: get(readerFormatters)
      })
    })
  })

export const currentReviewOf = perKey((id: ImportId) => reviewFor({ id, modeled: false }))
export const currentLiveReviewOf = perKey((id: ImportId) => reviewFor({ id, modeled: true }))

// What the region is given that never changes, each as the atom it takes.
export const kinds = Atom.map(readerWording, regionKindsFor)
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
export const ruleFixesShown = Atom.make(ruleFixes)
/** True while the person signed in may look at an import but not decide on it: the page's own rule, as an atom. */
export const lookingOnly = Atom.map(member, (signedIn) => !O.exists(signedIn, (actor) => hasRole(actor.role, "editor")))

const noRows: ReadonlyArray<ReviewRow> = []
const noColumns: ReadonlyArray<ReviewColumn> = []

/** The review's rows and columns as a region takes them: atoms it follows, empty until the review is worked out. */
export const rowsOf = perKey((id: ImportId) =>
  Atom.map(currentReviewOf(id), (worked) => O.match(worked, { onNone: () => noRows, onSome: (now) => now.rows }))
)
export const columnsOf = perKey((id: ImportId) =>
  Atom.map(currentReviewOf(id), (worked) => O.match(worked, { onNone: () => noColumns, onSome: (now) => now.columns }))
)

export const liveRowsOf = perKey((id: ImportId) =>
  Atom.map(currentLiveReviewOf(id), (worked) => O.match(worked, { onNone: () => noRows, onSome: (now) => now.rows }))
)
export const liveColumnsOf = perKey((id: ImportId) =>
  Atom.map(currentLiveReviewOf(id), (worked) =>
    O.match(worked, { onNone: () => noColumns, onSome: (now) => now.columns })
  )
)
export const modelBackedOf = perKey((id: ImportId) =>
  Atom.readable((get) => {
    const view = AsyncResult.value(get(importViewOf(id)))
    return O.exists(get.self<boolean>(), (wasModeled) => wasModeled) || O.exists(view, (read) => !read.legacyReview)
  })
)

export const noLiveReview = Atom.make(undefined)
export const noWaiting = Atom.make(0)

/** The check the region runs on a row as the person types: the review's own, for one row. */
export const modelLookingOnlyOf = perKey((id: ImportId) =>
  Atom.readable((get) => get(lookingOnly) || !get(liveReviewReadyOf(id)))
)

export const recheckOf = perKey((id: ImportId) =>
  Atom.readable((get) =>
    O.map(get(reviewInputOf(id)), (input) => {
      const check = recheckRow(input)
      const words = get(readerWording)
      return (asked: {
        readonly row: ReviewRow
        readonly cells: Readonly<Record<string, string>>
      }): O.Option<Problem> => {
        const problem = check({ id: asked.row.id, values: asked.cells })
        // The check knows the typed values and not the keep-or-replace answer: once that is given, what is still open
        // is what the review of every decision says (the row's own problem).
        const answered = O.exists(R.get(asked.cells, storedChoice), isStoredAnswer)
        if (O.exists(problem, (open) => ProblemKindId.is.Changed(open.kind)) && answered)
          return ReviewRow.problemOf(asked.row)
        // The check never asks keep-or-replace (`recheckRow`), so no stored values are named here.
        return O.map(problem, (problem) => readerRegionProblem({ problem, withoutRivals: false, stored: [], words }))
      }
    })
  )
)

/**
 * What the region drawn at one epoch of the draft is given. Each follows the review while that epoch is the draft's
 * and keeps its last value after, so a region about to be drawn again is not first handed the newer draft.
 */
export const regionGivenOf = perKey((id: ImportId) =>
  perKey((epoch: number) => ({
    rows: whileCurrent({ id, epoch, source: rowsOf(id) }),
    columns: whileCurrent({ id, epoch, source: columnsOf(id) }),
    recheck: whileCurrent({ id, epoch, source: recheckOf(id) }),
    decisions: regionStateOf(id)(epoch),
    unticked: reviewUntickedOf(id)(epoch)
  }))
)

/** How many lines of one kind are shown on one import's review, until it is left. */
export const linesShownOf = perKey((_key: string) => Atom.make(linesAtOnce))
