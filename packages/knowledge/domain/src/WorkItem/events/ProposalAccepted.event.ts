/**
 * An administrator accepted a pending claim.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"

import { $I } from "../../internal/identity.ts"
import { settle } from "../Ruling.rules.ts"
import { Ruler } from "../values/Ruler.value.ts"

/**
 * An administrator accepted a pending claim.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ProposalAccepted",
  {
    proposalId: ProposalId.annotateKey({ description: "Reviewed proposal." }),
    ruler: Ruler.annotateKey({ description: "Administrator and signature." }),
    openedAt: S.DateTimeUtcFromString.annotateKey({ description: "Start of review." })
  },
  $I.named("ProposalAccepted", { description: "An administrator accepted a pending claim." })
) {}

/**
 * Settle the accepted proposal before publishing its version.
 *
 * @category combinators
 */
export const evolve = settle
