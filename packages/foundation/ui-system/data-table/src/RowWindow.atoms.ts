/**
 * A long body's view of its frame: view state of the frame on screen, made once per frame, never written to the
 * address.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import { estimatedPitch } from "./RowWindow.rules.ts"
import { rowWindowKit } from "./RowWindow.runtime.ts"
import { ScrollBand } from "./values/RowWindow.value.ts"

/**
 * One drawn frame's window: the view in steps (the top of a frame as tall as a large screen until the region is
 * read) and the rows' heights (estimated until measured), and the ref its body takes to follow them.
 *
 * @category constants
 */
export const RowWindowScope = ScopedAtom.make(() => {
  const band = Atom.keepAlive(Atom.make(ScrollBand.make({ offset: 0, viewport: 1_200 })))
  const pitch = Atom.keepAlive(Atom.make(estimatedPitch))
  return Atom.keepAlive(Atom.readable((get) => rowWindowKit(get.registry, { band, pitch })))
})
