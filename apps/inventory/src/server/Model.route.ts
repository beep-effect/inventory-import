/**
 * THE FORWARDING ROUTE (host-04, host-14). A member's page reaches each of the app's models on this origin at the
 * model's own address, `/api/model/<model>/member` (`/api/model/usage/member`): a call is a POST there (or at a live read's address), and a live read is a WebSocket upgrade at
 * `/api/model/<model>/member?member=<member id>`. Older pages may still use a path suffix for the member. The library
 * puts the read itself in `read`. Each is handed to the member Api of the model it names (`Models.member`),
 * and to nothing else: a name the model's Worker does not host (`HostedModel`) is not found, and no path here reaches a
 * server Api, which only the site's own code holds (`Models.usageServer`). One more address, `/api/model/access/admin`,
 * founds an organization on the access model, and only for a session the operator list names: any other is not
 * found, so a page is not told the address is there. The operator sends a UUID idempotency key with either the name
 * and founder's account for a new organization or the id of a stored organization.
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
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Headers from "effect/http/Headers"
import type * as HttpBody from "effect/http/HttpBody"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { nameUuidOf } from "@beep/text/NameUuid"

import { OrganizationName } from "@inventory/access-domain/Organization/values/OrganizationName.value"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { CrossSiteRequest } from "@inventory/kernel/AccessError"
import { MemberId, OrganizationId, RequestId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { RequestSource } from "@inventory/kernel/SameOrigin"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { Sentence } from "@inventory/kernel/Text"
import { HostedModel } from "@inventory/model-app/HostedModel"

import { modelLiveMemberParam, modelRoutePrefix } from "../api/Model.contract.ts"
import { $I } from "../internal/identity.ts"
import { FoundingAccounts } from "./FoundingAccounts.service.ts"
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
 * Where a named operator's own session founds an organization on the access model: `/api/model/access/admin`.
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
 * An operator's request to found an organization with an idempotency key
 *
 * @see {@link FoundingAsked.Encoded} for the JSON request
 */
class FoundingAsked extends S.Opaque<FoundingAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    name: OrganizationName.pipe(S.annotateKey({ description: "The new organization's name" })),
    founder: UserId.pipe(S.annotateKey({ description: "The account that becomes the organization's first admin" })),
    idempotencyKey: RequestId.pipe(S.annotateKey({ description: "The UUID to reuse when resending this founding" }))
  }).pipe(
    $I.annotate("FoundingAsked", {
      description: "An operator's request to found an organization with an idempotency key"
    })
  )
) {}

declare namespace FoundingAsked {
  /**
   * The JSON body an operator sends.
   *
   * @see {@link FoundingAsked} for the request it decodes to
   */
  export interface Encoded {
    readonly name: OrganizationName.Encoded
    readonly founder: UserId.Encoded
    readonly idempotencyKey: RequestId.Encoded
  }
}

/** An operator's request to found an organization under its stored id */
class StoredFoundingAsked extends S.Opaque<StoredFoundingAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The stored organization's id" })),
    idempotencyKey: RequestId.pipe(S.annotateKey({ description: "The UUID to reuse when resending this founding" }))
  }).pipe(
    $I.annotate("StoredFoundingAsked", {
      description: "An operator's request to found an organization under its stored id"
    })
  )
) {}

/**
 * The ids of the founded organization and its first admin's membership
 *
 * @see {@link Founded.Encoded} for the JSON response
 */
class Founded extends S.Opaque<Founded, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The id of the founded organization" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "The id of its first admin's membership" }))
  }).pipe(
    $I.annotate("Founded", {
      description: "The ids of the founded organization and its first admin's membership"
    })
  )
) {}

