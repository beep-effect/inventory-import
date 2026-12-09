/**
 * Reads one organization's items with an organization or personal API key. The key is verified for the items-read
 * permission. A key for another organization is refused, and a personal key is refused once its member is gone.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { itemsReadPermission, organizationKeyConfigId, personalKeyConfigId } from "./OrganizationKeys.config.ts"
import { $I } from "./internal/identity.ts"

/**
 * An organization API key was refused
 *
 * @category errors
 */
export class ApiKeyRefused extends S.TaggedError<ApiKeyRefused, { readonly brand: unique symbol }>(
  $I.id("ApiKeyRefused")
)(
  "ApiKeyRefused",
  {
    reason: LiteralKit(["Invalid", "Expired", "WrongOrganization", "MemberRemoved"]).pipe(
      S.annotateKey({ description: "Which check refused the key" })
    )
  },
  { description: "An organization API key was refused" }
) {}

export declare namespace ApiKeyRefused {
  /**
   * The refusal on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ApiKeyRefused"
    readonly reason: "Invalid" | "Expired" | "WrongOrganization" | "MemberRemoved"
  }
}

/** Why Better Auth did not accept a key. */
class VerifyError extends S.Opaque<VerifyError, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.String.pipe(S.annotateKey({ description: "The refusal code" }))
  }).pipe($I.annotate("VerifyError", { description: "Why a key was not accepted" }))
) {}

/** A refusal as Better Auth's verify route sends it. */
declare namespace VerifyError {
  export interface Encoded {
    readonly code: string
  }
}

/** What a key stores beside its hash; Better Auth's verify route hands it back parsed. */
class KeyMetadata extends S.Opaque<KeyMetadata, { readonly brand: unique symbol }>()(
  S.Struct({
    ceiling: S.String.pipe(S.annotateKey({ description: "The ceiling stored for the key" })),
    organizationId: S.OptionFromOptionalKey(S.String).pipe(
      S.annotateKey({ description: "The organization a personal key acts in" })
    )
  }).pipe($I.annotate("KeyMetadata", { description: "What a key stores beside its hash" }))
) {}

/** A key's metadata as Better Auth's verify route sends it. */
declare namespace KeyMetadata {
  export interface Encoded {
    readonly ceiling: string
    readonly organizationId?: string
  }
}

/** An accepted key: its configuration, its owner and its metadata. */
class VerifiedKey extends S.Opaque<VerifiedKey, { readonly brand: unique symbol }>()(
  S.Struct({
    configId: S.String.pipe(S.annotateKey({ description: "Whether the key is the organization's or a person's" })),
    referenceId: S.String.pipe(S.annotateKey({ description: "The organization, or the member, the key belongs to" })),
    metadata: S.OptionFromNullOr(KeyMetadata).pipe(
      S.annotateKey({ description: "The ceiling and, for a personal key, its organization" })
    )
  }).pipe($I.annotate("VerifiedKey", { description: "An accepted key" }))
) {}

/** An accepted key as Better Auth's verify route sends it. */
declare namespace VerifiedKey {
  export interface Encoded {
    readonly configId: string
    readonly referenceId: string
    readonly metadata: KeyMetadata.Encoded | null
  }
}

