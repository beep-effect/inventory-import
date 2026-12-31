/**
 * The two rules the kernel decides with: who may write (`requireRole`, with an agent's cap) and which requests may
 * write at all (`RequestSource.allows`), and how the audit line's `agent` is stored.
 *
 * @packageDocumentation
 */

import { describe, expect, expectTypeOf, it, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type { Brand } from "effect/Brand"
import type { NoSuchElementError } from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import * as English from "@beep/locale/English"
import * as Formatters from "@beep/locale/Formatters"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { AccessReason, Forbidden, accessReasons, sayAccessReason } from "@inventory/kernel/AccessError"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact, DownloadFact, sayActivity } from "@inventory/kernel/ActivityCatalog"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import { CurrentAgent, asAgent } from "@inventory/kernel/Agent"
import { AgentRun } from "@inventory/kernel/AgentRun"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import { RequestSource } from "@inventory/kernel/SameOrigin"

// An agent acts with the lower of two roles: the person's and its own maximum. Neither reason names the person.
const person = (role: Role) =>
  Member.make({
    id: MemberId.make("mem_test"),
    name: "Dana Whitfield",
    role,
    organizationId: OrganizationId.make("org_prairie"),
    organizationName: "Example Works (test)"
  })

const attempt: {
  (agent: O.Option<AgentRun>, minimum: Role): (role: Role) => Effect.Effect<Forbidden, Member>
  (role: Role, agent: O.Option<AgentRun>, minimum: Role): Effect.Effect<Forbidden, Member>
} = dual(3, (role: Role, agent: O.Option<AgentRun>, minimum: Role): Effect.Effect<Forbidden, Member> => {
  const check = requireRole(minimum)
  return O.match(agent, { onNone: () => check, onSome: (run) => check.pipe(asAgent(run)) }).pipe(
    Effect.provideService(CurrentActor, person(role)),
    Effect.flip
  )
})

it("the line of an import finished late says it speaks of the import already listed, with the same counts", () => {
  const say = sayActivity(English.words)
  const counts = { created: 600, updated: 2, fileName: "mda.csv" }
  expect(say(ActivityFact.cases.Imported.make(counts)).detail).toBe("Created 600 items and replaced 2 from mda.csv")
  expect(say(ActivityFact.cases.FinishedImport.make(counts))).toEqual({
    action: "Finished an import late",
    detail: "Same import of mda.csv, now finished: created 600 items and replaced 2"
  })
})

describe("requireRole", () => {
  it.effect(
    "an agent capped at viewer cannot write for an admin",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue | Member> {
      const run = yield* AgentRun.makeEffect({ agent: "Proposer", maxRole: "viewer" })
      const refused = yield* attempt("admin", O.some(run), "editor")
      expect(Forbidden.is(refused)).toBe(true)
      expect(refused.required).toBe("editor")
      expect(refused.reason).toBe(
        "Proposer acts for you with at most the viewer role. This needs the editor role. Do this yourself to continue."
      )
    })
  )

  it.effect(
    "an agent capped at admin still cannot exceed a viewer it acts for",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue | Member> {
      const run = yield* AgentRun.makeEffect({ agent: "Assistant", maxRole: "admin" })
      const refused = yield* attempt("viewer", O.some(run), "editor")
      expect(refused.reason).toBe(
        "You are a viewer in Example Works (test). This needs the editor role: ask an admin there."
      )
      expect(refused.reason).not.toContain("Dana")
    })
  )

  it.effect(
    "gives the person's reason when both the person and the agent are viewers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue | Member> {
      const run = yield* AgentRun.makeEffect({ agent: "Assistant", maxRole: "viewer" })
      const refused = yield* attempt("viewer", O.some(run), "editor")
      expect(refused.required).toBe("editor")
      expect(refused.reason).toBe(
        "You are a viewer in Example Works (test). This needs the editor role: ask an admin there."
      )
    })
  )

  it.effect(
    "a viewer with no agent is refused a write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Member> {
      const refused = yield* attempt("viewer", O.none(), "editor")
      expect(refused.required).toBe("editor")
    })
  )

  it.effect(
    "an editor with no agent is allowed to write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Forbidden> {
      const expected = person("editor")
      const actor = yield* requireRole("editor").pipe(Effect.provideService(CurrentActor, expected))
      expect(actor).toBe(expected)
    })
  )

  it.effect(
    "an agent within both roles is allowed, and acts as the person",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Forbidden> {
      const expected = person("admin")
      const actor = yield* requireRole("editor").pipe(
        asAgent(AgentRun.make({ agent: "Assistant", maxRole: "editor" })),
        Effect.provideService(CurrentActor, expected)
      )
      expect(actor).toEqual(expected)
    })
  )
})

