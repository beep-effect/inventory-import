/**
 * The access contract's schemas generate only values they accept (schema-first rule SF-7), and the three shapes the
 * wire changed for keep the bytes the brief promises: a signed-out session has no null keys, a person's absent email
 * is null on the wire and none in code, and the email an admin types is the lookup key.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertEquals, assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { AddPerson, AddPersonOutcome, ChangeRole } from "@inventory/access-contract/People/People.payload"
import { LastAdmin, PersonNotFound } from "@inventory/access-contract/People/People.rejection"
import { AddPersonProblem, AddPersonProblemKind } from "@inventory/access-contract/People/values/AddPersonProblem.value"
import { EmailToFind } from "@inventory/access-contract/People/values/EmailToFind.value"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import {
  NoOrganization,
  Ready,
  SessionState,
  SessionStatus,
  SignedOut,
  actorOfSession
} from "@inventory/access-contract/Session/SessionState.read"
import { Membership } from "@inventory/access-contract/Session/values/Membership.value"
import { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import { SignInFeatures, SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"
import { TestAccountsOffer } from "@inventory/access-contract/Session/values/TestAccountsOffer.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

const runs = { arbitrary: { runs: 50 } }

/** An address as `AccountEmail` decodes it, for a fixture built outside an Effect. */
const accountEmail = (text: string): AccountEmail => Effect.runSync(S.decodeEffect(AccountEmail)(text))
const schemas: Readonly<Record<string, S.Top>> = {
  AccountEmail,
  OrganizationChoice,
  TestAccount,
  SignInFeatures,
  SessionState,
  Person,
  AddPerson,
  ChangeRole,
  AddPersonProblem,
  AuditTrail
}
const otherSchemas: Readonly<Record<string, S.ConstraintCodec<unknown, unknown>>> = {
  AddPersonOutcome,
  LastAdmin,
  PersonNotFound,
  AddPersonProblemKind,
  EmailToFind,
  NoOrganization,
  Ready,
  SessionStatus,
  SignedOut,
  Membership,
  SignUpOffer,
  TestAccountsOffer
}

describe("every schema generates only valid values", () => {
  for (const [name, schema] of R.toEntries(schemas)) {
    it.prop(
      name,
      [Arbitrary.schema(schema)],
      ([value]) => {
        expect(S.is(schema)(value)).toBe(true)
      },
      runs
    )
  }
  for (const [name, schema] of R.toEntries(otherSchemas)) {
    it(name, () => {
      new TestSchema.Asserts(schema).arbitrary().verifyGeneration()
    })
  }
})

const features = SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false })
const featuresWire = { testAccounts: null, pwnedPasswordCheck: false }

describe("the wire", () => {
  it.effect(
    "a signed-out session carries its status and the features, and nothing that would be null",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const state = SignedOut.make({ features })
      const wire = yield* S.encodeEffect(SessionState)(state)
      expect(wire).toEqual({
        status: "signed-out",
        features: { testAccounts: null, pwnedPasswordCheck: false, signUp: "closed" }
      })
      assertNone(actorOfSession(state))
    })
  )

  it.effect(
    "a person with no account is null on the wire and none in code, and comes back the same",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const wire = { memberId: "mem_priya", name: "Priya Raman", email: null, role: "viewer", joinedAt: null }
      const person = yield* S.decodeUnknownEffect(Person)(wire)
      assertNone(person.email)
      assertNone(person.joinedAt)
      const back = yield* S.encodeEffect(Person)(person)
      expect(back).toEqual(wire)
    })
  )

  it.effect(
    "preserves a person's known joining time in both directions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const wire = {
        memberId: "mem_priya",
        name: "Priya Raman",
        email: null,
        role: "viewer",
        joinedAt: "2026-11-18T09:30:00.000Z"
      } satisfies Person.Encoded
      const person = Person.make({
        memberId: MemberId.make(wire.memberId),
        name: wire.name,
        email: O.none(),
        role: wire.role,
        joinedAt: O.some(DateTime.makeUnsafe(wire.joinedAt))
      })
      const codec = new TestSchema.Asserts(Person)
      yield* codec.decoding().succeedEffect(wire, person)
      yield* codec.encoding().succeedEffect(person, wire)
    })
  )
})

