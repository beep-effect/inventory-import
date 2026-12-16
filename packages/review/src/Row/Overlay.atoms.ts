/**
 * What one overlay holds while it is drawn: whether it is open, whether it was ever opened, and whether a resting mouse opened it.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { refCallback } from "@beep/browser/Dom"

/**
 * What one overlay holds: open when nobody controls it, mounted once opened (so closing slides it away), whether a
 * resting mouse opened it.
 */
type OverlayHeld = {
  readonly open: boolean
  readonly opened: boolean
  readonly byHover: boolean
}
/**
 * Keeps the open state of one review overlay independent of the others.
 *
 * @category constants
 */
export const OverlayScope = ScopedAtom.make(() => {
  const held: OverlayHeld = { open: false, opened: false, byHover: false }
  const timer = MutableRef.make(0)
  const stopTimer = () => window.clearTimeout(MutableRef.get(timer))
  const hoverTrigger = refCallback<HTMLElement, undefined | (() => void)>((node) =>
    O.isSome(node) ? stopTimer : undefined
  )
  return Atom.make({ ...held, timer, stopTimer, hoverTrigger })
})
