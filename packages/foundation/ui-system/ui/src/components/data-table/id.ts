import { dual } from "effect/Function"

const DEFAULT_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

interface GenerateIdOptions {
  alphabet?: string
  length?: number
}

export const generateId: {
  (inputOptions: GenerateIdOptions): (prefixOrOptions: string | GenerateIdOptions | undefined) => string
  (prefixOrOptions: string | GenerateIdOptions | undefined, inputOptions: GenerateIdOptions): string
} = dual(2, (prefixOrOptions: string | GenerateIdOptions | undefined, inputOptions: GenerateIdOptions): string => {
  const options = typeof prefixOrOptions === "object" ? prefixOrOptions : inputOptions

  const { alphabet = DEFAULT_ALPHABET, length = 12 } = options

  return Array.from({ length }, () => alphabet[(Math.random() * alphabet.length) | 0]).join("")
})
