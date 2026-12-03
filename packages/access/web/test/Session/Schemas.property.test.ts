/**
 * Generation checks for the access forms and the session data the shell reads.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as TestSchema from "effect/testing/TestSchema"

import { AddPerson } from "@inventory/access-contract/People/People.payload"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { AccessClient } from "@inventory/access-web/Access.runtime"
import { PersonRow } from "@inventory/access-web/People/values/PersonRow.value"
import { RoleChange } from "@inventory/access-web/People/values/RoleChange.value"
import { SwitchRefused } from "@inventory/access-web/Session/Session.atoms"
import { SessionUnreadable } from "@inventory/access-web/Session/Session.runtime"
import { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import { StaleAnotherMember } from "@inventory/access-web/Session/values/StaleAnotherMember.value"
import { StaleNoSession } from "@inventory/access-web/Session/values/StaleNoSession.value"
import { StalePage } from "@inventory/access-web/Session/values/StalePage.value"
import { organizationSlugCodecs } from "@inventory/access-web/SignIn/OrganizationSlug.browser"
import { ShownForm } from "@inventory/access-web/SignIn/values/ShownForm.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { AddPersonForm } from "../../src/People/AddPerson.form.ts"
import { SignInForm, SignInRefused, SignUpFieldRefused, SignUpForm } from "../../src/SignIn/SignIn.form.ts"

// The names of the schemas and of the client's key as each was made before any file moved: a moved or split file keeps
// the identity it had, so a log line, a JSON Schema document or a provided service reads the same after the move.
describe("the names of the access screens' schemas", () => {
  it("are those each was first made with", () => {
    const named = (schema: S.Top) => S.resolveAnnotations(schema)?.identifier
    expect(named(PersonRow)).toBe("@beep/inventory/access/web/People/PersonRow")
    expect(named(RoleChange)).toBe("@beep/inventory/access/web/People/RoleChange")
    expect(named(AddPersonForm)).toBe("@beep/inventory/access/web/AddPerson/AddPersonForm")
    expect(named(ShownForm)).toBe("@beep/inventory/access/web/SignIn/ShownForm")
    expect(named(SignInForm)).toBe("@beep/inventory/access/web/SignIn/SignInForm")
    expect(named(SignUpForm)).toBe("@beep/inventory/access/web/SignIn/SignUpForm")
    expect(named(SignInRefused)).toBe("@beep/inventory/access/web/SignIn/SignInRefused")
    expect(named(SignUpFieldRefused)).toBe("@beep/inventory/access/web/SignIn/SignUpFieldRefused")
    expect(named(organizationSlugCodecs.stem)).toBe("@beep/inventory/access/web/OrganizationSlug/OrganizationSlugStem")
    expect(named(StaleNoSession)).toBe("@beep/inventory/access/web/Session/StaleNoSession")
    expect(named(StaleAnotherMember)).toBe("@beep/inventory/access/web/Session/StaleAnotherMember")
    expect(named(StalePage)).toBe("@beep/inventory/access/web/Session/StalePage")
    expect(named(SessionView)).toBe("@beep/inventory/access/web/Session/SessionView")
    expect(named(SessionView.cases.loading)).toBe("@beep/inventory/access/web/Session/LoadingView")
    expect(named(SessionUnreadable)).toBe("@beep/inventory/access/web/Session/SessionUnreadable")
    expect(named(SwitchRefused)).toBe("@beep/inventory/access/web/Session/SwitchRefused")
  })

  it("keep the access client's key", () => {
    expect(AccessClient.key).toBe("@beep/inventory/access/web/Access/AccessClient")
  })
})

it("generates valid People rows and role changes", () => {
  new TestSchema.Asserts(PersonRow).arbitrary().verifyGeneration()
  new TestSchema.Asserts(RoleChange).arbitrary().verifyGeneration()
})

it("documents the pending role write and the selected role", () => {
  expect(S.resolveAnnotationsKey(PersonRow.fields.saving)?.description).toBe(
    "Whether this row's role write is pending."
  )
  expect(S.resolveAnnotationsKey(RoleChange.fields.role)?.description).toBe("The new role selected for the write.")
})

it.effect(
  "rejects blank field refusals and preserves the provider's original spacing",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const schema = new TestSchema.Asserts(SignUpFieldRefused)
    const reason = "  Use another email.  "
    const decoded = SignUpFieldRefused.make({ field: "email", reason })
    const encoded = yield* S.encodeEffect(SignUpFieldRefused)(decoded)
    expect(encoded.reason).toBe(reason)
    yield* schema.decoding().failEffect({ ...encoded, reason: "" }, 'Expected a nonblank sentence\n  at ["reason"]')
    yield* schema
      .decoding()
      .failEffect({ ...encoded, reason: " \t\n" }, 'Expected a nonblank sentence\n  at ["reason"]')
    yield* schema.decoding().succeedEffect(encoded, decoded)
  })
)

it("generates valid sign-in values", () => {
  new TestSchema.Asserts(SignInForm).arbitrary().verifyGeneration()
})

it("generates valid sign-up values", () => {
  new TestSchema.Asserts(SignUpForm).arbitrary().verifyGeneration()
})

it("generates valid Add person values", () => {
  new TestSchema.Asserts(AddPersonForm).arbitrary().verifyGeneration()
})

it.effect(
  "encodes an Add person payload back to its form fields",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const email = Result.getOrThrow(S.decodeResult(AccountEmail)("sam@example.test"))
    const schema = new TestSchema.Asserts(AddPersonForm)
    const payload = AddPerson.make({ email, role: "editor" })
    yield* schema.decoding().succeedEffect({ email: "  Sam@Example.test ", role: "editor" }, payload)
    yield* schema.encoding().succeedEffect(payload, { email: "sam@example.test", role: "editor" })
  })
)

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

it("documents the stale reload marker and prior page owner in each case", () => {
  for (const { fields } of [StaleNoSession, StaleAnotherMember]) {
    expect(S.resolveAnnotationsKey(fields.ended)?.description).toContain("session-ended marker")
    expect(S.resolveAnnotationsKey(fields.had)?.description).toContain("owned the outgoing page")
  }
})

const loading = {
  status: "loading",
  actor: null,
  email: null,
  features: null,
  organizations: [],
  probablySignedOut: true,
  error: null
} as const

it.effect.each([true, false])(
  "round-trips a complete loading view with the signed-out hint set to %s",
  Effect.fnUntraced(function* (probablySignedOut: boolean): Effect.fn.Return<void> {
    const view = SessionView.cases.loading.make({ probablySignedOut, error: O.none() })
    const encoded = { ...loading, probablySignedOut }
    const schema = new TestSchema.Asserts(SessionView)
    yield* schema.encoding().succeedEffect(view, encoded)
    yield* schema.decoding().succeedEffect(encoded, view)
  })
)

const issuePaths = SchemaIssue.makeFormatterStandardSchemaV1()

it.each(["actor", "email", "features", "organizations"] as const)("requires loading-view %s on the wire", (key) => {
  const { [key]: _omitted, ...incomplete } = loading
  const paths = S.decodeUnknownResult(SessionView)(incomplete).pipe(
    Result.mapError(({ issue }) => A.map(issuePaths(issue).issues, ({ path }) => path))
  )
  assertFailure(paths, [[key]])
})

const features = SignInFeatures.make({ pwnedPasswordCheck: false, testAccounts: O.none() })
const email = Result.getOrThrow(S.decodeResult(AccountEmail)("dana@example.test"))
const actor = Member.make({
  id: MemberId.make("mem_dana"),
  name: DisplayName.make("Dana"),
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: DisplayName.make("Prairie")
})
const present = <A>(value: A): O.Some<A> => {
  const option = O.some(value)
  assertSome(option, value)
  return option
}
const common = { features: present(features), error: O.none() } as const
const memberDetails = { ...common, email: present(email), organizations: [] } as const
const answered = [
  SessionView.cases["signed-out"].make(common),
  SessionView.cases["no-organization"].make(memberDetails),
  SessionView.cases.ready.make({ ...memberDetails, actor: present(actor) })
]

it.effect.each(answered)(
  "round-trips the $status answer with its discriminator and settled hint",
  Effect.fnUntraced(function* (view: SessionView): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* S.encodeEffect(SessionView)(view)
    expect(encoded.status).toBe(view.status)
    expect(encoded.probablySignedOut).toBe(false)
    const schema = new TestSchema.Asserts(SessionView)
    yield* schema.decoding().succeedEffect(encoded, view)
    const { status: _omitted, ...withoutStatus } = encoded
    const read = S.decodeUnknownResult(SessionView)
    expect(Result.isFailure(read(withoutStatus))).toBe(true)
    expect(Result.isFailure(read({ ...encoded, probablySignedOut: true }))).toBe(true)
  })
)

it.effect.each([
  SessionView.cases["no-organization"].make(memberDetails),
  SessionView.cases.ready.make({
    ...memberDetails,
    actor: present(actor)
  })
])(
  "requires a valid account email in the $status view",
  Effect.fnUntraced(function* (view: SessionView): Effect.fn.Return<void, S.SchemaError> {
    const encoded = yield* S.encodeEffect(SessionView)(view)
    expect(encoded.email).toBe("dana@example.test")
    const read = S.decodeUnknownResult(SessionView)
    expect(Result.isFailure(read({ ...encoded, email: "" }))).toBe(true)
    expect(Result.isFailure(read({ ...encoded, email: "no-at-sign" }))).toBe(true)
  })
)