declare namespace Founded {
  /**
   * The JSON body of a recorded founding.
   *
   * @see {@link Founded} for the response it decodes to
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly memberId: MemberId.Encoded
  }
}

/**
 * What the operator can do when a founding needs attention
 *
 * @see {@link FoundingMessage.Encoded} for the JSON response
 */
class FoundingMessage extends S.Opaque<FoundingMessage, { readonly brand: unique symbol }>()(
  S.Struct({
    reason: Sentence.pipe(S.annotateKey({ description: "What to send instead, in words" }))
  }).pipe(
    $I.annotate("FoundingMessage", {
      description: "What the operator can do when a founding needs attention"
    })
  )
) {}

declare namespace FoundingMessage {
  /**
   * The JSON body explaining a founding response.
   *
   * @see {@link FoundingMessage} for the response it decodes to
   */
  export interface Encoded {
    readonly reason: Sentence.Encoded
  }
}

/** The refusals the access model answers a founding with, read by their tag. */
const FoundingRefusal = S.Union([...FoundOrganization.Command.rejects]).pipe(S.toTaggedUnion("_tag"))

/** An answer whose body did not encode: each body here is a value of its own schema, so this is a defect. */
const encodedOrDie = <A, R>(self: Effect.Effect<A, HttpBody.HttpBodyError, R>): Effect.Effect<A, never, R> =>
  Effect.catchTag(self, "HttpBodyError", () =>
    Effect.die(Invariant.make({ message: "An answer of the founding route did not encode" }))
  )

const foundingMessage = ({ status, reason }: { readonly status: number; readonly reason: Sentence }) =>
  HttpServerResponse.schemaJson(FoundingMessage)(FoundingMessage.make({ reason }), { status }).pipe(encodedOrDie)

/** The model's refusal of a founding, or an acknowledgement that could not be confirmed. */
const foundingRefused = Effect.fnUntraced(function* (
  failure: FoundOrganization.Refusal | StorageUnavailable
): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
  if (StorageUnavailable.is(failure))
    return yield* foundingMessage({
      status: 503,
      reason: Sentence.make(
        "The founding could not be confirmed. Resend the same request with the same idempotency key."
      )
    })
  const status = FoundingRefusal.match(failure, { FounderIsTheOperator: () => 403, AlreadyFounded: () => 409 })
  if (status === 409) yield* Effect.logWarning("The access model refused a founding under an existing organization id")
  return yield* HttpServerResponse.schemaJson(FoundingRefusal)(failure, { status }).pipe(encodedOrDie)
})

/** Derives a stable id for a founding. The installed digest supplies the UUID on all hosts. */
const foundingId = (name: string): Effect.Effect<string> =>
  nameUuidOf(name).pipe(
    Effect.fromOption,
    Effect.catchTag("NoSuchElementError", () =>
      Effect.die(Invariant.make({ message: "The founding id could not be derived" }))
    )
  )

/** Sends a founding only for an account that exists and can be linked by the D1 member roster. */
const founding = ({
  models,
  accounts
}: {
  readonly models: Models["Service"]
  readonly accounts: FoundingAccounts["Service"]
}) =>
  Effect.fnUntraced(function* ({
    command,
    headers,
    storedKey
  }: {
    readonly command: FoundOrganization.Command
    readonly headers: Headers.Headers
    readonly storedKey: O.Option<string>
  }): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
    const known = yield* accounts.canFound(command.userId).pipe(Effect.result)
    if (Result.isFailure(known)) return yield* foundingRefused(known.failure)
    if (!known.success)
      return yield* foundingMessage({
        status: 400,
        reason: storedKey.pipe(
          O.match({
            onNone: () => "Choose a founder with an account on this stage's member roster.",
            onSome: () => "Restore the earliest eligible admin's account on this stage, then resend the founding."
          }),
          Sentence.make
        )
      })
    // An accepted receipt can be replayed without comparing its payload. Bind the id to the command's input,
    // and for stored organizations also to the operator and request key, since their row ids are fixed.
    const input = `${command.organizationId}:${command.memberId}:${command.userId}:${command.name}`
    const commandId = yield* storedKey.pipe(
      O.match({
        onNone: () => `FoundOrganization:command:${input}`,
        onSome: (key) => `FoundOrganization:stored:${key}:${input}`
      }),
      foundingId
    )
    const sent = yield* models
      .found({ command, headers, commandId })
      .pipe(Effect.retry({ times: 1, while: StorageUnavailable.is }), Effect.result)
    if (Result.isFailure(sent)) return yield* foundingRefused(sent.failure)
    const answer = Founded.make({ organizationId: command.organizationId, memberId: command.memberId })
    return yield* HttpServerResponse.schemaJson(Founded)(answer, { status: 201 }).pipe(encodedOrDie)
  })

