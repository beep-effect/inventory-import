/**
 * Animation frames owned by one atom: each frame asked for runs once, a frame later, while its owner lives, and is
 * cancelled with the owner. A focus move or a redraw queued just before a region unmounts never runs on the page it
 * left, nor on a region mounted after it under the same id.
 *
 * @packageDocumentation
 */

import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import type * as Atom from "effect/reactivity/Atom"

/**
 * Asks for `run` on the next frame, unless the owner has ended by then.
 *
 * @category models
 */
export type Frame = (run: () => void) => void

/**
 * The frame of one owner (the atom whose context is given): its pending frames are cancelled when it is disposed.
 *
 * @category constructors
 */
export const ownedFrames = (ctx: Atom.AtomContext): Frame => {
  const pending = MutableHashSet.empty<number>()
  let live = true
  ctx.addFinalizer(() => {
    live = false
    // Where frames cannot be cancelled (a test platform without them), `live` alone keeps a late frame from running.
    O.map(O.fromUndefinedOr(globalThis.cancelAnimationFrame), (cancel) => {
      for (const handle of pending) cancel(handle)
    })
    MutableHashSet.clear(pending)
  })
  return (run) => {
    if (!live) return
    const handle = requestAnimationFrame(() => {
      MutableHashSet.remove(pending, handle)
      if (live) run()
    })
    MutableHashSet.add(pending, handle)
  }
}
