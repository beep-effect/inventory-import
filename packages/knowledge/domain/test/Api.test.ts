/**
 * Keep commands on the server and expose only the eight reads to members.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Match from "effect/Match"
import * as Order from "effect/Order"

import type * as Api from "@alchemy.run/domain/Api"

import { KnowledgeMember } from "@inventory/knowledge-domain/KnowledgeMember.api"
import { KnowledgeServer } from "@inventory/knowledge-domain/KnowledgeServer.api"

const operation = Match.type<Api.Servable>().pipe(
  Match.discriminatorsExhaustive("kind")({
    Command: (entry) => entry.tag,
    View: (entry) => entry.viewName,
    Stream: (entry) => entry.streamName,
    Query: (entry) => entry.queryName
  })
)

const names = (api: Api.Any) => A.sort(A.map(api.serves, operation), Order.String)

it("52. only the server sends commands and neither API exposes import or rewrite", () => {
  const commands = ["AcceptProposal", "RejectProposal", "SubmitProposal", "WithdrawPublication"]
  expect(names(KnowledgeServer)).toEqual(commands)
  expect(KnowledgeServer.commands).toHaveLength(4)
  expect(KnowledgeMember.commands).toHaveLength(0)
  expect(names(KnowledgeMember)).toEqual([
    "GetPulse",
    "GetReviewMeasures",
    "GetWorkItem",
    "GetWorkItemVersions",
    "ListMyProposals",
    "ListOpenBlockers",
    "ListReviewQueue",
    "OpenEvidence"
  ])
})
