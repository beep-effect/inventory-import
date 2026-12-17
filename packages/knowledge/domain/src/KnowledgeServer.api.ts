/**
 * Commands the server sends after checking the request.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { Knowledge } from "./Knowledge.model.ts"
import { $I } from "./internal/identity.ts"

/**
 * Commands the server sends after checking the request.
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
    queries: []
  },
  $I.named("KnowledgeServer", { description: "Commands the server sends after checking the request." })
) {}
