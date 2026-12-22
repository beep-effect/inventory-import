/**
 * The access schemas generate only values they accept (schema-first rule SF-7). Three tests also check the wire
 * format. {@link SignedOut} omits null keys, an absent email on {@link Person} is null on the wire and none in
 * code, and {@link EmailToFind} normalizes the address an admin types into the lookup key.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { vi } from "vitest"

import { readerTags } from "@beep/locale/LocaleTag"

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
import { ReaderSettings, ZoneName } from "@inventory/access-contract/Session/values/ReaderSettings.value"
import { SignInFeatures, SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"
import { TestAccountsOffer } from "@inventory/access-contract/Session/values/TestAccountsOffer.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

it.each([
  readerTags.spanish + Str.repeat(1024)(" "),
  A.join(A.replicate(readerTags.spanish, 33), ","),
  "es, en;q=wrong"
])("uses the default for language lists outside the parsing budget or grammar %#", (header) =>
  expect(ReaderSettings.resolve({ stored: O.none(), acceptLanguage: header, browserZone: "UTC" }).tag).toBe(
    readerTags.english
  )
)

it("rejects an oversized language list before splitting it", () => {
  const header = Str.repeat(400)("es,") + readerTags.english
  const split = vi.spyOn(String.prototype, "split")
  const reader = ReaderSettings.resolve({ stored: O.none(), acceptLanguage: header, browserZone: "UTC" })
  const scanned = A.some(split.mock.contexts, (source) => String(source) === header)
  split.mockRestore()
  expect([reader.tag, scanned]).toEqual([readerTags.english, false])
})

it("rejects long and malformed zone names before Intl sees them", () => {
  const formatter = vi.spyOn(Intl, "DateTimeFormat")
  const zones = ["Area/" + Str.repeat(65)("A"), "Not a zone"]
  for (const zone of zones)
    expect(
      ReaderSettings.resolve({ stored: O.none(), acceptLanguage: readerTags.english, browserZone: zone }).zone.id
    ).toBe("UTC")
  const calls = formatter.mock.calls
  formatter.mockRestore()
  expect(calls).toEqual([])
})

it.effect("decodes a stored named zone once and writes its canonical spelling", () => {
  const wire = { language: null, defaultLanguage: null, timeZone: "eUrope/pAris" }
  return ReaderSettings.decodeEffect(wire).pipe(
    Effect.flatMap((settings) => {
      expect(settings.timeZone).toEqual(O.some(DateTime.zoneMakeNamedUnsafe("Europe/Paris")))
      return new TestSchema.Asserts(ReaderSettings)
        .encoding()
        .succeedEffect(settings, { ...wire, timeZone: "Europe/Paris" })
    })
  )
})

it.effect("preserves a row with three unset preferences", () =>
  new TestSchema.Asserts(ReaderSettings)
    .decoding()
    .succeedEffect(
      { language: null, defaultLanguage: null, timeZone: null },
      ReaderSettings.make({ language: O.none(), defaultLanguage: O.none(), timeZone: O.none() })
    )
)
it.effect("round trips named zones", () => new TestSchema.Asserts(ZoneName).verifyRoundTripEffect())

const runs = { arbitrary: { runs: 50 } }
const schemas: R.ReadonlyRecord<string, S.Top> = {
  ReaderSettings,
  ZoneName,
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
const otherSchemas: R.ReadonlyRecord<string, S.ConstraintCodec<unknown, unknown>> = {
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
        assertTrue(S.is(schema)(value))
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
const defaultFlags = { canCreateOrganization: true, discord: false }

describe("the wire", () => {
  it.effect(
    "a signed-out session carries its status and the features, and nothing that would be null",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const state = SignedOut.make({ features })
      const wire = yield* SessionState.encodeEffect(state)
      expect(wire).toEqual({
        status: "SignedOut",
        features: { ...featuresWire, ...defaultFlags, signUp: "Closed" }
      })
      assertNone(actorOfSession(state))
    })
  )

  it.effect(
    "a null or omitted account id decodes as none and encodes as null",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const wire = { memberId: "mem_priya", name: "Priya Raman", email: null, role: "viewer", joinedAt: null }
      const person = yield* Person.decodeUnknownEffect(wire)
      assertNone(person.userId)
      const unlinkedWire = Struct.assign(wire, { userId: null })
      const explicitlyUnlinked = yield* Person.decodeUnknownEffect(unlinkedWire)
      expect(explicitlyUnlinked).toEqual(person)
      assertNone(person.email)
      assertNone(person.joinedAt)
      const back = yield* Person.encodeEffect(person)
      expect(back).toEqual(unlinkedWire)
    })
  )

  it.effect(
    "preserves a linked person's account and known joining time in both directions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const wire = {
        memberId: "mem_priya",
        userId: "usr_priya",
        name: "Priya Raman",
        email: "priya@example.test",
        role: "viewer",
        joinedAt: "2026-11-18T09:30:00.000Z"
      } satisfies Person.Encoded
      const person = Person.make({
        memberId: MemberId.make(wire.memberId),
        userId: UserId.makeOption(wire.userId),
        name: wire.name,
        email: AccountEmail.decodeOption(wire.email),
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
  const email = Result.getOrThrow(AccountEmail.decodeResult("dana@example.test"))
  const organizationId = OrganizationId.make("org_prairie")
  const actor = Member.make({
    id: MemberId.make("mem_dana"),
    name: "Dana Whitfield",
    role: "admin",
    organizationId,
    organizationName: "Example Works"
  })
  const organizations = [OrganizationChoice.make({ id: organizationId, memberId: O.none(), name: "Example Works" })]
  const noOrganization = NoOrganization.make({ email, organizations, features })
  const ready = Ready.make({ email, actor, organizations, features })
  const encoding = new TestSchema.Asserts(SessionState).encoding()
  const signedInWire = {
    email: "dana@example.test",
    organizations: [{ id: "org_prairie", name: "Example Works" }],
    features: { ...featuresWire, ...defaultFlags, signUp: "Closed" }
  } satisfies Omit<NoOrganization.Encoded, "status">

  it("keeps the session discriminants in vocabulary order", () => {
    expect(SessionState.discriminants).toEqual(SessionStatus.literals)
    expect(SessionState.discriminants).toEqual(["SignedOut", "NoOrganization", "Ready"])
  })

  it("selects the original member only when the session is ready", () => {
    assertNone(actorOfSession(noOrganization))
    const selected = actorOfSession(ready)
    assertSome(selected, actor)
    expect(selected.value).toBe(ready.actor)
  })

  it.effect("encodes the signed-in session without an actor before choosing an organization", () =>
    encoding.succeedEffect(noOrganization, { ...signedInWire, status: "NoOrganization" })
  )

  it.effect("encodes the ready session with its actor", () =>
    encoding.succeedEffect(ready, {
      ...signedInWire,
      status: "Ready",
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
        features: SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: true, signUp: "Open" })
      })
      const wire = {
        status: "SignedOut",
        features: { ...featuresWire, ...defaultFlags, pwnedPasswordCheck: true, signUp: "Open" }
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
        features: SignInFeatures.make(Struct.assign(features, { testAccounts: TestAccountsOffer.makeOption(offer) }))
      })
      const wire = {
        status: "SignedOut",
        features: { ...featuresWire, ...defaultFlags, testAccounts: offer, signUp: "Closed" }
      } satisfies SignedOut.Encoded
      yield* new TestSchema.Asserts(SessionState).decoding().succeedEffect(wire, state)
      yield* encoding.succeedEffect(state, wire)
    })
  )
})

it.effect(
  "keeps Discord off for older sessions and round trips an enabled offer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const older = yield* S.decodeEffect(SignInFeatures)(featuresWire)
    expect(older.discord).toBe(false)
    expect(features.discord).toBe(false)
    const enabled = SignInFeatures.make(Struct.assign(features, { discord: true }))
    const wire = yield* S.encodeEffect(SignInFeatures)(enabled)
    expect(wire.discord).toBe(true)
    const decoded = yield* S.decodeEffect(SignInFeatures)(wire)
    expect(decoded).toEqual(enabled)
  })
)

describe("the sign-up offer", () => {
  const decoding = new TestSchema.Asserts(SignInFeatures).decoding()

  it.effect("defaults to closed when an older response omits signUp", () =>
    decoding.succeedEffect(featuresWire, SignInFeatures.make(Struct.assign(features, { signUp: "Closed" } as const)))
  )

  it.effect.each(["Open", "Invited"] satisfies ReadonlyArray<SignUpOffer>)("keeps an explicit %s offer", (signUp) =>
    decoding.succeedEffect({ ...featuresWire, signUp }, SignInFeatures.make(Struct.assign(features, { signUp })))
  )
})

it.effect(
  "keeps the settings flags optional on the wire and retains explicit stage values",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const codec = new TestSchema.Asserts(SignInFeatures)
    const stage = SignInFeatures.make(
      Struct.assign(features, {
        linkedAccounts: O.some(false),
        connectedApps: O.some(true)
      })
    )
    const wire = {
      ...featuresWire,
      ...defaultFlags,
      signUp: "Closed",
      linkedAccounts: false,
      connectedApps: true
    } satisfies SignInFeatures.Encoded
    yield* codec.decoding().succeedEffect(featuresWire, features)
    yield* codec.decoding().succeedEffect(wire, stage)
    yield* codec.encoding().succeedEffect(stage, wire)
  })
)

it.effect(
  "defaults old session features to self-service and preserves an explicit closure",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const codec = new TestSchema.Asserts(SignInFeatures)
    const closed = SignInFeatures.make(Struct.assign(features, { canCreateOrganization: false }))
    const wire = {
      ...featuresWire,
      discord: false,
      canCreateOrganization: false,
      signUp: "Closed"
    } satisfies SignInFeatures.Encoded
    yield* codec.decoding().succeedEffect(featuresWire, features)
    yield* codec.decoding().succeedEffect(wire, closed)
    yield* codec.encoding().succeedEffect(closed, wire)
  })
)

it("keeps the access contract identity on the decoded account email", () => {
  expect(S.resolveAnnotations(AccountEmail)?.identifier).toBe("@inventory/access-contract/AccountEmail")
})

describe("the email lookup key", () => {
  const codec = new TestSchema.Asserts(EmailToFind)
  const atLimit = `${Str.repeat(241)("a")}@example.test`

  it.effect("trims and lower-cases a padded mixed-case address", () =>
    codec
      .decoding()
      .succeedEffect(
        "  Sam.Okafor@Example.TEST ",
        Result.getOrThrow(AccountEmail.decodeResult("sam.okafor@example.test"))
      )
  )

  it.effect("encodes the canonical key", () =>
    codec
      .encoding()
      .succeedEffect(Result.getOrThrow(AccountEmail.decodeResult("sam.okafor@example.test")), "sam.okafor@example.test")
  )

  it.effect("accepts a padded address with 254 characters after trimming", () =>
    codec.decoding().succeedEffect(`  ${atLimit}  `, Result.getOrThrow(AccountEmail.decodeResult(atLimit)))
  )

  it.effect.each([
    { rule: "only whitespace", email: "   " },
    { rule: "no @", email: "sam" },
    { rule: "255 characters after trimming", email: `  a${atLimit}  ` },
    { rule: "internal whitespace", email: "sam okafor@example.test" },
    { rule: "a second @", email: "sam@okafor@example.test" },
    { rule: "an empty local part", email: "@example.test" },
    { rule: "an empty domain", email: "sam@" }
  ])("refuses an address with $rule", ({ email }) =>
    Effect.flip(EmailToFind.decodeEffect(email)).pipe(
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

  it.effect.each(["NoAccount", "AlreadyMember"] satisfies ReadonlyArray<AddPersonProblemKind>)(
    "decodes %s",
    Effect.fnUntraced(function* (kind): Effect.fn.Return<void, S.SchemaError> {
      const problem = AddPersonProblem.make({
        kind,
        problem: Redacted.make("Sam is already an editor here."),
        todo: "Change Sam's role on the People page."
      })
      const wire = yield* AddPersonProblem.encodeEffect(problem)
      expect(wire).toMatchObject({ kind, problem: Redacted.value(problem.problem), todo: problem.todo })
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
    operator: O.none(),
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
      const error = yield* Effect.flip(AuditTrail.decodeEffect(A.replicate(wire, 501))).pipe(Effect.orDie)
      expect(error).toBeInstanceOf(S.SchemaError)
    })
  )
})

describe("local test account limits", () => {
  const membership = Membership.make({ organizationName: "Example Works", role: "admin" })
  const account = TestAccount.make({
    email: Result.getOrThrow(AccountEmail.decodeResult("dana@example.test")),
    name: "Dana Whitfield",
    memberships: [membership]
  })
  const offer = { password: "x", accounts: [account] }
  const accountWire = Struct.assign(account, { email: "dana@example.test" })
  const offerWire = { ...offer, accounts: [accountWire] }
  const offers = new TestSchema.Asserts(TestAccountsOffer).decoding()
  const accounts = new TestSchema.Asserts(TestAccount).decoding()
  const session = new TestSchema.Asserts(SessionState).decoding()

  it.effect("decodes a signed-out session with its test accounts, memberships and shared password", () =>
    session.succeedEffect(
      { status: "SignedOut", features: { ...featuresWire, testAccounts: offerWire } },
      SignedOut.make({
        features: SignInFeatures.make(Struct.assign(features, { testAccounts: TestAccountsOffer.makeOption(offer) }))
      })
    )
  )

  it.effect.each([1, 128])("accepts a password of length %i", (length) => {
    const input = { ...offer, password: Str.repeat(length)("x") }
    return offers.succeedEffect(
      { ...input, accounts: A.map(input.accounts, () => accountWire) },
      TestAccountsOffer.make(input)
    )
  })

  it.effect.each([0, 129])("refuses a password of length %i", (length) =>
    Effect.flip(TestAccountsOffer.decodeEffect({ ...offerWire, password: Str.repeat(length)("x") })).pipe(
      Effect.map((error) => expect(error).toBeInstanceOf(S.SchemaError))
    )
  )

  it.effect("accepts 50 accounts", () => {
    const input = { ...offer, accounts: A.replicate(account, 50) }
    return offers.succeedEffect(
      { ...input, accounts: A.map(input.accounts, () => accountWire) },
      TestAccountsOffer.make(input)
    )
  })

  it.effect("refuses 51 accounts", () =>
    Effect.flip(TestAccountsOffer.decodeEffect({ ...offerWire, accounts: A.replicate(accountWire, 51) })).pipe(
      Effect.map((error) => expect(error).toBeInstanceOf(S.SchemaError))
    )
  )

  it.effect("accepts 20 memberships", () => {
    const input = Struct.assign(account, { memberships: A.replicate(membership, 20) })
    return accounts.succeedEffect({ ...input, email: accountWire.email }, TestAccount.make(input))
  })

  it.effect("refuses 21 memberships", () =>
    Effect.flip(TestAccount.decodeEffect({ ...accountWire, memberships: A.replicate(membership, 21) })).pipe(
      Effect.map((error) => expect(error).toBeInstanceOf(S.SchemaError))
    )
  )
})
