/**
 * The words a count is said with, written once: every sentence of the model that names how many of something there are
 * reads the same way.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

/**
 * A count with its noun, singular for one and plural for every other number, nought included.
 *
 * @category formatting
 */
export const plural: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Use the plural for zero rows)
   *
   * ```ts
   * import { plural } from "@inventory/catalog-domain/Words.rules"
   *
   * plural("row", "rows")(0)
   * // => "0 rows"
   * ```
   */
  (one: string, many: string): (n: number) => string
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Use the singular for one row)
   *
   * ```ts
   * import { plural } from "@inventory/catalog-domain/Words.rules"
   *
   * plural(1, "row", "rows")
   * // => "1 row"
   * ```
   */
  (n: number, one: string, many: string): string
} = dual(3, (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`)

/**
 * The sentences sent to an organization's team channel.
 *
 * **Details**
 *
 * An import that is in uses the number of items created plus the number updated. Take-back uses the number of items in the import
 * being taken back, including any the take-back kept because they had changed.
 *
 * @see {@link plural} for how item counts are written
 * @category constants
 */
export const teamChannelWords = {
  confirmed: (input: {
    readonly name: string
    readonly created: number
    readonly updated: number
    readonly notImported: number
  }): string =>
    `${input.name} imported ${plural(input.created + input.updated, "item", "items")}: ${input.updated} changed, ${input.notImported} left out.`,
  takenBack: (input: { readonly name: string; readonly items: number }): string =>
    `${input.name} took back an import of ${plural(input.items, "item", "items")}.`
}
