/**
 * What a confirm would write over stored items, said beside a refusal for a changed item: each item's SKU, then every
 * value that differs as Items holds it now and as this file has it, so the person sees what they would replace before
 * they confirm again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Str from "effect/String"

import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { fieldLabels } from "@inventory/catalog-contract/values/Field.value"

/** A value as the person reads it in a sentence: in quotes, or "empty". */
const quoted = (value: string): string => (Str.isEmpty(value) ? "empty" : `“${value}”`)

/**
 * One stored item a confirm would replace, in words: its SKU, then each value that differs, as Items holds it and as
 * this file has it.
 *
 * @example replacingSentence({ sku: "SHH-9574", stored: [{ field: "name", stored: "Oak Foam Insert, edited", file: "Oak Foam Insert XL" }] })
 * // "SHH-9574: Name is “Oak Foam Insert, edited” in Items, “Oak Foam Insert XL” in this file"
 */
export const replacingSentence = (row: {
  readonly sku: string
  readonly stored: ReadonlyArray<{ readonly field: Field; readonly stored: string; readonly file: string }>
}): string =>
  `${row.sku}: ${A.join(
    A.map(
      row.stored,
      (difference) =>
        `${fieldLabels[difference.field]} is ${quoted(difference.stored)} in Items, ${quoted(difference.file)} in this file`
    ),
    "; "
  )}`
