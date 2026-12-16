import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Random from "effect/Random"

import { pageRuntime } from "@beep/browser/PageRuntime"

const DEFAULT_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

interface GenerateIdOptions {
  alphabet?: string
  length?: number
}

/**
 * Generate a random identifier using the selected alphabet and length.
 *
 * @category programs
 */
export const generateId: {
  /**
   * Data-last. Choosing a fixed identifier length.
   *
   * **Example** (Choosing a fixed identifier length)
   *
   * ```ts
   * import { generateId } from "@inventory/ui/components/data-table/id"
   *
   * generateId({ length: 5 })(undefined).length // => 5
   * ```
   */
  (inputOptions: GenerateIdOptions): (prefixOrOptions: string | GenerateIdOptions | undefined) => string
  /**
   * Data-first. Restricting an identifier to a supplied alphabet.
   *
   * **Example** (Restricting an identifier to a supplied alphabet)
   *
   * ```ts
   * import { generateId } from "@inventory/ui/components/data-table/id"
   *
   * generateId(undefined, { alphabet: "X", length: 3 }) // => "XXX"
   * ```
   */
  (prefixOrOptions: string | GenerateIdOptions | undefined, inputOptions: GenerateIdOptions): string
} = dual(2, (prefixOrOptions: string | GenerateIdOptions | undefined, inputOptions: GenerateIdOptions): string => {
  const options = typeof prefixOrOptions === "object" ? prefixOrOptions : inputOptions

  const { alphabet = DEFAULT_ALPHABET, length = 12 } = options

  const draws = pageRuntime().runSync(Random.next.pipe(Effect.replicateEffect(length)))
  return A.join(
    A.map(draws, (draw) => alphabet[(draw * alphabet.length) | 0] ?? ""),
    ""
  )
})
