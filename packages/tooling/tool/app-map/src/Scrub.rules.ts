/**
 * Compile value checks against literal bytes, percent-encoded bytes and base64 sextets at every byte alignment.
 * Partial sextets constrain only the bits belonging to the secret. Adjacent bytes can therefore have any value.
 *
 * @packageDocumentation
 */

import { createHash } from "node:crypto"

import * as A from "effect/Array"
import * as Regex from "effect/RegExp"

import { ScrubHit } from "./Scrub.schema.ts"

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
const characters = (n: number) => (n === 62 ? "+-" : n === 63 ? "/_" : alphabet.charAt(n))
const base64Pattern = ({ bytes, leading }: { readonly bytes: Uint8Array; readonly leading: number }): RegExp => {
  // Bits are most significant first. Leading is the number of neighbouring bits in the first sextet.
  let pattern = ""
  for (let start = -leading; start < bytes.length * 8; start += 6) {
    let value = 0
    let mask = 0
    for (let bit = 0; bit < 6; bit++) {
      const offset = start + bit
      if (offset < 0 || offset >= bytes.length * 8) continue
      mask |= 1 << (5 - bit)
      value |= (((bytes[Math.floor(offset / 8)] ?? 0) >> (7 - (offset % 8))) & 1) << (5 - bit)
    }
    const options = A.flatMap(A.range(0, 63), (n) => ((n & mask) === value ? [...characters(n)] : []))
    pattern += options.length === 1 ? Regex.escape(options[0] ?? "") : "(?:" + options.map(Regex.escape).join("|") + ")"
  }
  return new RegExp(pattern)
}
const percentPattern = (bytes: Uint8Array) =>
  new RegExp(
    A.fromIterable(bytes)
      .map((b) => {
        const hex = b
          .toString(16)
          .padStart(2, "0")
          .replace(/[a-f]/g, (c) => "[" + c + c.toUpperCase() + "]")
        const char = String.fromCharCode(b)
        const literal = /[A-Za-z0-9_.!~*'()-]/.test(char) ? "|" + Regex.escape(char) : b === 32 ? "|\\+" : ""
        return "(?:%" + hex + literal + ")"
      })
      .join("")
  )

/** Return a verifier for all output slots without retaining session values on disk. */
export const valueCheck = (secrets: ReadonlyArray<string>) => {
  const patterns = A.flatMap(A.dedupe(secrets), (secret) => {
    const bytes = new TextEncoder().encode(secret)
    if (!bytes.length) return []
    const sha256 = createHash("sha256").update(bytes).digest("hex")
    const forms = [
      new RegExp(Regex.escape(secret)),
      percentPattern(bytes),
      ...A.map([0, 2, 4], (lead) => base64Pattern({ bytes, leading: lead }))
    ]
    return A.map(forms, (pattern) => ({ pattern, sha256 }))
  })
  return ({ file, text }: { readonly file: string; readonly text: string }): ScrubHit | undefined => {
    for (const { pattern, sha256 } of patterns) {
      const hit = pattern.exec(text)
      if (hit) return ScrubHit.make({ file, offset: Buffer.byteLength(text.slice(0, hit.index)), sha256 })
    }
    return undefined
  }
}
