/**
 * Admission to individual demo workspaces. A first link can only create a new identity. A later link can only
 * reopen that same identity. Neither operation may attach a reviewer to an existing organization.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import type { DemoTicket } from "@inventory/access-contract/Session/values/DemoTicket.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { RequestId, UserId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import type { SignInCodeUndelivered } from "./SignInCodeDelivery.port.ts"
import type { DemoGrant } from "./values/DemoGrant.value.ts"

/**
 * The private link cannot be used to open a demo
 *
 * @see {@link DemoEntryRefused.Encoded} for the refusal sent when the link cannot open a workspace.
 * @category errors
 */
export class DemoEntryRefused extends S.TaggedError<DemoEntryRefused, { readonly brand: unique symbol }>(
  $I.id("DemoEntryRefused")
)("DemoEntryRefused", {}, { description: "The private link cannot be used to open a demo" }) {
  static readonly is = S.is(this)
}

export declare namespace DemoEntryRefused {
  /**
   * The refusal carries no address or proof.
   *
   * @see {@link DemoEntryRefused} for the schema that recognizes a refusal by its tag.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DemoEntryRefused"
  }
}

/**
 * The delivery boundary for a private demo link. The sender builds the URL from its own configured origin.
 *
 * @category services
 */
export interface DemoDeliveryShape {
  /** Send exactly one link to its bound recipient, keeping both values out of errors and telemetry. */
  readonly deliver: (mail: {
    readonly to: AccountEmail
    readonly ticket: DemoTicket
    readonly firstUse: boolean
  }) => Effect.Effect<void, SignInCodeUndelivered>
}

/**
 * The operations {@link DemoInvitations} provides for this stage's invitation ledger and one-time mail proofs.
 *
 * @category services
 */
export interface DemoInvitationsShape {
  /** Issue or replace an unclaimed seven-day invitation. The operator is supplied by the authenticated site. */
  readonly issue: (input: {
    readonly email: AccountEmail
    readonly issuerId: UserId
  }) => Effect.Effect<void, DemoEntryRefused | SignInCodeUndelivered | StorageUnavailable>
  /** Revoke an unclaimed invitation. This never affects a claimed account. */
  readonly revoke: (email: AccountEmail) => Effect.Effect<void, DemoEntryRefused | StorageUnavailable>
  /** Send a short-lived sign-in link only for a claimed demo account. Unknown addresses receive the same answer. */
  readonly request: (email: AccountEmail) => Effect.Effect<void, SignInCodeUndelivered | StorageUnavailable>
  /** A return link issued after the workspace left can only establish a session for its original account. */
  readonly redeemAccount: (ticket: DemoTicket) => Effect.Effect<O.Option<UserId>, StorageUnavailable>
  /** Keep a live claim and its session creation on the same side of the close. */
  readonly withWorkspace: <A, E>(input: {
    readonly grant: DemoGrant
    readonly run: Effect.Effect<A, E>
  }) => Effect.Effect<A, E | DemoEntryRefused | StorageUnavailable>
  /** Spend the proof once. An initial claim and creation of its new account are one database operation. */
  readonly redeem: (
    ticket: DemoTicket
  ) => Effect.Effect<{ readonly grant: DemoGrant; readonly firstUse: boolean }, DemoEntryRefused | StorageUnavailable>
}

/**
 * The model uses {@link DemoClaims} to check the issuer and founder over the private service binding.
 *
 * @category services
 */
export interface DemoClaimsShape {
  /** Read a completed claim by its permanent invitation id, never by the secret proof. */
  readonly grant: (invitationId: RequestId) => Effect.Effect<O.Option<DemoGrant>, StorageUnavailable>
}

/**
 * Read-only evidence for the model. The website uses {@link DemoInvitations} to issue invitations and send email.
 *
 * @category services
 */
export class DemoClaims extends Context.Service<DemoClaims, DemoClaimsShape>()($I.id("DemoClaims")) {}

/**
 * The website's mailbox access. The model receives only {@link DemoClaims}.
 *
 * @category services
 */
export class DemoInvitations extends Context.Service<DemoInvitations, DemoInvitationsShape>()(
  $I.id("DemoInvitations")
) {}

/**
 * Open or resume the workspace that {@link DemoGrant.workspace} derives from the stored claim.
 * The invitation id deduplicates retries.
 *
 * @category services
 */
export interface DemoFoundingShape {
  /** Return once the reviewer's membership can be read by the normal session resolver. */
  readonly found: (grant: DemoGrant) => Effect.Effect<void, DemoEntryRefused | StorageUnavailable>
}
