/**
 * Shared counting for take-back history in the catalog stores.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

import type { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"

type TakeBackCounts = Pick<ImportEvent.TakenBack, "removed" | "restored" | "kept">

/**
 * Totals from every confirm reversed by one take-back.
 *
 * @category combinators
 */
export const takeBackCounts = (confirms: ReadonlyArray<TakeBackCounts>): TakeBackCounts =>
  A.reduce(confirms, { removed: 0, restored: 0, kept: 0 }, (total, confirm) => ({
    removed: total.removed + confirm.removed,
    restored: total.restored + confirm.restored,
    kept: total.kept + confirm.kept
  }))
