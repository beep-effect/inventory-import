/**
 * What one screen learned of an import, put in place for the next screen through the registry, which then does not
 * wait on a request. The rule this file protects: an answer never replaces a later one the tab already holds.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { invalidate } from "@inventory/client/Api.runtime"

import { catalogKeys } from "../Catalog.data.ts"
import { followItemsArriving } from "../Items/ItemsArrival.atoms.ts"
import { importViewOf } from "./ImportView.atoms.ts"
import { afterImportChange } from "./Imports.data.ts"

/**
 * Puts a view the server answered with in place, unless the one held is of a later revision: two requests can answer
 * in the other order, and the earlier answer must not replace the later one.
 *
 * @category programs
 */
export const putView = (input: { readonly registry: AtomRegistry.AtomRegistry; readonly view: ImportView }): void => {
  const read = importViewOf(input.view.id)
  // Looked at without asking: a card's Continue must not start a request for the view it is about to give.
  if (O.exists(read.peek(input.registry), (now) => now.revision > input.view.revision)) return
  input.registry.set(read, input.view)
}

/**
 * A confirm the server made (the review's draft sends it): the import's new view, with the result, is put in place at
 * once, and what the confirm wrote is asked for again, and the Items page once more when the import's last item is
 * written (`followItemsArriving`).
 *
 * @category programs
 */
export const putConfirmed = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly view: ImportView
}): void => {
  input.registry.set(importViewOf(input.view.id), input.view)
  invalidate([...afterImportChange, ...catalogKeys.items, ...catalogKeys.itemFacets, ...catalogKeys.changes])
  followItemsArriving(input)
}
