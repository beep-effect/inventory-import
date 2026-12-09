/**
 * The usage model's `Session` on the one session lookup (access-01, access-02): the verdict's end is the call's expiry,
 * so a pushed read is judged again within a minute at most and never past the session's end, and a refusal is the
 * lookup's own. What it holds: the expiry a live read is given, and that a command, which has none, is judged all the
 * same; the actor a call is run as is the verdict's member, role included; its spans and log lines carry ids and the
 * role only; and a refused call runs nothing. What it does not hold: the socket a live read is pushed over (the
 * Durable Objects host closes it at that expiry), which runs only on a deploy or under `alchemy dev`.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as References from "effect/References"
import * as S from "effect/Schema"
import * as Tracer from "effect/Tracer"
import * as Headers from "effect/http/Headers"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as TestConsole from "effect/testing/TestConsole"

import type { Expiry } from "@alchemy.run/domain/RequestContext"
import { CurrentExpiry } from "@alchemy.run/domain/RequestContext"

import { UnknownValue } from "@beep/schema/Wire"

import * as CatalogActor from "@inventory/catalog-domain/Actor/Actor.context"
import { actingAgentHeader } from "@inventory/catalog-domain/Actor/values/ActingAgent.value"
import { suggester } from "@inventory/catalog-domain/Suggestion/Suggestions.handler"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, SessionVerdict } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"

import { addressedMemberHeader } from "../src/HostedModel.schema.ts"
import {
  asCatalogMember,
  asCatalogServerCall,
  asSessionMember,
  serveMemberRequest,
  verdictOn
} from "../src/Session.layer.ts"
import { ModelLogging } from "../src/Telemetry.layer.ts"

const ana = Member.make({
  id: MemberId.make("mem_ana"),
  name: "Ana Lima",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

/** A minute on from the start of the test clock, as the lookup trusts a verdict for. */
const aMinuteOn = DateTime.makeUnsafe("1970-01-01T00:01:00.000Z")

const vic = Member.make({
  id: MemberId.make("mem_vic"),
  name: "Vic Moreau",
  role: "viewer",
  organizationId: OrganizationId.make("org_harbor"),
  organizationName: "Harbor Supply (test)"
})

const upgradeFor = ({ member, prefix }: { readonly member: Member; readonly prefix: string }) =>
  HttpServerRequest.fromWeb(
    new Request(`https://model.test${prefix}/usage/member/${member.id}`, {
      headers: { upgrade: "websocket", [addressedMemberHeader]: member.id }
    })
  )

/** An effect run on a lookup whose verdict on every call is `member`, until a minute on. */
const judging = (member: Member) =>
  Layer.sync(SessionLookup, () => {
    const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(
      function* (): Effect.fn.Return<SessionVerdict> {
        return yield* Effect.succeed(
          SessionVerdict.judged({
            member,
            at: DateTime.makeUnsafe(0),
            sessionEnds: O.none(),
            operator: false,
            impersonator: O.none()
          })
        )
      }
    )
    const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(
      function* (): Effect.fn.Return<O.Option<Member>> {
        return yield* Effect.succeedSome(member)
      }
    )
    return SessionLookup.of({ verdictOf, memberNow })
  })

const anaUntilAMinuteOn = judging(ana)

const sessionLogging = ModelLogging.pipe(
  Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({}))),
  Layer.provideMerge(TestConsole.layer),
  Layer.merge(anaUntilAMinuteOn)
)

/** What a call run as the session's member sees: the actor, and what its spans and log lines are annotated with. */
const seenInside = Effect.gen(function* () {
  const actor = yield* CurrentActor
  const logs = yield* References.CurrentLogAnnotations
  const spans = yield* References.TracerSpanAnnotations
  const span = yield* Effect.currentSpan
  return { actor, logs, spans, callSpan: R.fromEntries(span.attributes) }
})

/** An effect run on a lookup that refuses every call, in its own words. */
const nobody = Layer.sync(SessionLookup, () => {
  const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(
    function* (): Effect.fn.Return<never, NotSignedIn> {
      return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
    }
  )
  const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(
    function* (): Effect.fn.Return<O.Option<Member>> {
      return yield* Effect.succeedNone
    }
  )
  return SessionLookup.of({ verdictOf, memberNow })
})

