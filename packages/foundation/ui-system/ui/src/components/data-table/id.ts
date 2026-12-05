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
 * Generate a random identifier using the supplied alphabet, length and optional prefix.
 *
 * @category programs
 */
export const generateId: {
  (inputOptions: GenerateIdOptions): (prefixOrOptions: string | GenerateIdOptions | undefined) => string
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
