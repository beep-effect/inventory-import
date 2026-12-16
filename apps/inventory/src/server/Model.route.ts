/**
 * THE FORWARDING ROUTE (host-04, host-14). A member's page reaches each of the app's models on this origin at the
 * model's own address, `/api/model/<model>/member` (`/api/model/usage/member`): a call is a POST there (or at a live read's address), and a live read is a WebSocket upgrade at
 * `/api/model/<model>/member?member=<member id>`. Older pages may still use a path suffix for the member. The library
 * puts the read itself in `read`. Each is handed to the member Api of the model it names (`Models.member`),
 * and to nothing else: a name the model's Worker does not host (`HostedModel`) is not found, and no path here reaches a
 * server Api, which only the site's own code holds (`Models.usageServer`). One more address, `/api/model/access/admin`,
 * founds a new organization on the access model, and only for a session the operator list names: any other is not
 * found, so a page is not told the address is there. The operator sends the name and the founder's account; both ids
 * are minted here, and a founding that names an organization of its own is refused, so no founding meets rows already
 * stored.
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
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Headers from "effect/http/Headers"
import type * as HttpBody from "effect/http/HttpBody"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { OrganizationName } from "@inventory/access-domain/Organization/values/OrganizationName.value"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { CrossSiteRequest } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { RequestSource } from "@inventory/kernel/SameOrigin"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { Sentence } from "@inventory/kernel/Text"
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
 * Where a named operator's own session founds a new organization on the access model: `/api/model/access/admin`.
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

/** What a named operator asks to found: the new organization's name, and the account that becomes its first admin. */
class FoundingAsked extends S.Opaque<FoundingAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    name: OrganizationName.pipe(S.annotateKey({ description: "The new organization's name" })),
    founder: UserId.pipe(S.annotateKey({ description: "The account that becomes the organization's first admin" }))
  }).pipe(
    $I.annotate("FoundingAsked", {
      description: "What a named operator asks to found: a new organization's name and its first admin's account"
    })
  )
) {}

/** The encoded form of `FoundingAsked`: the JSON body an operator sends. */
declare namespace FoundingAsked {
  export interface Encoded {
    readonly name: OrganizationName.Encoded
    readonly founder: UserId.Encoded
  }
}

/** The organization founded, under the ids minted here, and its first admin's membership. */
class Founded extends S.Opaque<Founded, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The id minted for the new organization" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "The id minted for its first admin's membership" }))
  }).pipe(
    $I.annotate("Founded", {
      description: "The organization founded, under the ids minted here, and its first admin's membership"
    })
  )
) {}

/** The encoded form of `Founded`: the JSON body of a founding taken. */
declare namespace Founded {
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly memberId: MemberId.Encoded
  }
}

/** A founding refused before it was sent: its body was not a name and a founder alone. */
class FoundingNotRead extends S.Opaque<FoundingNotRead, { readonly brand: unique symbol }>()(
  S.Struct({
    reason: Sentence.pipe(S.annotateKey({ description: "What to send instead, in words" }))
  }).pipe(
    $I.annotate("FoundingNotRead", {
      description: "A founding refused before it was sent: its body was not a name and a founder alone"
    })
  )
) {}

/** The encoded form of `FoundingNotRead`: the JSON body of the 400. */
declare namespace FoundingNotRead {
  export interface Encoded {
    readonly reason: Sentence.Encoded
  }
}

/**
 * Why a founding is not read: its body must name the organization and its founder, and nothing else. The ids are
 * minted here, so a body naming an organization (one already stored, or any other) is refused.
 */
const notRead = FoundingNotRead.make({
  reason: Sentence.make(
    "Send the organization's name and the founder's account id, and nothing else: the organization's id is made here."
  )
})

/** The refusals the access model answers a founding with, read by their tag. */
const FoundingRefusal = S.Union([...FoundOrganization.Command.rejects]).pipe(S.toTaggedUnion("_tag"))

