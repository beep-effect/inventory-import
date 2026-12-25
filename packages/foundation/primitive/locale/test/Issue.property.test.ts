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
  const json = Result.getOrThrow(LocatedIssue.Collection.FromJson.encodeResult(rejected.errors))
  expect(rejected.more).toBe(true)
  expect(rejected.errors.length).toBeGreaterThan(0)
  expect(rejected.errors.length).toBeLessThan(maxRequestIssues)
  expect(new TextEncoder().encode(json).byteLength).toBeLessThanOrEqual(maxRequestRejectionBytes)
  expect(json).not.toContain("private rejected value")
})

it("answers a key the struct does not know with the check the struct names, and with a plain leaf where it names none", () => {
  const named = Issue.cases.Check.make({
    id: "example/onlyPathAndIssue",
    payload: { message: "Send only `path` and `issue`." }
  })
  const input = { path: ["payload"], issue: { _tag: "MissingKey" }, note: "private rejected value" }
  const refusalOf = (schema: S.Codec<LocatedIssue, LocatedIssue.Encoded>) => {
    const result = S.decodeUnknownResult(schema)(input, { errors: "all", onExcessProperty: "error" })
    const { issue } = result.pipe(Result.flip, Result.getOrThrow)
    return locatedIssues({ root: issue, slot: "payload" })
  }
  expect(refusalOf(LocatedIssue.annotate({ requestIssue: named }))).toEqual({
    errors: [LocatedIssue.make({ path: ["payload", "note"], issue: named })],
    more: false
  })
  expect(refusalOf(LocatedIssue)).toEqual({
    errors: [LocatedIssue.make({ path: ["payload", "note"], issue: Issue.cases.UnexpectedKey.make({}) })],
    more: false
  })
})

it("returns a safe summary when the first path itself is oversized", () => {
  const key = Str.repeat(129)("x")
  const result = S.decodeUnknownResult(S.Record(S.String, S.Finite))(R.singleton(key, "private rejected value"))
  const { issue } = result.pipe(Result.flip, Result.getOrThrow)
  expect(locatedIssues({ root: issue, slot: "payload" })).toEqual({
    errors: [LocatedIssue.make({ path: ["payload"], issue: Issue.cases.InvalidValue.make({}) })],
    more: true
  })
})
