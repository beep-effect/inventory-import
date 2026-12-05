/**
 * THE FORWARDING ROUTE (host-04, host-14). A member's page reaches each of the app's models on this origin at the
 * model's own address, `/api/model/<model>/member` (`/api/model/usage/member`; "A model's address", Benjamin,
 * 2026-11-29): a call is a POST there (or at a live read's address), and a live read is a WebSocket upgrade at
 * `/api/model/<model>/member/<member id>` (Benjamin, 2026-11-26: "Member id in the socket's address"; the library puts
 * the read itself in the query, `?read=`). Each is handed to the member Api of the model it names (`Models.member`),
 * and to nothing else: a name the model's Worker does not host (`HostedModel`) is not found, and no path here reaches a
 * server Api, which only the site's own code holds (`Models.usageServer`).
 *
 * **Details**
 *
 * The one thing not to break: the model's Api has no origin check of its own, so this route is the lock. Every
 * request is judged as a write by the cross-site rule before anything is read or forwarded, an upgrade included,
 * although it is a GET: a live read follows a person's data. And a live read carries no header, so the member its
 * address names is checked here against the session before it is forwarded: when the session is somebody else's, the
 * read goes on with the page's member header naming the address's member, which the model's session refuses with
 * the lookup's own sentence ("This page was opened for somebody else ..."), typed, as a page reads any refusal.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Headers from "effect/http/Headers"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { CrossSiteRequest } from "@inventory/kernel/AccessError"
import { MemberId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { RequestSource } from "@inventory/kernel/SameOrigin"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { HostedModel } from "@inventory/model-app/HostedModel"

import { modelRoutePrefix } from "../api/Model.contract.ts"
import { $I } from "../internal/identity.ts"
import { Models } from "./Models.service.ts"
import { logRefused, requestSourceOf } from "./SameOrigin.layer.ts"

/**
 * Where a page's calls go, and the start of every live read's address, for whichever hosted model `:model` names:
 * `/api/model/usage/member`.
 *
 * @category constants
 */
export const memberRoute = `${modelRoutePrefix}/:model/member`

/** True for a WebSocket upgrade: a live read. */
const isUpgrade = (request: HttpServerRequest.HttpServerRequest): boolean =>
  O.exists(Headers.get(request.headers, "upgrade"), (value) => /^websocket$/i.test(value))

const refusedAsCrossSite = HttpServerResponse.schemaJson(CrossSiteRequest)(CrossSiteRequest.make({}), {
  status: 403
}).pipe(
  Effect.catchTag("HttpBodyError", () =>
    Effect.die(Invariant.make({ message: "The 403 for a call from another site did not encode" }))
  )
)

/**
 * The page's member header a live read is forwarded with: none when the session is the address's member's (or there
 * is no session, which the model refuses itself), and the address's member when the session is somebody else's, so
 * the model refuses it.
 */
const pageMemberFor: {
  (headers: Headers.Headers): (addressed: MemberId) => Effect.Effect<O.Option<MemberId>, never, SessionLookup>
  (addressed: MemberId, headers: Headers.Headers): Effect.Effect<O.Option<MemberId>, never, SessionLookup>
} = dual(
  2,
  Effect.fnUntraced(function* (
    addressed: MemberId,
    headers: Headers.Headers
  ): Effect.fn.Return<O.Option<MemberId>, never, SessionLookup> {
    const sessions = yield* SessionLookup
    const verdict = yield* sessions.verdictOf(headers).pipe(Effect.option)
    return O.flatMap(verdict, (judged) => (judged.member.id === addressed ? O.none() : O.some(addressed)))
  })
)

/** What a request's address names: the model, and for a live read the member. */
class Addressed extends S.Opaque<Addressed, { readonly brand: unique symbol }>()(
  S.Struct({
    model: S.String.pipe(S.annotateKey({ description: "The model the address names" }), S.OptionFromOptional),
    member: S.String.pipe(
      S.annotateKey({ description: "The member a live read's address names" }),
      S.OptionFromOptional
    )
  }).pipe(
    $I.annotate("Addressed", {
      description: "What a request's address names: the model, and for a live read the member"
    })
  )
) {}

/** The encoded form of `Addressed`: the route's path parameters. */
declare namespace Addressed {
  export interface Encoded {
    readonly model?: string | undefined
    readonly member?: string | undefined
  }
}

/** The route's path parameters, decoded; every parameter is a string or absent, so the decode cannot fail. */
const addressedNow = Effect.flatMap(HttpRouter.params, S.decodeUnknownEffect(Addressed)).pipe(
  Effect.catchTag("SchemaError", () =>
    Effect.die(
      Invariant.make({ message: "The model route's path parameters, each a string or absent, did not decode" })
    )
  )
)

/**
 * One request to the route, on the models and the session lookup the route was built with: judged, then forwarded or
 * refused. `addressed` is what its path names: the model, and the member of a live read.
 */
const forward = (reach: { readonly models: Models["Service"]; readonly sessions: SessionLookup["Service"] }) =>
  Effect.fnUntraced(function* (
    addressed: Addressed
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest> {
    const request = yield* HttpServerRequest.HttpServerRequest
    const upgrade = isUpgrade(request)
    if (!upgrade && request.method !== "POST") return HttpServerResponse.empty({ status: 405 })
    const source = requestSourceOf({ request, asWrite: true })
    if (!RequestSource.allows(source)) {
      yield* logRefused(source)
      return yield* refusedAsCrossSite
    }
    // Judged first, so a page of another site is not told which models there are.
    const named: O.Option<HostedModel> = O.flatMap(addressed.model, S.decodeUnknownOption(HostedModel))
    if (O.isNone(named)) return HttpServerResponse.empty({ status: 404 })
    const model = named.value
    if (!upgrade) return yield* reach.models.member({ model, request, pageMember: O.none() })
    // A live read is one member's: its address must name them.
    const member = O.flatMap(addressed.member, S.decodeOption(MemberId))
    if (O.isNone(member)) return HttpServerResponse.empty({ status: 404 })
    const pageMember = yield* pageMemberFor(member.value, request.headers).pipe(
      Effect.provideService(SessionLookup, reach.sessions)
    )
    return yield* reach.models.member({ model, request, pageMember })
  })

// Named so the linter does not read it as a React hook (pattern 6 in docs/patterns.md).
const withRouter = HttpRouter.use

/**
 * The route on the app's router: `/api/model/:model/member` for calls, `/api/model/:model/member/:member` for a live
 * read (and the calls of the client a live read is opened on). Built on the models (`Models`) and the one session
 * lookup. The address usage had before (`/api/model/member`) matches neither, so it is not found, as any path is that
 * the app does not answer.
 *
 * @category layers
 */
export const ModelRoute = withRouter(
  Effect.fnUntraced(function* (router): Effect.fn.Return<void, never, Models | SessionLookup> {
    const answer = forward({ models: yield* Models, sessions: yield* SessionLookup })
    yield* router.add("*", memberRoute, Effect.flatMap(addressedNow, answer))
    yield* router.add("*", `${memberRoute}/:member`, Effect.flatMap(addressedNow, answer))
  })
)
