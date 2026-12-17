/**
 * Commands the server sends after checking the request, and the reads it makes for the caller it checked.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Knowledge } from "./Knowledge.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * Commands the server sends after checking the request, and the reads it makes for the caller it checked.
 *
 * @category models
 */
export class KnowledgeServer extends Domain.Api(
  "KnowledgeServer",
  {
    model: Knowledge,
    commands: ["SubmitProposal", "AcceptProposal", "RejectProposal", "WithdrawPublication"],
    streams: [],
    views: [],
    queries: ["GetWorkItem", "ListMyProposals", "ReadEvidence", "ObserveProbe"]
  },
  $I.named("KnowledgeServer", {
    description:
      "Commands the server sends after checking the request, and the reads it makes for the caller it checked."
  })
) {}
