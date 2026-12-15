/**
 * When an import's items have all arrived in the catalog, or all left it, as the import's status says: the moment the
 * Items page asks for its rows once more after a confirm or a take-back made in this tab.
 *
 * @packageDocumentation
 */

import * as ImportState from "@inventory/catalog-domain/Import/Import.state"

/**
 * Whether the items of the import's standing confirm are all written: a confirm stands, and `ItemsWritten` recorded its
 * items on the same change.
 *
 * **Details**
 *
 * The confirm is recorded first and its items are written after it, one by one (decisions 5 and 17), so a page asked
 * at the confirm can show part of them. `ItemsWritten` is the one event that says the last one is in: it moves
 * `writtenAt` to the confirm's change.
 *
 * **Example** (Items are written once `writtenAt` reaches the confirm)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import { itemsArrived } from "@inventory/catalog-web/Items/ItemsArrival.rules"
 *
 * const open = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 *
 * itemsArrived(ImportState.Open.make({ ...open, changes: 2, confirmedAt: 2 })) // => false
 * itemsArrived(ImportState.Open.make({ ...open, changes: 2, confirmedAt: 2, writtenAt: 2 })) // => true
 * ```
 *
 * @category predicates
 */
export const itemsArrived = (s: ImportState.State): boolean =>
  ImportState.confirmStands(s) &&
  !ImportState.State.guards.Unstaged(s) &&
  !ImportState.State.guards.Removed(s) &&
  s.writtenAt === s.confirmedAt

/**
 * Whether the items of the import's last take-back have all left: a take-back is recorded, no confirm stands since,
 * and `ItemsTakenBack` recorded its walk of the items.
 *
 * **Example** (Items have left once the take-back's walk is recorded)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import { itemsLeft } from "@inventory/catalog-web/Items/ItemsArrival.rules"
 *
 * const open = ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" })
 *
 * itemsLeft(ImportState.Open.make({ ...open, changes: 3, tookBackAt: 3 })) // => false
 * itemsLeft(ImportState.Open.make({ ...open, changes: 3, tookBackAt: 3, walkedAt: 3 })) // => true
 * ```
 *
 * @category predicates
 */
export const itemsLeft = (s: ImportState.State): boolean =>
  !ImportState.State.guards.Unstaged(s) &&
  !ImportState.State.guards.Removed(s) &&
  s.tookBackAt !== 0 &&
  !ImportState.confirmStands(s) &&
  !ImportState.itemsBeingTakenBack(s)
