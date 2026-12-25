/**
 * The checksum that moves over a store agrees with one worked out afresh at every place, for secrets of any length and
 * bytes of any value, and its number for a known text never changes: a fingerprint printed before must still find.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"

import { candidateOffsets, checksumOf } from "../src/RollingChecksum.rules.ts"

const bytesOf = (text: string) => new TextEncoder().encode(text)

/** Two thousand invented bytes of every value, with no short period. */
const store = Uint8Array.from({ length: 2000 }, (_, at) => (at * 167 + (at >>> 3) * 59 + (at >>> 7) * 13) & 255)

/** The same checksum by another way: whole numbers of any size, cut to 32 bits at each step, from the window's start. */
const afresh = (window: Uint8Array): number =>
  Number(
    A.reduce(A.fromIterable(window), 0n, (state, byte) => BigInt.asUintN(32, state * 0x5bd1e995n + BigInt(byte))) >> 16n
  )

describe("the rolling checksum", () => {
  it("keeps the numbers it gave before", () => {
    strictEqual(checksumOf(bytesOf("abcdefgh")), 0xdccc)
    strictEqual(checksumOf(bytesOf("invented-☃-secret")), 0x8c03)
  })

  it("finds the offsets that a checksum worked out afresh at each one finds", () => {
    for (const byteLength of [1, 8, 31, 32, 33, 1999, 2000]) {
      const every = A.range(0, store.length - byteLength)
      const numbers = A.map(every, (offset) => afresh(store.subarray(offset, offset + byteLength)))
      for (const planted of A.dedupe([0, every.length >>> 1, every.length - 1])) {
        const checksum = checksumOf(store.subarray(planted, planted + byteLength))
        const found = candidateOffsets({ bytes: store, byteLength, checksum })
        deepStrictEqual(
          found,
          A.filter(every, (offset) => numbers[offset] === checksum)
        )
        assertTrue(A.contains(found, planted))
      }
    }
  })

  it("finds nothing in bytes shorter than the secret", () => {
    deepStrictEqual(candidateOffsets({ bytes: store, byteLength: 2001, checksum: checksumOf(store) }), [])
    deepStrictEqual(candidateOffsets({ bytes: new Uint8Array(0), byteLength: 1, checksum: 0 }), [])
  })
})
