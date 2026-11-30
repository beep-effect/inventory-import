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
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Metric from "effect/Metric"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import * as HttpClient from "effect/http/HttpClient"

import { Memory } from "@alchemy.run/better-auth/Memory"
import * as Domain from "@alchemy.run/domain"

import type { MemoryMembership } from "@inventory/access-domain/Access.memory"
import { accessMemory } from "@inventory/access-domain/Access.memory"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { AllowanceToday } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import type { DayUsedUp } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { NotPermitted } from "@inventory/usage-domain/Allowance/commands/TakeCall.command"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { memberPathOf, serverPathOf } from "../src/HostedModel.schema.ts"
import { workerOn } from "../src/Models.host.ts"
import { sessionsOver } from "../src/SignIn.layer.ts"
import { usageLayerOptions } from "../src/Usage.host.ts"
import { CatalogTwins, saidPerCall, throughBinding } from "./support/binding.ts"
import { authStore, signedInMember, siteSecret, withWorkerSettings } from "./support/signIn.ts"

/** A call taken: the receipt `TakeCall` answers with, which the viewer's refused check turns into a failure. */
type Taken = Effect.Success<ReturnType<Domain.Api.ClientOf<typeof UsageServerApi>["TakeCall"]>>

/** What recording the calls can fail with: a take refused or not answered in time, a read refused, or a check taken. */
type RecordError =
  | Domain.ConsistencyTimeout
  | Domain.Api.ReadError<(typeof AllowanceToday)["definition"]>
  | DayUsedUp
  | NotPermitted
  | Taken

/** The address the binding is reached at: a Worker's binding takes any host, and the path chooses the Api. */
const at = (path: string) => `http://model${path}`

/** The usage model's two addresses on the Worker. */
const usageMember = memberPathOf("usage")
const usageServer = serverPathOf("usage")

/** An editor and a viewer of one organization, each with a name and an email no span may carry. */
const dana = {
  email: "dana.ferreira@example.test",
  name: "Dana Ferreira",
  memberId: "mem_dana",
  organizationId: "org_prairie",
  role: "editor"
} as const
const vic = {
  email: "vic.moreau@example.test",
  name: "Vic Moreau",
  memberId: "mem_vic",
  organizationId: "org_prairie",
  role: "viewer"
} as const
const organizationName = "Prairie Hardware (test)"

/** A member as the directory holds them, with their name, signed in as the account `userId`. */
const membershipOf: {
  (userId: string): (member: typeof dana | typeof vic) => MemoryMembership.Encoded
  (member: typeof dana | typeof vic, userId: string): MemoryMembership.Encoded
} = dual(2, (member: typeof dana | typeof vic, userId: string): MemoryMembership.Encoded => ({
  member: Member.make({
    id: MemberId.make(member.memberId),
    name: member.name,
    role: member.role,
    organizationId: OrganizationId.make(member.organizationId),
    organizationName
  }),
  userId: O.some(UserId.make(userId)),
  joinedAt: O.none(),
  removed: false
}))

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

/** A span as the test compares it: its name, its trace, and its attributes as text. */
interface Seen {
  readonly name: string
  readonly traceId: string
  readonly attributes: Readonly<Record<string, string>>
}

const seenOf = (span: Tracer.NativeSpan): Seen => ({
  name: span.name,
  traceId: span.traceId,
  attributes: R.map(R.fromEntries(A.fromIterable(span.attributes)), (value) => String(value))
})

/**
 * One editor's call taken and read, and one viewer's check refused, through the Worker's own `fetch`, every span
 * recorded; with the library's counts of accepted and refused `TakeCall` before and after.
 */
const recorded = Effect.fnUntraced(
  function* (): Effect.fn.Return<
    { readonly spans: ReadonlyArray<Seen>; readonly counted: { readonly accepted: number; readonly refused: number } },
    RecordError
  > {
    const ended: Array<Tracer.NativeSpan> = []
    const recording = Tracer.make({
      span: (options) => {
        const span = new Tracer.NativeSpan(options)
        ended.push(span)
        return span
      }
    })
    const before = { accepted: yield* takeCalls("accepted"), refused: yield* takeCalls("NotPermitted") }
    yield* Effect.gen(function* () {
      const store = authStore()
      const editor = yield* signedInMember(store, dana)
      const viewer = yield* signedInMember(store, vic)
      const { fetch } = yield* workerOn({
        platform: Domain.InMemory,
        sessions: sessionsOver({
          auth: Memory(store),
          directory: accessMemory({
            memberships: [membershipOf(dana, editor.userId), membershipOf(vic, viewer.userId)]
          }),
          secureCookies: false
        }),
        catalogStores: CatalogTwins,
        telemetry: Layer.empty
      })
      const scope = yield* Effect.scope
      const client = throughBinding({ fetch, scope })
      const server = yield* UsageServerApi.clientHttp(at(usageServer)).pipe(
        Effect.provideService(HttpClient.HttpClient, client)
      )
      const member = yield* UsageMemberApi.clientHttp(at(`${usageMember}/${dana.memberId}`)).pipe(
        Effect.provideService(HttpClient.HttpClient, client)
      )
      const asEditor = { headers: { cookie: editor.cookie } }
      const taken = yield* server.TakeCall({ organizationId: dana.organizationId, purpose: "view" }, asEditor)
      yield* member.AllowanceToday.get(dana.organizationId, { ...asEditor, atLeast: [taken] })
      const refused = yield* server
        .TakeCall({ organizationId: vic.organizationId, purpose: "check" }, { headers: { cookie: viewer.cookie } })
        .pipe(Effect.flip)
      expect(refused).toEqual(NotPermitted.make({ required: "editor" }))
    }).pipe(saidPerCall, Effect.withTracer(recording), Effect.scoped)
    const after = { accepted: yield* takeCalls("accepted"), refused: yield* takeCalls("NotPermitted") }
    return {
      spans: A.map(ended, seenOf),
      counted: { accepted: after.accepted - before.accepted, refused: after.refused - before.refused }
    }
  },
  withWorkerSettings(O.some(siteSecret))
)

/** The first span named `name`; none fails the test. */
const named: {
  (name: string): (spans: ReadonlyArray<Seen>) => Seen
  (spans: ReadonlyArray<Seen>, name: string): Seen
} = dual(2, (spans: ReadonlyArray<Seen>, name: string): Seen =>
  A.findFirst(spans, (span) => span.name === name).pipe(O.getOrThrow)
)

const ids = (member: typeof dana) => ({
  "actor.id": member.memberId,
  "actor.role": member.role,
  "organization.id": member.organizationId
})

describe("the model Worker's own spans", () => {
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
      for (const personal of [dana.name, dana.email, vic.name, vic.email, organizationName, "Member mem_"]) {
        expect(A.filter(values, Str.includes(personal))).toEqual([])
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
