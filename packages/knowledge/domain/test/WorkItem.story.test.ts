/**
 * One goal step from its first submission through review, correction, challenge and withdrawal.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import { Reason } from "@inventory/knowledge-contract/values/Reason.value"

import { accept, approve, clear, openStory, published, reject, submit, withdraw } from "./commandStory.ts"

const withPublication = Effect.gen(function* () {
  const send = yield* openStory
  for (const command of published) expect((yield* send(command)).result).toBe("Committed")
  return send
})

it.effect(
  "24. submission stores evidence and retries reuse only the same input",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    const first = yield* send(submit)
    expect(first).toMatchObject({ events: ["ProposalSubmitted"], pending: ["p1"], head: 0 })
    expect(first.receipt).toBeDefined()
    const replay = yield* send(submit)
    expect(replay.receipt).toEqual(first.receipt)
    expect(replay.events).toEqual([])
    expect((yield* send({ ...submit, start: 11 })).result).toBe("CommandIdReused")
  })
)

it.effect(
  "25. pending and ruled proposal ids cannot be reused",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    yield* send(submit)
    expect((yield* send({ ...submit, id: "pending" })).result).toBe("ProposalIdTaken")
    yield* send(reject)
    expect((yield* send({ ...submit, id: "ruled" })).result).toBe("ProposalIdTaken")
  })
)

it.effect(
  "26. acceptance commits both events and publishes the pending claim",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    yield* send(submit)
    const outcome = yield* send(accept)
    expect(outcome).toMatchObject({
      events: ["ProposalAccepted", "PublicationVersionPublished"],
      head: 1,
      pending: [],
      ruled: ["p1"],
      versions: ["Blocked"],
      status: "Published"
    })
  })
)

it.effect(
  "27. rejection settles the id without advancing publication",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    yield* send(submit)
    const outcome = yield* send(reject)
    expect(outcome).toMatchObject({
      events: ["ProposalRejected"],
      pending: [],
      ruled: ["p1"],
      head: 0,
      versions: []
    })
  })
)

it.effect(
  "28. withdrawal retains opening time and drops pending reviews",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* withPublication
    expect((yield* send({ ...clear, probe: "Holds" })).pending).toEqual(["p2"])
    const outcome = yield* send(withdraw)
    expect(outcome).toMatchObject({
      events: ["PublicationWithdrawn"],
      status: "Withdrawn",
      head: 2,
      pending: [],
      openedAt: 11
    })
  })
)

it.effect(
  "29. an unpublished step cannot be withdrawn",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    expect((yield* send({ ...withdraw, head: 0 })).result).toBe("NothingPublished")
  })
)

it.effect(
  "30. corrections require history and history requires a correction",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    expect((yield* send({ ...submit, correction: "Changed" })).result).toBe("NothingToCorrect")
    yield* send(submit)
    yield* send(accept)
    expect((yield* send({ ...submit, id: "later", proposalId: "p2", head: 1 })).result).toBe("CorrectionMissing")
  })
)

it.effect(
  "31. changed starts must advance and refutations need a live target",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* withPublication
    for (const start of [9, 10])
      expect((yield* send({ ...clear, start, probe: "Holds" })).result).toBe("StartsTooEarly")
    expect((yield* send({ ...clear, correction: 9, probe: "Holds" })).result).toBe("RefutesUnknownVersion")
    yield* send({ ...clear, correction: 1, probe: "Holds" })
    expect((yield* send({ ...approve, probe: "Holds" })).head).toBe(2)
    expect(
      (yield* send({ ...clear, id: "again", proposalId: "p3", head: 2, correction: 1, probe: "Holds" })).result
    ).toBe("RefutesUnknownVersion")
  })
)

it.effect(
  "32. every command rejects a stale head, including a competing review",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    yield* send(submit)
    yield* send({
      ...submit,
      id: "compete",
      proposalId: "other",
      reason: Reason.cases.WaitsOnPullRequest.make({ number: 705 })
    })
    yield* send(accept)
    for (const request of [submit, accept, reject, withdraw]) {
      expect((yield* send({ ...request, id: `late-${request.id}`, proposalId: "other", head: 0 })).result).toBe(
        "HeadMoved"
      )
    }
  })
)

it.effect(
  "33. missing, changed and ruled proposals have distinct refusals",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    for (const decision of [accept, reject]) {
      const send = yield* openStory
      expect((yield* send(decision)).result).toBe("ProposalNotFound")
      yield* send(submit)
      expect((yield* send({ ...decision, wrongDigest: true })).result).toBe("DigestChanged")
      yield* send(decision)
      expect((yield* send({ ...decision, id: "repeat" })).result).toBe("NotPending")
    }
  })
)

it.effect(
  "34. clearing pull request 704 needs a matching passing probe",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* withPublication
    expect((yield* send(clear)).result).toBe("NeedsProbe")
    expect((yield* send({ ...clear, probe: "GoalDone" })).result).toBe("ProbeNotForThisBlocker")
    for (const probe of ["Fails", "NotChecked"] as const)
      expect((yield* send({ ...clear, probe })).result).toBe("ProbeDoesNotHold")
    yield* send({ ...clear, probe: "Holds" })
    expect((yield* send({ ...approve, probe: "Holds" })).versions).toEqual(["Blocked", "Cleared"])
  })
)

it.effect(
  "35. a failed or omitted fresh observation leaves the proposal pending",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* withPublication
    yield* send({ ...clear, probe: "Holds" })
    for (const request of [approve, { ...approve, probe: "Fails" }] as const) {
      const outcome = yield* send(request)
      expect(outcome).toMatchObject({
        result: "ProbeDoesNotHold",
        events: [],
        head: 1,
        pending: ["p2"],
        versions: ["Blocked"]
      })
    }
  })
)

it.effect(
  "36. an agent must prove a refutation while a person can self-accept one",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const repair = { ...clear, state: "Blocked", correction: 1 } as const
    const agent = yield* withPublication
    expect((yield* agent(repair)).result).toBe("NeedsProbe")
    yield* agent({ ...repair, probe: "Holds" })
    expect((yield* agent({ ...approve, probe: "Holds" })).head).toBe(2)
    const person = yield* withPublication
    yield* person({ ...repair, actor: "Benjamin" })
    const outcome = yield* person(approve)
    expect(outcome).toMatchObject({ head: 2, selfAccepted: true })
  })
)

it.effect(
  "37. a human clearance without probes records self-acceptance",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* withPublication
    yield* send({ ...clear, actor: "Benjamin" })
    const outcome = yield* send(approve)
    expect(outcome).toMatchObject({ versions: ["Blocked", "Cleared"], selfAccepted: true })
  })
)

it.effect(
  "38. a failed recheck can challenge the same clearance only once",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* withPublication
    yield* send({ ...clear, probe: "Holds" })
    yield* send({ ...approve, probe: "Holds" })
    const challenge = {
      ...submit,
      id: "challenge",
      proposalId: "p3",
      head: 2,
      start: 14,
      correction: "Changed",
      recheck: 2
    } as const
    expect((yield* send(challenge)).events).toEqual(["ProposalSubmitted"])
    expect((yield* send({ ...challenge, id: "duplicate", proposalId: "p4" })).result).toBe("AlreadyChallenged")
    expect((yield* send({ ...accept, id: "confirm", proposalId: "p3", head: 2 })).versions).toEqual([
      "Blocked",
      "Cleared",
      "Blocked"
    ])
  })
)

it.effect(
  "39. successful commands replay while refusals can be corrected",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    yield* send(submit)
    expect((yield* send({ ...accept, signature: "missing" })).result).toBe("NotSigned")
    const committed = yield* send(accept)
    expect(committed.head).toBe(1)
    expect((yield* send(accept)).receipt).toEqual(committed.receipt)
    expect((yield* send({ ...accept, ruler: "OtherAdmin" })).result).toBe("CommandIdReused")
  })
)

it.effect(
  "40. moving the clock back cannot backdate the recorded publication",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    yield* send({ ...submit, now: 15 })
    yield* send({ ...accept, now: 16 })
    yield* send({ ...clear, probe: "Holds", now: 17 })
    expect((yield* send({ ...approve, probe: "Holds", now: 13 })).recordedAt).toBeGreaterThanOrEqual(16)
  })
)

it.effect(
  "41. withdrawal is final for every command",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* withPublication
    yield* send(withdraw)
    for (const request of [submit, accept, reject, withdraw]) {
      expect((yield* send({ ...request, id: `after-${request.id}`, head: 2 })).result).toBe("WorkItemWithdrawn")
    }
  })
)

it.effect(
  "acceptance closes only proposals with the same state and dependency target",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    yield* send(submit)
    for (const id of ["same", "same2", "same3"]) yield* send({ ...submit, id, proposalId: id })
    yield* send({
      ...submit,
      id: "other",
      proposalId: "other",
      reason: Reason.cases.WaitsOnPullRequest.make({ number: 705 })
    })
    yield* send({ ...submit, id: "opposite", proposalId: "opposite", state: "Cleared", probe: "Holds" })
    const result = yield* send(accept)
    expect(result.events).toEqual(["ProposalAccepted", "PublicationVersionPublished", "ProposalRejected"])
    expect(result.pending).toHaveLength(2)
    expect(result.pending).toEqual(expect.arrayContaining(["other", "opposite"]))
    expect(result.ruled).toEqual(expect.arrayContaining(["same", "same2", "same3"]))
  })
)

it.effect(
  "a proposal may start at submission time but never later",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    const future = yield* send({ ...submit, start: submit.now + 1 })
    expect(future.result).toBe("StartsInTheFuture")
    expect(future.events).toEqual([])
    const now = yield* send({ ...submit, start: submit.now })
    expect(now.result).toBe("Committed")
  })
)
