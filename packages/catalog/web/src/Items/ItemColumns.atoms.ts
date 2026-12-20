/**
 * The Items table reads its facets and keeps each column while the filter choices change.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"

import { answerOf } from "@inventory/client/Api.atoms"
import { member } from "@inventory/client/Member.atoms"
import { untilCaughtUp } from "@inventory/client/Optimistic.atoms"
import { contentWidth, isNarrow } from "@inventory/ui/ContentWidth.atoms"

import { keptVisibility } from "../Assistant/Conversation.browser.ts"
import { catalogKeys } from "../Catalog.data.ts"
import { catalogModel } from "../Catalog.runtime.ts"
import { editorColumns, viewerColumns } from "./ItemColumns.data.ts"
import { categoryLabel, fitting, itemsCatalog, options, withFilterValues } from "./ItemColumns.rules.ts"

/**
 * What the filters offer (each column's values, the range of numbers) and how many items there are in all.
 *
 * @category constants
 */
export const itemFacets = catalogModel.queried(
  (client, _get, atLeast) => client.ItemFacets({}, { atLeast }).pipe(untilCaughtUp),
  { keep: "Unwatched", reactivityKeys: catalogKeys.itemFacets }
)
/**
 * The filters' values alone: the same object while the server answers the same, however often it is asked. The
 * columns are built from this and not from the read, which changes twice every time it is asked again.
 */
const itemFacetValues = answerOf(itemFacets)
/**
 * The table's columns for an editor or a viewer, with the Filter menu's values of the answer held: the same array
 * while the answer is, and the same cells whatever it says.
 *
 * @category constructors
 */
export const itemColumnsOf = perKey((canImport: boolean) =>
  Atom.readable((get) => withFilterValues(canImport ? editorColumns : viewerColumns, get(itemFacetValues)))
)

/**
 * What the two toolbar filters offer, Category and UoM: the organization's values with how many items have each.
 *
 * @category constants
 */
export const quickFilterOptions = Atom.readable((get) => {
  const found = get(itemFacetValues)
  return {
    category: found.pipe(
      O.map((facets) => facets.category),
      options(categoryLabel)
    ),
    uom: found.pipe(
      O.map((facets) => facets.uom),
      options(identity)
    )
  }
})
/**
 * What the assistant knows of the columns, built from the filters' values.
 *
 * @category constants
 */
export const columnCatalog = Atom.readable((get) => itemsCatalog(get(itemFacetValues)))

/**
 * The columns shown when the page opens: the ones it has room for; on a phone, all of them (cards). Once per visit.
 *
 * @category constants
 */
export const firstFits = Atom.readable((get) => (get.once(isNarrow) ? {} : fitting(get.once(contentWidth))))

/**
 * Columns the assistant hid or showed, kept for the person in this organization: read once per visit.
 *
 * @category constants
 */
export const keptColumns = Atom.readable((get) =>
  keptVisibility(
    "Items",
    O.map(get(member), (who) => ({ organizationId: who.organizationId, memberId: who.id }))
  )
)
