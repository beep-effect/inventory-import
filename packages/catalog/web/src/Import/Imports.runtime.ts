/**
 * What one screen learned of an import, put in place for the next screen through the registry, which then does not
 * wait on a request. The rule this file protects: an answer never replaces a later one the tab already holds.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportPlace } from "@inventory/catalog-contract/Import/values/ImportPlace.value"
import { invalidate } from "@inventory/client/Api.runtime"

import { catalogKeys } from "../Catalog.data.ts"
import { expectItemsSettled } from "../Items/ItemsSettled.atoms.ts"
import { importViewOf } from "./ImportView.atoms.ts"
import { afterImportChange } from "./Imports.data.ts"

/**
 * Puts a view the server answered with in place, unless the one held is of a later place: two requests can answer in
 * the other order, and the earlier answer must not replace the later one.
 *
 * @category programs
 */
export const putView = (input: { readonly registry: AtomRegistry.AtomRegistry; readonly view: ImportView }): void => {
  const read = importViewOf(input.view.id)
  // Looked at without asking: a card's Continue must not start a request for the view it is about to give.
  if (O.exists(read.peek(input.registry), Order.isGreaterThan(ImportPlace.Order)(input.view))) return
  input.registry.set(read, input.view)
}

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
