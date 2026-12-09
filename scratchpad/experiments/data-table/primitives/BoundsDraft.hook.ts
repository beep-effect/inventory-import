/**
 * The two number boxes of a range filter while they are typed into, shared by the range filter and the slider's boxes.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"

import type { BoundsDraft } from "@inventory/ui/components/data-table/data-table-state"
import { boundsDraft, oneTimer } from "@inventory/ui/components/data-table/data-table-state"

// How long a box that cannot be read waits before its ring shows, so typing through a half-written number is quiet.
const INVALID_RING_DELAY_MS = 500

/**
 * The boxes' drafts of one filter on screen, and what changes them.
 *
 * @category models
 */
export interface BoundsDrafts extends BoundsDraft {
  /** Clears both drafts, so each box shows the filter's value again. */
  readonly clearDrafts: () => void
  /** Puts the text typed into one box, and gives both boxes' drafts as they are now. */
  readonly changeDraft: (...typed: readonly [index: 0 | 1, value: string]) => readonly [string | null, string | null]
  /** Shows the ring of a box that cannot be read after a delay, or hides it at once when the boxes read again. */
  readonly onInvalidChange: (isInvalid: boolean) => void
}

/**
 * What a box does with the text typed into it, by the box's index: the low box is 0, the high box 1.
 *
 * @category models
 */
export type DraftChange = {
  (value: string): (index: 0 | 1) => void
  (index: 0 | 1, value: string): void
}

/**
 * The drafts of one range filter's boxes, kept in atoms of this instance (its `useId`); the ring's delay is cleared
 * when the filter leaves.
 *
 * @category constructors
 */
export const useBoundsDraft = (instance: string): BoundsDrafts => {
  const [{ drafts, showInvalid }, setBounds] = useAtom(boundsDraft(instance))
  const invalidTimer = useAtomValue(oneTimer(instance))
  const setShowInvalid = (next: boolean) => setBounds((previous) => ({ ...previous, showInvalid: next }))
  return {
    drafts,
    showInvalid,
    clearDrafts: () => setBounds((previous) => ({ ...previous, drafts: [null, null] })),
    changeDraft: (index, value) => {
      const next: readonly [string | null, string | null] = index === 0 ? [value, drafts[1]] : [drafts[0], value]
      setBounds((previous) => ({ ...previous, drafts: next }))
      return next
    },
    onInvalidChange: (isInvalid) => {
      invalidTimer.cancel()
      if (!isInvalid) return setShowInvalid(false)
      if (showInvalid) return
      invalidTimer.start(() => setShowInvalid(true), INVALID_RING_DELAY_MS)
    }
  }
}
