/**
 * A member can delegate a submission, but only a human administrator can sign a ruling.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

import { accept, openStory, reject, submit, withdraw } from "./commandStory.ts"

it.effect(
  "42. role caps, organization and the acting member constrain each command",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    for (const actor of ["Viewer", "ViewerAgent"] as const) {
      expect((yield* send({ ...submit, actor })).result).toBe("NotPermitted")
    }
    yield* send(submit)
    for (const decision of [accept, reject, withdraw]) {
      for (const actor of ["AdminAgent", "EditorAgent", "Editor", "OtherOrganization"] as const) {
        expect((yield* send({ ...decision, actor, ruler: actor })).result).toBe("NotPermitted")
      }
      expect((yield* send({ ...decision, ruler: "OtherAdmin" })).result).toBe("NotPermitted")
    }
  })
)

it.effect(
  "43. a signature must bind every field of the actual ruling",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    yield* send(submit)
    for (const decision of [accept, reject, withdraw]) {
      const target = decision.action === "WithdrawPublication" ? "item" : "digest"
      for (const signature of ["missing", "head", target, "organization", "ruling", "command"] as const) {
        const outcome = yield* send({ ...decision, signature })
        expect(outcome).toMatchObject({
          result: "NotSigned",
          events: [],
          head: 0,
          pending: ["p1"]
        })
      }
    }
  })
)

it.effect(
  "a ruling signed for p1 cannot settle p2 with the same claim",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const send = yield* openStory
    const first = yield* send(submit)
    const second = yield* send({ ...submit, id: "second", proposalId: "p2", agentName: "Another" })
    expect(first.result).toBe("Committed")
    expect(second.result).toBe("Committed")
    for (const decision of [accept, reject]) {
      const outcome = yield* send({ ...decision, proposalId: "p2", signature: "proposal" })
      expect(outcome).toMatchObject({ result: "NotSigned", events: [], head: 0, ruled: [] })
      expect(outcome.pending).toEqual(expect.arrayContaining(["p1", "p2"]))
    }
  })
)
