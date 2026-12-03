/**
 * Validation keeps a bounded prefix of public issue data.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { Issue, LocatedIssue, locatedIssues, maxRequestIssues, maxRequestRejectionBytes } from "@beep/locale/Issue"

it("generates valid check and leaf cases", () => {
  new TestSchema.Asserts(Issue).arbitrary().verifyGeneration()
  new TestSchema.Asserts(LocatedIssue).arbitrary().verifyGeneration()
})

it("omits further issues when multibyte paths reach the byte budget before the count limit", () => {
  const payload = R.fromEntries(
    A.makeBy(maxRequestIssues, (index) => [`${Str.repeat(100)("漢")}${index}`, "private rejected value"] as const)
  )
  const result = S.decodeUnknownResult(S.Record(S.String, S.Finite))(payload, { errors: "all" })
  const { issue } = result.pipe(Result.flip, Result.getOrThrow)
  const rejected = locatedIssues({ root: issue, slot: "payload" })
  const json = Result.getOrThrow(S.encodeResult(LocatedIssue.pipe(S.Array, S.fromJsonString))(rejected.errors))
  expect(rejected.more).toBe(true)
  expect(rejected.errors.length).toBeGreaterThan(0)
  expect(rejected.errors.length).toBeLessThan(maxRequestIssues)
  expect(new TextEncoder().encode(json).byteLength).toBeLessThanOrEqual(maxRequestRejectionBytes)
  expect(json).not.toContain("private rejected value")
})

it("returns a safe summary when the first path itself is oversized", () => {
  const key = Str.repeat(129)("x")
  const result = S.decodeUnknownResult(S.Record(S.String, S.Finite))({ [key]: "private rejected value" })
  const { issue } = result.pipe(Result.flip, Result.getOrThrow)
  expect(locatedIssues({ root: issue, slot: "payload" })).toEqual({
    errors: [LocatedIssue.make({ path: ["payload"], issue: Issue.cases.InvalidValue.make({}) })],
    more: true
  })
})
