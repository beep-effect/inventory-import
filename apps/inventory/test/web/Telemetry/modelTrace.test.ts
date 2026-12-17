/**
 * The page's trace context on a model's calls under `traceContextHeld`. Until the
 * page's exporters are plugged in, a call and a live read of the usage model reach the model without the page's span,
 * so the model's spans name no parent that no collector received, and the page sends no span for them; once they are,
 * each carries the page's span, and the model's span for it is a child of a span the page sent. The usage model's
 * member client is the page's own (`usageClientOver`), over the protocol in process instead of the socket, to the
 * model hosted in memory behind the model Worker's own session (`modelsOn`). In process the model's spans are made by
 * the caller's tracer, so the page's recorder sees them too, and what reached the model is read where the protocol
 * hands it over.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import type { Scope } from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Tracer from "effect/Tracer"
import * as RpcClient from "effect/rpc/RpcClient"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { ConsistencyTimeout } from "@alchemy.run/domain"
import { vi } from "vitest"

import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import type { Member } from "@inventory/kernel/Member"
import type { SessionVerdict } from "@inventory/kernel/SessionLookup"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import type { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { openPage, pageStart } from "../support/page.ts"

/** A span as an exporter would be given it: its name, its kind, its own id and its parent's, when it has one. */
interface Recorded {
  readonly name: string
  readonly kind: Tracer.SpanKind
  readonly spanId: string
  readonly parentId: O.Option<string>
}

/** The page's exporter, as a tracer that keeps every span it is given. */
const recorder = () => {
  const spans = A.empty<Recorded>()
  const tracer = Tracer.make({
    span: (options) => {
      const span = Tracer.nativeTracer.span(options)
      spans.push({
        name: span.name,
        kind: span.kind,
        spanId: span.spanId,
        parentId: O.map(span.parent, (parent) => parent.spanId)
      })
      return span
    }
  })
  return { spans, tracer }
}

/** What reached the model: each call's tag, and the span it names as its caller's, if any. */
interface Received {
  readonly tag: string
  readonly caller: O.Option<string>
}

/** A protocol that writes down every call it hands to the model before handing it over. */
const receiving: {
  (
    received: Array<Received>
  ): <E, R>(protocol: Layer.Layer<RpcClient.Protocol, E, R>) => Layer.Layer<RpcClient.Protocol, E, R>
  <E, R>(
    protocol: Layer.Layer<RpcClient.Protocol, E, R>,
    received: Array<Received>
  ): Layer.Layer<RpcClient.Protocol, E, R>
} = dual(
  2,
  <E, R>(
    protocol: Layer.Layer<RpcClient.Protocol, E, R>,
    received: Array<Received>
  ): Layer.Layer<RpcClient.Protocol, E, R> =>
    RpcClient.Protocol.pipe(
      Effect.map((inner) =>
        RpcClient.Protocol.of({
          ...inner,
          send: Effect.fnUntraced(function* (clientId, message, transferables): Effect.fn.Return<
            void,
            RpcClientError.RpcClientError
          > {
            Match.value(message).pipe(
              Match.tag("Request", (request) => {
                received.push({ tag: request.tag, caller: O.fromUndefinedOr(request.spanId) })
              }),
              Match.orElse(() => undefined)
            )
            return yield* inner.send(clientId, message, transferables)
          })
        })
      ),
      Layer.effect(RpcClient.Protocol),
      Layer.provide(protocol)
    )
)

type AllowanceReadError = Effect.Error<
  ReturnType<Effect.Success<typeof UsageMemberApi.Client>["AllowanceToday"]["get"]>
>

