/**
 * {@link KeyItemsRoute} reads an organization's items using the `x-api-key` header ({@link apiKeyHeader}). The
 * key must grant items-read under the organization or personal configuration. The route returns
 * {@link ApiKeyRefused} for another organization and for personal keys once the member leaves {@link MemberDirectory}.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Headers from "effect/http/Headers"
import * as HttpRouter from "effect/http/HttpRouter"
import type * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"

import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ApiKeyRefused, readOrganizationItems, verifyOrganizationKey } from "./ApiKeyItems.adapter.ts"
import type { McpItemSourceShape } from "./McpItems.http.ts"
import { McpItemSource } from "./McpItems.http.ts"
import { $I } from "./internal/identity.ts"

/**
 * The HTTP header where {@link KeyItemsRoute} expects an organization or personal API key.
 *
 * @category constants
 */
export const apiKeyHeader = "x-api-key"

/**
 * The route pattern for {@link KeyItemsRoute}. Use {@link apiKeyItemsPathOf} to build a path for a specific
 * organization.
 *
 * @category constants
 */
export const apiKeyItemsPath = "/api/keys/organizations/:organizationId/items"

/**
 * Builds a concrete path matching {@link apiKeyItemsPath} by encoding `organizationId` as a path segment.
 *
 * @category getters
 */
export const apiKeyItemsPathOf = (organizationId: string): string =>
  `/api/keys/organizations/${encodeURIComponent(organizationId)}/items`

class OrganizationParam extends S.Opaque<OrganizationParam, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(
      S.annotateKey({ description: "The organization whose items the API key asks to read" })
    )
  }).pipe($I.annotate("OrganizationParam", { description: "Path parameters for the API-key items route" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const ApiKeyHeader = S.Trim.check(S.isNonEmpty()).pipe(
  $I.annotate("ApiKeyHeader", { description: "A trimmed, non-empty API key header value" })
)

const refusalStatus: Record<ApiKeyRefused["reason"], number> = {
  Invalid: 401,
  Expired: 401,
  WrongOrganization: 403,
  MemberRemoved: 403
}

const refused = (error: ApiKeyRefused): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
  HttpServerResponse.schemaJson(ApiKeyRefused)(error, { status: refusalStatus[error.reason] }).pipe(
    Effect.catchTag("HttpBodyError", () =>
      Effect.die(Invariant.make({ message: "An API key refusal did not encode as JSON" }))
    )
  )

const memberRemains = (directory: MemberDirectory["Service"]) =>
  Effect.fn("KeyItems.memberRemains")(function* (input: {
    readonly userId: string
    readonly organizationId: string
  }): Effect.fn.Return<boolean, ApiKeyRefused | StorageUnavailable> {
    const userId = yield* UserId.decodeEffect(input.userId).pipe(
      Effect.mapError(() => ApiKeyRefused.make({ reason: "MemberRemoved" }))
    )
    const organizationId = yield* OrganizationId.decodeEffect(input.organizationId).pipe(
      Effect.mapError(() => ApiKeyRefused.make({ reason: "WrongOrganization" }))
    )
    const memberships = yield* directory.organizationsOf(userId)
    const found = A.findFirst(memberships, (choice) => choice.id === organizationId)
    if (O.isNone(found)) return false
    if (O.isNone(found.value.memberId)) return true
    const still = yield* directory.stillIn({ id: found.value.memberId.value, organizationId })
    return O.isSome(still)
  })

const answerApiKeyItems = ({
  auth,
  directory,
  items
}: {
  readonly auth: BetterAuthShape
  readonly directory: MemberDirectory["Service"]
  readonly items: McpItemSourceShape
}) =>
  Effect.fn("KeyItems.call")(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, HttpRouter.RouteContext> {
    const key = Headers.get(request.headers, apiKeyHeader).pipe(O.flatMap(S.decodeOption(ApiKeyHeader)))
    if (O.isNone(key)) return yield* refused(ApiKeyRefused.make({ reason: "Invalid" }))
    const params = yield* HttpRouter.params
    const parsed = yield* OrganizationParam.decodeUnknownEffect(params).pipe(Effect.option)
    if (O.isNone(parsed)) return yield* refused(ApiKeyRefused.make({ reason: "WrongOrganization" }))
    const organizationId = parsed.value.organizationId
    return yield* readOrganizationItems({
      verify: verifyOrganizationKey(auth.api),
      key: key.value,
      organizationId,
      memberRemains: memberRemains(directory),
      list: () => items.list(organizationId)
    }).pipe(
      Effect.map((rows) => HttpServerResponse.jsonUnsafe({ items: rows }, { status: 200 })),
      Effect.catchTags({
        ApiKeyRefused: refused,
        StorageUnavailable: () => Effect.succeed(HttpServerResponse.empty({ status: 503 }))
      })
    )
  })

/**
 * Serves read-only `GET /api/keys/organizations/:organizationId/items` requests at {@link apiKeyItemsPath}.
 * Clients build the path with {@link apiKeyItemsPathOf} and send their Better Auth key in {@link apiKeyHeader}.
 * The route reads items from {@link McpItemSource} and reports key refusals as {@link ApiKeyRefused}.
 *
 * @category layers
 */
export const KeyItemsRoute = HttpRouter.use(
  Effect.fn("KeyItems.mount")(function* (
    router: HttpRouter.HttpRouter
  ): Effect.fn.Return<void, never, BetterAuth | MemberDirectory | McpItemSource> {
    const auth = yield* BetterAuth
    const directory = yield* MemberDirectory
    const items = yield* McpItemSource
    const handle = answerApiKeyItems({ auth, directory, items })
    yield* router.add("GET", apiKeyItemsPath, handle)
  })
)
