/**
 * One choice, with its copies and withdrawals on their way in any number: each may arrive or not, twice or late, and
 * each answer may be heard after any other. The device never believes the choice settled before it is.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import {
  answered,
  chosen,
  confirmBlock,
  frozen,
  nextDelivery,
  undone,
  withdrawn
} from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { NextDelivery } from "@inventory/catalog-domain/Delivery/values/NextDelivery.value"
import { SendAnswer } from "@inventory/catalog-domain/Delivery/values/SendAnswer.value"
import { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { MatchedSince, NotOpen } from "@inventory/catalog-domain/Import/Import.rejection"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import { RequestId } from "@inventory/kernel/Ids"

const id = Uuid.make("9a1d6e52-7c38-4f0b-8e24-b5f3c60d17a9")
const withdrawalId = RequestId.make("7d3c5b1a-0f2e-4c68-9a47-e1b8d6f05c32")
const importId = ImportId.make("00000000-0000-4000-8000-000000000001")
const sentWith = (request: string) =>
  FrozenCommand.make({
    id: RequestId.make(request),
    command: MatchColumn.Command.make({ importId, columns: "{}", saw: 0, opening: 0 })
  })
const sent = sentWith("5c0e7a34-1b62-4d8f-a3c9-27e4f8b61d05")

const shared = SharedDraft.make({
  draftId: Uuid.make("3f2b8c1e-5d47-4a90-9b6e-0c8a7d21f4b3"),
  sharing: Sharing.make({ state: SharingState.cases.Shared.make({ importId }) }),
  choices: []
})
const start = frozen({ draft: chosen({ draft: shared, id }), id, sent })

/** Request: the device sends what comes next. Arrive: one request reaches the server. Hear: one answer comes back. */
const Happening = S.Union([
  S.TaggedStruct("Request", {}),
  S.TaggedStruct("Arrive", { which: S.Int.check(S.isBetween({ minimum: 0, maximum: 5 })) }),
  S.TaggedStruct("Hear", { which: S.Int.check(S.isBetween({ minimum: 0, maximum: 5 })) }),
  S.TaggedStruct("Undo", {}),
  S.TaggedStruct("Conflict", { now: S.Boolean }),
  S.TaggedStruct("Confirm", {})
]).pipe(S.toTaggedUnion("_tag"))
type Happening = typeof Happening.Type

interface World {
  readonly draft: SharedDraft
  readonly requests: ReadonlyArray<(world: World) => World>
  readonly answers: ReadonlyArray<(draft: SharedDraft) => SharedDraft>
  readonly recorded: boolean
  readonly withdrawn: boolean
  readonly conflict: boolean
  readonly closed: boolean
}

const deliveryIn = ({ choices }: SharedDraft): ChoiceDelivery =>
  A.matchLeft(choices, { onEmpty: () => ChoiceDelivery.cases.Unsent.make({}), onNonEmpty: ({ delivery }) => delivery })

/** What the import answers a copy of the choice: its receipt first, then the withdrawal, then its own rules. */
const answerTo = (world: World): SendAnswer => {
  if (world.recorded) return SendAnswer.cases.Recorded.make({ change: 4 })
  if (world.withdrawn) return SendAnswer.cases.Withdrawn.make({})
  if (world.closed) return SendAnswer.cases.Refused.make({ reason: NotOpen.make({}) })
  return world.conflict
    ? SendAnswer.cases.Refused.make({ reason: MatchedSince.make({ matching: 2 }) })
    : SendAnswer.cases.Recorded.make({ change: 4 })
}

const copyOf =
  (asked: ChoiceDelivery) =>
  (world: World): World => {
    const answer = answerTo(world)
    return {
      ...world,
      recorded: SendAnswer.guards.Recorded(answer),
      answers: A.append(world.answers, (draft: SharedDraft) => answered({ draft, id, asked, answer }))
    }
  }

