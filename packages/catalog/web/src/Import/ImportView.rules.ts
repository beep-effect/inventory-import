/**
 * An import's view with some of its parts replaced. The rule this file protects: the copy is of the same class and is
 * not decoded again, since a view can hold thousands of stored items.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"

/**
 * A view with some of its parts replaced: a copy of the same class, not decoded again. The view was decoded when it
 * arrived and the parts come typed from another answer; a view can hold thousands of stored items.
 *
 * @category combinators
 */
export const viewWith: {
  (parts: Partial<ImportView>): (held: ImportView) => ImportView
  (held: ImportView, parts: Partial<ImportView>): ImportView
} = dual(2, (held: ImportView, parts: Partial<ImportView>): ImportView => {
  const copy: ImportView = Object.create(Object.getPrototypeOf(held))
  return Object.assign(copy, held, parts)
})