describe("asAgent", () => {
  const run = AgentRun.make({ agent: "Assistant", maxRole: "editor" })

  it("provides the agent and preserves the actor requirement", () => {
    const both = Effect.all([CurrentAgent, CurrentActor], { concurrency: 1 })
    expectTypeOf(asAgent(CurrentAgent, run)).toEqualTypeOf(asAgent(run)(CurrentAgent))
    expectTypeOf(asAgent(both, run)).toEqualTypeOf(asAgent(run)(both))
    expectTypeOf(CurrentAgent.pipe(asAgent(run))).toEqualTypeOf<Effect.Effect<AgentRun>>()
    expectTypeOf(both.pipe(asAgent(run))).toEqualTypeOf<Effect.Effect<[AgentRun, Member], never, CurrentActor>>()
  })

  let logged: R.ReadonlyRecord<string, unknown> = R.empty<string, unknown>()
  const logger = Logger.make((options) => {
    logged = Logger.formatStructured.log(options).annotations
  })
  layer(Logger.layer([logger]))("agent telemetry", (it) => {
    it.effect(
      "records the agent's name and role cap on the span and log",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, NoSuchElementError> {
        const span = yield* Effect.log("Inside the agent run").pipe(Effect.andThen(Effect.currentSpan), asAgent(run))
        expect(span.name).toBe("Agent.run")
        expect([span.attributes.get("agent.name"), span.attributes.get("agent.max_role")]).toEqual([
          "Assistant",
          "editor"
        ])
        expect(logged).toMatchObject({ "agent.name": "Assistant", "agent.max_role": "editor" })
      })
    )
  })
})

describe("RequestSource codec", () => {
  const request = { method: "POST", own: ["https://inventory.example"] }

  it.effect(
    "round-trips omitted headers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* RequestSource.decodeEffect(request)
      assertNone(decoded.fetchSite)
      assertNone(decoded.origin)
      const encoded = yield* RequestSource.encodeEffect(decoded)
      expect(encoded).toStrictEqual(request)
    })
  )

  it.effect.each([
    { header: "fetchSite", input: { ...request, fetchSite: undefined } },
    { header: "origin", input: { ...request, origin: undefined } }
  ])(
    "refuses explicit undefined at $header",
    Effect.fnUntraced(function* ({ header, input }): Effect.fn.Return<void, RequestSource> {
      const refused = yield* RequestSource.decodeUnknownEffect(input).pipe(Effect.flip)
      expect(SchemaIssue.makeFormatterStandardSchemaV1()(refused.issue).issues).toMatchObject([{ path: [header] }])
    })
  )

  it.effect.each([1, 16])(
    "accepts a method of length %i",
    Effect.fnUntraced(function* (length): Effect.fn.Return<void, S.SchemaError> {
      const method = Str.repeat(length)("x")
      const decoded = yield* RequestSource.decodeEffect({ ...request, method })
      expect(decoded.method).toBe(method)
    })
  )

  it.effect.each([0, 17])(
    "refuses a method of length %i",
    Effect.fnUntraced(function* (length): Effect.fn.Return<void, RequestSource> {
      const refused = yield* RequestSource.decodeEffect({ ...request, method: Str.repeat(length)("x") }).pipe(
        Effect.flip
      )
      expect(SchemaIssue.makeFormatterStandardSchemaV1()(refused.issue).issues).toMatchObject([{ path: ["method"] }])
    })
  )
})