it.live(
  "a model's call and live read carry the page's trace only once its exporters are plugged in",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, ConsistencyTimeout | AllowanceReadError, Scope> {
    openPage({ ...pageStart() })
    vi.resetModules()
    const [models, telemetry, modelApp, lookups, members, ids, memberApi, Domain, draftTwin, itemTwin, heldTwin] =
      yield* Effect.all(
        [
          Effect.promise(() => import("../../../src/web/Runtime/Models.runtime.ts")),
          Effect.promise(() => import("../../../src/web/Telemetry/Telemetry.layer.ts")),
          Effect.promise(() => import("@inventory/model-app/Models")),
          Effect.promise(() => import("@inventory/kernel/SessionLookup")),
          Effect.promise(() => import("@inventory/kernel/Member")),
          Effect.promise(() => import("@inventory/kernel/Ids")),
          Effect.promise(() => import("@inventory/usage-domain/UsageMember.api")),
          Effect.promise(() => import("@alchemy.run/domain")),
          Effect.promise(() => import("@inventory/catalog-domain/Draft/DraftStore.memory")),
          Effect.promise(() => import("@inventory/catalog-domain/Item/ItemRowStore.memory")),
          Effect.promise(() => import("@inventory/catalog-domain/Item/HeldItems.memory"))
        ],
        { concurrency: "unbounded" }
      )
    const dana = members.Member.make({
      id: ids.MemberId.make("mem_dana"),
      name: "Dana Whitfield",
      role: "admin",
      organizationId: ids.OrganizationId.make("org_prairie"),
      organizationName: "Prairie"
    })
    // The model Worker's session: every call is Dana's.
    const lookup = lookups.SessionLookup.of({
      verdictOf: Effect.fn("SessionLookup.verdictOf")(function* (): Effect.fn.Return<SessionVerdict, never> {
        const at = yield* DateTime.now
        return lookups.SessionVerdict.judged({
          member: dana,
          at,
          sessionEnds: O.none(),
          operator: false,
          impersonator: O.none()
        })
      }),
      memberNow: Effect.fn("SessionLookup.memberNow")(function* (): Effect.fn.Return<O.Option<Member>, never> {
        return yield* Effect.succeedSome(dana)
      }),
      operatorOf: lookups.noOperator
    })
    const page = recorder()
    const received: Array<Received> = []
    const built = yield* Layer.build(
      modelApp.modelsOn({
        platform: Domain.InMemory,
        sessions: Layer.succeed(lookups.SessionLookup, lookup),
        catalogStores: Layer.mergeAll(
          draftTwin.draftRowsMemory,
          suggestionPassTwins,
          Layer.provideMerge(heldTwin.HeldItemsMemory, itemTwin.itemRowsMemory),
          Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)
        ),
        accessStores: AccessModelStoresMemory,
        knowledgeStores: KnowledgeModelStoresMemory,
        receipts: modelApp.processReceiptKey
      })
    )
    const hosted = yield* modelApp.HostedModels.pipe(Effect.service, Effect.provideContext(built))
    const served = Domain.protocolInProcess(memberApi.UsageMemberApi).pipe(
      Layer.provide(Layer.succeedContext(hosted.usage))
    )
    const client = yield* Layer.build(models.usageClientOver(receiving(served, received)))
    const pageTelemetry = yield* Layer.build(telemetry.browserTelemetry)
    /** A press on the page, in the page's telemetry: a read of the day's count, then its live read's first state. */
    const press = Effect.gen(function* () {
      const usage = yield* memberApi.UsageMemberApi.Client
      yield* usage.AllowanceToday.get(dana.organizationId, { atLeast: [] })
      yield* usage.AllowanceToday.watch(dana.organizationId).pipe(Stream.take(1), Stream.runDrain)
    }).pipe(
      Effect.withSpan("press"),
      Effect.provideContext(client),
      Effect.provideContext(pageTelemetry),
      Effect.scoped
    )
    const tags = ["AllowanceToday.get", "AllowanceToday.watch"]

    // Before the exporters: the model is sent no caller's span, and the page's exporter is given nothing.
    yield* press
    expect(received).toEqual(A.map(tags, (tag) => ({ tag, caller: O.none() })))
    expect(page.spans).toEqual([])

    // Plugged in: each call names a span the page's exporter was given, and the model's span for it is that span's
    // child.
    telemetry.plugIn({ tracer: page.tracer, loggers: [] })
    yield* press
    const callers = A.filterMap(
      A.drop(received, tags.length),
      Filter.fromPredicateOption((call) => call.caller)
    )
    const sentByPage = (id: string) => A.some(page.spans, (span) => span.spanId === id && span.kind === "client")
    expect([callers.length, A.every(callers, sentByPage)]).toEqual([tags.length, true])
    const continued = A.filter(
      page.spans,
      (span) => span.kind === "server" && O.exists(span.parentId, (parent) => A.contains(callers, parent))
    )
    expect(A.map(continued, (span) => span.name)).toEqual(tags)
  })
)
