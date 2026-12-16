/**
 * Writes harvested references back out at their spans, so a harvest property can parse the text it builds.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Str from "effect/String"

/**
 * Lays each harvested value out at its span: spaces up to its start, its keyword, then its issue numbers as `itemsOf`
 * spells them, right-aligned to its end.
 *
 * @category converting
 */
export const layoutHarvest: {
  <T extends { readonly keyword: string; readonly start: number; readonly end: number }>(
    itemsOf: (value: T) => string
  ): (values: ReadonlyArray<T>) => string
  <T extends { readonly keyword: string; readonly start: number; readonly end: number }>(
    values: ReadonlyArray<T>,
    itemsOf: (value: T) => string
  ): string
} = dual(
  2,
  <T extends { readonly keyword: string; readonly start: number; readonly end: number }>(
    values: ReadonlyArray<T>,
    itemsOf: (value: T) => string
  ): string => {
    let text = ""
    for (const value of values) {
      const items = itemsOf(value)
      text += Str.repeat(value.start - text.length)(" ")
      text += value.keyword + Str.repeat(value.end - value.start - value.keyword.length - items.length)(" ") + items
    }
    return text
  }
)
