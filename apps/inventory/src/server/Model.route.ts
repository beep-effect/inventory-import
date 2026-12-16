/**
 * THE FORWARDING ROUTE (host-04, host-14). A member's page reaches each of the app's models on this origin at the
 * model's own address, `/api/model/<model>/member` (`/api/model/usage/member`): a call is a POST there (or at a live read's address), and a live read is a WebSocket upgrade at
 * `/api/model/<model>/member?member=<member id>`. Older pages may still use a path suffix for the member. The library
 * puts the read itself in `read`. Each is handed to the member Api of the model it names (`Models.member`),
 * and to nothing else: a name the model's Worker does not host (`HostedModel`) is not found, and no path here reaches a
 * server Api, which only the site's own code holds (`Models.usageServer`). One more address, `/api/model/access/admin`,
 * reaches the access model's admin Api, and only for a session the operator list names: any other is not found, so a
 * page is not told the address is there.
 *
 * **Details**
 *
 * The one thing not to break: the model's Api has no origin check of its own, so this route is the lock. Every
 * request is judged as a write by the cross-site rule before anything is read or forwarded, an upgrade included,
 * although it is a GET: a live read follows a person's data. The route forwards the validated member id from the
 * address so the model can check it against the same session it uses to authorize the read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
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

import { modelLiveMemberParam, modelRoutePrefix } from "../api/Model.contract.ts"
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

/**
 * Where a named operator's own session sends what only an operator may send to the access model:
 * `/api/model/access/admin`.
 *
 * @category constants
 */
export const adminRoute = `${modelRoutePrefix}/access/admin`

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
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(Addressed)
}

/** The encoded form of `Addressed`: the route's path parameters. */
declare namespace Addressed {
  export interface Encoded {
    readonly model?: string | undefined
    readonly member?: string | undefined
  }
}

/** The route's path parameters, decoded; every parameter is a string or absent, so the decode cannot fail. */
const addressedNow = Effect.flatMap(HttpRouter.params, Addressed.decodeUnknownEffect).pipe(
  Effect.catchTag("SchemaError", () =>
    Effect.die(
      Invariant.make({ message: "The model route's path parameters, each a string or absent, did not decode" })
    )
  )
)

/** The query and legacy suffix must agree when a socket address supplies both. */
const memberAt = ({
  request,
  suffix
}: {
  readonly request: HttpServerRequest.HttpServerRequest
  readonly suffix: O.Option<string>
}): O.Option<MemberId> =>
  O.flatMap(HttpServerRequest.toURL(request), (url) => {
    const candidates = url.searchParams.getAll(modelLiveMemberParam)
    if (candidates.length > 1) return O.none()
    const query = A.head(candidates)
    if (O.isNone(suffix)) return O.flatMap(query, MemberId.decodeOption)
    const legacy = MemberId.decodeOption(suffix.value)
    return O.isNone(query) ? legacy : O.filter(legacy, (id) => id === query.value)
  })

/**
 * One request judged before forwarding. Its path names the model and, for a live read, the addressed member.
 */
const forward = (models: Models["Service"]) =>
  Effect.fnUntraced(function* (
    addressed: Addressed
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest> {
    const request = yield* HttpServerRequest.HttpServerRequest
    const upgrade = isUpgrade(request)
    if (request.method !== (upgrade ? "GET" : "POST")) return HttpServerResponse.empty({ status: 405 })
    const refused = yield* crossSiteRefusal(request)
    if (O.isSome(refused)) return refused.value
    // Judged first, so a page of another site is not told which models there are.
    const named: O.Option<HostedModel> = O.flatMap(addressed.model, HostedModel.decodeUnknownOption)
    if (O.isNone(named)) return HttpServerResponse.empty({ status: 404 })
    const model = named.value
    if (!upgrade) return yield* models.member({ model, request, addressedMember: O.none() })
    // A live read is one member's: its address must name them.
    const member = memberAt({ request, suffix: addressed.member })
    if (O.isNone(member)) return HttpServerResponse.empty({ status: 404 })
    return yield* models.member({ model, request, addressedMember: member })
  })

/** The cross-site refusal, or none: judged first on every request, before anything is read or forwarded. */
const crossSiteRefusal = Effect.fnUntraced(function* (
  request: HttpServerRequest.HttpServerRequest
): Effect.fn.Return<O.Option<HttpServerResponse.HttpServerResponse>> {
  const source = requestSourceOf({ request, asWrite: true })
  if (RequestSource.allows(source)) return O.none()
  yield* logRefused(source)
  const refusal = yield* refusedAsCrossSite
  return O.some(refusal)
})

/**
 * A call to the access model's admin Api, judged before forwarding: a POST from this site, from a session the operator
 * list names. Anything else is not found, with no body, so nobody else learns the address is there; the model's Worker
 * judges the session again.
 */
const forwardAdmin = ({
  models,
  sessions
}: {
  readonly models: Models["Service"]
  readonly sessions: SessionLookup["Service"]
}) =>
  Effect.fnUntraced(function* (): Effect.fn.Return<
    HttpServerResponse.HttpServerResponse,
    never,
    HttpServerRequest.HttpServerRequest
  > {
    const request = yield* HttpServerRequest.HttpServerRequest
    if (request.method !== "POST") return HttpServerResponse.empty({ status: 405 })
    const refused = yield* crossSiteRefusal(request)
    if (O.isSome(refused)) return refused.value
    const operator = yield* sessions.operatorOf(request.headers).pipe(Effect.orElseSucceed(() => O.none()))
    if (O.isNone(operator)) return HttpServerResponse.empty({ status: 404 })
    return yield* models.accessAdmin(request)
  })

// The alias distinguishes router registration from a React hook.
const withRouter = HttpRouter.use

/**
 * The route on the app's router. Calls and upgrades reach `/api/model/:model/member`. A legacy address can still
 * supply the member as a suffix. A named operator's calls reach `/api/model/access/admin`.
 *
 * @category layers
 */
export const ModelRoute = withRouter(
  Effect.fnUntraced(function* (router): Effect.fn.Return<void, never, Models | SessionLookup> {
    const models = yield* Models
    const sessions = yield* SessionLookup
    const answer = forward(models)
    yield* router.add("*", adminRoute, forwardAdmin({ models, sessions })())
    yield* router.add("*", memberRoute, Effect.flatMap(addressedNow, answer))
    yield* router.add("*", `${memberRoute}/:member`, Effect.flatMap(addressedNow, answer))
  })
)
