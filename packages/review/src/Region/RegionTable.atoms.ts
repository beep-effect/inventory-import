/**
 * What a region has once its table exists, as an atom: made once from the table the region was first drawn with.
 * The table's runtime (`RegionTable.runtime.ts`) works it out. Moved from the root's `ReviewRegion.atoms.ts`.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import type { RegionTableInput } from "./RegionTable.runtime.ts"
import { makeRegionTable } from "./RegionTable.runtime.ts"

/**
 * What a region has once its table exists, as an atom made in the registry that first reads it.
 *
 * @category constructors
 */
export const regionTable = (input: RegionTableInput) => Atom.readable((get) => makeRegionTable(input, get))

/**
 * What a region has once its table exists, made once from the table the region was first drawn with.
 *
 * @category constants
 */
export const TableScope = ScopedAtom.make(regionTable)
