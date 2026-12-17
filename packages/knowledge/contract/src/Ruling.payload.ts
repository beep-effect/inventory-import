/**
 * What a person sends the `Accept`, `Reject` and `Withdraw` routes: what they reviewed, the command id the ruling is
 * kept under, and a passkey assertion over the ruling's digest. The ruler and the signature's key come from the
 * session and the verified assertion, never from the body.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"
import { Digest } from "./values/Digest.value.ts"
import { PasskeyAssertion } from "./values/PasskeyAssertion.value.ts"
import { Probe } from "./values/Probe.value.ts"
import { ProposalId } from "./values/ProposalId.id.ts"
import { ReturnReason } from "./values/ReturnReason.value.ts"
import { Revision } from "./values/Revision.value.ts"
import { WorkItemRef } from "./values/WorkItemRef.value.ts"

/**
 * The body of the `Accept` route.
 *
 * **Details**
 *
 * `probes` names the proposal's checks as the person saw them; the route observes each again before it sends the
 * accept, and the model refuses one that does not match the proposal's own. The assertion's challenge is the digest
 * of `{ organizationId, proposalId, proposalDigest, head, ruling, commandId }`.
 *
 * @see {@link AcceptPayload.Encoded} for the body on the wire.
 * @category models
 */
export class AcceptPayload extends S.Opaque<AcceptPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    item: WorkItemRef.annotateKey({ description: "Step being ruled on." }),
    proposalId: ProposalId.annotateKey({ description: "Proposal reviewed." }),
    digest: Digest.annotateKey({ description: "The proposal's digest as reviewed." }),
    head: Revision.annotateKey({ description: "Publication head as reviewed." }),
    probes: S.Array(Probe.annotateKey({ description: "One check to observe again." })).annotateKey({
      description: "The proposal's checks, observed again before the accept."
    }),
    openedAt: S.DateTimeUtcFromString.annotateKey({ description: "When the review began." }),
    commandId: S.NonEmptyString.annotateKey({ description: "The id the ruling is kept under." }),
    assertion: PasskeyAssertion.annotateKey({ description: "Passkey assertion over the ruling digest." })
  }).pipe($I.annotate("AcceptPayload", { description: "The body of the Accept route." }))
) {}
export declare namespace AcceptPayload {
  /**
   * The encoded form of AcceptPayload.
   *
   * @see {@link AcceptPayload} for what the route checks.
   * @category models
   */
  export interface Encoded {
    readonly item: WorkItemRef.Encoded
    readonly proposalId: ProposalId.Encoded
    readonly digest: Digest.Encoded
    readonly head: Revision.Encoded
    readonly probes: ReadonlyArray<Probe.Encoded>
    readonly openedAt: string
    readonly commandId: string
    readonly assertion: PasskeyAssertion.Encoded
  }
}

/**
 * The body of the `Reject` route.
 *
 * @see {@link RejectPayload.Encoded} for the body on the wire.
 * @category models
 */
export class RejectPayload extends S.Opaque<RejectPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    item: WorkItemRef.annotateKey({ description: "Step being ruled on." }),
    proposalId: ProposalId.annotateKey({ description: "Proposal reviewed." }),
    digest: Digest.annotateKey({ description: "The proposal's digest as reviewed." }),
    head: Revision.annotateKey({ description: "Publication head as reviewed." }),
    returnReason: ReturnReason.annotateKey({ description: "Reason for returning the claim." }),
    openedAt: S.DateTimeUtcFromString.annotateKey({ description: "When the review began." }),
    commandId: S.NonEmptyString.annotateKey({ description: "The id the ruling is kept under." }),
    assertion: PasskeyAssertion.annotateKey({ description: "Passkey assertion over the ruling digest." })
  }).pipe($I.annotate("RejectPayload", { description: "The body of the Reject route." }))
) {}
export declare namespace RejectPayload {
  /**
   * The encoded form of RejectPayload.
   *
   * @see {@link RejectPayload} for what the route checks.
   * @category models
   */
  export interface Encoded {
    readonly item: WorkItemRef.Encoded
    readonly proposalId: ProposalId.Encoded
    readonly digest: Digest.Encoded
    readonly head: Revision.Encoded
    readonly returnReason: ReturnReason.Encoded
    readonly openedAt: string
    readonly commandId: string
    readonly assertion: PasskeyAssertion.Encoded
  }
}

/**
 * The body of the `Withdraw` route. The assertion's challenge is the digest of
 * `{ organizationId, item, head, ruling, commandId }`.
 *
 * @see {@link WithdrawPayload.Encoded} for the body on the wire.
 * @category models
 */
export class WithdrawPayload extends S.Opaque<WithdrawPayload, { readonly brand: unique symbol }>()(
  S.Struct({
    item: WorkItemRef.annotateKey({ description: "Step whose publication is withdrawn." }),
    head: Revision.annotateKey({ description: "Publication head as reviewed." }),
    openedAt: S.DateTimeUtcFromString.annotateKey({ description: "When the review began." }),
    commandId: S.NonEmptyString.annotateKey({ description: "The id the ruling is kept under." }),
    assertion: PasskeyAssertion.annotateKey({ description: "Passkey assertion over the ruling digest." })
  }).pipe($I.annotate("WithdrawPayload", { description: "The body of the Withdraw route." }))
) {}
export declare namespace WithdrawPayload {
  /**
   * The encoded form of WithdrawPayload.
   *
   * @see {@link WithdrawPayload} for what the route checks.
   * @category models
   */
  export interface Encoded {
    readonly item: WorkItemRef.Encoded
    readonly head: Revision.Encoded
    readonly openedAt: string
    readonly commandId: string
    readonly assertion: PasskeyAssertion.Encoded
  }
}
