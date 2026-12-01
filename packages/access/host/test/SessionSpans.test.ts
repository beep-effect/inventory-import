/**
 * What the one session lookup and the `/api/v1` `Identity` middleware put on their spans about who acts: the ids and
 * the role, never a name or an email. Sent through a real HttpApi in memory with one endpoint behind `Identity`, over
 * the in-memory twins and a Better Auth with Dana signed in, and a tracer that records every span.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Tracer from "effect/Tracer"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiTest from "effect/http-api/HttpApiTest"
import * as Headers from "effect/http/Headers"
import type { HttpClientError } from "effect/http/HttpClientError"
import * as HttpServer from "effect/http/HttpServer"

import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { accessMemory } from "@inventory/access-domain/Access.memory"
import { HeaderIdentity } from "@inventory/access-host/AccessTest"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"
import { Identity } from "@inventory/kernel/Identity"
import type { MemberId } from "@inventory/kernel/Ids"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $AccessHostId } from "../src/internal/identity.ts"
import { danaAccount, danaMembership, danaSession, sevenDayExpiry } from "./support/dana.ts"

const twins = accessMemory({ accounts: [danaAccount], memberships: [danaMembership] })
const danaSignedIn = BetterAuthTest.signedIn(danaSession(sevenDayExpiry))

/** One endpoint behind `Identity`, whose handler opens a span of its own: what a real endpoint's service call is. */
class ProbeApi extends HttpApi.make("probe").add(
  HttpApiGroup.make("probe")
    .add(HttpApiEndpoint.get("who", "/who", { success: S.String, headers: { [actingAsHeader]: S.String } }))
    .middleware(Identity)
) {}

type ProbeNeeds = Effect.Services<
  ReturnType<typeof HttpApiTest.groups<"probe", (typeof ProbeApi.groups)["probe"], readonly ["probe"]>>
>

const ProbeLive = HttpApiBuilder.group(ProbeApi, "probe", (handlers) =>
  handlers.handle(
    "who",
    Effect.fnUntraced(function* (): Effect.fn.Return<MemberId, never, CurrentActor> {
      const actor = yield* CurrentActor
      return yield* Effect.succeed(actor.id).pipe(Effect.withSpan("Probe.inside"))
    })
  )
)

const $I = $AccessHostId.create("SessionSpansTest")

interface RecordedSpansShape {
  readonly spans: ReadonlyArray<Tracer.NativeSpan>
}

class RecordedSpans extends Context.Service<RecordedSpans, RecordedSpansShape>()($I`RecordedSpans`) {}

const Recording = Layer.effectContext(
  Effect.sync(() => {
    const recorded: Array<Tracer.NativeSpan> = []
    const tracer = Tracer.make({
      span: (options) => {
        const span = new Tracer.NativeSpan(options)
        recorded.push(span)
        return span
      }
    })
    const spans: RecordedSpansShape["spans"] = recorded
    return Context.make(RecordedSpans, RecordedSpans.of({ spans })).pipe(Context.add(Tracer.Tracer, tracer))
  })
)

/** Holds that a span carries who acts as ids and the role, and nothing of their name. */
const carriesIdsOnly = (span: Tracer.NativeSpan) => {
  expect([
    span.attributes.get("actor.id"),
    span.attributes.get("actor.role"),
    span.attributes.get("organization.id")
  ]).toEqual(["mem_dana", "editor", "org_prairie"])
  expect(Formatter.format([...span.attributes.values()])).not.toContain("Dana Whitfield")
  expect(Formatter.format([...span.attributes.values()])).not.toContain("dana@example.com")
}

const probeCarriesIds = Effect.fnUntraced(function* (): Effect.fn.Return<
  void,
  NotSignedIn | StorageUnavailable | HttpClientError | S.SchemaError,
  ProbeNeeds | RecordedSpans
> {
  const client = yield* HttpApiTest.groups(ProbeApi, ["probe"])
  const { spans } = yield* RecordedSpans
  const who = yield* client.probe.who({ headers: { [actingAsHeader]: "mem_dana" } })
  expect(who).toBe("mem_dana")
  const identity = A.filter(spans, (span) => span.name === "Identity.provide")
  const inside = A.filter(spans, (span) => span.name === "Probe.inside")
  expect([A.length(identity), A.length(inside)]).toEqual([1, 1])
  A.forEach([...identity, ...inside], carriesIdsOnly)
})

const services = Layer.merge(twins, danaSignedIn)

layer(
  Layer.mergeAll(
    ProbeLive.pipe(Layer.provideMerge(SessionIdentityLive)),
    SessionLookupLive,
    HttpServer.layerServices
  ).pipe(Layer.provide(services), Layer.provideMerge(Recording)),
  { buildPerTest: true }
)("who acts, on the spans", (it) => {
  it.effect(
    "the lookup's own span carries the ids and the role",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      NotSignedIn | StorageUnavailable,
      SessionLookup | RecordedSpans
    > {
      const sessions = yield* SessionLookup
      const { spans } = yield* RecordedSpans
      yield* sessions.verdictOf(Headers.empty)
      const lookups = A.filter(spans, (span) => span.name === "SessionLookup.verdictOf")
      expect(A.length(lookups)).toBeGreaterThan(0)
      A.forEach(lookups, carriesIdsOnly)
    })
  )

  it.effect("the Identity span and every span inside the request carry them too", probeCarriesIds)
})

layer(
  Layer.merge(ProbeLive.pipe(Layer.provideMerge(HeaderIdentity), Layer.provide(twins)), HttpServer.layerServices).pipe(
    Layer.provideMerge(Recording)
  ),
  { buildPerTest: true }
)("who acts through the test header identity", (it) => {
  it.effect("the Identity span and its handler's span carry the member's ids and role", probeCarriesIds)
})
