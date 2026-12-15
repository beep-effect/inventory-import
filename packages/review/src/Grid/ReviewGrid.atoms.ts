/**
 * One grid's atoms: made once from the region it is in, in the registry that first reads them. The grid's runtime
 * (`ReviewGrid.runtime.ts`) works them out.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import type { RegionTable } from "../Region/RegionTable.runtime.ts"
import type { Region } from "../Region/ReviewRegion.runtime.ts"
import { makeGrid } from "./ReviewGrid.runtime.ts"

/**
 * One grid's atoms and its virtual list, as an atom made in the registry that first reads it.
 *
 * @category constructors
 */
export const grid = (input: { readonly region: Region; readonly table: RegionTable }) =>
  Atom.readable((get) => makeGrid(input, get))

/**
 * One grid's atoms, made once from the region it is in: its parts and the region's footer read them from here.
 *
 * @category constants
 */
export const GridScope = ScopedAtom.make(grid)
