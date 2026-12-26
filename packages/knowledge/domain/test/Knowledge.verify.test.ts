/**
 * Verify the model against the committed rules and keep the search assumptions visible.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"

import * as Prove from "@alchemy.run/domain/Prove"
import * as Verify from "@alchemy.run/domain/Verify"

import { Knowledge } from "@inventory/knowledge-domain/Knowledge.model"
import { KnowledgeMember } from "@inventory/knowledge-domain/KnowledgeMember.api"
import { KnowledgeServer } from "@inventory/knowledge-domain/KnowledgeServer.api"

import { accept, openStory, reject, submit, withdraw } from "./commandStory.ts"
import { proofInputs } from "./proofInputs.ts"

// One proposal id and fresh command ids distinguish a repeated proposal from a transport retry.
const commands = [submit, accept, reject, withdraw] as const
const empty = { status: "Unpublished", head: 0, versions: [], pending: [], ruled: [] }
const reviewed = { ...empty, ruled: ["p1"] }
const published = { ...reviewed, status: "Published", head: 1, versions: ["Blocked"] }
const states = {
  initial: empty,
  pending: { ...empty, pending: ["p1"] },
  rejected: reviewed,
  published,
  withdrawn: { ...published, status: "Withdrawn", head: 2 }
}
type Stage = keyof typeof states
const commits = {
  SubmitProposal: { next: "pending", events: ["ProposalSubmitted"] },
  AcceptProposal: { next: "published", events: ["ProposalAccepted", "PublicationVersionPublished"] },
  RejectProposal: { next: "rejected", events: ["ProposalRejected"] },
  WithdrawPublication: { next: "withdrawn", events: ["PublicationWithdrawn"] }
} as const

const settled = {
  SubmitProposal: "ProposalIdTaken",
  AcceptProposal: "NotPending",
  RejectProposal: "NotPending",
  WithdrawPublication: "NothingPublished"
} as const
const expected = {
  initial: {
    SubmitProposal: commits.SubmitProposal,
    AcceptProposal: "ProposalNotFound",
    RejectProposal: "ProposalNotFound",
    WithdrawPublication: "NothingPublished"
  },
  pending: {
    ...settled,
    AcceptProposal: commits.AcceptProposal,
    RejectProposal: commits.RejectProposal
  },
  rejected: settled,
  published: { ...settled, WithdrawPublication: commits.WithdrawPublication },
  withdrawn: {
    SubmitProposal: "WorkItemWithdrawn",
    AcceptProposal: "WorkItemWithdrawn",
    RejectProposal: "WorkItemWithdrawn",
    WithdrawPublication: "WorkItemWithdrawn"
  }
} as const
type Prediction = (typeof expected)[Stage][(typeof commands)[number]["action"]]

const replay = Effect.fnUntraced(function* (
  sequence: ReadonlyArray<(typeof commands)[number]>
): Effect.fn.Return<void, never, Scope.Scope> {
  const send = yield* openStory
  let stage: Stage = "initial"
  for (const [index, command] of A.map(sequence, (step, i) => [i, step] as const)) {
    const request = { ...command, id: `${command.id}-${index}`, now: 20 + index, head: states[stage].head }
    const trace = `${A.join(
      A.map(sequence, (step) => step.action),
      " → "
    )} at step ${index + 1}`
    const outcome = yield* send(request)
    const prediction: Prediction = expected[stage][command.action]
    if (typeof prediction === "string") {
      expect(outcome, trace).toMatchObject({ ...states[stage], result: prediction, events: [] })
    } else {
      stage = prediction.next
      expect(outcome, trace).toMatchObject({ ...states[stage], result: "Committed", events: prediction.events })
    }
  }
  // An unauthorized attempt must leave every reachable state untouched.
  for (const command of commands) {
    const denied = yield* send({
      ...command,
      id: `denied-${command.id}`,
      head: states[stage].head,
      now: 23,
      actor: "Viewer",
      ruler: "Viewer"
    })
    expect(denied, `${stage} denies ${command.action}`).toMatchObject({
      ...states[stage],
      result: "NotPermitted",
      events: []
    })
  }
})

layer(NodeServices.layer)("Knowledge", (it) => {
  it.effect(
    "54. Alchemy proves the locked rules under the stated assumptions",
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
      const report = yield* Verify.replayed(Knowledge, {
        apis: [KnowledgeServer, KnowledgeMember],
        opaque: proofInputs,
        source: new URL("../src/Knowledge.model.ts", import.meta.url),
        // The pinned symbolic sampler cannot construct WorkItemRef, digest and span inputs.
        // Keep induction and locking here. The in-memory search below owns command sequences.
        budget: 0,
        walks: { count: 0 },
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
      expect(report.undone, said).toEqual([
        "the search stopped at its budget: only every sequence of up to 0 commands was run (allow: { truncated: true } passes with this)",
        "no sequence recorded an event, so no state was looked at"
      ])
      expect(report.rules, said).toHaveLength(8)
      for (const rule of report.rules) expect(rule.standing, said).toBe("proved")
      expect(report.changes, said).toEqual([
        { kind: "rewrite", name: "ForgetWorkItem", standing: "proved", runs: 0, broken: undefined, unproved: undefined }
      ])
      expect(report.runs, said).toEqual([])
      expect(report.relocked, said).toEqual([])
      expect(report.assumptions).toEqual([
        "whole numbers are exact: a number stays within ±2^53, and a bigint has no limit",
        "a duration an input holds is a whole number of milliseconds",
        "a list, a hash set or a hash map an input holds has up to 2 items more than its schema asks for",
        "an external system answers what its schema allows, and nothing else",
        "middleware lets every caller in: who sends a command is anyone its request context allows",
        "what a projection writes, and what a stream or a query gives, is not checked: only what a projection is given",
        ...Prove.pure([
          "allHold",
          "canRefute",
          "eligibleClearance",
          "currentClaim",
          "hasProbes",
          "startsTooEarly",
          "targetsBlocker",
          "expectedRulingDigest",
          "validatedProposalDigest",
          "pendingProposal",
          "proposalField",
          "removeSettled",
          "reserveSettled",
          "settledIds",
          "unpublishedPending",
          "unpublishedRuled",
          "wasRuled",
          "firstDuplicate",
          "matchingIds",
          "otherDuplicates",
          "probesStillHold",
          "alreadyChallenged",
          "challengesCurrent",
          "proposalIdTaken",
          "addPending",
          "rememberChallenge",
          "appendVersion"
        ])
      ])
    }),
    3_000_000
  )

  it.effect(
    "54. every command ordering through depth three agrees with the one-proposal state table",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // Checking each prefix covers all four single commands and all sixteen pairs too.
      let count = 0
      for (const first of commands) {
        for (const second of commands) {
          for (const third of commands) {
            yield* Effect.scoped(replay([first, second, third]))
            count++
          }
        }
      }
      expect(count).toBe(64)
    })
  )
})
