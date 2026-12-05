/**
 * A column's width while a person sizes it: drawn as it moves, written to the view (and so the address) once, when the
 * drag or the arrow key ends, so the address is not replaced on every pointer move.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import type { DragFrame } from "./TableView.rules.ts"

/**
 * Where a drag began: the pointer's place, the column's drawn trailing edge then, and the frame it is drawn in.
 *
 * @category models
 */
export interface DragStart {
  readonly x: number
  readonly edge: number
  readonly frame: Omit<DragFrame, "own">
}

/**
 * A column being sized: its width now and when the gesture began, and, for a drag, where it began.
 *
 * @category models
 */
export interface ResizeDraft {
  readonly column: string
  readonly width: number
  readonly from: number
  readonly drag: O.Option<DragStart>
}

/**
 * The column being sized in a table, by the table's id; none while no column is.
 *
 * @category constructors
 */
export const resizeDraftOf = perKey((_table: string) => Atom.make<O.Option<ResizeDraft>>(O.none()))
