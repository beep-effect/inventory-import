/**
 * The signing page's words for a cited source and its choice of retry: two citations of one file at one commit differ
 * by their spans, and Try again sends the ruling already signed only when it is the ruling pressed, so a lost answer
 * never asks for a second touch and another ruling's payload is never sent.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { Span } from "@inventory/knowledge-contract/values/Span.value"

import { keptToResend, pointerText } from "../../../src/web/Knowledge/Signing.rules.ts"

const commit = "0123456789abcdef0123456789abcdef01234567"

describe("pointerText", () => {
  it("names the lines of a file cited at a commit, counted from one", () => {
    const first = Pointer.cases.GitRange.make({
      commit,
      path: "docs/notes.md",
      span: Span.make({ unit: "Line", start: 0, end: 3 })
    })
    const second = Pointer.cases.GitRange.make({
      commit,
      path: "docs/notes.md",
      span: Span.make({ unit: "Line", start: 9, end: 12 })
    })
    expect(pointerText(first)).toBe("docs/notes.md, lines 1–3, at 0123456789ab")
    expect(pointerText(second)).toBe("docs/notes.md, lines 10–12, at 0123456789ab")
  })

  it("names the characters of a session segment", () => {
    const segment = Pointer.cases.SessionSegment.make({
      session: "s-1",
      span: Span.make({ unit: "CodePoint", start: 4, end: 20 })
    })
    expect(pointerText(segment)).toBe("Session s-1, characters 5–20")
  })
})

describe("keptToResend", () => {
  const kept = O.some({ commandId: "accept-1" })

  it("resends the ruling kept for the ruling pressed", () => {
    expect(keptToResend({ kept, commandId: "accept-1" })).toEqual(kept)
  })

  it("asks for a touch when what was kept is another ruling's", () => {
    expect(keptToResend({ kept, commandId: "accept-2" })).toEqual(O.none())
  })

  it("asks for a touch when nothing was signed", () => {
    expect(keptToResend({ kept: O.none<{ readonly commandId: string }>(), commandId: "accept-1" })).toEqual(O.none())
  })
})
