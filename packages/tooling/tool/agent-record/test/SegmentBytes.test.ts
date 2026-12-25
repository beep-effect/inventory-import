/**
 * A segment's stored bytes give back what was captured, whatever it held, and a segment stored before compression
 * opens as it is. A frame cut short or changed never opens as part of its text, or as another. Every byte here is
 * invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { packSegment, unpackChecked, unpackSegment } from "../src/SegmentBytes.rules.ts"

const bytesOf = (text: string) => new TextEncoder().encode(text)
const textOf = (bytes: Uint8Array) => new TextDecoder().decode(bytes)
const open = (input: { readonly stored: Uint8Array; readonly size: number }) =>
  unpackSegment({ stored: input.stored, size: ByteSize.bytes(input.size) })

/** Longer than the 128 KiB a frame's block holds, so a frame cut short still has whole blocks to give. */
const transcript = bytesOf(
  A.join(
    A.makeBy(12_000, (n) => `{"turn":${(n * 7919) % 10_007},"text":"invented"}\n`),
    ""
  )
)

describe("a segment's stored bytes", () => {
  it.prop("give back the text they were made from", [S.String], ([text]) => {
    const bytes = bytesOf(text)
    const stored = packSegment(bytes)
    assertSome(open({ stored, size: bytes.length }).pipe(O.map(textOf)), textOf(bytes))
    assertSome(unpackChecked(stored).pipe(O.map(textOf)), textOf(bytes))
  })

  it("are a small part of a transcript that says the same thing at every turn", () => {
    const repeated = bytesOf(Str.repeat(`{"type":"user","message":{"content":"invented"}}\n`, 1000))
    assertTrue(packSegment(repeated).length * 20 < repeated.length)
  })

  it("open as they are when the segment was stored before compression", () => {
    const plain = bytesOf(`{"type":"user"}\n`)
    assertSome(open({ stored: plain, size: plain.length }).pipe(O.map(textOf)), textOf(plain))
    assertSome(open({ stored: new Uint8Array(), size: 0 }).pipe(O.map((bytes) => bytes.length)), 0)
  })

  it("open as the captured file when that was itself a zstd file, stored before compression or after", () => {
    const file = packSegment(bytesOf(Str.repeat("invented\n", 100)))
    assertSome(open({ stored: file, size: file.length }).pipe(O.map(Eq.equals(file))), true)
    assertSome(open({ stored: packSegment(file), size: file.length }).pipe(O.map(Eq.equals(file))), true)
  })

  it("never open as part of their text when they were cut short", () => {
    const stored = packSegment(transcript)
    const cuts = A.makeBy(200, (n) => Math.floor((stored.length * n) / 200))
    const partial = A.filter([...cuts, stored.length - 4, stored.length - 1], (length) =>
      O.exists(
        open({ stored: stored.subarray(0, length), size: transcript.length }),
        (bytes) => !Eq.equals(bytes, transcript)
      )
    )
    deepStrictEqual(partial, [])
    assertNone(open({ stored: stored.subarray(0, Math.floor(stored.length / 2)), size: transcript.length }))
  })

  it("open as nothing when a byte of their text was changed", () => {
    const stored = Uint8Array.from(packSegment(transcript))
    const middle = Math.floor(stored.length / 2)
    stored.set([(stored[middle] ?? 0) ^ 1], middle)
    assertNone(open({ stored, size: transcript.length }))
  })
})
