/**
 * The reader's preferences through {@link BetterAuth}: read from its adapter across organizations and persisted for
 * the acting member through `api.updateUser` with their headers.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthApiError, BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { Shipped } from "@beep/locale/LocaleTag"

import { ReaderSettings, ZoneName } from "@inventory/access-contract/Session/values/ReaderSettings.value"
import type { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"
import { StorageUnavailable, storageUnreachable } from "@inventory/kernel/Storage"

import { requireActingHeaders } from "./internal/authApi.ts"
import { AuthModels, activeOrEarliestMembership, findAuthRow } from "./internal/authRead.ts"
import { $I } from "./internal/identity.ts"
import { requestSession, signedIn } from "./internal/signedIn.ts"
import { readRefused } from "./internal/storage.ts"

/**
 * {@link ReaderPreferences} can read {@link ReaderSettings} for a {@link SignedInUser} or save the language chosen
 * by a {@link Member}.
 *
 * @category services
 */
export interface ReaderPreferencesShape {
  readonly read: (user: SignedInUser) => Effect.Effect<O.Option<ReaderSettings>, StorageUnavailable>
  readonly save: (choice: {
    readonly member: Member
    readonly language: Shipped
  }) => Effect.Effect<void, StorageUnavailable | NotSignedIn>
}

/**
 * Read and save account-level language and time-zone preferences. {@link ReaderPreferencesShape} defines the
 * operations that {@link ReaderPreferencesD1} implements.
 *
 * @category services
 */
export class ReaderPreferences extends Context.Service<ReaderPreferences, ReaderPreferencesShape>()(
  $I.id("ReaderPreferences")
) {}

class UpdateUserAnswer extends S.Opaque<UpdateUserAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Literal(true).pipe(
      S.annotateKey({ description: "Confirmation that Better Auth persisted the user update" })
    )
  }).pipe($I.annotate("UpdateUserAnswer", { description: "The payload returned by Better Auth updateUser" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class UserPreferencesRow extends S.Opaque<UserPreferencesRow, { readonly brand: unique symbol }>()(
  S.Struct({
    language: Shipped.pipe(
      S.annotateKey({ description: "The user's saved language preference, when present" }),
      S.OptionFromOptionalNullOr
    ),
    timeZone: ZoneName.pipe(
      S.annotateKey({ description: "The user's saved time zone, when present" }),
      S.OptionFromOptionalNullOr
    )
  }).pipe($I.annotate("UserPreferencesRow", { description: "The reader preference columns on a user record" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class OrganizationLanguageRow extends S.Opaque<OrganizationLanguageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    defaultLanguage: Shipped.pipe(
      S.annotateKey({ description: "The organization's default language, when present" }),
      S.OptionFromOptionalNullOr
    )
  }).pipe(
    $I.annotate("OrganizationLanguageRow", {
      description: "The default language column on an organization record"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const userPreferencesSpec = {
  model: "user",
  one: UserPreferencesRow.decodeUnknownEffect
}

const organizationLanguageSpec = {
  model: "organization",
  one: OrganizationLanguageRow.decodeUnknownEffect
}

const handleUpdateFailure = (failure: BetterAuthApiError): Effect.Effect<never, StorageUnavailable | NotSignedIn> =>
  failure.statusCode === 401
    ? Effect.fail(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
    : storageUnreachable({ during: "Write", failure })

/**
 * Implements {@link ReaderPreferences}. Looks up the same active or earliest membership as the member directory
 * through the {@link BetterAuth} adapter, and saves `user.language` through `BetterAuth.api.updateUser` with the
 * acting person's headers.
 *
 * @category layers
 */
export const ReaderPreferencesD1: Layer.Layer<ReaderPreferences, never, BetterAuth> = Layer.effect(
  ReaderPreferences,
  Effect.gen(function* () {
    const auth = yield* BetterAuth
    const { adapter } = auth

    const findPreferences = Effect.fnUntraced(function* (
      user: SignedInUser
    ): Effect.fn.Return<O.Option<ReaderSettings>, BetterAuthError | S.SchemaError> {
      const storedUser = yield* findAuthRow({
        adapter,
        spec: userPreferencesSpec,
        where: [{ field: "id", value: user.userId }]
      })
      if (O.isNone(storedUser)) return O.none()
      const membership = yield* activeOrEarliestMembership({ adapter, user })
      let defaultLanguage: O.Option<Shipped> = O.none()
      if (O.isSome(membership)) {
        const organization = yield* findAuthRow({
          adapter,
          spec: organizationLanguageSpec,
          where: [{ field: "id", value: membership.value.organization.id }]
        })
        defaultLanguage = organization.pipe(O.flatMap((org) => org.defaultLanguage))
      }
      return O.some(
        ReaderSettings.make({
          language: storedUser.value.language,
          defaultLanguage,
          timeZone: storedUser.value.timeZone
        })
      )
    })

    const verifyActingMember = Effect.fnUntraced(function* (input: {
      readonly member: Member
      readonly headers: Headers
    }): Effect.fn.Return<void, StorageUnavailable | NotSignedIn> {
      const stored = yield* findAuthRow({
        adapter,
        spec: AuthModels.member,
        where: [
          { field: "id", value: input.member.id },
          { field: "organizationId", value: input.member.organizationId }
        ]
      }).pipe(
        readRefused("ReaderPreferences.save"),
        Effect.mapError(() => StorageUnavailable.make({ during: "Write" }))
      )
      if (O.isNone(stored) || O.isSome(stored.value.removedAt) || O.isNone(stored.value.userId)) {
        return yield* NotSignedIn.make({ detail: AccessReason.cases.MembershipChanged.make({}) })
      }
      const actingSession = yield* requestSession({ auth, headers: input.headers }).pipe(
        Effect.catchTag("BetterAuthError", (failure) => storageUnreachable({ during: "Write", failure }))
      )
      const actingUser = yield* signedIn(actingSession)
      if (O.isNone(actingUser)) {
        return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
      }
      if (actingUser.value.userId !== stored.value.userId.value) {
        return yield* NotSignedIn.make({ detail: AccessReason.cases.AnotherMember.make({}) })
      }
    })

    const read: ReaderPreferencesShape["read"] = (user) =>
      findPreferences(user).pipe(readRefused("ReaderPreferences.read"))
    const save: ReaderPreferencesShape["save"] = Effect.fn("ReaderPreferences.save")(function* ({
      member,
      language
    }): Effect.fn.Return<void, StorageUnavailable | NotSignedIn> {
      const headers = yield* requireActingHeaders("ReaderPreferences.save")
      yield* verifyActingMember({ member, headers })
      yield* auth.api
        .updateUser({
          body: { language },
          headers
        })
        .pipe(
          BetterAuth.runApi,
          Effect.catchDefect((failure) => storageUnreachable({ during: "Write", failure })),
          Effect.flatMap((raw) =>
            UpdateUserAnswer.decodeUnknownEffect(raw).pipe(
              Effect.catchTag("SchemaError", () =>
                Effect.die(
                  Invariant.make({ message: "ReaderPreferences.save: updateUser answer failed schema decode" })
                )
              )
            )
          ),
          Effect.catchTag("BetterAuthApiError", handleUpdateFailure),
          Effect.asVoid
        )
    })

    return ReaderPreferences.of({ read, save })
  })
)
