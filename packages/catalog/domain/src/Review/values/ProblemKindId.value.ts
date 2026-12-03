/**
 * The kinds of problem and proposal shown in a row review.
 *
 * @packageDocumentation
 */

import { ProblemKindId as ContractProblemKindId } from "@inventory/catalog-contract/Import/values/ProblemKindId.value"

export { problemKinds } from "@inventory/catalog-contract/Import/values/ProblemKindId.value"

/** The review and HTTP share one schema. */
export const ProblemKindId = ContractProblemKindId
export type ProblemKindId = typeof ProblemKindId.Type
export declare namespace ProblemKindId {
  export type Encoded = ContractProblemKindId.Encoded
}
