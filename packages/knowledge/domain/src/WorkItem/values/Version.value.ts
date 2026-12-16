/**
 * An accepted claim and its ruling, without private review text.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { MemberId } from "@inventory/kernel/Ids"
import type { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import type { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import type { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"
import type { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import type { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import type { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import { $I } from "../../internal/identity.ts"
import { Proposal } from "./Proposal.value.ts"
import type { Proposer } from "./Proposer.value.ts"

/**
 * An accepted claim and its ruling, without private review text.
 *
 * @see {@link Version.Encoded} for the accepted claim and ruling details.
 * @category models
 */
export class Version extends S.Opaque<Version, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: Revision.annotateKey({ description: "Head produced by acceptance." }),
    // Only these proposal fields survive publication. Review notes stay private.
    ...Struct.pick(Proposal.fields, [
      "proposalId",
      "state",
      "reason",
      "validFrom",
      "correction",
      "support",
      "probes",
      "proposer"
    ]),
    recordedAt: S.DateTimeUtcFromString.annotateKey({
      description: "When the ruling took effect in recorded history."
    }),
    ruledBy: MemberId.annotateKey({ description: "Reviewer who accepted." }),
    signedWith: KeyId.annotateKey({ description: "Credential used." })
  }).pipe($I.annotate("Version", { description: "An accepted claim and its ruling, without private review text." }))
) {}
export declare namespace Version {
  /**
   * The encoded form of Version.
   *
   * @see {@link Version} for decoding when the claim took effect and when it was recorded.
   * @category models
   */
  export interface Encoded {
    readonly revision: Revision.Encoded
    readonly proposalId: ProposalId.Encoded
    readonly state: BlockerState.Encoded
    readonly reason: Reason.Encoded
    readonly validFrom: string
    readonly correction?: Correction.Encoded
    readonly support: readonly [EvidenceRef.Encoded, ...ReadonlyArray<EvidenceRef.Encoded>]
    readonly probes: ReadonlyArray<ProbeResult.Encoded>
    readonly proposer: Proposer.Encoded
    readonly recordedAt: string
    readonly ruledBy: MemberId.Encoded
    readonly signedWith: KeyId.Encoded
  }
}
