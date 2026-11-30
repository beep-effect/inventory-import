/**
 * The model Worker's own spans and metrics (host-05, host-13), recorded in process: the Worker's own composition
 * (`workerOn`) on the memory host and on its own session lookup over Better Auth in memory, called over HTTP through
 * its own `fetch` with a member's cookie, as the site's Worker calls it, with every span recorded by a tracer of the
 * test's. What it holds: a served call's trace holds the session's span with the member's ids and role, and the
 * library's `Domain.send` and `Domain.decide` of the command, the view's span for the event it applied (views traced
 * on purpose for this model), and the read's `Domain.validate`; the ids are on the library's send span too; no
 * attribute of any span holds the member's name, email or organization's name; and the library counts each command in
 * `domain.commands` by its outcome, `accepted` or the rejection's tag. What it does not hold: an exporter (the stage's
 * collector is the Worker's, `test/Telemetry.test.ts`), a deploy, and the Durable Objects host, where `decide` runs in
 * the object and its span is found by the trace alone.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Metric from "effect/Metric"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as HttpClient from "effect/http/HttpClient"
import * as OtlpResource from "effect/observability/OtlpResource"
import * as TestSchema from "effect/testing/TestSchema"

import * as Domain from "@alchemy.run/domain"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import type { ImportStatus } from "@inventory/catalog-domain/Import/ImportStatus.view"
import type * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { memberPathOf, serverPathOf } from "@inventory/model-app/HostedModel"
import { usageLayerOptions } from "@inventory/model-app/UsageHost"
import type { AllowanceToday } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import type { DayUsedUp } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { NotPermitted, Command as TakeCall } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { at, membershipOf, saidPerCall, signedInWorker, stageRequest, workerForMember } from "./support/binding.ts"
import type { SiteAuthError } from "./support/signIn.ts"
import { SignUp, authStore, signedInMember, siteSecret, withWorkerSettings } from "./support/signIn.ts"

/** A call taken: the receipt `TakeCall` answers with, which the viewer's refused check turns into a failure. */
type Taken = Effect.Success<ReturnType<Domain.Api.ClientOf<typeof UsageServerApi>["TakeCall"]>>

type ImportStatusReadError = Domain.Api.ReadError<(typeof ImportStatus)["definition"]>

/** What recording the calls can fail with: sign-in, a take refused or timed out, a read refused, or a check taken. */
type RecordError =
  | Domain.ConsistencyTimeout
  | Domain.Api.ReadError<(typeof AllowanceToday)["definition"]>
  | DayUsedUp
  | NotPermitted
  | Taken
  | SiteAuthError

/** The usage model's two addresses on the Worker. */
const usageMember = memberPathOf("usage")
const usageServer = serverPathOf("usage")

/** An editor and a viewer of one organization, each with a name and an email no span may carry. */
const dana = SignUp.make({
  email: "dana.ferreira@example.test",
  memberId: MemberId.make("mem_dana"),
  organizationId: OrganizationId.make("org_prairie"),
  role: "editor"
})
const vic = SignUp.make({
  email: "vic.moreau@example.test",
  memberId: MemberId.make("mem_vic"),
  organizationId: OrganizationId.make("org_prairie"),
  role: "viewer"
})
const danaName = "Dana Ferreira"
const vicName = "Vic Moreau"
const organizationName = "Prairie Hardware (test)"

/** The library's count of the allowance's `TakeCall` with `outcome`, read from the metric registry. */
const takeCalls = (outcome: string) =>
  Effect.map(
    Metric.value(
      Metric.withAttributes(Domain.Telemetry.commands, {
        "domain.aggregate": "Allowance",
        "domain.command": "TakeCall",
        "domain.outcome": outcome
      })
    ),
    (state) => state.count
  )

/** A span as the test compares it: its name, its trace, and its original attributes. */
class Seen extends S.Opaque<Seen, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The recorded span name" })),
    traceId: S.String.pipe(S.annotateKey({ description: "The trace this span belongs to" })),
    attributes: S.Record(S.String, S.Unknown).pipe(S.annotateKey({ description: "The span's original attributes" }))
  }).annotate({ description: "A span projected for assertions" })
) {}

