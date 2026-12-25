/**
 * The actor an agent acts through: the lower of the person's role and the run's cap, with the person still named and
 * their own role kept beside the agent. Every command of the catalog reads its role from here, so a cap lost here is
 * lost for all of them.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { ActingAgent, Actor, throughAgent } from "@inventory/catalog-domain/Actor/Actor.context"
import { AgentRun } from "@inventory/kernel/AgentRun"

const dana = Actor.make({
  organizationId: "org_prairie",
  memberId: "dana",
  name: "Dana",
  role: "editor",
  agent: O.none(),
  operator: "Olive"
})

describe("the actor an agent acts through", () => {
  it.each([
    { person: "viewer", cap: "viewer", role: "viewer" },
    { person: "viewer", cap: "editor", role: "viewer" },
    { person: "viewer", cap: "admin", role: "viewer" },
    { person: "editor", cap: "viewer", role: "viewer" },
    { person: "editor", cap: "editor", role: "editor" },
    { person: "editor", cap: "admin", role: "editor" },
    { person: "admin", cap: "viewer", role: "viewer" },
    { person: "admin", cap: "editor", role: "editor" },
    { person: "admin", cap: "admin", role: "admin" }
  ] as const)("a run held at $cap for a person who is $person may do what a $role may", ({ person, cap, role }) => {
    const asking = Actor.make(Struct.assign(dana, { role: person }))
    const run = AgentRun.make({ agent: "Suggestions", maxRole: cap })
    // Everything else stays the person's, so an event names them and the operator signed in as them.
    const expected = Actor.make({
      organizationId: "org_prairie",
      memberId: "dana",
      name: "Dana",
      role,
      agent: O.some(ActingAgent.make({ agent: "Suggestions", maxRole: cap, personRole: person })),
      operator: "Olive"
    })
    expect(throughAgent(asking, run)).toEqual(expected)
    expect(pipe(asking, throughAgent(run))).toEqual(expected)
  })

  it("an agent acting through another agent never raises the role, and the person's own role is still kept", () => {
    const ada = Actor.make(Struct.assign(dana, { role: "admin" } as const))
    const acting = pipe(
      ada,
      throughAgent(AgentRun.make({ agent: "Table assistant", maxRole: "viewer" })),
      throughAgent(AgentRun.make({ agent: "Suggestions", maxRole: "admin" }))
    )
    expect(acting.role).toBe("viewer")
    expect(acting.agent).toEqual(
      O.some(ActingAgent.make({ agent: "Suggestions", maxRole: "admin", personRole: "admin" }))
    )
  })

  it.effect(
    "is written and read back with the person's own role beside the agent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(ActingAgent)
      const written = { agent: "Suggestions", maxRole: "viewer", personRole: "editor" } as const
      yield* asserts.encoding().succeedEffect(ActingAgent.make(written), written)
      yield* asserts.decoding().succeedEffect(written, ActingAgent.make(written))
      asserts.arbitrary().verifyGeneration()
    })
  )
})
