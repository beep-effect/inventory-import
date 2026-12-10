/**
 * The two number boxes of a range filter while they are typed into, shared by the filter menu's range boxes and the
 * slider filter's boxes: what each box shows, and the ring a box that cannot be read gets after half a second.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"

import { oneTimer } from "@inventory/ui/components/data-table/data-table-state"

import { boundsDraftOf } from "./DataTableSliderFilter.atoms.ts"
import { BoundsDraft, RangeBoxText } from "./values/BoundsDraft.value.ts"

// How long a box that cannot be read waits before its ring shows, so typing through a half-written number is quiet.
const INVALID_RING_DELAY_MS = 500

/**
 * What the two boxes of a range filter show: the low box and the high box.
 *
 * @category models
 */
export interface RangeBoxes {
  readonly start: RangeBoxText
  readonly end: RangeBoxText
}

/**
 * The boxes of one range filter on screen, and what changes them.
 *
 * @category models
 */
export interface BoundsBoxes {
  /** What each box shows now, and whether the boxes are marked as unreadable. */
  readonly draft: BoundsDraft
  /** Whether either box holds typed text not yet committed. */
  readonly typing: boolean
  /** Puts the text typed into one box (the low box is 0, the high box 1), and gives both boxes as they are then. */
  readonly typeInto: (typed: { readonly index: 0 | 1; readonly text: string }) => RangeBoxes
  /** Settles both boxes, so each shows the filter's value again, and hides the ring at once. */
  readonly settle: () => void
  /** Shows the ring of a box that cannot be read after a delay, or hides it at once when the boxes read again. */
  readonly onInvalidChange: (isInvalid: boolean) => void
}

/**
 * The boxes of one range filter, kept in atoms of this filter's own (its `useId`); the ring's delay is cleared when
 * the filter leaves.
 *
 * @category constructors
 */
export const useBoundsDraft = (instance: string): BoundsBoxes => {
  const [draft, setDraft] = useAtom(boundsDraftOf(instance))
  const invalidTimer = useAtomValue(oneTimer(instance))
  const setShowInvalid = (next: boolean) =>
    setDraft((previous) => BoundsDraft.make({ start: previous.start, end: previous.end, showInvalid: next }))
  const onInvalidChange = (isInvalid: boolean) => {
    invalidTimer.cancel()
    if (!isInvalid) {
      setShowInvalid(false)
      return
    }
    if (draft.showInvalid) return
    invalidTimer.start(() => setShowInvalid(true), INVALID_RING_DELAY_MS)
  }
  return {
    draft,
    typing: RangeBoxText.guards.Typed(draft.start) || RangeBoxText.guards.Typed(draft.end),
    typeInto: ({ index, text }) => {
      const typed = RangeBoxText.cases.Typed.make({ text })
      const boxes = index === 0 ? { start: typed, end: draft.end } : { start: draft.start, end: typed }
      setDraft((previous) =>
        BoundsDraft.make({ start: boxes.start, end: boxes.end, showInvalid: previous.showInvalid })
      )
      return boxes
    },
    settle: () => {
      invalidTimer.cancel()
      const settled = RangeBoxText.cases.Settled.make({})
      setDraft(BoundsDraft.make({ start: settled, end: settled, showInvalid: false }))
    },
    onInvalidChange
  }
}
