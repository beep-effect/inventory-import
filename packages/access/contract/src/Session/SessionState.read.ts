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

import { $AccessContractId } from "../internal/identity.ts"
import { AccountEmail } from "../values/AccountEmail.value.ts"
import { OrganizationChoice } from "./values/OrganizationChoice.value.ts"
import { SignInFeatures } from "./values/SignInFeatures.value.ts"

const $I = $AccessContractId.create("Session/SessionState")

/**
 * The three states a session can be in, as the browser sees it.
 *
 * @category schemas
 */
export const SessionStatus = LiteralKit(["signed-out", "no-organization", "ready"]).pipe(
  $I.annoteSchema("SessionStatus", {
    description:
      "signed-out: nobody. no-organization: signed in, in no organization yet (or not the chosen one). ready."
  })
)

/**
 * The decoded value of `SessionStatus`.
 *
 * @category models
 */
export type SessionStatus = typeof SessionStatus.Type
/** The encoded value of `SessionStatus`, written out. */
export declare namespace SessionStatus {
  export type Encoded = "signed-out" | "no-organization" | "ready"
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
 * Nobody is signed in: all the page needs is what the sign-in page offers.
 *
 * @category schemas
 */
export class SignedOut extends S.Opaque<SignedOut, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(SessionStatus.Enum["signed-out"]).pipe(
      S.annotateKey({ description: "This session's state: nobody is signed in" })
    ),
    features
  }).pipe(
    S.annotateKey({ description: "A session with nobody signed in" }),
    $I.annoteSchema("SignedOut", { description: "Nobody is signed in." })
  )
) {}
/** The encoded value of `SignedOut`, written out. */
export declare namespace SignedOut {
  export interface Encoded {
    readonly status: "signed-out"
    readonly features: SignInFeatures.Encoded
  }
}

/**
 * Someone is signed in and acts as nobody: in no organization yet, or no longer in the one they chose.
 *
 * @category schemas
 */
export class NoOrganization extends S.Opaque<NoOrganization, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(SessionStatus.Enum["no-organization"]).pipe(
      S.annotateKey({ description: "This session's state: signed in, with no organization to act in" })
    ),
    email,
    organizations,
    features
  }).pipe(
    S.annotateKey({ description: "A signed-in session without an active organization" }),
    $I.annoteSchema("NoOrganization", {
      description: "Signed in, in no organization yet (or not in the chosen one)."
    })
  )
) {}
/** The encoded value of `NoOrganization`, written out. */
export declare namespace NoOrganization {
  export interface Encoded {
    readonly status: "no-organization"
    readonly email: AccountEmail.Encoded
    readonly organizations: ReadonlyArray<OrganizationChoice.Encoded>
    readonly features: SignInFeatures.Encoded
  }
}

/**
 * A member is ready to act.
 *
 * @category schemas
 */
export class Ready extends S.Opaque<Ready, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag(SessionStatus.Enum.ready).pipe(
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
    $I.annoteSchema("Ready", { description: "A member is signed in and ready to act." })
  )
) {}
/** The encoded value of `Ready`, written out; `actor` is the kernel's `Member` as it is written. */
export declare namespace Ready {
  export interface Encoded {
    readonly status: "ready"
    readonly email: AccountEmail.Encoded
    readonly actor: Member.Encoded
    readonly organizations: ReadonlyArray<OrganizationChoice.Encoded>
    readonly features: SignInFeatures.Encoded
  }
}

const sessionCases = {
  "signed-out": SignedOut,
  "no-organization": NoOrganization,
  ready: Ready
} satisfies { readonly [Status in SessionStatus]: S.Constraint & { readonly Type: { readonly status: Status } } }

/**
 * Everything the browser needs to know about who is signed in, in one answer: nobody, someone in no organization yet,
 * or a member with the organizations they can switch between, and the sign-in features this copy has on. Always a
 * 200, so a signed-out visit logs no failed request. Each state carries only what it has: nobody signed in has no
 * email, and only a ready session has an actor. Branch with `SessionState.match`.
 *
 * @category schemas
 */
export const SessionState = SessionStatus.mapMembers(
  Tuple.evolve([
    (member) => sessionCases[member.literal],
    (member) => sessionCases[member.literal],
    (member) => sessionCases[member.literal]
  ])
).pipe(
  S.toTaggedUnion("status"),
  $I.annoteSchema("SessionState", {
    description: "Who is signed in and as whom they act, and what the sign-in page offers."
  }),
  withStatics((schema) => ({
    actorOf: schema.match({
      "signed-out": O.none<Member>,
      "no-organization": O.none<Member>,
      ready: ({ actor }) => O.some(actor)
    })
  }))
)

/**
 * The decoded value of `SessionState`.
 *
 * @category models
 */
export type SessionState = typeof SessionState.Type
/** The encoded value of `SessionState`, written out: one of its three states. */
export declare namespace SessionState {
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