// What a refused request's warning says about where it came from. Both headers are the sender's text: one a browser
// could have sent is written as it came, any other as "unreadable", so a forged header never reaches the log.
describe("RequestSource.said", () => {
  // The headers as a request carries them: either may be absent.
  const said = ({ origin, fetchSite }: { readonly origin?: string; readonly fetchSite?: string }) =>
    RequestSource.said(
      RequestSource.make({
        method: "POST",
        own: [],
        origin: O.fromUndefinedOr(origin),
        fetchSite: O.fromUndefinedOr(fetchSite)
      })
    )

  it.each(["https://elsewhere.example", "http://localhost:5320", "https://elsewhere.example:8443", "null"])(
    "writes the origin %s as it came",
    (origin) => {
      expect(said({ origin })).toStrictEqual({ "http.origin": origin })
    }
  )

  it.each([
    "https://someone:secret@elsewhere.example",
    "https://elsewhere.example/path",
    "https://elsewhere.example?next=1",
    "https://elsewhere.example#top",
    "https://elsewhere.example/",
    "javascript:alert(1)",
    "file://elsewhere",
    "HTTPS://ELSEWHERE.EXAMPLE",
    "not an origin",
    `https://${Str.repeat(300)("a")}.example`
  ])("writes the origin %s as unreadable", (origin) => {
    expect(said({ origin })).toStrictEqual({ "http.origin": "unreadable" })
  })

  it.each(["same-origin", "same-site", "cross-site", "none"])("writes the fetch site %s as it came", (fetchSite) => {
    expect(said({ fetchSite })).toStrictEqual({ "http.sec_fetch_site": fetchSite })
  })

  it.each(["Cross-Site", "cross-site x", "", "elsewhere"])("writes the fetch site '%s' as unreadable", (fetchSite) => {
    expect(said({ fetchSite })).toStrictEqual({ "http.sec_fetch_site": "unreadable" })
  })

  it("leaves out a header the request did not carry", () => {
    expect(said({})).toStrictEqual({})
  })
})

// Which requests may write. The claim that would hurt most if wrong: a write that a page on another site made the
// browser send is refused, whichever of the two headers says so, and the app's own pages are never refused.
describe("RequestSource.allows", () => {
  const app = "https://inventory.example"
  const elsewhere = "https://elsewhere.example"
  const own = [app]
  const allowed: ReadonlyArray<RequestSource.Encoded> = [
    { method: "POST", fetchSite: "same-origin", origin: app, own },
    { method: "POST", fetchSite: "none", own },
    { method: "PUT", origin: app, own },
    { method: "DELETE", origin: "HTTPS://inventory.EXAMPLE", own },
    { method: "POST", origin: app, own: ["HTTPS://Inventory.Example"] },
    { method: "POST", fetchSite: "same-origin", origin: elsewhere, own },
    { method: "GET", fetchSite: "cross-site", origin: elsewhere, own },
    { method: "gEt", fetchSite: "cross-site", origin: elsewhere, own },
    { method: "HEAD", fetchSite: "cross-site", own },
    { method: "hEaD", fetchSite: "cross-site", own },
    { method: "oPtIoNs", fetchSite: "cross-site", origin: elsewhere, own },
    { method: "POST", own }
  ]
  const refused: ReadonlyArray<RequestSource.Encoded> = [
    { method: "POST", fetchSite: "cross-site", origin: elsewhere, own },
    { method: "POST", fetchSite: "same-site", origin: "https://other.inventory.example", own },
    { method: "DELETE", origin: elsewhere, own },
    { method: "PUT", origin: "null", own },
    { method: "POST", fetchSite: "cross-site", origin: app, own },
    { method: "post", fetchSite: "cross-site", own },
    { method: "POST", fetchSite: "SAME-ORIGIN", origin: app, own }
  ]

  it.effect.each(allowed)(
    "allows %j",
    Effect.fnUntraced(function* (source): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* RequestSource.decodeEffect(source)
      expect(RequestSource.allows(decoded)).toBe(true)
    })
  )

  it.effect.each(refused)(
    "refuses %j",
    Effect.fnUntraced(function* (source): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* RequestSource.decodeEffect(source)
      expect(RequestSource.allows(decoded)).toBe(false)
    })
  )
})