/** The answer from verifying an organization key. */
class VerifyResult extends S.Opaque<VerifyResult, { readonly brand: unique symbol }>()(
  S.Struct({
    valid: S.Boolean.pipe(S.annotateKey({ description: "Whether the key was accepted" })),
    error: S.OptionFromNullOr(VerifyError).pipe(
      S.annotateKey({ description: "The refusal, when the key was not accepted" })
    ),
    key: S.OptionFromNullOr(VerifiedKey).pipe(S.annotateKey({ description: "The accepted key, when there is one" }))
  }).pipe($I.annotate("VerifyResult", { description: "The answer from verifying an organization key" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/** The answer as Better Auth's verify route sends it. */
declare namespace VerifyResult {
  export interface Encoded {
    readonly valid: boolean
    readonly error: VerifyError.Encoded | null
    readonly key: VerifiedKey.Encoded | null
  }
}

/** Better Auth's server API, read only for its `verifyApiKey` route, which the API key plugin adds. */
class KeyApi extends S.Opaque<KeyApi, { readonly brand: unique symbol }>()(
  S.Struct({
    verifyApiKey: S.declare(P.isFunction).pipe(
      S.annotateKey({ description: "Better Auth's server route that verifies a key" })
    )
  }).pipe($I.annotate("KeyApi", { description: "Better Auth's server API with the API key plugin" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/** The server API as Better Auth builds it. */
declare namespace KeyApi {
  export interface Encoded {
    readonly verifyApiKey: Function
  }
}

/** Better Auth's code for an expired key. */
const expired = "KEY_EXPIRED"

/** Why a key Better Auth did not accept was refused: expired, or otherwise invalid. */
const invalidReason = (error: O.Option<VerifyError>): ApiKeyRefused["reason"] =>
  error.pipe(
    O.map(({ code }) => code),
    O.match({
      onNone: () => "Invalid",
      onSome: (code) => (code === expired ? "Expired" : "Invalid")
    })
  )

/** The organization a key acts in: a personal key's stored organization, or the organization that owns the key. */
const actingOrganization = (key: VerifiedKey): O.Option<string> =>
  key.configId === personalKeyConfigId
    ? key.metadata.pipe(O.flatMap((metadata) => metadata.organizationId))
    : O.some(key.referenceId)

/**
 * The items of `organizationId` when `key` verifies for that organization. Any other organization is refused.
 *
 * @category programs
 */
export const readOrganizationItems = Effect.fn("apiKey.readOrganizationItems")(function* (input: {
  readonly verify: (key: string) => Effect.Effect<unknown, ApiKeyRefused>
  readonly key: string
  readonly organizationId: string
  readonly memberRemains: (member: {
    readonly userId: string
    readonly organizationId: string
  }) => Effect.Effect<boolean, ApiKeyRefused>
  readonly list: (organizationId: string) => Effect.Effect<ReadonlyArray<S.Json>>
}): Effect.fn.Return<ReadonlyArray<S.Json>, ApiKeyRefused> {
  const body = yield* input.verify(input.key)
  const verified = yield* VerifyResult.decodeUnknownEffect(body).pipe(
    Effect.mapError(() => ApiKeyRefused.make({ reason: "Invalid" }))
  )
  if (!verified.valid) return yield* ApiKeyRefused.make({ reason: invalidReason(verified.error) })
  if (O.isNone(verified.key)) return yield* ApiKeyRefused.make({ reason: "Invalid" })
  const key = verified.key.value
  if (!O.contains(actingOrganization(key), input.organizationId))
    return yield* ApiKeyRefused.make({ reason: "WrongOrganization" })
  if (key.configId === personalKeyConfigId) {
    const remains = yield* input.memberRemains({ userId: key.referenceId, organizationId: input.organizationId })
    if (!remains) return yield* ApiKeyRefused.make({ reason: "MemberRemoved" })
  }
  return yield* input.list(input.organizationId)
})

/** Better Auth's code for a key that is not one of the configuration asked about. */
const notInConfiguration = "INVALID_API_KEY"

/**
 * Verifies `key` for the items-read permission through Better Auth's server API, `auth.api`: first as an organization
 * key, then, when it is not one, as a personal key. Neither configuration is Better Auth's default, so each call names
 * one. An API without the API key plugin's route, or a rejected call, refuses the key as invalid.
 *
 * @category constructors
 */
export const verifyOrganizationKey = (api: unknown) =>
  Effect.fnUntraced(function* (key: string): Effect.fn.Return<unknown, ApiKeyRefused> {
    const { verifyApiKey } = yield* KeyApi.decodeUnknownEffect(api).pipe(
      Effect.mapError(() => ApiKeyRefused.make({ reason: "Invalid" }))
    )
    const verifyIn = (configId: string) =>
      Effect.tryPromise({
        try: () => verifyApiKey({ body: { key, configId, permissions: itemsReadPermission } }),
        catch: () => ApiKeyRefused.make({ reason: "Invalid" })
      })
    const organization = yield* verifyIn(organizationKeyConfigId)
    const read = yield* VerifyResult.decodeUnknownEffect(organization).pipe(
      Effect.mapError(() => ApiKeyRefused.make({ reason: "Invalid" }))
    )
    const elsewhere = !read.valid && O.exists(read.error, ({ code }) => code === notInConfiguration)
    if (!elsewhere) return organization
    return yield* verifyIn(personalKeyConfigId)
  })
