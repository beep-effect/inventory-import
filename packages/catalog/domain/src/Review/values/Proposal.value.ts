/**
 * A fixed rule or model suggestion offered for one reviewed cell.
 *
 * @packageDocumentation
 */

import { Proposal as ContractProposal } from "@inventory/catalog-contract/Import/values/Proposal.value"

/** The review and HTTP share one schema. */
export const Proposal = ContractProposal
export type Proposal = typeof Proposal.Type
export declare namespace Proposal {
  export type Encoded = ContractProposal.Encoded
}
