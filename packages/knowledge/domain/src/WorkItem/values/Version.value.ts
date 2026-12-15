/**
 * An accepted claim and its ruling, without private review text.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { MemberId } from "@inventory/kernel/Ids"
import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import { $I } from "../../internal/identity.ts"
import { Proposer } from "./Proposer.value.ts"

/**
 * An accepted claim and its ruling, without private review text.
 *
 * @category models
 */
export class Version extends S.Opaque<Version, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: Revision.annotateKey({ description: "Head produced by acceptance." }),
    proposalId: ProposalId.annotateKey({ description: "Identifier chosen by the sender." }),
    state: BlockerState.annotateKey({ description: "Claim about the step." }),
    reason: Reason.annotateKey({ description: "Dependency and target." }),
    validFrom: S.DateTimeUtcFromString.annotateKey({ description: "Inclusive start of the claim." }),
    correction: Correction.annotateKey({ description: "Change or refutation of an earlier publication." }).pipe(
      S.OptionFromOptionalKey
    ),
    support: S.NonEmptyArray(EvidenceRef.annotateKey({ description: "One EvidenceRef." })).annotateKey({
      description: "Sources supporting the claim."
    }),
    probes: S.Array(ProbeResult.annotateKey({ description: "One ProbeResult." })).annotateKey({
      description: "Observations supporting the claim."
    }),
    proposer: Proposer.annotateKey({ description: "Who raised the claim." }),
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
   * @category models
   */
  export interface Encoded {
    readonly revision: Revision.Encoded
    readonly proposalId: ProposalId.Encoded
    readonly state: BlockerState.Encoded
    readonly reason: Reason.Encoded
    readonly validFrom: string
    readonly correction?: Correction.Encoded
    readonly support: readonly [EvidenceRef.Encoded, ...EvidenceRef.Encoded[]]
    readonly probes: ReadonlyArray<ProbeResult.Encoded>
    readonly proposer: Proposer.Encoded
    readonly recordedAt: string
    readonly ruledBy: MemberId.Encoded
    readonly signedWith: KeyId.Encoded
  }
}