describe("the session cases", () => {
  const email = accountEmail("dana@example.test")
  const organizationId = OrganizationId.make("org_prairie")
  const actor = Member.make({
    id: MemberId.make("mem_dana"),
    name: "Dana Whitfield",
    role: "admin",
    organizationId,
    organizationName: "Example Works"
  })
  const organizations = [OrganizationChoice.make({ id: organizationId, name: "Example Works" })]
  const noOrganization = NoOrganization.make({ email, organizations, features })
  const ready = Ready.make({ email, actor, organizations, features })
  const encoding = new TestSchema.Asserts(SessionState).encoding()
  const signedInWire = {
    email: "dana@example.test",
    organizations: [{ id: "org_prairie", name: "Example Works" }],
    features: { ...featuresWire, signUp: "closed" }
  } satisfies Omit<NoOrganization.Encoded, "status">

  it("keeps the session discriminants in vocabulary order", () => {
    expect(SessionState.discriminants).toEqual(SessionStatus.literals)
    expect(SessionState.discriminants).toEqual(["signed-out", "no-organization", "ready"])
  })

  it("selects the original member only when the session is ready", () => {
    assertNone(actorOfSession(noOrganization))
    const selected = actorOfSession(ready)
    assertSome(selected, actor)
    expect(selected.value).toBe(ready.actor)
  })

  it.effect("encodes the signed-in session without an actor before choosing an organization", () =>
    encoding.succeedEffect(noOrganization, { ...signedInWire, status: "no-organization" })
  )

  it.effect("encodes the ready session with its actor", () =>
    encoding.succeedEffect(ready, {
      ...signedInWire,
      status: "ready",
      actor: {
        id: "mem_dana",
        name: "Dana Whitfield",
        role: "admin",
        organizationId: "org_prairie",
        organizationName: "Example Works"
      }
    })
  )

  it.effect(
    "preserves the enabled password check for a signed-out session with open sign-up",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = SignedOut.make({
        features: SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: true, signUp: "open" })
      })
      const wire = {
        status: "signed-out",
        features: { testAccounts: null, pwnedPasswordCheck: true, signUp: "open" }
      } satisfies SignedOut.Encoded
      yield* new TestSchema.Asserts(SessionState).decoding().succeedEffect(wire, state)
      yield* encoding.succeedEffect(state, wire)
    })
  )

  it.effect(
    "preserves a present test-account offer with no accounts in both directions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const offer = { password: "x", accounts: [] } satisfies TestAccountsOffer.Encoded
      const state = SignedOut.make({
        features: SignInFeatures.make({ ...features, testAccounts: TestAccountsOffer.makeOption(offer) })
      })
      const wire = {
        status: "signed-out",
        features: { ...featuresWire, testAccounts: offer, signUp: "closed" }
      } satisfies SignedOut.Encoded
      yield* new TestSchema.Asserts(SessionState).decoding().succeedEffect(wire, state)
      yield* encoding.succeedEffect(state, wire)
    })
  )
})

describe("the sign-up offer", () => {
  const decoding = new TestSchema.Asserts(SignInFeatures).decoding()

  it.effect("defaults to closed when an older response omits signUp", () =>
    decoding.succeedEffect(featuresWire, SignInFeatures.make({ ...features, signUp: "closed" }))
  )

  it.effect.each(["open", "invited"] satisfies ReadonlyArray<SignUpOffer>)("keeps an explicit %s offer", (signUp) =>
    decoding.succeedEffect({ ...featuresWire, signUp }, SignInFeatures.make({ ...features, signUp }))
  )
})

