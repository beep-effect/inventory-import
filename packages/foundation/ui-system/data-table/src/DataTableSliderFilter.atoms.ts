/**
 * The number filter's atom: the range of the column's values as one filter on screen keeps it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

/**
 * The range of the column's values as the filter keeps it: read again and kept each time the filter opens, and read
 * as the filter is drawn until it first opens (today's keeps it the same way). Made for each filter (its `useId`).
 *
 * @category atoms
 */
export const facetedRangeOf = perKey((_instance: string) =>
  Atom.make<O.Option<O.Option<readonly [number, number]>>>(O.none())
)
