/**
 * The live file-column choices and match callback for the active Match step, held in an atom so `MatchTableFileColumn`
 * cells can read them without React context or a cycle through `MatchTable.data.ts`.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { Field } from "@inventory/catalog-contract/values/Field.value"

/**
 * The live file-column choices and match callback provided by `MatchStep` to the table's File column cells.
 *
 * @category models
 */
export interface MatchControls {
  readonly table: StagedTable
  readonly disabled: boolean
  readonly onMatch: (input: { readonly field: Field; readonly column: O.Option<number> }) => void
}

/**
 * The active Match step's staged table and match callback, read by `MatchTableFileColumn` cells.
 *
 * @category constants
 */
export const matchControls = Atom.make<O.Option<MatchControls>>(O.none())