const seenOf = (span: Tracer.NativeSpan): Seen =>
  Seen.make({
    name: span.name,
    traceId: span.traceId,
    attributes: R.fromEntries(A.fromIterable(span.attributes))
  })

const recordInto = (spans: Array<Tracer.NativeSpan>) =>
  Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      spans.push(span)
      return span
    }
  })

class Recorded extends S.Opaque<Recorded, { readonly brand: unique symbol }>()(
  S.Struct({
    spans: S.Array(Seen).pipe(S.annotateKey({ description: "Spans ended during the calls" })),
    counted: S.Struct({
      accepted: S.Finite.pipe(S.annotateKey({ description: "Increase in accepted calls" })),
      refused: S.Finite.pipe(S.annotateKey({ description: "Increase in refused calls" }))
    }).pipe(S.annotateKey({ description: "Change in call counters during the test" }))
  }).annotate({ description: "Spans and metric changes recorded by the test" })
) {}

/**
 * One editor's call taken and read, and one viewer's check refused, through the Worker's own `fetch`, every span
 * recorded; with the library's counts of accepted and refused `TakeCall` before and after.
 */
const recorded = Effect.fnUntraced(
  function* (): Effect.fn.Return<Recorded, RecordError> {
    const ended: Array<Tracer.NativeSpan> = []
    const before = { accepted: yield* takeCalls("accepted"), refused: yield* takeCalls("NotPermitted") }
    yield* Effect.gen(function* () {
      const store = authStore()
      const editor = yield* signedInMember({ store, member: dana, secureCookies: false })
      const viewer = yield* signedInMember({ store, member: vic, secureCookies: false })
      const client = yield* signedInWorker({
        store,
        memberships: [
          membershipOf({ member: dana, userId: editor.userId, name: danaName, organizationName }),
          membershipOf({ member: vic, userId: viewer.userId, name: vicName, organizationName })
        ]
      })
      const server = yield* UsageServerApi.clientHttp(at(usageServer)).pipe(
        Effect.provideService(HttpClient.HttpClient, client)
      )
      const member = yield* UsageMemberApi.clientHttp(at(`${usageMember}/${dana.memberId}`)).pipe(
        Effect.provideService(HttpClient.HttpClient, client)
      )
      const asEditor = { headers: { cookie: editor.cookie } }
      const taken = yield* server.TakeCall(
        TakeCall.make({ organizationId: dana.organizationId, purpose: "view" }),
        asEditor
      )
      yield* member.AllowanceToday.get(dana.organizationId, { ...asEditor, atLeast: [taken] })
      const refused = yield* server
        .TakeCall(TakeCall.make({ organizationId: vic.organizationId, purpose: "check" }), {
          headers: { cookie: viewer.cookie }
        })
        .pipe(Effect.flip)
      expect(refused).toEqual(NotPermitted.make({ required: "editor" }))
    }).pipe(saidPerCall, Effect.withTracer(recordInto(ended)), Effect.scoped)
    const after = { accepted: yield* takeCalls("accepted"), refused: yield* takeCalls("NotPermitted") }
    return Recorded.make({
      spans: A.map(ended, seenOf),
      counted: { accepted: after.accepted - before.accepted, refused: after.refused - before.refused }
    })
  },
  withWorkerSettings(O.some(siteSecret))
)

/** The first span named `name`; none fails the test. */
const named: {
  (name: string): (spans: ReadonlyArray<Seen>) => Seen
  (spans: ReadonlyArray<Seen>, name: string): Seen
} = dual(2, (spans: ReadonlyArray<Seen>, name: string): Seen => {
  const found = A.findFirst(spans, (span) => span.name === name)
  assertTrue(O.isSome(found), `Expected recorded span "${name}"`)
  return found.value
})

const ids = (member: typeof dana) => ({
  "actor.id": member.memberId,
  "actor.role": member.role,
  "organization.id": member.organizationId
})

const personalAttributes = (personal: string) => (attributes: ReadonlyArray<unknown>) =>
  A.filter(attributes, (value) =>
    Str.includes(personal)(Formatter.formatJson(OtlpResource.unknownToAttributeValue(value)))
  )

