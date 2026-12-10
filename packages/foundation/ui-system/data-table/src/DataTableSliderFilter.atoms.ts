/**
 * The number filters' atoms: the range of the column's values as one slider filter keeps it, and the two boxes of one
 * range filter while they are typed in.
 *
 * @packageDocumentation
 */

import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { BoundsDraft } from "./values/BoundsDraft.value.ts"
import { KeptBounds } from "./values/KeptBounds.value.ts"

/**
 * The range of the column's values as the filter keeps it: read again and kept each time the filter opens, and read
 * as the filter is drawn until it first opens (today's keeps it the same way). Made for each filter (its `useId`).
 *
 * @category constructors
 */
export const facetedRangeOf = perKey((_instance: string) => Atom.make<KeptBounds>(KeptBounds.cases.Unopened.make({})))

/**
 * The two boxes of one range filter on screen (the slider's or the filter menu's): what each shows, and whether they
 * are marked as unreadable. Made for each filter (its `useId`).
 *
 * @category constructors
 */
export const boundsDraftOf = perKey((_instance: string) => Atom.make<BoundsDraft>(BoundsDraft.make({})))
