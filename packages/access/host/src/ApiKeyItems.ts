/**
 * Reads one organization's items with an organization or personal API key. The key is verified for the items-read
 * permission. A key for another organization is refused, and a personal key is refused once its member is gone.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { itemsReadPermission, personalKeyConfigId } from "./OrganizationKeys.config.ts"
import { $I } from "./internal/identity.ts"

/**
 * An organization API key was refused.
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

const VerifyError = S.Struct({
  code: S.String.pipe(S.annotateKey({ description: "The refusal code" }))
}).pipe($I.annotate("VerifyError", { description: "Why a key was not accepted" }))

const KeyMetadata = S.Struct({
  ceiling: S.String.pipe(S.annotateKey({ description: "The ceiling stored for the key" })),
  organizationId: S.String.pipe(
    S.annotateKey({ description: "The organization a personal key acts in" }),
    S.optionalKey
  ),
  actorName: S.String.pipe(S.annotateKey({ description: "The member a personal key acts as" }), S.optionalKey)
}).pipe($I.annotate("KeyMetadata", { description: "What a key stores beside its hash" }))

const VerifiedKey = S.Struct({
  configId: S.String.pipe(S.annotateKey({ description: "Whether the key is the organization's or a person's" })),
  referenceId: S.String.pipe(S.annotateKey({ description: "The organization, or the member, the key belongs to" })),
  metadata: S.NullOr(S.Union([KeyMetadata, S.fromJsonString(KeyMetadata)])).pipe(
    S.annotateKey({ description: "The ceiling and, for a personal key, its organization" })
  )
}).pipe($I.annotate("VerifiedKey", { description: "An accepted key" }))

const VerifyResult = S.Struct({
  valid: S.Boolean.pipe(S.annotateKey({ description: "Whether the key was accepted" })),
  error: S.NullOr(VerifyError).pipe(S.annotateKey({ description: "The refusal, when the key was not accepted" })),
  key: S.NullOr(VerifiedKey).pipe(S.annotateKey({ description: "The accepted key, when there is one" }))
}).pipe($I.annotate("VerifyResult", { description: "The answer from verifying an organization key" }))

const expired = "KEY_EXPIRED"

const invalidReason = (error: O.Option<{ readonly code: string }>): "Invalid" | "Expired" =>
  O.match(
    O.map(error, ({ code }) => code),
    {
      onNone: () => "Invalid",
      onSome: (code) => (code === expired ? "Expired" : "Invalid")
    }
  )

const refused = (verified: typeof VerifyResult.Type): O.Option<ApiKeyRefused["reason"]> => {
  if (!verified.valid) return O.some(invalidReason(O.fromNullishOr(verified.error)))
  const referenceId = O.map(O.fromNullishOr(verified.key), (row) => row.referenceId)
  if (O.isNone(referenceId)) return O.some("Invalid")
  return O.none()
}

const organizationOf = (verified: typeof VerifyResult.Type): O.Option<string> =>
  O.map(O.fromNullishOr(verified.key), (row) => row.referenceId)

const personalOrganization = (verified: typeof VerifyResult.Type): O.Option<string> =>
  O.flatMap(O.fromNullishOr(verified.key), (row) =>
    row.configId === personalKeyConfigId
      ? O.flatMap(O.fromNullishOr(row.metadata), (metadata) => O.fromNullishOr(metadata.organizationId))
      : O.none()
  )

const boundRefusal = (
  verified: typeof VerifyResult.Type,
  organizationId: string
): O.Option<ApiKeyRefused["reason"]> => {
  const personal = personalOrganization(verified)
  if (O.isSome(personal)) return personal.value === organizationId ? O.none() : O.some("WrongOrganization")
  const referenceId = organizationOf(verified)
  if (O.isNone(referenceId) || referenceId.value !== organizationId) return O.some("WrongOrganization")
  return O.none()
}

const isPersonal = (verified: typeof VerifyResult.Type): boolean =>
  O.match(O.fromNullishOr(verified.key), {
    onNone: () => false,
    onSome: (row) => row.configId === personalKeyConfigId
  })

/**
 * The items of `organizationId` when `key` verifies for that organization. Any other organization is refused.
 *
 * @category effects
 */
export const readOrganizationItems = Effect.fn("apiKey.readOrganizationItems")(function* (input: {
  readonly verify: (key: string) => Promise<unknown>
  readonly key: string
  readonly organizationId: string
  readonly memberRemains: (userId: string, organizationId: string) => Promise<boolean>
  readonly list: (organizationId: string) => Effect.Effect<ReadonlyArray<S.Json>>
}): Effect.fn.Return<ReadonlyArray<S.Json>, ApiKeyRefused> {
  const verified = yield* Effect.tryPromise({
    try: () => input.verify(input.key),
    catch: () => ApiKeyRefused.make({ reason: "Invalid" })
  }).pipe(
    Effect.flatMap((body) =>
      S.decodeUnknownEffect(VerifyResult)(body).pipe(Effect.mapError(() => ApiKeyRefused.make({ reason: "Invalid" })))
    )
  )
  const reason = refused(verified)
  if (O.isSome(reason)) return yield* Effect.fail(ApiKeyRefused.make({ reason: reason.value }))
  const bound = boundRefusal(verified, input.organizationId)
  if (O.isSome(bound)) return yield* Effect.fail(ApiKeyRefused.make({ reason: bound.value }))
  if (isPersonal(verified)) {
    const userId = organizationOf(verified)
    if (O.isNone(userId)) return yield* Effect.fail(ApiKeyRefused.make({ reason: "Invalid" }))
    const remains = yield* Effect.tryPromise({
      try: () => input.memberRemains(userId.value, input.organizationId),
      catch: () => ApiKeyRefused.make({ reason: "MemberRemoved" })
    })
    if (!remains) return yield* Effect.fail(ApiKeyRefused.make({ reason: "MemberRemoved" }))
  }
  return yield* input.list(input.organizationId)
})

/**
 * Verifies `key` for the items-read permission through Better Auth's API.
 *
 * @category constructors
 */
export const verifyOrganizationKey =
  (
    verifyApiKey: (input: {
      readonly body: { readonly key: string; readonly permissions: typeof itemsReadPermission }
    }) => Promise<unknown>
  ) =>
  (key: string): Promise<unknown> =>
    verifyApiKey({ body: { key, permissions: itemsReadPermission } })
