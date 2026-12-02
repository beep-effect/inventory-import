/**
 * What a region has once its table exists, as an atom: made once from the table the region was first drawn with.
 * The table's runtime (`RegionTable.runtime.ts`) works it out. Moved from the root's `ReviewRegion.atoms.ts`.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Atom from "effect/reactivity/Atom"

import type { Table } from "@tanstack/react-table"

import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"

import type { RowView } from "../Draft/values/RowView.value.ts"
import { makeRegionTable } from "./RegionTable.runtime.ts"
import type { Region } from "./ReviewRegion.runtime.ts"

/** What a region has once its table exists, as an atom made in the registry that first reads it. */
export const regionTable = (input: { readonly region: Region; readonly table: Table<DataTableFeatures, RowView> }) =>
  Atom.readable((get) => makeRegionTable(input, get))

/** What a region has once its table exists, made once from the table the region was first drawn with. */
export const TableScope = ScopedAtom.make(regionTable)
