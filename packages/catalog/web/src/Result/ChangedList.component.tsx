/**
 * Items kept because someone changed them after the import.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import type { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { Code } from "@inventory/ui/Code.component"
import { whenShort } from "@inventory/ui/Dates.rules"

/**
 * The item whose changes are described.
 *
 * @category models
 */
export type ChangedListItemProps = { readonly item: ChangedItem }

/**
 * The items to show and their total, including any beyond the list.
 *
 * @category models
 */
export type ChangedListProps = { readonly items: ReadonlyArray<ChangedItem>; readonly count: number }

/**
 * An item someone changed, in words: its SKU and name, who changed it and when.
 *
 * @category constructors
 */
export function ChangedListItem(props: ChangedListItemProps) {
  // Read where the line is drawn: the take-back dialog's lines are drawn when it opens, which may be long after the page.
  const registry = useAtomValue(registryOf)
  return (
    <>
      <Code>{props.item.sku}</Code> {props.item.name}
      {O.match(props.item.changedBy, { onNone: () => ", changed since", onSome: (who) => `, changed by ${who}` })}
      {/* The moment is said when it was stored. */}
      {O.match(props.item.changedAt, { onNone: () => "", onSome: (at) => ` on ${whenShort(at, apiNow(registry))}` })}
    </>
  )
}

/**
 * The items named one after another, and how many more there are than the list shows.
 *
 * @category constructors
 */
export function ChangedList(props: ChangedListProps) {
  return (
    <ul className="mt-1 flex flex-col gap-0.5">
      {A.map(props.items, (item) => (
        <li key={item.sku}>
          <ChangedListItem item={item} />
        </li>
      ))}
      {props.count > props.items.length ? <li>and {props.count - props.items.length} more</li> : null}
    </ul>
  )
}
