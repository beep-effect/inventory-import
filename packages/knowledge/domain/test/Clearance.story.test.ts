/**
 * Who may clear each kind of blocker, and with which evidence.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { challengeOf, probesToRecheck } from "@inventory/knowledge-domain/WorkItem/Recheck.rules"
import { WorkItem } from "@inventory/knowledge-domain/WorkItem/WorkItem.aggregate"
import { WorkItemState } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"

import {
  accept,
  approve,
  clear,
  goalDone,
  item,
  openHost,
  openStory,
  organizationId,
  reviewLegacy,
  submit
} from "./commandStory.ts"

const waitsOnGoal = Reason.cases.WaitsOnGoal.make({ goal: "forms" })
const waitsOnStep = Reason.cases.WaitsOnStep.make({ goal: "forms", step: 7 })
const waitsOnBenjamin = Reason.cases.WaitsOnBenjamin.make({})
const waitsOnPullRequest = Reason.cases.WaitsOnPullRequest.make({ number: 704 })
const personOnly = [waitsOnStep, waitsOnBenjamin] as const

const blockedOn = Effect.fnUntraced(function* (
  reason: Reason
): Effect.fn.Return<Effect.Success<typeof openStory>, never, Scope.Scope> {
  const send = yield* openStory
  for (const command of [{ ...submit, reason }, accept]) expect((yield* send(command)).result).toBe("Committed")
  return send
})

const recheckOf = Effect.fnUntraced(function* (
  reason: Reason
): Effect.fn.Return<
  { readonly asked: ReturnType<typeof probesToRecheck>; readonly challenge: ReturnType<typeof challengeOf> },
  never,
  Scope.Scope
> {
  const { model, send } = yield* openHost
  yield* send({ ...submit, reason })
  yield* send(accept)
  const state = yield* Context.get(model, WorkItem).get(WorkItem.ref(`${organizationId}/${item}`))
  if (!WorkItemState.guards.Published(state)) return expect.unreachable("the blocker was accepted")
  const result = ProbeResult.make({ probe: goalDone, answer: "Holds", at: DateTime.makeUnsafe(20) })
  return {
    asked: probesToRecheck(state.versions[0]),
    challenge: challengeOf({ state, result, proposalId: ProposalId.make("challenge") })
  }
})

it.effect(
  "an agent cannot clear a blocker only a person may clear, with or without a holding probe",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    for (const reason of personOnly) {
      const send = yield* blockedOn(reason)
      expect((yield* send({ ...clear, reason })).result).toBe("NeedsProbe")
      for (const correction of ["Changed", 1] as const)
        for (const probe of ["GoalDone", "Holds"] as const) {
          const outcome = yield* send({ ...clear, reason, correction, probe })
          expect(outcome).toMatchObject({ result: "ProbeNotForThisBlocker", pending: [], versions: ["Blocked"] })
        }
    }
  })
)

it.effect(
  "an agent cannot clear a person's blocker by naming a dependency its probe does witness",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    for (const reason of personOnly) {
      const send = yield* blockedOn(reason)
      for (const swapped of [
        { reason: waitsOnGoal, probe: "GoalDone" },
        { reason: waitsOnPullRequest, probe: "Holds" }
      ] as const)
        expect((yield* send({ ...clear, ...swapped })).result).toBe("ProbeNotForThisBlocker")
    }
  })
)

it.effect(
  "an agent's clearance keeps the reason of the blocker it clears",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* blockedOn(waitsOnPullRequest)
    for (const reason of [waitsOnGoal, ...personOnly])
      expect((yield* send({ ...clear, reason, probe: "Holds" })).result).toBe("ProbeNotForThisBlocker")
    expect((yield* send({ ...clear, probe: "Holds" })).result).toBe("Committed")
  })
)

it.effect(
  "an agent cannot publish a person's clearance on a step with no blocker in force",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    for (const reason of personOnly) {
      const send = yield* openStory
      expect((yield* send({ ...submit, state: "Cleared", reason, probe: "GoalDone" })).result).toBe(
        "ProbeNotForThisBlocker"
      )
    }
  })
)

it.effect(
  "an editor cannot claim a protected clearance or rename the wait to clear it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    for (const reason of personOnly) {
      const first = yield* openStory
      expect((yield* first({ ...submit, reason, state: "Cleared", actor: "Editor" })).result).toBe("NotPermitted")
      const send = yield* blockedOn(reason)
      expect((yield* send({ ...clear, reason, actor: "Editor" })).result).toBe("NotPermitted")
      expect((yield* send({ ...clear, actor: "Editor" })).result).toBe("NotPermitted")
    }
  })
)

it.effect(
  "a person clears a step or a wait on Benjamin on their own word",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    for (const reason of personOnly) {
      const send = yield* blockedOn(reason)
      expect((yield* send({ ...clear, reason, actor: "Benjamin" })).result).toBe("Committed")
      const outcome = yield* send(approve)
      expect(outcome).toMatchObject({ versions: ["Blocked", "Cleared"], selfAccepted: true })
    }
  })
)

it.effect(
  "a done goal clears the step that waits on the goal",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* blockedOn(waitsOnGoal)
    expect((yield* send({ ...clear, reason: waitsOnGoal, probe: "GoalDone" })).result).toBe("Committed")
    expect((yield* send({ ...approve, probe: "GoalDone" })).versions).toEqual(["Blocked", "Cleared"])
  })
)

it.effect(
  "the recheck asks about a goal and leaves a person's blocker alone",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const goal = yield* recheckOf(waitsOnGoal)
    expect(goal.asked).toEqual([goalDone])
    const proposed = yield* Effect.fromOption(goal.challenge).pipe(Effect.orDie)
    expect(proposed.state).toBe("Cleared")
    for (const reason of personOnly) {
      const { asked, challenge } = yield* recheckOf(reason)
      expect(asked).toEqual([])
      assertNone(challenge)
      const send = yield* blockedOn(reason)
      const forced = yield* send({ ...clear, reason, probe: "GoalDone", recheck: 1 })
      expect(forced.result).toBe("ProbeNotForThisBlocker")
    }
  })
)

it.effect(
  "a later pull request cannot supply evidence to clear a refuted historical step wait",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { model, send } = yield* openHost
    yield* send({ ...submit, reason: waitsOnStep })
    yield* send(accept)
    expect((yield* send({ ...clear, state: "Blocked" })).result).toBe("Committed")
    expect((yield* send(approve)).head).toBe(2)
    const change = { ...clear, head: 2, id: "historic", proposalId: "p3", correction: 1 } as const
    expect((yield* send({ ...change, probe: "Holds" })).result).toBe("ProbeNotForThisBlocker")
    expect((yield* send({ ...change, actor: "Editor" })).result).toBe("NotPermitted")
    const backdated = yield* send({ ...change, correction: 2, start: 11, probe: "Holds" })
    expect(backdated.result).toBe("ProbeNotForThisBlocker")
    const state = yield* Context.get(model, WorkItem).get(WorkItem.ref(`${organizationId}/${item}`))
    if (!WorkItemState.guards.Published(state)) return expect.unreachable("the two blockers were published")
    const legacy = yield* reviewLegacy(state)
    expect(legacy).toBe("NotPermitted")
  })
)

it.effect(
  "acceptance rechecks the reason on a pending clearance from before the rule changed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const step = yield* reviewLegacy(waitsOnStep)
    const goal = yield* reviewLegacy(waitsOnGoal)
    expect(step).toBe("NotPermitted")
    expect(goal).toBe("Committed")
  })
)
