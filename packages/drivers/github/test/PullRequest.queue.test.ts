import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import { MergeQueueEntry, PullRequest, PullRequestInfo } from "@beep/github/PullRequest"
import { Repo } from "@beep/github/Repo"

import type { ScriptedFetch } from "./support/fixtures.ts"
import { defectMessage } from "./support/fixtures.ts"
import { REPO } from "./support/harness.ts"
import { callAt, resourceCase, sentBody } from "./support/services.ts"

const info = PullRequestInfo.make({
  number: 3061,
  nodeId: "PR_3061",
  url: "web",
  title: "Lab entry",
  state: "open",
  head: "queue-lab-s1",
  headSha: "d0444bc",
  base: "queue-lab",
  baseSha: "013e749",
  draft: false,
  merged: false,
  mergedAt: O.none()
})

const labQueuedWire = {
  id: "MQE_1",
  state: "QUEUED",
  position: 1,
  enqueuedAt: "2026-11-10T04:54:37Z",
  estimatedTimeToMerge: null,
  jump: false,
  solo: false,
  enqueuer: { login: "beep-fleet-orchestrator" },
  headCommit: null,
  baseCommit: null
}
const labBuildingWire = {
  ...labQueuedWire,
  state: "AWAITING_CHECKS",
  estimatedTimeToMerge: 42,
  headCommit: { oid: "01ad0c0" },
  baseCommit: { oid: "013e749" }
}

const queued = MergeQueueEntry.make({
  id: "MQE_1",
  pullRequestNumber: 3061,
  state: "QUEUED",
  position: 1,
  enqueuedAt: DateTime.makeUnsafe("2026-11-10T04:54:37Z"),
  estimatedTimeToMerge: O.none(),
  jump: false,
  solo: false,
  enqueuer: O.some("beep-fleet-orchestrator"),
  headOid: O.none(),
  baseOid: O.none()
})

// A GraphQL body's query is a string; anything else reads as empty, so the match below fails.
const textOf = (value: unknown): string => (P.isString(value) ? value : "")

describe("PullRequest merge queue", () => {
  resourceCase({
    name: "enqueues at the read head, reads and dequeues entries",
    layer: PullRequest.layer,
    replies: [
      { status: 200, body: { data: { enqueuePullRequest: { mergeQueueEntry: labQueuedWire } } } },
      { status: 200, body: { data: { enqueuePullRequest: { mergeQueueEntry: null } } } },
      { status: 200, body: { data: { repository: { pullRequest: { mergeQueueEntry: labBuildingWire } } } } },
      { status: 200, body: { data: { repository: { pullRequest: { mergeQueueEntry: null } } } } },
      {
        status: 200,
        body: {
          data: { repository: { pullRequest: null } },
          errors: [
            {
              type: "NOT_FOUND",
              path: ["repository", "pullRequest"],
              message: "Could not resolve to a PullRequest with the number of 9999."
            }
          ]
        }
      },
      { status: 200, body: { data: { dequeuePullRequest: { mergeQueueEntry: labQueuedWire } } } }
    ],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, unknown, PullRequest | Repo> {
      const pulls = yield* PullRequest

      const entry = yield* pulls.enqueuePullRequest(info, {})
      assertSome(entry, queued)
      const first = yield* sentBody(callAt(script, 0))
      assert.deepStrictEqual(first["variables"], {
        pullRequestId: "PR_3061",
        expectedHeadOid: "d0444bc",
        jump: false
      })
      assert.match(textOf(first["query"]), /enqueuePullRequest/)

      const jumped = yield* pulls.enqueuePullRequest(info, { expectedHeadOid: "fff", jump: true })
      assertNone(jumped)
      const second = yield* sentBody(callAt(script, 1))
      assert.deepStrictEqual(second["variables"], { pullRequestId: "PR_3061", expectedHeadOid: "fff", jump: true })

      const building = yield* pulls.mergeQueueEntry(3061)
      assertSome(
        building,
        MergeQueueEntry.make({
          id: queued.id,
          pullRequestNumber: queued.pullRequestNumber,
          state: "AWAITING_CHECKS",
          position: queued.position,
          enqueuedAt: queued.enqueuedAt,
          estimatedTimeToMerge: O.some(42),
          jump: queued.jump,
          solo: queued.solo,
          enqueuer: queued.enqueuer,
          headOid: O.some("01ad0c0"),
          baseOid: O.some("013e749")
        })
      )
      const third = yield* sentBody(callAt(script, 2))
      assert.deepStrictEqual(third["variables"], { owner: "acme", name: "widget", number: 3061 })

      const notQueued = yield* pulls.mergeQueueEntry(3061)
      assertNone(notQueued)
      const missing = yield* Effect.flip(pulls.mergeQueueEntry(9999))
      assert.strictEqual(missing.kind, "NotFound")

      const removed = yield* pulls.dequeuePullRequest(queued)
      assertSome(removed, queued)
      const fifth = yield* sentBody(callAt(script, 5))
      assert.deepStrictEqual(fifth["variables"], { id: "MQE_1" })
      assert.match(textOf(fifth["query"]), /dequeuePullRequest/)
    })
  })

  resourceCase({
    name: "an unknown entry state fails decoding, a refusal fails the call",
    layer: PullRequest.layer,
    replies: [
      {
        status: 200,
        body: { data: { repository: { pullRequest: { mergeQueueEntry: { ...labQueuedWire, state: "SOON" } } } } }
      },
      {
        status: 200,
        body: { data: null, errors: [{ message: "Pull request is not mergeable", type: "UNPROCESSABLE" }] }
      }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, PullRequest | Repo> {
      const pulls = yield* PullRequest
      const unknown = yield* Effect.flip(pulls.mergeQueueEntry(3061))
      assert.strictEqual(unknown.kind, "Decode")
      const refused = yield* Effect.flip(pulls.enqueuePullRequest(info, {}))
      assert.match(refused.message, /not mergeable/)
    })
  })

  it.effect(
    "the test double names unstubbed queue members",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const pulls = PullRequest.makeTest()
      const inRepo = Repo.provide(REPO)
      const enqueue = yield* pulls.enqueuePullRequest(info, {}).pipe(inRepo, defectMessage)
      assert.include(enqueue, "PullRequest.makeTest: enqueuePullRequest()")
      const dequeue = yield* pulls.dequeuePullRequest(queued).pipe(inRepo, defectMessage)
      assert.include(dequeue, "PullRequest.makeTest: dequeuePullRequest()")
      const entry = yield* pulls.mergeQueueEntry(1).pipe(inRepo, defectMessage)
      assert.include(entry, "PullRequest.makeTest: mergeQueueEntry()")
    })
  )
})
