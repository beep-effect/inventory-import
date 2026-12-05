/**
 * Who is signed in, as the browser needs to know it in one answer: nobody, someone in no organization yet, or a
 * member ready to act, each state carrying only what it has.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { Member } from "@inventory/kernel/Member"

import { $I } from "../internal/identity.ts"
import { AccountEmail } from "../values/AccountEmail.value.ts"
import { OrganizationChoice } from "./values/OrganizationChoice.value.ts"
import { SignInFeatures } from "./values/SignInFeatures.value.ts"

/**
 * signed-out: nobody. NoOrganization: signed in, in no organization yet (or not the chosen one). ready.
 *
 * **Details**
 *
 * The three states a session can be in, as the browser sees it.
 *
 * @category models
 */
export const SessionStatus = LiteralKit(["SignedOut", "NoOrganization", "Ready"]).pipe(
  $I.annotate("SessionStatus", {
    description: "signed-out: nobody. NoOrganization: signed in, in no organization yet (or not the chosen one). ready."
  })
)

export type SessionStatus = typeof SessionStatus.Type
export declare namespace SessionStatus {
  /**
   * The status tag distinguishing signed-out, unselected-organization and ready sessions.
   *
   * @category models
   */
  export type Encoded = "SignedOut" | "NoOrganization" | "Ready"
}

const organizations = S.Array(
  S.suspend(() => OrganizationChoice).annotateKey({
    description: "One organization the signed-in person can switch to"
  })
).pipe(S.annotateKey({ description: "The organizations the person can switch between" }))
const email = AccountEmail.pipe(
  S.flip,
  S.annotateKey({ description: "The email of the signed-in account" }),
  S.flip,
  S.annotateKey({ description: "The email of the signed-in account" })
)
// The class sits behind a suspend so its key can be described without unwrapping it, as `organizations` does.
const features = S.suspend(() => SignInFeatures).annotateKey({
  description: "The sign-in features the settings turned on or off, as the browser needs them in every state"
})

/**
 * Nobody is signed in.
 *
 * **Details**
 *
 * Nobody is signed in: all the page needs is what the sign-in page offers.
 *
 * @category models
 */
export class SignedOut extends S.Opaque<SignedOut, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(SessionStatus.Enum.SignedOut).pipe(
      S.annotateKey({ description: "This session's state: nobody is signed in" })
    ),
    features
  }).pipe(
    S.annotateKey({ description: "A session with nobody signed in" }),
    $I.annotate("SignedOut", { description: "Nobody is signed in." })
  )
) {}
export declare namespace SignedOut {
  /**
   * The signed-out status plus the features available on the sign-in screen.
   *
   * @category models
   */
  export interface Encoded {
    readonly status: "SignedOut"
    readonly features: SignInFeatures.Encoded
  }
}

/**
 * Signed in, in no organization yet (or not in the chosen one).
 *
 * **Details**
 *
 * Someone is signed in and acts as nobody: in no organization yet, or no longer in the one they chose.
 *
 * @category models
 */
export class NoOrganization extends S.Opaque<NoOrganization, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(SessionStatus.Enum.NoOrganization).pipe(
      S.annotateKey({ description: "This session's state: signed in, with no organization to act in" })
    ),
    email,
    organizations,
    features
  }).pipe(
    S.annotateKey({ description: "A signed-in session without an active organization" }),
    $I.annotate("NoOrganization", {
      description: "Signed in, in no organization yet (or not in the chosen one)."
    })
  )
) {}
export declare namespace NoOrganization {
  /**
   * The signed-in account and organization choices before a member is selected.
   *
   * @category models
   */
  export interface Encoded {
    readonly status: "NoOrganization"
    readonly email: AccountEmail.Encoded
    readonly organizations: ReadonlyArray<OrganizationChoice.Encoded>
    readonly features: SignInFeatures.Encoded
  }
}

/**
 * A member is signed in and ready to act.
 *
 * **Details**
 *
 * A member is ready to act.
 *
 * @category models
 */
export class Ready extends S.Opaque<Ready, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(SessionStatus.Enum.Ready).pipe(
      S.annotateKey({ description: "This session's state: a member is ready to act" })
    ),
    email,
    actor: S.suspend(() => Member).annotateKey({
      description: "The member this session acts as: the same member the me endpoint answers"
    }),
    organizations,
    features
  }).pipe(
    S.annotateKey({ description: "A signed-in session with a member ready to act" }),
    $I.annotate("Ready", { description: "A member is signed in and ready to act." })
  )
) {}
export declare namespace Ready {
  /**
   * The active session, with the actor encoded as the kernel's Member and the available organization choices.
   *
   * @category models
   */
  export interface Encoded {
    readonly status: "Ready"
    readonly email: AccountEmail.Encoded
    readonly actor: Member.Encoded
    readonly organizations: ReadonlyArray<OrganizationChoice.Encoded>
    readonly features: SignInFeatures.Encoded
  }
}

const sessionCases = {
  SignedOut: SignedOut,
  NoOrganization: NoOrganization,
  Ready: Ready
} satisfies { readonly [Status in SessionStatus]: S.Constraint & { readonly Type: { readonly status: Status } } }

/**
 * Who is signed in and as whom they act, and what the sign-in page offers.
 *
 * **Details**
 *
 * Everything the browser needs to know about who is signed in, in one answer: nobody, someone in no organization yet,
 * or a member with the organizations they can switch between, and the sign-in features this copy has on. Always a
 * 200, so a signed-out visit logs no failed request. Each state carries only what it has: nobody signed in has no
 * email, and only a ready session has an actor. Branch with `SessionState.match`.
 *
 * @category models
 */
export const SessionState = SessionStatus.mapMembers(
  Tuple.evolve([
    (member) => sessionCases[member.literal],
    (member) => sessionCases[member.literal],
    (member) => sessionCases[member.literal]
  ])
).pipe(
  S.toTaggedUnion("status"),
  $I.annotate("SessionState", {
    description: "Who is signed in and as whom they act, and what the sign-in page offers."
  }),
  withStatics((schema) => ({
    actorOf: schema.match({
      SignedOut: O.none<Member>,
      NoOrganization: O.none<Member>,
      Ready: ({ actor }) => O.some(actor)
    }),
    encodeEffect: S.encodeEffect(schema),
    FromJson: S.fromJsonString(schema).pipe(
      withStatics((wire) => ({
        decodeEffect: S.decodeEffect(wire),
        encodeEffect: S.encodeEffect(wire),
        encodeResult: S.encodeResult(wire)
      }))
    )
  }))
)

export type SessionState = typeof SessionState.Type
export declare namespace SessionState {
  /**
   * The response describing one of the three session states.
   *
   * @category models
   */
  export type Encoded = SignedOut.Encoded | NoOrganization.Encoded | Ready.Encoded
}

/**
 * The member a session acts as: only a ready session has one.
 *
 * **Example** (Nobody is signed in)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { actorOfSession, SignedOut } from "@inventory/access-contract/Session/SessionState.read"
 * import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
 *
 * const features = SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false })
 * actorOfSession(SignedOut.make({ features })) // O.none()
 * ```
 *
 * @category getters
 */
export const actorOfSession = SessionState.actorOf