layer(anaUntilAMinuteOn)("the usage model's Session on the one session lookup", (it) => {
  it.effect(
    "gives a live read the verdict's end as its expiry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
      const expiry: Expiry = { at: undefined }
      const verdict = yield* verdictOn(Headers.empty).pipe(Effect.provideService(CurrentExpiry, expiry))
      expect(verdict.member).toEqual(ana)
      expect(expiry.at).toBe(aMinuteOn.pipe(DateTime.toEpochMillis))
    })
  )

  it.effect(
    "refuses a live read whose address belongs to a different membership before setting the expiry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
      const expiry: Expiry = { at: undefined }
      const different = Effect.provideService(
        HttpServerRequest.HttpServerRequest,
        upgradeFor({ member: vic, prefix: "" })
      )
      const expected = O.some(
        NotSignedIn.make({ detail: AccessReason.cases.AnotherMember.make({}), cause: "AnotherMember" })
      )
      const usage = yield* serveMemberRequest({
        model: "usage",
        fetch: asSessionMember(Effect.succeed("read"), Headers.empty)
      }).pipe(different, Effect.exit)
      const catalog = yield* serveMemberRequest({
        model: "catalog",
        fetch: asCatalogMember(Effect.succeed("read"), Headers.empty)
      }).pipe(different, Effect.exit)
      expect([Exit.findErrorOption(usage), Exit.findErrorOption(catalog)]).toEqual([expected, expected])
      const judged = yield* serveMemberRequest({ model: "usage", fetch: verdictOn(Headers.empty) }).pipe(
        different,
        Effect.provideService(CurrentExpiry, expiry),
        Effect.exit
      )
      expect(Exit.findErrorOption(judged)).toEqual(expected)
      expect(expiry.at).toBeUndefined()
      const same = Effect.provideService(HttpServerRequest.HttpServerRequest, upgradeFor({ member: ana, prefix: "" }))
      const ownUsage = yield* serveMemberRequest({
        model: "usage",
        fetch: asSessionMember(Effect.succeed("read"), Headers.empty)
      }).pipe(same)
      const ownCatalog = yield* serveMemberRequest({
        model: "catalog",
        fetch: asCatalogMember(Effect.succeed("read"), Headers.empty)
      }).pipe(same)
      expect([ownUsage, ownCatalog]).toEqual(["read", "read"])
    })
  )

  it.effect(
    "uses only session and page-member checks for an ordinary member call",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
      const rpcHeaders = Headers.fromInput({ [addressedMemberHeader]: vic.id })
      const request = HttpServerRequest.fromWeb(new Request("https://model.test/usage/member", { method: "POST" }))
      const verdict = yield* serveMemberRequest({ model: "usage", fetch: verdictOn(rpcHeaders) }).pipe(
        Effect.provideService(HttpServerRequest.HttpServerRequest, request)
      )
      expect(verdict.member).toEqual(ana)
    })
  )

  it.effect(
    "keeps an earlier expiry another middleware set: one verdict never extends another",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
      const earlier = Duration.toMillis(Duration.seconds(30))
      const expiry: Expiry = { at: earlier }
      yield* verdictOn(Headers.empty).pipe(Effect.provideService(CurrentExpiry, expiry))
      expect(expiry.at).toBe(earlier)
    })
  )

  it.effect(
    "judges a command, which has no expiry, all the same",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
      const verdict = yield* verdictOn(Headers.empty)
      expect(verdict.until).toEqual(aMinuteOn)
    })
  )
})

layer(sessionLogging)("model session refusal telemetry", (it) => {
  it.effect.each([
    { source: "service binding", prefix: "" },
    { source: "public", prefix: "/api/model" }
  ])(
    "reports a refusal for the $source upgrade path once, using only the canonical path and verified member",
    Effect.fnUntraced(function* ({
      prefix
    }): Effect.fn.Return<void, S.SchemaError, SessionLookup | TestConsole.TestConsole> {
      const spans: Array<Tracer.NativeSpan> = []
      const tracer = Tracer.make({
        span: (options) => {
          const span = new Tracer.NativeSpan(options)
          spans.push(span)
          return span
        }
      })
      const loggedBefore = (yield* TestConsole.logLines).length
      const refused = yield* serveMemberRequest({ model: "usage", fetch: verdictOn(Headers.empty) }).pipe(
        Effect.provideService(HttpServerRequest.HttpServerRequest, upgradeFor({ member: vic, prefix })),
        Effect.provideService(Tracer.Tracer, tracer),
        Effect.exit
      )
      expect(Exit.findErrorOption(refused)).toEqual(
        NotSignedIn.makeOption({ detail: AccessReason.cases.AnotherMember.make({}), cause: "AnotherMember" })
      )
      const verdict = A.findFirst(spans, (span) => span.name === "Usage.verdictOn")
      const who = { "actor.id": ana.id, "actor.role": ana.role, "organization.id": ana.organizationId }
      expect(O.map(verdict, (span) => R.fromEntries(span.attributes))).toMatchObject(
        O.some({ ...who, "app.outcome": "Refused", "error.type": "NotSignedIn" })
      )
      const lines = yield* Effect.map(TestConsole.logLines, A.drop(loggedBefore))
      expect(lines).toHaveLength(1)
      const line = yield* UnknownValue.FromJson.decodeUnknownEffect(lines[0])
      expect(line).toMatchObject({
        level: "INFO",
        message: "Refused GET /usage/member: NotSignedIn",
        annotations: { ...who, "app.not_signed_in.cause": "another member", "error.kind": "failure" }
      })
      expect(lines[0]).not.toContain(vic.id)
      expect(lines[0]).not.toContain(ana.name)
    })
  )
})