describe("the email lookup key", () => {
  const codec = new TestSchema.Asserts(EmailToFind)
  const atLimit = `${Str.repeat(241)("a")}@example.test`

  it.effect(
    "trims and lower-cases a padded mixed-case address",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const key = yield* S.decodeEffect(EmailToFind)("  Sam.Okafor@Example.TEST ")
      expect(Redacted.value(key)).toBe("sam.okafor@example.test")
    })
  )

  it.effect(
    "reads two spellings of one address as the same key, and another address as another",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const typed = yield* S.decodeEffect(EmailToFind)(" SAM.okafor@example.test")
      assertEquals(typed, accountEmail("sam.okafor@example.test"))
      expect(Eq.equals(typed, accountEmail("sam.okafor@example.com"))).toBe(false)
    })
  )

  it.effect("encodes the canonical key", () =>
    codec.encoding().succeedEffect(accountEmail("sam.okafor@example.test"), "sam.okafor@example.test")
  )

  it.effect(
    "accepts a padded address with 254 characters after trimming",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const key = yield* S.decodeEffect(EmailToFind)(`  ${atLimit}  `)
      expect(Redacted.value(key)).toBe(atLimit)
    })
  )

  it.effect.each([
    { rule: "only whitespace", email: "   " },
    { rule: "no @", email: "sam" },
    { rule: "255 characters after trimming", email: `  a${atLimit}  ` },
    { rule: "internal whitespace", email: "sam okafor@example.test" },
    { rule: "a second @", email: "sam@okafor@example.test" },
    { rule: "an empty local part", email: "@example.test" },
    { rule: "an empty domain", email: "sam@" },
    { rule: "a domain with no dot", email: "dana@localhost" }
  ])("refuses an address with $rule", ({ email }) =>
    Effect.flip(S.decodeEffect(EmailToFind)(email)).pipe(
      Effect.map((error) => expect(error).toBeInstanceOf(S.SchemaError))
    )
  )
})

describe("required people payload fields", () => {
  const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1()
  const missingRole = "Choose a role: viewer, editor or admin."

  it.effect.each([
    {
      name: "tells the admin which email to give when adding a person without one",
      schema: AddPerson,
      input: { role: "viewer" },
      field: "email",
      message: "Give the email the person signed up with."
    },
    {
      name: "asks the admin to choose a role when adding a person without one",
      schema: AddPerson,
      input: { email: "dana@example.test" },
      field: "role",
      message: missingRole
    },
    {
      name: "asks the admin to choose a role when changing a role without one",
      schema: ChangeRole,
      input: {},
      field: "role",
      message: missingRole
    }
  ])("$name", ({ schema, input, field, message }) =>
    S.decodeUnknownEffect(schema)(input).pipe(
      Effect.flip,
      Effect.map((error) => {
        const { issues } = formatIssue(error.issue)
        expect(issues).toMatchObject([{ path: [field] }])
        expect(issues).toMatchObject([{ message }])
      })
    )
  )
})

// An admin adds an email: nobody signed up with it, or that person is already a member with another role. Either way
// the form shows why beside the email, and what to do instead.
describe("why a person could not be added", () => {
  const decoding = new TestSchema.Asserts(AddPersonProblem).decoding()

  it.effect.each(["noAccount", "alreadyMember"] satisfies ReadonlyArray<AddPersonProblemKind>)(
    "decodes %s",
    Effect.fnUntraced(function* (kind): Effect.fn.Return<void, S.SchemaError> {
      const problem = AddPersonProblem.make({
        kind,
        problem: "Sam is already an editor here.",
        todo: "Change Sam's role on the People page."
      })
      const wire = yield* S.encodeEffect(AddPersonProblem)(problem)
      expect(wire).toMatchObject({ kind, problem: problem.problem, todo: problem.todo })
      yield* decoding.succeedEffect(wire, problem)
    })
  )
})

describe("people payload roles", () => {
  it.effect.each([
    { name: "AddPerson", schema: AddPerson, input: { email: "dana@example.test", role: "owner" } },
    { name: "ChangeRole", schema: ChangeRole, input: { role: "owner" } }
  ])("$name refuses the owner role", ({ schema, input }) =>
    S.decodeUnknownEffect(schema)(input).pipe(
      Effect.flip,
      Effect.map((error) => expect(error).toBeInstanceOf(S.SchemaError))
    )
  )
})

