/**
 * What a confirm answered, put in place for the next screen through the registry, which then does not wait on a
 * request. The rule this file protects: what the confirm wrote is asked for again, and only its own view is given.
 *
 * @packageDocumentation
 */

import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { invalidate } from "@inventory/client/Api.runtime"

import { catalogKeys } from "../Catalog.data.ts"
import { expectItemsSettled } from "../Items/ItemsSettled.atoms.ts"
import { importViewOf } from "./ImportView.atoms.ts"
import { afterImportChange } from "./Imports.data.ts"

/**
 * A confirm the server made (the review's draft sends it): the import's new view, with the result, is put in place at
 * once, and what the confirm wrote is asked for again. The items are written over the following moments: an open Items
 * page asks once more when the last one is (`itemsSettledFollowed`).
 *
 * @category programs
 */
export const putConfirmed = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly view: ImportView
}): void => {
  input.registry.set(importViewOf(input.view.id), input.view)
  invalidate([...afterImportChange, ...catalogKeys.items, ...catalogKeys.itemFacets, ...catalogKeys.changes])
  expectItemsSettled(input.registry)
}
