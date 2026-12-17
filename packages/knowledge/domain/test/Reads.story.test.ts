/**
 * What reviewers, members and proposing agents can learn from the same publication history.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { UnknownValue } from "@beep/schema/Wire"

import {
  blockerStory,
  closureStory,
  evidenceStory,
  measureStory,
  ownStory,
  privacyStory,
  pulseStory,
  queueStory,
  spanStory,
  versionStory
} from "./readStory.ts"

it.effect(
  "44. the queue counts distinct sessions and sources and drops withdrawn steps",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { before, afterReview, afterWithdrawal } = yield* queueStory
    expect(before).toHaveLength(2)
    expect(before).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          state: "Blocked",
          sessions: 3,
          sources: 1,
          independentSources: 0,
          oldestSubmittedAt: 10
        }),
        expect.objectContaining({
          state: "Cleared",
          sessions: 1,
          sources: 1,
          independentSources: 1,
          answers: ["Holds"]
        })
      ])
    )
    expect(afterReview).toEqual(
      expect.arrayContaining([expect.objectContaining({ behind: true }), expect.objectContaining({ challenged: true })])
    )
    expect(afterWithdrawal).toEqual([])
  })
)

it.effect(
  "45. only the private queue carries the proposal note",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    const { queue, item, mine, versions, blockers, pulse, measures } = yield* privacyStory("review-only-5e73")
    const privateReply = yield* UnknownValue.FromJson.encodeEffect(queue)
    expect(privateReply).toContain("review-only-5e73")
    for (const reply of [item, mine, versions, blockers, pulse, measures]) {
      expect(reply).toBeDefined()
      const encoded = yield* UnknownValue.FromJson.encodeEffect(reply)
      expect(encoded).not.toContain("review-only-5e73")
    }
  })
)

it.effect(
  "46. an agent sees only its own proposals for the acting member",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const rows = yield* ownStory
    expect(rows).toHaveLength(1)
    expect(rows).toMatchObject([
      { proposalId: "agent-a", status: "Rejected", returnReason: "AlreadyPublished", itemWithdrawn: true }
    ])
    expect(rows[0]).not.toHaveProperty("note")
  })
)

it.effect(
  "47. evidence distinguishes intact, changed, unreadable and unauthorized citations",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const opened = yield* evidenceStory
    expect(opened).toEqual({
      matching: "The dependency merged.",
      unverified: "No cited digest to compare",
      changed: "Changed since it was cited",
      unreadable: "EvidenceNotFound",
      agent: "NotPermitted"
    })
  })
)

it.effect(
  "48. the version view waits for acceptance and retains the refutation and withdrawal",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { versions, withdrawal, answers } = yield* versionStory
    expect(versions).toMatchObject([
      { validFrom: 10, recordedAt: 19, refuted: "Refuted by v2", proposer: "EditorAgent", ruler: "Benjamin" },
      {
        validFrom: 12,
        recordedAt: 23,
        correction: "It was wrong",
        acceptance: "Self-accepted",
        proposer: "Benjamin",
        ruler: "Benjamin"
      }
    ])
    expect(withdrawal).toMatchObject({ at: 24, ruledBy: "Benjamin" })
    expect(answers).toEqual(["Withdrawn", "Withdrawn", "Withdrawn"])
  })
)

it.effect(
  "49. blockers agree with per-step answers at the cutoff and mark pending challenges",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { listed, folded } = yield* blockerStory
    expect(listed).toEqual(folded)
    expect(listed).toMatchObject([{ item: "goals/t-17#1", challenged: true, validFrom: 10 }])
  })
)

it.effect(
  "50. pulse counts five open steps once each even with five sessions on one step",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const pulse = yield* pulseStory
    expect(pulse).toEqual({ Blocked: 1, "Not blocked": 1, "Not known": 1, "Not checked": 1, Withdrawn: 1 })
  })
)

it.effect(
  "51. review measures include all ruling durations and group proposals by harness and model",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const measures = yield* measureStory
    expect(measures).toMatchObject({ oldestMinutes: 30, medianMinutes: 20, minutesPerRuling: 4 })
    expect(measures.groups).toHaveLength(2)
    expect(measures.groups).toEqual(
      expect.arrayContaining([
        { harness: "Codex", model: "A", proposed: 2, accepted: 1, rejected: 0 },
        { harness: "Claude", model: "B", proposed: 3, accepted: 0, rejected: 1 }
      ])
    )
  })
)

it.effect(
  "two ranges of one file at one commit count as one independent source",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const rows = yield* spanStory
    expect(rows).toMatchObject([{ sources: 1, independentSources: 1 }])
    const proposals = A.flatMap(rows, (row) => row.proposals)
    const pointers = A.flatMap(proposals, (proposal) => A.map(proposal.support, (ref) => ref.pointer))
    expect(pointers).toHaveLength(2)
    expect(pointers).toEqual(
      expect.arrayContaining(
        A.map([1, 3], (start) => expect.objectContaining({ span: expect.objectContaining({ start }) }))
      )
    )
  })
)

it.effect(
  "only the signed AlreadyPublished return contributes a second review duration",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const measures = yield* closureStory
    expect(measures).toMatchObject({ minutesPerRuling: 3, groups: [{ proposed: 4, accepted: 1, rejected: 3 }] })
  })
)