describe("a download recorded in Activity", () => {
  // As a line stored before downloads named the import's change holds it, with the change's part of it as given.
  const hash = Str.repeat(64)("a")
  const lineOf = ({ tag, change }: { readonly tag: DownloadFact["_tag"]; readonly change: string }) =>
    `{"_tag":"${tag}","fileName":"items.csv","importId":"imp_1",${change}"revision":7,"locale":"en",` +
    `"catalogHash":"${hash}","csvHash":"${hash}","rows":2}`
  const Line = S.fromJsonString(DownloadFact)
    .annotate({ description: "A download's fact as the text of its stored line" })
    .pipe(
      withStatics((schema) => ({
        decodeEffect: S.decodeEffect(schema),
        encodeEffect: S.encodeEffect(schema)
      }))
    )
  it.effect.each(["Downloaded", "ReviewDownload"] as const)(
    "%s still reads with a revision and no change, and is stored back as it was",
    Effect.fnUntraced(function* (tag): Effect.fn.Return<void, S.SchemaError> {
      const stored = lineOf({ tag, change: "" })
      const fact = yield* Line.decodeEffect(stored)
      assertNone(fact.change)
      assertSome(fact.revision, 7)
      const written = yield* Line.encodeEffect(fact)
      const back = yield* UnknownValue.FromJson.decodeEffect(written)
      const before = yield* UnknownValue.FromJson.decodeEffect(stored)
      expect(back).toStrictEqual(before)
    })
  )
  it.effect(
    "names the change where the line holds one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const fact = yield* Line.decodeEffect(lineOf({ tag: "Downloaded", change: '"change":9,' }))
      assertSome(fact.change, 9)
    })
  )
})