describe("audit trail size", () => {
  const line = Activity.make({
    id: ActivityId.make("8f0c4d2e-1a2b-4c3d-8e9f-0a1b2c3d4e5f"),
    organizationId: OrganizationId.make("org_prairie"),
    actorId: MemberId.make("mem_dana"),
    actorName: "Dana Whitfield",
    action: "Imported items",
    detail: "Created 11 items from items.csv",
    agent: O.none(),
    createdAt: DateTime.makeUnsafe("2026-11-18T09:30:00.000Z")
  })

  it.effect(
    "decodes all 500 lines",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const wire = yield* S.encodeEffect(Activity.json)(line)
      yield* new TestSchema.Asserts(AuditTrail)
        .decoding()
        .succeedEffect(A.replicate(wire, 500), A.replicate(Activity.json.make(line), 500))
    })
  )

  it.effect(
    "refuses 501 lines",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const wire = yield* S.encodeEffect(Activity.json)(line)
      const error = yield* Effect.flip(S.decodeEffect(AuditTrail)(A.replicate(wire, 501))).pipe(Effect.orDie)
      expect(error).toBeInstanceOf(S.SchemaError)
    })
  )
})

describe("local test account limits", () => {
  const membership = Membership.make({ organizationName: "Example Works", role: "admin" })
  const account = TestAccount.make({
    email: accountEmail("dana@example.test"),
    name: "Dana Whitfield",
    memberships: [membership]
  })
  const membershipWire = { organizationName: "Example Works", role: "admin" } satisfies Membership.Encoded
  const accountWire = {
    email: "dana@example.test",
    name: "Dana Whitfield",
    memberships: [membershipWire]
  } satisfies TestAccount.Encoded
  const offer = { password: "x", accounts: [account] }
  const offerWire = { password: "x", accounts: [accountWire] } satisfies TestAccountsOffer.Encoded

  it.effect(
    "decodes a signed-out session with its test accounts, memberships and shared password",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const state = yield* S.decodeEffect(SessionState)({
        status: "signed-out",
        features: { ...featuresWire, testAccounts: offerWire }
      })
      assertEquals(
        state,
        SignedOut.make({
          features: SignInFeatures.make({ ...features, testAccounts: TestAccountsOffer.makeOption(offer) })
        })
      )
    })
  )

  it.effect.each([1, 128])("accepts a password of length %i", (length) => {
    const password = Str.repeat(length)("x")
    return S.decodeEffect(TestAccountsOffer)({ ...offerWire, password }).pipe(
      Effect.map((decoded) => assertEquals(decoded, TestAccountsOffer.make({ ...offer, password })))
    )
  })

  it.effect.each([0, 129])("refuses a password of length %i", (length) =>
    Effect.flip(S.decodeEffect(TestAccountsOffer)({ ...offerWire, password: Str.repeat(length)("x") })).pipe(
      Effect.map((error) => expect(error).toBeInstanceOf(S.SchemaError))
    )
  )

  it.effect("accepts 50 accounts", () =>
    S.decodeEffect(TestAccountsOffer)({ ...offerWire, accounts: A.replicate(accountWire, 50) }).pipe(
      Effect.map((decoded) =>
        assertEquals(decoded, TestAccountsOffer.make({ ...offer, accounts: A.replicate(account, 50) }))
      )
    )
  )

  it.effect("refuses 51 accounts", () =>
    Effect.flip(S.decodeEffect(TestAccountsOffer)({ ...offerWire, accounts: A.replicate(accountWire, 51) })).pipe(
      Effect.map((error) => expect(error).toBeInstanceOf(S.SchemaError))
    )
  )

  it.effect("accepts 20 memberships", () =>
    S.decodeEffect(TestAccount)({ ...accountWire, memberships: A.replicate(membershipWire, 20) }).pipe(
      Effect.map((decoded) =>
        assertEquals(decoded, TestAccount.make({ ...account, memberships: A.replicate(membership, 20) }))
      )
    )
  )

  it.effect("refuses 21 memberships", () =>
    Effect.flip(S.decodeEffect(TestAccount)({ ...accountWire, memberships: A.replicate(membershipWire, 21) })).pipe(
      Effect.map((error) => expect(error).toBeInstanceOf(S.SchemaError))
    )
  )
})