const withdrawal = (world: World): World =>
  world.closed
    ? world
    : {
        ...world,
        withdrawn: true,
        answers: A.append(world.answers, (draft: SharedDraft) => withdrawn({ draft, id, withdrawalId }))
      }

const request = (world: World): World => {
  const next = nextDelivery(world.draft)
  const asks = [
    ...(NextDelivery.guards.Send(next) ? [copyOf(deliveryIn(world.draft))] : []),
    ...(NextDelivery.guards.Withdraw(next) ? [withdrawal] : [])
  ]
  return { ...world, requests: A.appendAll(world.requests, asks) }
}

const happened: {
  (happening: Happening): (world: World) => World
  (world: World, happening: Happening): World
} = dual(2, (world: World, happening: Happening): World =>
  Happening.match(happening, {
    Request: () => request(world),
    Arrive: ({ which }) =>
      O.match(A.get(world.requests, which), { onNone: () => world, onSome: (arrive) => arrive(world) }),
    Hear: ({ which }) =>
      O.match(A.get(world.answers, which), {
        onNone: () => world,
        onSome: (hear) => ({ ...world, draft: hear(world.draft) })
      }),
    Undo: () => ({ ...world, draft: undone({ draft: world.draft, id, withdrawalId }) }),
    Conflict: ({ now }) => ({ ...world, conflict: now }),
    Confirm: () => ({ ...world, closed: true })
  })
)

const nothing: World = {
  draft: start,
  requests: [],
  answers: [],
  recorded: false,
  withdrawn: false,
  conflict: false,
  closed: false
}

describe("a choice whose requests and answers cross", () => {
  // Breaks when a withdrawal alone cancels a choice, or an answer to an earlier send settles a later state.
  it.effect.prop(
    "is accepted only once it is recorded, and cancelled only when no copy can be recorded any more",
    [Arbitrary.schema(S.Array(Happening).check(S.isMinLength(6), S.isMaxLength(24)))],
    ([happenings]) =>
      Effect.sync(() => {
        const worlds = A.scan(happenings, nothing, happened)
        A.forEach(worlds, (world, at) => {
          const delivery = deliveryIn(world.draft)
          const { recorded, closed } = world
          const over = {
            taken: ChoiceDelivery.guards.Accepted(delivery),
            stopped: ChoiceDelivery.guards.Cancelled(delivery)
          }
          expect({ ...over, wrong: over.taken && !recorded }).toEqual({ ...over, wrong: false })
          const canLand = recorded || (!world.withdrawn && !closed)
          expect({ ...over, wrong: over.stopped && canLand }).toEqual({ ...over, wrong: false })
          expect(O.isNone(confirmBlock(world.draft))).toBe(over.taken || over.stopped)
          // What is settled stays as it is, whatever is heard after it.
          const after = A.drop(worlds, at)
          const same = A.every(after, ({ draft }) => deliveryIn(draft).kind === delivery.kind)
          expect(over.taken || over.stopped ? same : true).toBe(true)
        })
      }),
    { arbitrary: { runs: 500 } }
  )
})

describe("a command saved for a choice", () => {
  // Breaks when a later read may replace a command that was sent.
  it("is never replaced", () => {
    const later = sentWith("1e9f4c70-83ab-4d25-b6d1-5a2c7f90e3b8")
    expect(frozen({ draft: start, id, sent: later })).toEqual(start)
  })

  // Breaks when a choice is given a command before the ones made earlier are settled.
  it("waits for the choice before it", () => {
    const next = Uuid.make("c4a86d13-2f7b-49e0-8c35-90d1b7e6a2f4")
    const draft = chosen({ draft: start, id: next })
    expect(frozen({ draft, id: next, sent: sentWith(next) })).toEqual(draft)
  })
})

describe("undoing a choice", () => {
  // Breaks when a choice that never left the device is withdrawn at the server.
  it("takes out one that was never sent", () => {
    expect(undone({ draft: chosen({ draft: shared, id }), id, withdrawalId })).toEqual(shared)
  })
})
