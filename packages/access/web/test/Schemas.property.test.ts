/**
 * Generation checks for the access forms and the session data the shell reads.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { AddPersonForm } from "@inventory/access-web/AddPerson"
import { SessionView, StaleAnotherMember, StaleNoSession, StalePage } from "@inventory/access-web/Session"
import { SignInForm, SignUpForm } from "@inventory/access-web/SignInForm"

it("generates valid sign-in values", () => {
  new TestSchema.Asserts(SignInForm).arbitrary().verifyGeneration()
})

it("generates valid sign-up values", () => {
  new TestSchema.Asserts(SignUpForm).arbitrary().verifyGeneration()
})

it("generates valid Add person values", () => {
  new TestSchema.Asserts(AddPersonForm).arbitrary().verifyGeneration()
})

it("generates valid stale-page values for both causes", () => {
  new TestSchema.Asserts(StalePage).arbitrary().verifyGeneration()
  new TestSchema.Asserts(StaleNoSession).arbitrary().verifyGeneration()
  new TestSchema.Asserts(StaleAnotherMember).arbitrary().verifyGeneration()
})

it("generates valid session views", () => {
  new TestSchema.Asserts(SessionView).arbitrary().verifyGeneration()
})

it("documents the loading hint and the error independently of the answer", () => {
  const fields = SessionView.cases.loading.fields
  expect(S.resolveAnnotationsKey(fields.probablySignedOut)?.description).toContain("no record of being signed in")
  expect(S.resolveAnnotationsKey(fields.error)?.description).toContain("last answer retained on screen")
  expect(S.resolveAnnotationsKey(fields.organizations)?.description).toContain("No organizations")
})

it.effect("the loading view starts empty and still encodes all its keys", () =>
  new TestSchema.Asserts(SessionView)
    .encoding()
    .succeedEffect(SessionView.cases.loading.make({ probablySignedOut: true, error: O.none() }), {
      status: "loading",
      actor: null,
      email: null,
      features: null,
      organizations: [],
      probablySignedOut: true,
      error: null
    })
)

it("requires each empty loading-view field on the wire", () => {
  const read = S.decodeUnknownResult(SessionView)
  const common = { status: "loading", probablySignedOut: true, error: null }
  expect(Result.isFailure(read({ ...common, email: null, features: null, organizations: [] }))).toBe(true)
  expect(Result.isFailure(read({ ...common, actor: null, features: null, organizations: [] }))).toBe(true)
  expect(Result.isFailure(read({ ...common, actor: null, email: null, organizations: [] }))).toBe(true)
  expect(Result.isFailure(read({ ...common, actor: null, email: null, features: null }))).toBe(true)
})
