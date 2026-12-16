/**
 * Digests for proposed claims and the decisions a reviewer signs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { sha256 } from "@noble/hashes/sha2.js"

import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"

import type { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import type { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import type { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import type { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { Proposal } from "./values/Proposal.value.ts"

type Ruling = {
  readonly organizationId: OrganizationId
  readonly head: Revision
  readonly commandId: string
} & (
  | { readonly ruling: "Accept" | "Reject"; readonly proposalId: ProposalId; readonly proposalDigest: Digest }
  | { readonly ruling: "Withdraw"; readonly item: WorkItemRef }
)

const claimFields = ["item", "state", "reason", "validFrom", "correction", "support", "probes"] as const
type Claim = Pick<Proposal, (typeof claimFields)[number]>
const encodeClaim = S.encodeResult(Proposal.mapFields(Struct.pick(claimFields)))

const fingerprint = (value: unknown) =>
  Result.map(JsoncFingerprint.hashResult(value, sha256), (hex) => Digest.make(hex))

// Sort by each entry's canonical text, keeping the entries themselves as JSON in the signed payload.
const ordered = <T>(entries: ReadonlyArray<T>) =>
  Result.gen(function* () {
    const keyed = yield* Result.all(
      A.map(entries, (entry) => Result.map(JsoncFingerprint.canonicalizeResult(entry), (key) => ({ key, entry })))
    )
    return A.map(
      A.sortWith(keyed, (pair) => pair.key, Order.String),
      (pair) => pair.entry
    )
  })

/**
 * Hash the claim, cited sources and probe definitions with SHA-256 over RFC 8785 JSON.
 * Attribution, observations and private review fields stay outside the claim.
 *
 * @category converting
 */
export const proposalDigest = (proposal: Claim) =>
  Result.gen(function* () {
    const { support, probes, ...claim } = yield* encodeClaim(Struct.pick(proposal, claimFields))
    const sources = yield* ordered(A.map(support, (source) => Struct.omit(source, ["authorship"])))
    const definitions = yield* ordered(A.map(probes, (observation) => observation.probe))
    return yield* fingerprint({ ...claim, support: sources, probes: definitions })
  })

/**
 * Bind an acceptance or return to the exact submission even when two claims hash alike.
 * A withdrawal names the step directly.
 *
 * @category converting
 */
export const rulingDigest = (decision: Ruling) => {
  const context = Struct.pick(decision, ["organizationId", "head", "commandId", "ruling"])
  return decision.ruling === "Withdraw"
    ? fingerprint({ ...context, item: decision.item })
    : fingerprint({ ...context, proposalId: decision.proposalId, proposalDigest: decision.proposalDigest })
}

/**
 * Fingerprint a validated command. Failure would mean our claim schema no longer encodes its own values.
 *
 * @category converting
 */
export const validatedProposalDigest = (proposal: Claim) =>
  Result.getOrThrowWith(proposalDigest(proposal), (error) =>
    Invariant.make({ message: `Cannot fingerprint the validated proposal: ${error._tag}` })
  )

/**
 * Refuse a signature when the ruling cannot be encoded or its fingerprint differs.
 *
 * @category predicates
 */
export const matchesRulingDigest = ({ decision, digest }: { readonly decision: Ruling; readonly digest: Digest }) => {
  const expected = rulingDigest(decision)
  return Result.isSuccess(expected) && expected.success === digest
}
