/**
 * The content-derived identity of a detection proposal.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"

import type { ContradictionVocabulary } from "../Contradiction/ContradictionModel.ts"
import type { FieldSchema } from "../Factory/FactoryModel.ts"
import { canonicalJsonResult } from "../internal/canonicalJson.ts"

/**
 * Encodes a JSON value with the canonicaliser the contradiction seals use, as a `Result`.
 *
 * **Details**
 *
 * The output is RFC 8785 canonical JSON from `JsoncFingerprint` in `@beep/jsonc`, the one owner of the bytes every
 * seal here hashes. A value outside plain JSON (an object member whose value is `undefined`, a non-finite number, a
 * bigint, a non-plain object, a string or key with an unpaired surrogate, nesting past the owner's depth cap) is
 * refused with an `S.SchemaError` naming the owner's refusal instead of being coerced.
 *
 * **Example** (Encoding keys in canonical order)
 *
 * ```ts
 * import { canonicalDetectionJsonResult } from "@beep/epistemics/ContradictionDetection/ContradictionDetectionBehavior"
 * import * as Result from "effect/Result"
 *
 * Result.isSuccess(canonicalDetectionJsonResult({ b: 1, a: 2 })) // => true
 * Result.isFailure(canonicalDetectionJsonResult({ a: "\ud800" })) // => true
 * ```
 *
 * @category converting
 */
export const canonicalDetectionJsonResult = canonicalJsonResult

/**
 * The detection proposal id over the caller's belief version reference class.
 *
 * **Details**
 *
 * `detectionProposalId` (dual) hashes the encoded losing belief reference and the complete replacement fact as
 * canonical JSON, so one losing belief and fact always yield one proposal id. It fails with the reference encoder's
 * `SchemaError`, or with a `SchemaError` naming the canonical JSON owner's refusal when the fact is not plain JSON
 * (an unpaired surrogate, say).
 *
 * **Example** (Hashing a proposal over a local belief reference)
 *
 * ```ts
 * import { makeContradictionVocabulary } from "@beep/epistemics/Contradiction/ContradictionModel"
 * import { makeDetectionProposalId } from "@beep/epistemics/ContradictionDetection/ContradictionDetectionBehavior"
 * import * as Identity from "@beep/identity/Identity"
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 *
 * const { detectionProposalId } = makeDetectionProposalId({
 *   contradiction: makeContradictionVocabulary({ identity: Identity.make("@beep/scratch") }),
 *   BeliefVersionRef: S.Struct({ edgeVersionId: S.String }),
 *   ContradictionProposalContent: { fields: { fact: S.JsonObject } }
 * })
 * Result.isSuccess(detectionProposalId({ edgeVersionId: "e-1" }, { value: 1 })) // => true
 * ```
 *
 * @category constructors
 */
export const makeDetectionProposalId = <Ref, RefEncoded, RefMake, Fact>(config: {
  readonly contradiction: Pick<ContradictionVocabulary, "ContradictionProposalId">
  readonly BeliefVersionRef: FieldSchema<Ref, RefEncoded, RefMake>
  readonly ContradictionProposalContent: { readonly fields: { readonly fact: S.Top & { readonly Type: Fact } } }
}) => {
  const { contradiction, BeliefVersionRef } = config
  type ProposalId = S.Schema.Type<ContradictionVocabulary["ContradictionProposalId"]>
  const encodeRef = S.encodeResult(BeliefVersionRef)

  const detectionProposalId: {
    (fact: Fact): (losingBelief: Ref) => Result.Result<ProposalId, S.SchemaError>
    (losingBelief: Ref, fact: Fact): Result.Result<ProposalId, S.SchemaError>
  } = dual(2, (losingBelief: Ref, fact: Fact): Result.Result<ProposalId, S.SchemaError> =>
    Result.flatMap(encodeRef(losingBelief), (ref) =>
      Result.map(canonicalJsonResult({ losingBelief: ref, fact }), (canonical) =>
        contradiction.ContradictionProposalId.make(bytesToHex(sha256(utf8ToBytes(canonical))))
      )
    )
  )

  return { detectionProposalId }
}
