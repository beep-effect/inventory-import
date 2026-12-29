/**
 * When a copy of the inventory may be called complete.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import type { SourceCut } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"

import { Reconciled } from "./values/Reconciled.value.ts"

const compared = ({
  inventory,
  copy
}: {
  readonly inventory: SourceCut
  readonly copy: CoverageMarker
}): Reconciled => {
  if (inventory.source !== copy.cut.source) {
    return Reconciled.cases.Differs.make({})
  }
  if (inventory.position !== copy.cut.position) {
    return Reconciled.cases.Lagging.make({})
  }
  return inventory.count === copy.cut.count && inventory.digest === copy.cut.digest
    ? Reconciled.cases.Matches.make({ marker: copy })
    : Reconciled.cases.Differs.make({})
}

/**
 * Compares what the inventory held with what the copy holds
 *
 * **Details**
 *
 * The source comes first: positions of two logs say nothing about each other. Two sides at different positions are
 * not compared further, because the copy may only be waiting for a change.
 *
 * @category getters
 */
export const reconcile = (sides: {
  readonly inventory: O.Option<SourceCut>
  readonly copy: O.Option<CoverageMarker>
}): Reconciled =>
  O.match(O.all(sides), {
    onNone: () => Reconciled.cases.Absent.make({}),
    onSome: compared
  })
