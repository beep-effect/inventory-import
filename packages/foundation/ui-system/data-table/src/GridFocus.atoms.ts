/**
 * Which cell of a drawn table holds the grid's tab stop: view state of the frame on screen, made once per frame, never
 * written to the address.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { gridRegion } from "./GridRegion.runtime.ts"
import { GridState } from "./values/GridState.value.ts"

/**
 * One drawn frame's grid: its state (no stop until the table first draws, focus not in it) and what its scrolling
 * region takes to follow the keys and focus. Kept while the frame is on screen, so a key press reads and writes the
 * same stop.
 *
 * @category constants
 */
export const GridScope = ScopedAtom.make(() => {
  const state = Atom.keepAlive(Atom.make(GridState.make({ stop: O.none(), holding: false, pending: O.none() })))
  return Atom.keepAlive(Atom.readable((get) => gridRegion(get.registry, state)))
})
