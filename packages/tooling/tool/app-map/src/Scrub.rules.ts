/**
 * Compile value checks against literal bytes, percent-encoded bytes and base64 sextets at every byte alignment.
 * Partial sextets constrain only the bits belonging to the secret. Adjacent bytes can therefore have any value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Regex from "effect/RegExp"
import * as Str from "effect/String"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex } from "@noble/hashes/utils.js"

import * as Utf8 from "@beep/text/Utf8"

import { ScrubHit } from "./Scrub.schema.ts"

const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
const characters = (n: number) => (n === 62 ? "+-" : n === 63 ? "/_" : (alphabet[n] ?? ""))

const sextetPattern = ({ bytes, start }: { readonly bytes: Uint8Array; readonly start: number }): string => {
  let value = 0
  let mask = 0
  for (let bit = 0; bit < 6; bit++) {
    const offset = start + bit
    if (offset < 0 || offset >= bytes.length * 8) continue
    mask |= 1 << (5 - bit)
    value |= (((bytes[Math.floor(offset / 8)] ?? 0) >> (7 - (offset % 8))) & 1) << (5 - bit)
  }
  const options = A.flatMap(A.range(0, 63), (n) => ((n & mask) === value ? Str.split(characters(n), "") : []))
  return "(?:" + A.join(A.map(options, Regex.escape), "|") + ")"
}

const base64Pattern = ({ bytes, leading }: { readonly bytes: Uint8Array; readonly leading: number }): RegExp => {
  let pattern = ""
  for (let start = -leading; start < bytes.length * 8; start += 6) pattern += sextetPattern({ bytes, start })
  return new RegExp(pattern)
}

const hexDigit = (c: string) => (/[a-f]/.test(c) ? "[" + c + Str.toUpperCase(c) + "]" : c)
const encodedByte = (b: number) => {
  const hex = A.join(A.map(Str.split(Str.padStart(b.toString(16), 2, "0"), ""), hexDigit), "")
  const char = String.fromCharCode(b)
  const literal = /[A-Za-z0-9_.!~*'()-]/.test(char) ? "|" + Regex.escape(char) : b === 32 ? "|\\+" : ""
  return "(?:%" + hex + literal + ")"
}
const percentPattern = (bytes: Uint8Array) => new RegExp(A.join(A.map(A.fromIterable(bytes), encodedByte), ""))

/**
 * Return a verifier for all output slots without retaining session values on disk.
 *
 * @category constructors
 */
export const valueCheck = (secrets: ReadonlyArray<string>) => {
  const patterns = A.flatMap(A.dedupe(secrets), (secret) => {
    const bytes = new TextEncoder().encode(secret)
    if (Str.isEmpty(secret)) return []
    const digest = bytesToHex(sha256(bytes))
    const forms = [
      new RegExp(Regex.escape(secret)),
      percentPattern(bytes),
      ...A.map([0, 2, 4], (lead) => base64Pattern({ bytes, leading: lead }))
    ]
    return A.map(forms, (pattern) => ({ pattern, sha256: digest }))
  })
  return ({ file, text }: { readonly file: string; readonly text: string }): ScrubHit | undefined => {
    for (const { pattern, sha256 } of patterns) {
      const hit = pattern.exec(text)
      if (hit !== null) return ScrubHit.make({ file, offset: Utf8.byteLength(Str.slice(text, 0, hit.index)), sha256 })
    }
    return undefined
  }
}
