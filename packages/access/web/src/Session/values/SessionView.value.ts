/**
 * The session as the shell draws it: loading, signed out, with no organization, or ready, each with what the shell may read of it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { withStatics } from "@beep/schema/SchemaUtils"

import { SessionStatus } from "@inventory/access-contract/Session/SessionState.read"
import { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Member } from "@inventory/kernel/Member"

import { $I } from "../../internal/identity.ts"

const absent = (description: string) =>
  S.OptionFromNullOr(S.Never).pipe(S.annotateKey({ description }), S.withConstructorDefault(Effect.succeedNone))
const presentEmail = S.OptionFromNullOr(AccountEmail).pipe(
  S.refine(O.isSome),
  S.annotateKey({ description: "The signed-in account's email" })
)
const presentFeatures = S.OptionFromNullOr(SignInFeatures).pipe(
  S.refine(O.isSome),
  S.annotateKey({ description: "The sign-in options from the session answer" })
)
const presentActor = S.OptionFromNullOr(Member).pipe(
  S.refine(O.isSome),
  S.annotateKey({ description: "The member for whom the workspace is drawn" })
)
const noOrganizations = S.Tuple([]).pipe(
  S.annotateKey({ description: "No organizations are available to the shell" }),
  S.withConstructorDefault(Effect.succeed<readonly []>([]))
)
const organizations = S.Array(OrganizationChoice).pipe(
  S.annotateKey({ description: "The signed-in account's organization choices" })
)
const viewError = S.OptionFromNullOr(S.Unknown).pipe(
  S.annotateKey({ description: "A failed session read, which may accompany the last answer retained on screen" })
)
const answeredView = {
  probablySignedOut: S.tag(false).pipe(S.annotateKey({ description: "An answer replaces the loading hint" })),
  error: viewError
}

class LoadingView extends S.Opaque<LoadingView, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Loading"),
    probablySignedOut: S.Boolean.pipe(
      S.annotateKey({ description: "While loading, the browser has no record of being signed in" })
    ),
    error: viewError,
    actor: absent("No member is available to the shell"),
    email: absent("No account email is available to the shell"),
    organizations: noOrganizations,
    features: absent("Sign-in options have yet to be read")
  }).pipe($I.annotate("LoadingView", { description: "The shell while it waits for a session answer." }))
) {}

const answeredViews = SessionStatus.mapMembers(
  Tuple.evolve([
    (status) =>
      S.Struct({
        ...answeredView,
        status: S.tag(status.literal),
        actor: absent("No member is available to the shell"),
        email: absent("No account email is available to the shell"),
        organizations: noOrganizations,
        features: presentFeatures
      }),
    (status) =>
      S.Struct({
        ...answeredView,
        status: S.tag(status.literal),
        actor: absent("No member is available to the shell"),
        email: presentEmail,
        organizations,
        features: presentFeatures
      }),
    (status) =>
      S.Struct({
        ...answeredView,
        status: S.tag(status.literal),
        actor: presentActor,
        email: presentEmail,
        organizations,
        features: presentFeatures
      })
  ])
)

/**
 * The session state as the shell draws it, including loading.
 *
 * **Details**
 *
 * The shell's view of the session, with a refresh error kept independently of the displayed answer.
 *
 * @see {@link SessionView.Encoded} for the fields available in each session state
 * @category models
 */
export const SessionView = S.Union([LoadingView, ...answeredViews.members]).pipe(
  S.toTaggedUnion("status"),
  $I.annotate("SessionView", { description: "The session state as the shell draws it, including loading." }),
  withStatics((schema) => ({
    decodeUnknownResult: S.decodeUnknownResult(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type SessionView = typeof SessionView.Type

export declare namespace SessionView {
  /**
   * The shell view as its schema encodes it.
   *
   * @see {@link SessionView} for the schema that decodes the shell's session state
   * @category models
   */
  export type Encoded =
    | {
        readonly status: "Loading"
        readonly actor: null
        readonly email: null
        readonly organizations: readonly []
        readonly features: null
        readonly probablySignedOut: boolean
        readonly error: unknown
      }
    | {
        readonly status: "SignedOut"
        readonly actor: null
        readonly email: null
        readonly organizations: readonly []
        readonly features: SignInFeatures.Encoded | null
        readonly probablySignedOut: false
        readonly error: unknown
      }
    | {
        readonly status: "NoOrganization"
        readonly actor: null
        readonly email: AccountEmail.Encoded | null
        readonly organizations: ReadonlyArray<OrganizationChoice.Encoded>
        readonly features: SignInFeatures.Encoded | null
        readonly probablySignedOut: false
        readonly error: unknown
      }
    | {
        readonly status: "Ready"
        readonly actor: Member.Encoded | null
        readonly email: AccountEmail.Encoded | null
        readonly organizations: ReadonlyArray<OrganizationChoice.Encoded>
        readonly features: SignInFeatures.Encoded | null
        readonly probablySignedOut: false
        readonly error: unknown
      }
}
