/**
 * Adapts review entries and scrollers to TanStack's virtualizer and computes the space around rendered rows.
 * An index can outlast its entry while the list changes, so a missing entry is an ordinary result.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import type { VirtualItem } from "@tanstack/react-virtual"

/** The entry at a virtual index, or none once the list no longer has it. */
const entry: {
  (index: number): <T>(entries: ReadonlyArray<T>) => O.Option<T>
  <T>(entries: ReadonlyArray<T>, index: number): O.Option<T>
} = dual(2, <T>(entries: ReadonlyArray<T>, index: number): O.Option<T> => O.fromUndefinedOr(entries[index]))

/** The space above and below the rendered items, in a list `total` pixels long. */
const padding: {
  (total: number): (items: ReadonlyArray<VirtualItem>) => { readonly top: number; readonly bottom: number }
  (items: ReadonlyArray<VirtualItem>, total: number): { readonly top: number; readonly bottom: number }
} = dual(2, (items: ReadonlyArray<VirtualItem>, total: number): { readonly top: number; readonly bottom: number } => ({
  top: items[0]?.start ?? 0,
  bottom: total - (items[items.length - 1]?.end ?? 0)
}))

/**
 * TanStack can name an index while the corresponding owned list is changing and requires a nullable scroller.
 *
 * @category constants
 */
export const TanStackVirtual = {
  entry,
  scroller: <T>(element: O.Option<T>): T | null => O.getOrNull(element),
  padding
}