/** Resolves the stored ids and name before sending a founding. */
const foundStored = Effect.fnUntraced(function* ({
  accounts,
  found,
  asked,
  headers,
  operator
}: {
  readonly accounts: FoundingAccounts["Service"]
  readonly found: ReturnType<typeof founding>
  readonly asked: StoredFoundingAsked
  readonly headers: Headers.Headers
  readonly operator: UserId
}): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
  const read = yield* accounts.storedFounding(asked.organizationId).pipe(Effect.result)
  if (Result.isFailure(read)) return yield* foundingRefused(read.failure)
  if (O.isNone(read.success))
    return yield* foundingMessage({
      status: 404,
      reason: Sentence.make("Use the id of an organization stored on this stage.")
    })
  const { name, memberId, userId } = read.success.value
  if (O.isNone(memberId) || O.isNone(userId))
    return yield* foundingMessage({
      status: 400,
      reason: Sentence.make("Give an active admin in this organization a linked account, then resend the founding.")
    })
  const command = FoundOrganization.Command.make({
    organizationId: asked.organizationId,
    name,
    memberId: memberId.value,
    userId: userId.value
  })
  return yield* found({ command, headers, storedKey: O.some(`${operator}:${asked.idempotencyKey}`) })
})

/** Derives the same two ids for each resend of a new founding. */
const newFounding = Effect.fnUntraced(function* ({
  asked,
  operator
}: {
  readonly asked: FoundingAsked
  readonly operator: UserId
}): Effect.fn.Return<FoundOrganization.Command> {
  const key = `${operator}:${asked.idempotencyKey}`
  const organization = yield* foundingId(`FoundOrganization:organization:${key}`)
  const member = yield* foundingId(`FoundOrganization:member:${key}`)
  return FoundOrganization.Command.make({
    organizationId: OrganizationId.make(organization),
    name: asked.name,
    memberId: MemberId.make(member),
    userId: asked.founder
  })
})

/** A same-site POST from a named operator. The model's Worker judges the session again. */
const forwardAdmin = ({
  models,
  sessions,
  accounts
}: {
  readonly models: Models["Service"]
  readonly sessions: SessionLookup["Service"]
  readonly accounts: FoundingAccounts["Service"]
}) => {
  const found = founding({ models, accounts })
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
    const headers = request.headers
    // The body is read once and kept, so each shape decodes it strictly: a body mixing the two fits neither.
    const stored = yield* HttpServerRequest.schemaBodyJson(StoredFoundingAsked, { onExcessProperty: "error" }).pipe(
      Effect.option
    )
    if (O.isSome(stored))
      return yield* foundStored({ accounts, found, asked: stored.value, headers, operator: operator.value })
    const asked = yield* HttpServerRequest.schemaBodyJson(FoundingAsked, { onExcessProperty: "error" }).pipe(
      Effect.option
    )
    if (O.isNone(asked))
      return yield* foundingMessage({
        status: 400,
        reason: Sentence.make(
          "Send a UUID idempotency key with either the stored organization id or the new organization's name and founder's account id."
        )
      })
    const command = yield* newFounding({ asked: asked.value, operator: operator.value })
    return yield* found({ command, headers, storedKey: O.none() })
  })
}

// The alias distinguishes router registration from a React hook.
const withRouter = HttpRouter.use

/**
 * The route on the app's router. Calls and upgrades reach `/api/model/:model/member`. A legacy address can still
 * supply the member as a suffix. Access member calls use the same forwarding route. A named operator's founding
 * reaches `/api/model/access/admin`, using stored or derived ids.
 *
 * @category layers
 */
export const ModelRoute = withRouter(
  Effect.fnUntraced(function* (router): Effect.fn.Return<void, never, FoundingAccounts | Models | SessionLookup> {
    const models = yield* Models
    const sessions = yield* SessionLookup
    const accounts = yield* FoundingAccounts
    const answer = forward(models)
    yield* router.add("*", adminRoute, forwardAdmin({ models, sessions, accounts })())
    yield* router.add("*", memberRoute, Effect.flatMap(addressedNow, answer))
    yield* router.add("*", `${memberRoute}/:member`, Effect.flatMap(addressedNow, answer))
  })
)
