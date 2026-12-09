/**
 * The grey line under the Items title: the count and how the rows are ordered.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { PageHeaderLine } from "@inventory/ui/PageHeader.component"

import { countSentence } from "./ItemsPage.rules.ts"

/**
 * The items the page found and there are, once known; whether nothing will come (the page failed or was not asked);
 * whether the rows are best matches first; and how many words a long search left out.
 *
 * @category models
 */
export type ItemsPageLineProps = {
  readonly total: O.Option<number>
  readonly all: O.Option<number>
  readonly quiet: boolean
  readonly bestFirst: boolean
  readonly leftOut: number
}

/**
 * The header's line: a bar of its own height while the count is on its way, nothing once the page failed.
 *
 * @category constructors
 */
export function ItemsPageLine(props: ItemsPageLineProps) {
  return O.match(props.total, {
    onNone: () => (props.quiet ? null : <PageHeaderLine loading />),
    onSome: (total) => (
      <PageHeaderLine>
        {countSentence({ total, all: props.all, bestFirst: props.bestFirst, leftOut: props.leftOut })}
      </PageHeaderLine>
    )
  })
}
