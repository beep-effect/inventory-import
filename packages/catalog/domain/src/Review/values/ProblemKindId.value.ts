/**
 * The kinds of problem and proposal shown in a row review.
 *
 * @packageDocumentation
 */

import { ProblemKindId as ContractProblemKindId } from "@inventory/catalog-contract/Import/values/ProblemKindId.value"

export {
  /**
   * The kinds of review problem in their declared order.
   *
   * @category constants
   */
  problemKinds
} from "@inventory/catalog-contract/Import/values/ProblemKindId.value"

/**
 * The review and HTTP share one schema.
 *
 * @category models
 */
export const ProblemKindId = ContractProblemKindId
export type ProblemKindId = typeof ProblemKindId.Type
export declare namespace ProblemKindId {
  /**
   * The `ProblemKindId` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = ContractProblemKindId.Encoded
}
