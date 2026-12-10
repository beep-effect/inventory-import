/**
 * Gallery cases, their decision state and the atoms each review region follows.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Atom from "effect/reactivity/Atom"

import { proposing } from "@inventory/review/Draft/DraftStart.rules"
import type { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"
import { ProblemKind } from "@inventory/review/Region/values/ProblemKind.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import {
  columns,
  columnsUnmatched,
  guessedNameKind,
  makeRows,
  problemKinds,
  recheck,
  weakNameRows
} from "@inventory/review/fixtures/fabrication"
import { toast } from "@inventory/ui/components/toast"

import { readState } from "./ReviewGallery.browser.ts"
import { elsewhereKinds, elsewhereRows, monthColumns, monthRows, storedRows } from "./ReviewGallery.data.ts"
import { belowZero } from "./ReviewGallery.rules.ts"
import { GalleryState } from "./values/GalleryState.value.ts"
import { MonthCheck } from "./values/MonthCheck.value.ts"

/**
 * The item's own answer on each of its months: every record of its line goes. An atom, as the region takes it.
 *
 * @category properties
 */
export const leaveItemOut = Atom.make(
  O.some((row: ReviewRow) =>
    O.some({
      label: O.match(R.get(row.cells, "name"), {
        onNone: () => "Leave the item out, every month",
        onSome: (name) => `Leave ${name} out, every month`
      }),
      onSelect: () => toast(`Would leave every month of line ${row.line} out`)
    })
  )
)

/**
 * Which state the gallery shows, first from the address (`?state=`).
 *
 * @category properties
 */
export const galleryState = Atom.make<GalleryState>(readState())

/**
 * The made-up rows of the state shown, made once per state.
 *
 * @category properties
 */
export const galleryRows = Atom.map(galleryState, (state): ReadonlyArray<ReviewRow> =>
  GalleryState.matchOrElse(
    state,
    {
      empty: () => [],
      loading: () => [],
      error: () => [],
      parent: () => [],
      months: () => [],
      settled: () => storedRows,
      // Twelve clean rows and two with no name, each with a model's guess its guard rated low: typed, guess offered.
      weak: () => [...makeRows({ size: 12, clean: true }), ...weakNameRows]
    },
    () => [
      ...makeRows({
        size: GalleryState.is.big(state) ? 5000 : 178,
        clean: GalleryState.is.clear(state),
        withoutUnit: GalleryState.is.unmatched(state)
      }),
      ...(GalleryState.is.stored(state) ? storedRows : []),
      ...(GalleryState.is.elsewhere(state) ? elsewhereRows : [])
    ]
  )
)

// What the regions are given, as the atoms they follow.
/**
 * The columns available in the current example.
 *
 * @category properties
 */
export const galleryColumns = Atom.map(galleryState, (state) =>
  GalleryState.is.unmatched(state) ? columnsUnmatched : columns
)
/**
 * The fabrication fixture’s cell recheck.
 *
 * @category properties
 */
export const galleryRecheck = Atom.make(O.some(recheck))
/**
 * Kinds of problem that can appear in the selected example.
 *
 * @category properties
 */
export const galleryKinds = Atom.map(galleryState, (state): ReadonlyArray<ProblemKind> =>
  GalleryState.matchOrElse(
    state,
    { elsewhere: () => elsewhereKinds, weak: () => [...problemKinds, guessedNameKind] },
    () => problemKinds
  )
)
/**
 * Kinds of problem in the monthly stock example.
 *
 * @category properties
 */
export const monthKinds = Atom.make<ReadonlyArray<ProblemKind>>(problemKinds)
/**
 * Whether the selected example is read-only.
 *
 * @category properties
 */
export const galleryLooking = Atom.map(galleryState, GalleryState.is.readonly)
/**
 * Columns displayed by the monthly stock region.
 *
 * @category properties
 */
export const monthlyColumns = Atom.make(monthColumns)
/**
 * Stock records displayed by the monthly region.
 *
 * @category properties
 */
export const monthlyRows = Atom.make(monthRows)
/**
 * Rechecks a monthly record against its new or existing on-hand count.
 *
 * @category properties
 */
export const monthRecheck = Atom.make(
  O.some((asked: { readonly row: ReviewRow; readonly cells: Readonly<Record<string, string>> }) => {
    const check = MonthCheck.make(
      R.getSomes({
        month: R.get(asked.cells, "month"),
        onHand: O.orElse(R.get(asked.cells, "onHand"), () => R.get(asked.row.cells, "onHand"))
      })
    )
    return belowZero(check.onHand, check.month)
  })
)
/**
 * The monthly example’s decisions, including their undo history.
 *
 * @category properties
 */
export const monthDecisions = Atom.make(proposing(monthRows))

/** The decisions of the state shown: each state starts from its own rows' proposals, and keeps what was decided. */
const galleryHeld = Atom.make<O.Option<{ readonly of: GalleryState; readonly state: ReviewState }>>(O.none())
const galleryStart = Atom.map(galleryRows, proposing)
/**
 * The current case’s decisions, falling back to the starting proposals until a change is made.
 *
 * @category properties
 */
export const galleryDecisions = Atom.writable(
  (get): ReviewState => {
    const of = get(galleryState)
    const held = get(galleryHeld)
    return O.isSome(held) && held.value.of === of ? held.value.state : get(galleryStart)
  },
  (ctx, next: ReviewState) => ctx.set(galleryHeld, O.some({ of: ctx.get(galleryState), state: next }))
)
