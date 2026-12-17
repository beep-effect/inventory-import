/**
 * {@link readOrganizationItems} reads one organization's items with an organization or personal API key.
 * {@link verifyOrganizationKey} checks the key for {@link itemsReadPermission}. A key for another organization
 * or a personal key whose member is gone yields {@link ApiKeyRefused}.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { BetterAuthDriverApi } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { itemsReadPermission, organizationKeyConfigId, personalKeyConfigId } from "./OrganizationKeys.config.ts"
import { $I } from "./internal/identity.ts"

/**
 * An organization API key was refused
 *
 * @see {@link ApiKeyRefused.Encoded} for the refusal on the wire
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
   * @see {@link ApiKeyRefused} for the decoded refusal and its reasons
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

declare namespace VerifyResult {
  export interface Encoded {
    readonly valid: boolean
    readonly error: VerifyError.Encoded | null
    readonly key: VerifiedKey.Encoded | null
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
 * The items of `organizationId` when `key` verifies for that organization. {@link verifyOrganizationKey} supplies
 * the verifier. A different organization yields {@link ApiKeyRefused}.
 *
 * @category programs
 */
export const readOrganizationItems = Effect.fn("apiKey.readOrganizationItems")(function* <
  EM = never,
  EL = never
>(input: {
  readonly verify: (key: string) => Effect.Effect<unknown, ApiKeyRefused>
  readonly key: string
  readonly organizationId: string
  readonly memberRemains: (member: {
    readonly userId: string
    readonly organizationId: string
  }) => Effect.Effect<boolean, ApiKeyRefused | EM>
  readonly list: (organizationId: string) => Effect.Effect<ReadonlyArray<S.Json>, EL>
}): Effect.fn.Return<ReadonlyArray<S.Json>, ApiKeyRefused | EM | EL> {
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
 * Verifies `key` for {@link itemsReadPermission} through the driver's typed server API
 * ({@link BetterAuthDriverApi}), `auth.api`: first as an organization key, then, when it is not one, as a personal
 * key. Neither configuration is Better Auth's default, so each call names one. An API without the API key plugin's
 * route, or a rejected call, returns {@link ApiKeyRefused} with reason `Invalid`. {@link readOrganizationItems}
 * checks the resulting organization.
 *
 * @category constructors
 */
export const verifyOrganizationKey = (api: Pick<BetterAuthDriverApi, "verifyApiKey">) =>
  Effect.fnUntraced(function* (key: string): Effect.fn.Return<unknown, ApiKeyRefused> {
    const verifyApiKey = yield* O.fromUndefinedOr(api.verifyApiKey).pipe(
      Effect.fromOption,
      Effect.mapError(() => ApiKeyRefused.make({ reason: "Invalid" }))
    )
    const permissions: Record<string, Array<string>> = R.singleton(
      "items",
      A.fromIterable<string>(itemsReadPermission.items)
    )
    const verifyIn = (configId: string) =>
      verifyApiKey({ body: { key, configId, permissions } }).pipe(
        BetterAuth.runApi,
        Effect.mapError(() => ApiKeyRefused.make({ reason: "Invalid" }))
      )
    const organization = yield* verifyIn(organizationKeyConfigId)
    const read = yield* VerifyResult.decodeUnknownEffect(organization).pipe(
      Effect.mapError(() => ApiKeyRefused.make({ reason: "Invalid" }))
    )
    const elsewhere = !read.valid && O.exists(read.error, ({ code }) => code === notInConfiguration)
    if (!elsewhere) return organization
    return yield* verifyIn(personalKeyConfigId)
  })
