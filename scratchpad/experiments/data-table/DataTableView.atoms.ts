/**
 * How the items table is laid out, apart from the atoms the tests read: it opens at the page's width, which only a
 * browser knows.
 *
 * @packageDocumentation
 */
import * as Atom from "effect/reactivity/Atom"

import { contentWidth } from "@inventory/ui/ContentWidth.atoms"

import { itemsAround, itemsLayout } from "./DataTable.data.tsx"
import { initialView } from "./table/TableView.rules.ts"
import type { TableView } from "./table/TableView.ts"

/**
 * How the table is laid out: today's Items columns at their widths, the ones that do not fit the page when it opens
 * stepped aside (today's `fitting`, read once, as today's `firstFits`). A heading's Hide and the View list change it.
 */
export const tableView = Atom.writable(
  (get): TableView => initialView(itemsLayout, get.once(contentWidth), itemsAround),
  (ctx, next: TableView) => ctx.setSelf(next)
)
