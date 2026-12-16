/**
 * Verify the model against the committed rules and keep the search assumptions visible.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"

import * as Prove from "@alchemy.run/domain/Prove"
import * as Verify from "@alchemy.run/domain/Verify"

import { Knowledge } from "@inventory/knowledge-domain/Knowledge.model"
import { KnowledgeMember } from "@inventory/knowledge-domain/KnowledgeMember.api"
import { KnowledgeServer } from "@inventory/knowledge-domain/KnowledgeServer.api"
import {
  canRefute,
  currentClaim,
  startsTooEarly,
  targetsBlocker
} from "@inventory/knowledge-domain/WorkItem/Correction.rules"
import { matchesRulingDigest, validatedProposalDigest } from "@inventory/knowledge-domain/WorkItem/Digest.rules"
import { probesStillHold } from "@inventory/knowledge-domain/WorkItem/commands/AcceptProposal.command"
import {
  alreadyChallenged,
  challengesCurrent
} from "@inventory/knowledge-domain/WorkItem/commands/SubmitProposal.command"

layer(NodeServices.layer)("Knowledge", (it) => {
  it.effect(
    "54. the model verifies against the committed lock under the stated assumptions",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Verify.VerifyError | PlatformError.BadArgument | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const lock = new URL("./Knowledge.lock.json", import.meta.url)
      const file = yield* path.fromFileUrl(lock)
      const present = yield* fs.exists(file)
      expect(present, "Knowledge.lock.json must be committed").toBe(true)
      const report = yield* Verify.report(Knowledge, {
        apis: [KnowledgeServer, KnowledgeMember],
        opaque: [
          matchesRulingDigest,
          validatedProposalDigest,
          canRefute,
          currentClaim,
          startsTooEarly,
          targetsBlocker,
          alreadyChallenged,
          challengesCurrent,
          probesStillHold
        ],
        source: new URL("../src/Knowledge.model.ts", import.meta.url),
        depth: 3,
        require: {
          proved: [
            "WorkItem.OnlyAPersonRules",
            "WorkItem.OnlyAnAdminRules",
            "WorkItem.EveryRulingIsSigned",
            "WorkItem.AcceptedAtTheReviewedHead",
            "WorkItem.AWithdrawalIsFinal",
            "WorkItem.RecordedTimeNeverGoesBack",
            "WorkItem.AnAgentsClearedCarriesItsProbe",
            "WorkItem.AnAgentsRefutedCarriesAProbe"
          ]
        },
        lock
      })
      const said = Verify.render(report)
      expect(Verify.verified(report), said).toBe(true)
      expect(report.relocked, said).toEqual([])
      expect(report.assumptions).toEqual([
        "whole numbers are exact: a number stays within ±2^53, and a bigint has no limit",
        "a duration an input holds is a whole number of milliseconds",
        "a list, a hash set or a hash map an input holds has up to 2 items more than its schema asks for",
        "an external system answers what its schema allows, and nothing else",
        "middleware lets every caller in: who sends a command is anyone its request context allows",
        "what a projection writes, and what a stream or a query gives, is not checked: only what a projection is given",
        ...Prove.pure([
          "matchesRulingDigest",
          "validatedProposalDigest",
          "canRefute",
          "currentClaim",
          "startsTooEarly",
          "targetsBlocker",
          "alreadyChallenged",
          "challengesCurrent",
          "probesStillHold"
        ])
      ])
    }),
    3_000_000
  )
})
