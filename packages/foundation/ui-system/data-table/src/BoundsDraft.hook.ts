/**
 * The two number boxes of a range filter while they are typed into, shared by the filter menu's range boxes and the
 * slider filter's boxes: what each box shows, and the ring a box that cannot be read gets after half a second.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import { dual } from "effect/Function"

import { oneTimer } from "@inventory/ui/components/data-table/data-table-state"

import { boundsDraftOf } from "./DataTableSliderFilter.atoms.ts"
import type { RangeBoxText } from "./values/BoundsDraft.value.ts"
import { BoundsDraft } from "./values/BoundsDraft.value.ts"

// How long a box that cannot be read waits before its ring shows, so typing through a half-written number is quiet.
const INVALID_RING_DELAY_MS = 500

/**
 * The boxes of one range filter on screen, and what changes them.
 *
 * @category models
 */
export interface BoundsBoxes {
  /** What each box shows now, and whether the boxes are marked as unreadable. */
  readonly draft: BoundsDraft
  /** Puts what the two boxes show, keeping their mark. */
  readonly setBoxes: {
    /**
     * Data-last: the high box first, for the low box given after.
     *
     * **Example** (Settling both boxes)
     *
     * ```ts
     * import { dual } from "effect/Function"
     * import { RangeBoxText } from "@inventory/data-table/values/BoundsDraft.value"
     *
     * // A stand-in for the hook's boxes, which only a mounted filter holds.
     * const boxes: {
     *   readonly setBoxes: {
     *     (end: RangeBoxText): (start: RangeBoxText) => void
     *     (start: RangeBoxText, end: RangeBoxText): void
     *   }
     * } = { setBoxes: dual(2, (_start: RangeBoxText, _end: RangeBoxText): void => undefined) }
     * boxes.setBoxes(RangeBoxText.cases.Settled.make({}))(RangeBoxText.cases.Settled.make({}))
     * ```
     */
    (end: RangeBoxText): (start: RangeBoxText) => void
    /**
     * Data-first: the low box and the high box.
     *
     * **Example** (Settling both boxes)
     *
     * ```ts
     * import { dual } from "effect/Function"
     * import { RangeBoxText } from "@inventory/data-table/values/BoundsDraft.value"
     *
     * // A stand-in for the hook's boxes, which only a mounted filter holds.
     * const boxes: {
     *   readonly setBoxes: {
     *     (end: RangeBoxText): (start: RangeBoxText) => void
     *     (start: RangeBoxText, end: RangeBoxText): void
     *   }
     * } = { setBoxes: dual(2, (_start: RangeBoxText, _end: RangeBoxText): void => undefined) }
     * boxes.setBoxes(RangeBoxText.cases.Settled.make({}), RangeBoxText.cases.Settled.make({}))
     * ```
     */
    (start: RangeBoxText, end: RangeBoxText): void
  }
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
  return {
    draft,
    setBoxes: dual(2, (start: RangeBoxText, end: RangeBoxText): void =>
      setDraft((previous) => BoundsDraft.make({ start, end, showInvalid: previous.showInvalid }))
    ),
    onInvalidChange: (isInvalid) => {
      invalidTimer.cancel()
      if (!isInvalid) {
        setShowInvalid(false)
        return
      }
      if (draft.showInvalid) return
      invalidTimer.start(() => setShowInvalid(true), INVALID_RING_DELAY_MS)
    }
  }
}