describe("Activity", () => {
  // The API's line leaves out an agent, an operator and a reference it does not have; the stored row holds NULL.
  const line = {
    id: "8f0c4d2e-1a2b-4c3d-8e9f-0a1b2c3d4e5f",
    organizationId: "org_prairie",
    actorId: "mem_dana",
    actorName: "Dana Whitfield",
    action: "Imported items",
    detail: "Created 11 items from items.csv",
    createdAt: "2026-11-18T09:30:00.000Z"
  }
  const row = { ...line, operator: null }
  it.effect(
    "reads a stored NULL agent as None and stores None as NULL",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const stored = yield* Activity.decodeEffect({ ...row, agent: null, reference: null })
      assertNone(stored.agent)
      assertNone(stored.reference)
      expect(stored.id).toBe(ActivityId.make(row.id))
      const back = yield* Activity.encodeEffect(stored)
      expect([back.agent, back.reference]).toEqual([null, null])
    })
  )
  it.effect(
    "a line made without a reference has none; a failed attempt's carries its trace id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const made = Activity.make({
        id: ActivityId.make(row.id),
        organizationId: OrganizationId.make(row.organizationId),
        actorId: MemberId.make(row.actorId),
        actorName: row.actorName,
        action: row.action,
        detail: row.detail,
        agent: O.none(),
        operator: O.none(),
        createdAt: DateTime.makeUnsafe(row.createdAt)
      })
      assertNone(made.reference)
      const failed = yield* S.decodeEffect(Activity.json)({
        ...row,
        action: "Import failed, nothing was written",
        detail: "items.csv",
        reference: "4bf92f3577b34da6a3ce929d0e0e4736"
      })
      expect(failed.reference).toEqual(O.some("4bf92f3577b34da6a3ce929d0e0e4736"))
      // A reference is a trace id or nothing: no other text is taken for one.
      const refused = yield* Effect.exit(S.decodeEffect(Activity.json)({ ...row, reference: "not-a-trace" }))
      expect(Exit.isFailure(refused)).toBe(true)
    })
  )
  it.effect(
    "round-trips a stored named agent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const named = { ...row, agent: "Assistant", reference: null }
      const stored = yield* Activity.decodeEffect(named)
      assertSome(stored.agent, "Assistant")
      const encoded = yield* Activity.encodeEffect(stored)
      expect(encoded).toStrictEqual(named)
    })
  )
  it.effect(
    "round-trips the API's line with no agent key, or a named agent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const none = yield* S.decodeEffect(Activity.json)(row)
      assertNone(none.agent)
      expect(DateTime.toEpochMillis(none.createdAt)).toBe(Date.UTC(2026, 10, 18, 9, 30))
      const some = yield* S.decodeEffect(Activity.json)({ ...row, agent: "Assistant" })
      assertSome(some.agent, "Assistant")
      const encodedNone = yield* S.encodeEffect(Activity.json)(none)
      const encodedSome = yield* S.encodeEffect(Activity.json)(some)
      expect(encodedNone).toStrictEqual(line)
      expect(encodedSome).toStrictEqual({ ...line, agent: "Assistant" })
    })
  )

  it.effect(
    "reads a JSON null agent as None and omits it when encoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* S.decodeEffect(Activity.json)({ ...row, agent: null })
      assertNone(decoded.agent)
      const encoded = yield* S.encodeEffect(Activity.json)(decoded)
      expect(encoded).toStrictEqual(line)
    })
  )

  const longestAction = Str.repeat(120)("a")
  const longestDetail = Str.repeat(4_000)("d")
  it.effect(
    "accepts the longest action and a detail that is empty or at its limit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const empty = yield* S.decodeEffect(Activity.json)({ ...row, action: longestAction, detail: "" })
      expect(empty).toMatchObject({ action: longestAction, detail: "" })
      const full = yield* S.decodeEffect(Activity.json)({ ...row, detail: longestDetail })
      expect(full.detail).toBe(longestDetail)
    })
  )

  it.effect.each([
    { name: "an empty action", field: "action", value: "" },
    { name: "an overlong action", field: "action", value: Str.repeat(121)("a") },
    { name: "an overlong detail", field: "detail", value: Str.repeat(4_001)("d") }
  ])(
    "refuses $name",
    Effect.fnUntraced(function* ({ field, value }): Effect.fn.Return<
      void,
      {
        readonly id: string & Brand<"ActivityId">
        readonly organizationId: string & Brand<"OrganizationId">
        readonly actorId: string & Brand<"MemberId">
        readonly actorName: string
        readonly action: string
        readonly detail: string
        readonly agent: O.Option<string>
        readonly reference: O.Option<string & Brand<"TraceId">>
        readonly createdAt: DateTime.Utc
      }
    > {
      const refused = yield* S.decodeEffect(Activity.json)({ ...row, [field]: value }).pipe(Effect.flip)
      const { issues } = SchemaIssue.makeFormatterStandardSchemaV1()(refused.issue)
      expect(issues).toMatchObject([{ path: [field] }])
    })
  )
})

describe("a refusal that reads the record's role", () => {
  it("names the role the person holds now and the organization, and who to ask", () => {
    expect(sayAccessReason(AccessReason.cases.RoleNow.make({ held: "editor", organization: "Prairie Supply" }))).toBe(
      "You are now an editor in Prairie Supply. This needs the admin role: ask an admin there."
    )
  })

  it("names the role held now in Spanish too, with no English left in the sentence", () => {
    const spanish = wordsFor(
      Formatters.make(Reader.make(Struct.assign(English.formatters.reader, { tag: readerTags.spanish })))
    )
    const said = A.map(Role.literals, (held) =>
      spanish.say(AccessReason.cases.RoleNow.make({ held, organization: "Prairie Supply" }), accessReasons)
    )
    const rest = "en Prairie Supply. Esto requiere el rol de administrador: pida ayuda a un administrador de allí."
    expect(said).toEqual([
      `Ahora tiene el rol de visor ${rest}`,
      `Ahora tiene el rol de editor ${rest}`,
      `Ahora tiene el rol de administrador ${rest}`
    ])
  })

  it("says the person is no longer a member when the record holds no role for them", () => {
    expect(sayAccessReason(AccessReason.cases.LeftNow.make({ organization: "Prairie Supply" }))).toBe(
      "You are no longer a member of Prairie Supply, so this was not done."
    )
  })
})