describe("the model Worker's own spans", () => {
  it("detects an email inside an object-valued attribute", () => {
    const profile = { contact: { email: dana.email } }
    expect(personalAttributes(dana.email)([dana.memberId, dana.role, dana.organizationId, profile])).toEqual([profile])
  })

  it.effect(
    "a call's trace holds the session's span with the member's ids, and the command sent and decided",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RecordError> {
      const { spans } = yield* recorded()
      const session = named(spans, "Usage.Session")
      const send = named(spans, "Domain.send Allowance.TakeCall")
      const decide = named(spans, "Domain.decide Allowance.TakeCall")
      expect(session.attributes).toMatchObject(ids(dana))
      // The session's ids are on every span inside the call, the library's send among them: on Durable Objects the
      // decide runs in the object, so it is found by the trace, not by the ids.
      expect(send.attributes).toMatchObject({
        ...ids(dana),
        "domain.aggregate": "Allowance",
        "domain.id": dana.organizationId
      })
      expect(decide.attributes).toMatchObject({
        "domain.stream": `Allowance/${dana.organizationId}`,
        "domain.outcome": "accepted"
      })
      expect(A.dedupe([session.traceId, send.traceId, decide.traceId])).toEqual([session.traceId])
    })
  )

  it.effect(
    "the view's span for the event it applied is in the command's trace: this model's views are traced on purpose",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RecordError> {
      expect(usageLayerOptions.telemetry.views).toBe(true)
      const { spans } = yield* recorded()
      const view = named(spans, "Domain.view AllowanceToday")
      expect(view.attributes).toMatchObject({ "domain.event": "CallTaken", "domain.key": dana.organizationId })
      expect(view.traceId).toBe(named(spans, "Domain.decide Allowance.TakeCall").traceId)
      expect(named(spans, "Domain.validate AllowanceToday").attributes).toMatchObject(ids(dana))
    })
  )

  it.effect(
    "no attribute of any span holds a member's name or email, or the organization's name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RecordError> {
      const { spans } = yield* recorded()
      const values = A.flatMap(spans, (span) => R.values(span.attributes))
      expect(A.isReadonlyArrayNonEmpty(values)).toBe(true)
      for (const personal of [danaName, dana.email, vicName, vic.email, organizationName, "Member mem_"]) {
        expect(personalAttributes(personal)(values)).toEqual([])
      }
    })
  )
})

describe("the model Worker's own metrics", () => {
  it.effect(
    "count each command by its outcome: accepted, or the rejection's tag",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RecordError> {
      const { counted } = yield* recorded()
      expect(counted).toEqual({ accepted: 1, refused: 1 })
    })
  )
})

it.effect(
  "traces Catalog staging without a per-event ImportStatus span",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    SiteAuthError | S.SchemaError | StageImport.AlreadyStaged | ImportStatusReadError | Domain.ConsistencyTimeout
  > {
    const spans: Array<Tracer.NativeSpan> = []
    yield* Effect.gen(function* () {
      const { client, headers } = yield* workerForMember({ member: dana, name: danaName, organizationName })
      const server = yield* CatalogServerApi.clientHttp(at(serverPathOf("catalog"))).pipe(
        Effect.provideService(HttpClient.HttpClient, client)
      )
      const member = yield* CatalogMemberApi.clientHttp(at(memberPathOf("catalog"))).pipe(
        Effect.provideService(HttpClient.HttpClient, client)
      )
      const input = yield* stageRequest(ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63"))
      const receipt = yield* server.StageImport(input, { headers })
      const read = yield* member.ImportStatus.get(input.importId, { headers, atLeast: [receipt] })
      expect(read).toMatchObject({ status: "Open" })
    }).pipe(saidPerCall, Effect.withTracer(recordInto(spans)), Effect.scoped, withWorkerSettings(O.some(siteSecret)))
    const names = A.map(spans, (span) => span.name)
    expect(names).toContain("Domain.send Import.StageImport")
    expect(names).not.toContain("Domain.view ImportStatus")
  })
)

it("describes the counted field on the enclosing key", () => {
  expect(S.resolveAnnotationsKey(Recorded.fields.counted)?.description).toBe("Change in call counters during the test")
})

it("generates valid Recorded values", () => {
  new TestSchema.Asserts(Recorded).arbitrary().verifyGeneration()
})
