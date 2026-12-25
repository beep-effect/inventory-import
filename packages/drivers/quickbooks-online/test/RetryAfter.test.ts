/**
 * The wait a `Retry-After` header names, and that a malformed value names none, so the caller's own delay applies.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Duration from "effect/Duration"
import * as O from "effect/Option"
import * as Headers from "effect/http/Headers"

import { parseRetryAfter } from "../src/internal/faults.ts"

const nowMillis = Date.UTC(2026, 0, 5, 12, 0, 0)

const waitOf = (value: string) =>
  parseRetryAfter({ headers: Headers.fromInput({ "retry-after": value }), nowMillis }).pipe(O.map(Duration.toMillis))

describe("Retry-After", () => {
  it.each(["1.5", "-5", "+5", "", "soon"])("names no wait for the malformed value %j", (value) => {
    expect(waitOf(value)).toEqual(O.none())
  })

  it.each([
    ["whole seconds", "120", 120_000],
    ["zero seconds", "0", 0],
    ["a date to come", "Mon, 05 Jan 2026 12:00:30 GMT", 30_000],
    ["a date that has passed", "Mon, 05 Jan 2026 11:59:00 GMT", 0]
  ])("reads %s", (_, value, millis) => {
    expect(waitOf(value)).toEqual(O.some(millis))
  })

  it("names no wait when the header is absent", () => {
    expect(parseRetryAfter({ headers: Headers.empty, nowMillis })).toEqual(O.none())
  })
})
