/**
 * A segment's stored bytes give back what was captured, whatever it held; a segment stored before compression opens as
 * it is; and a damaged frame opens as nothing, never as part of its text. Every byte here is invented.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { packSegment, unpackSegment } from "../src/SegmentBytes.rules.ts"

const bytesOf = (text: string) => new TextEncoder().encode(text)
const textOf = (bytes: Uint8Array) => new TextDecoder().decode(bytes)

describe("a segment's stored bytes", () => {
  it.prop("give back the text they were made from", [S.String], ([text]) => {
    assertSome(unpackSegment(packSegment(bytesOf(text))).pipe(O.map(textOf)), textOf(bytesOf(text)))
  })

  it("are a small part of a transcript that says the same thing at every turn", () => {
    const transcript = bytesOf(Str.repeat(`{"type":"user","message":{"content":"invented"}}\n`, 1000))
    assertTrue(packSegment(transcript).length * 20 < transcript.length)
  })

  it("open as they are when the segment was stored before compression", () => {
    const plain = `{"type":"user"}\n`
    assertSome(unpackSegment(bytesOf(plain)).pipe(O.map(textOf)), plain)
    assertSome(unpackSegment(new Uint8Array()).pipe(O.map((bytes) => bytes.length)), 0)
  })

  it("open as nothing when the frame is damaged", () => {
    const stored = packSegment(bytesOf(Str.repeat("invented line\n", 100)))
    assertNone(unpackSegment(stored.subarray(0, stored.length - 4)))
    expect(stored.length).toBeGreaterThan(4)
  })
})
