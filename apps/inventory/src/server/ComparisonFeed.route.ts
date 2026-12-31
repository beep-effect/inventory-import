/**
 * The inventory feed's routes: the same-origin reading of one organization's Shape, the change log's present place,
 * and the calls of the relay. They are mounted only where the feed's settings are given, on the site's own origin.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { BetterAuth } from "@beep/better-auth/BetterAuth"

import type { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import type { OfflineMember } from "@inventory/access-host/OfflineMember"
import { offlineReaders } from "@inventory/access-host/OfflineMember"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import type { ChangeLogShape } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import type { ShapeScopeShape } from "@inventory/catalog-domain/Comparison/ShapeScope.port"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ComparisonFeedSettings } from "./ComparisonFeed.config.ts"
import { feedPaths } from "./ComparisonFeed.data.ts"
import { ShapeQuestion, isRelay, shapeAnswer, shapeRequest } from "./ComparisonFeed.rules.ts"

/**
 * What the feed's routes stand on.
 *
 * @category models
 */
export interface ComparisonFeed {
  readonly settings: ComparisonFeedSettings
  /** The build of its organization's copy a member may read now. */
  readonly scopeOf: ShapeScopeShape["of"]
  /** Where an organization's change log stands now. */
  readonly headOf: ChangeLogShape["head"]
  /** Answers the relay's calls. It asks nobody who they are. */
  readonly relay: Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    never,
    HttpServerRequest.HttpServerRequest | Scope.Scope
  >
}

const refused = (status: number) => HttpServerResponse.empty({ status })
const forbidden = refused(403)
const unavailable = refused(503)

/** Longer than Electric holds a request that waits for a change. */
const patience = "60 seconds"

/** Electric's whole answer, read before any of it is released. */
const asked = Effect.fnUntraced(function* (
  input: Parameters<typeof shapeRequest>[0]
): Effect.fn.Return<HttpServerResponse.HttpServerResponse, HttpClientError.HttpClientError, HttpClient.HttpClient> {
  const response = yield* shapeRequest(input).pipe(HttpClient.execute)
  const body = yield* response.arrayBuffer
  return shapeAnswer({ response, body: new Uint8Array(body) })
})

type Answered = Effect.Effect<
  HttpServerResponse.HttpServerResponse,
  NotSignedIn | StorageUnavailable | HttpClientError.HttpClientError,
  HttpClient.HttpClient
>

/** The routes' answers for signed-in members, each checked against the session and the membership as they are now. */
const readers = ({ feed, memberOf }: { readonly feed: ComparisonFeed; readonly memberOf: OfflineMember }) => {
  const shapeFor = Effect.fnUntraced(function* ({
    request,
    member
  }: {
    readonly request: HttpServerRequest.HttpServerRequest
    readonly member: Member
  }): Effect.fn.Return<Effect.Success<Answered>, Effect.Error<Answered>, HttpClient.HttpClient> {
    const question = HttpServerRequest.toURL(request).pipe(
      O.map(HttpServerRequest.searchParamsFromURL),
      O.flatMap(ShapeQuestion.decodeUnknownOption)
    )
    // Never 400: to a browser that has read before, it means that its copy can no longer be continued.
    if (O.isNone(question)) return refused(422)
    const scope = yield* feed.scopeOf(member)
    if (O.isNone(scope)) return unavailable
    const answer = yield* asked({ settings: feed.settings, scope: scope.value, question: question.value })
    // The answer may have waited while the person left or signed out.
    const still = yield* memberOf(request)
    return O.exists(still, (now) => Member.key(now) === Member.key(member)) ? answer : forbidden
  })
  const headFor = Effect.fnUntraced(function* ({
    member
  }: {
    readonly member: Member
  }): Effect.fn.Return<HttpServerResponse.HttpServerResponse, StorageUnavailable> {
    const head = yield* feed.headOf(member.organizationId)
    if (O.isNone(head)) return unavailable
    return yield* HttpServerResponse.schemaJson(ScopeHead)(head.value).pipe(
      Effect.catchTag("HttpBodyError", () =>
        Effect.die(Invariant.make({ message: "The change log's place did not encode" }))
      )
    )
  })
  const forMember =
    (answer: (input: { readonly request: HttpServerRequest.HttpServerRequest; readonly member: Member }) => Answered) =>
    (request: HttpServerRequest.HttpServerRequest) =>
      memberOf(request).pipe(
        Effect.flatMap(
          O.match({ onNone: () => Effect.succeed(forbidden), onSome: (member) => answer({ request, member }) })
        ),
        Effect.timeoutOrElse({ duration: patience, orElse: () => Effect.succeed(unavailable) }),
        Effect.catchTag("NotSignedIn", () => Effect.succeed(refused(401))),
        // The cause can name the filter's values, so only the fact is logged.
        Effect.catchCause(() => Effect.logWarning("The inventory feed could not answer").pipe(Effect.as(unavailable)))
      )
  return { shape: forMember(shapeFor), head: forMember(headFor) }
}

/** The relay's calls, answered only for this computer's relay. */
const relayed = ({ origin, feed: { settings, relay } }: { readonly origin: string; readonly feed: ComparisonFeed }) =>
  Effect.fnUntraced(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest | Scope.Scope> {
    const allowed = O.exists(HttpServerRequest.toURL(request), (url) =>
      isRelay({ request: { url, headers: request.headers }, origin, secret: settings.relaySecret })
    )
    return yield* allowed ? relay : Effect.succeed(forbidden)
  })

const mounted = (feed: ComparisonFeed) =>
  Effect.fnUntraced(function* (
    router: HttpRouter.HttpRouter
  ): Effect.fn.Return<void, never, BetterAuth | MemberDirectory | HttpClient.HttpClient> {
    const site = yield* offlineReaders
    if (O.isNone(site)) return
    const { origin, memberOf } = site.value
    const http = yield* HttpClient.HttpClient
    const { shape, head } = readers({ feed, memberOf })
    const provided = Effect.provideService(HttpClient.HttpClient, http)
    yield* router.add("GET", feedPaths.available, HttpServerResponse.empty({ status: 204 }))
    yield* router.add("GET", feedPaths.shape, (request) => provided(shape(request)))
    yield* router.add("GET", feedPaths.head, (request) => provided(head(request)))
    yield* router.add("POST", feedPaths.relay, relayed({ origin, feed }))
  })

/**
 * Mounts the feed where the site prepares browsers for offline work, and nothing anywhere else.
 *
 * @category layers
 */
export const comparisonFeedRoutes = flow(mounted, HttpRouter.use)
