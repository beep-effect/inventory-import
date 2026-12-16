/**
 * An administrator returned a pending claim.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"

import { $I } from "../../internal/identity.ts"
import { settle } from "../Ruling.rules.ts"
import { Ruler } from "../values/Ruler.value.ts"

/**
 * An administrator returned a pending claim.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ProposalRejected",
  {
    returnReason: ReturnReason.annotateKey({ description: "Why the reviewer returned the claim." }),
    proposalId: ProposalId.annotateKey({ description: "Reviewed proposal." }),
    ruler: Ruler.annotateKey({ description: "Administrator and signature." }),
    openedAt: S.DateTimeUtcFromString.annotateKey({ description: "Start of review." })
  },
  $I.named("ProposalRejected", { description: "An administrator returned a pending claim." })
) {}

/**
 * Reserve the rejected identifier and drop the pending claim.
 *
 * @category combinators
 */
export const evolve = settle