layer(anaUntilAMinuteOn)("the catalog model's Session on the one session lookup", (it) => {
  it.effect(
    "provides the verdict's member and role as the catalog actor, without an agent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
      const actor = yield* asCatalogMember(CatalogActor.CurrentActor, Headers.empty)
      expect(actor).toEqual(
        CatalogActor.Actor.make({
          organizationId: ana.organizationId,
          memberId: ana.id,
          name: ana.name,
          role: ana.role,
          agent: O.none()
        })
      )
    })
  )

  it.effect(
    "reads no agent on the member Api's session, whatever a page's headers name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
      const named = Headers.fromInput({ [actingAgentHeader]: "Suggestions" })
      const actor = yield* asCatalogMember(CatalogActor.CurrentActor, named)
      expect(actor.agent).toEqual(O.none())
    })
  )

  it.effect(
    "on the server Api, puts the named agent's run on the member, and none when no agent is named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
      const named = Headers.fromInput({ [actingAgentHeader]: "Suggestions" })
      const acting = yield* asCatalogServerCall(CatalogActor.CurrentActor, named)
      expect([acting.memberId, acting.role, acting.agent]).toEqual([ana.id, ana.role, O.some(suggester)])
      const alone = yield* asCatalogServerCall(CatalogActor.CurrentActor, Headers.empty)
      expect(alone.agent).toEqual(O.none())
    })
  )

  it.effect(
    "on the server Api, dies on an agent the server does not run, and runs nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NotSignedIn | StorageUnavailable, SessionLookup> {
      const ran = yield* Ref.make(false)
      const named = Headers.fromInput({ [actingAgentHeader]: "Assistant" })
      const exit = yield* ran.pipe(Ref.set(true), asCatalogServerCall(named), Effect.exit)
      const didRun = yield* Ref.get(ran)
      expect([Exit.hasDies(exit), didRun]).toEqual([true, false])
    })
  )
})

layer(nobody)("a refused session", (it) => {
  it.effect(
    "refuses in the lookup's words, and sets no expiry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SessionVerdict, SessionLookup> {
      const expiry: Expiry = { at: undefined }
      const refused = yield* verdictOn(Headers.empty).pipe(Effect.provideService(CurrentExpiry, expiry), Effect.flip)
      expect(refused).toEqual(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
      expect(expiry.at).toBeUndefined()
    })
  )
  it.effect(
    "runs nothing for a call the lookup refuses",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, SessionLookup> {
      const ran = yield* Ref.make(false)
      const refused = yield* ran.pipe(Ref.set(true), asSessionMember(Headers.empty), Effect.flip)
      expect(refused).toEqual(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
      const didRun = yield* Ref.get(ran)
      expect(didRun).toBe(false)
    })
  )
})

describe("a call run as the session's member", () => {
  for (const member of [ana, vic]) {
    layer(judging(member))(`as ${member.id}`, (it) => {
      it.effect(
        "acts only as the member and role in the verdict",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionLookup> {
          const seen = yield* asSessionMember(seenInside, Headers.empty).pipe(Effect.orDie)
          expect(seen.actor).toEqual({ organizationId: member.organizationId, memberId: member.id, role: member.role })
        })
      )
    })
  }
})

layer(judging(vic))("a viewer's session", (it) => {
  it.effect(
    "annotates its span, and every span and log line inside it, with the ids and the role only",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SessionLookup> {
      const seen = yield* asSessionMember(seenInside, Headers.empty).pipe(Effect.orDie)
      const ids = { "actor.id": vic.id, "actor.role": vic.role, "organization.id": vic.organizationId }
      expect(seen.logs).toEqual(ids)
      expect(seen.spans).toEqual(ids)
      expect(seen.callSpan).toMatchObject(ids)
      // No name of the member's or of their organization reaches the call's span.
      expect(R.values(seen.callSpan)).not.toContain(vic.name)
      expect(R.values(seen.callSpan)).not.toContain(vic.organizationName)
    })
  )
})