/** An answer whose body did not encode: each body here is a value of its own schema, so this is a defect. */
const encodedOrDie = <A, R>(
  self: Effect.Effect<A, HttpBody.HttpBodyError, R>
): Effect.Effect<A, never, R> =>
  Effect.catchTag(self, "HttpBodyError", () =>
    Effect.die(Invariant.make({ message: "An answer of the founding route did not encode" }))
  )

/** The model's refusal of a founding, with the status the refusal declares, or the records not reached (503). */
const foundingRefused = (
  failure: FoundOrganization.Refusal | StorageUnavailable
): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
  StorageUnavailable.is(failure)
    ? HttpServerResponse.schemaJson(StorageUnavailable)(failure, { status: 503 }).pipe(encodedOrDie)
    : HttpServerResponse.schemaJson(FoundingRefusal)(failure, {
        status: FoundingRefusal.match(failure, { FounderIsTheOperator: () => 403, AlreadyFounded: () => 409 })
      }).pipe(encodedOrDie)

/** Founds what an operator asked, under two ids minted here, and answers with them or with why it was not done. */
const founding = ({
  models,
  random
}: {
  readonly models: Models["Service"]
  readonly random: SecureRandom.SecureRandom["Service"]
}) =>
  Effect.fnUntraced(function* ({
    asked,
    headers
  }: {
    readonly asked: FoundingAsked
    readonly headers: Headers.Headers
  }): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
    const organization = yield* random.uuidV4()
    const member = yield* random.uuidV4()
    const command = FoundOrganization.Command.make({
      organizationId: OrganizationId.make(organization),
      name: asked.name,
      memberId: MemberId.make(member),
      userId: asked.founder
    })
    const sent = yield* models.found({ command, headers }).pipe(Effect.result)
    if (Result.isFailure(sent)) return yield* foundingRefused(sent.failure)
    const answer = Founded.make({ organizationId: command.organizationId, memberId: command.memberId })
    return yield* HttpServerResponse.schemaJson(Founded)(answer, { status: 201 }).pipe(encodedOrDie)
  })

/**
 * A founding, judged before it is sent: a POST from this site, from a session the operator list names, whose body is a
 * name and a founder alone. A session the list does not name is not found, with no body, so nobody else learns the
 * address is there; the model's Worker judges the session again.
 */
const forwardAdmin = ({
  models,
  sessions,
  random
}: {
  readonly models: Models["Service"]
  readonly sessions: SessionLookup["Service"]
  readonly random: SecureRandom.SecureRandom["Service"]
}) => {
  const found = founding({ models, random })
  return Effect.fnUntraced(function* (): Effect.fn.Return<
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
    const asked = yield* HttpServerRequest.schemaBodyJson(FoundingAsked, { onExcessProperty: "error" }).pipe(
      Effect.option
    )
    if (O.isNone(asked))
      return yield* HttpServerResponse.schemaJson(FoundingNotRead)(notRead, { status: 400 }).pipe(encodedOrDie)
    return yield* found({ asked: asked.value, headers: request.headers })
  })
}

// The alias distinguishes router registration from a React hook.
const withRouter = HttpRouter.use

/**
 * The route on the app's router. Calls and upgrades reach `/api/model/:model/member`. A legacy address can still
 * supply the member as a suffix. A named operator's founding reaches `/api/model/access/admin`, its ids minted here.
 *
 * @category layers
 */
export const ModelRoute = withRouter(
  Effect.fnUntraced(function* (router): Effect.fn.Return<
    void,
    never,
    Models | SessionLookup | SecureRandom.SecureRandom
  > {
    const models = yield* Models
    const sessions = yield* SessionLookup
    const random = yield* SecureRandom.SecureRandom
    const answer = forward(models)
    yield* router.add("*", adminRoute, forwardAdmin({ models, sessions, random })())
    yield* router.add("*", memberRoute, Effect.flatMap(addressedNow, answer))
    yield* router.add("*", `${memberRoute}/:member`, Effect.flatMap(addressedNow, answer))
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))
