/**
 * One choice, with its copies and withdrawals on their way in any number: each may arrive or not, twice or late, and
 * each answer may be heard after any other. The device never believes the choice settled before it is, and never
 * forgets an Undo.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import {
  alreadySo,
  answered,
  chosen,
  confirmBlock,
  frozen,
  held,
  holdOf,
  nextDelivery,
  takeBackAnswered,
  undone,
  useMine,
  useTheirs,
  withdrawn
} from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { ChoiceHold, HoldReason, ShownImport } from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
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

/**
 * Request: the device sends what comes next. Arrive: one request reaches the server. Hear: one answer comes back. Confirm
 * closes the import for good, so it does so only when nothing is `left` to wait for, one time in ten.
 */
const Happening = S.Union([
  S.TaggedStruct("Request", {}),
  S.TaggedStruct("Arrive", { which: S.Int.check(S.isBetween({ minimum: 0, maximum: 5 })) }),
  S.TaggedStruct("Hear", { which: S.Int.check(S.isBetween({ minimum: 0, maximum: 5 })) }),
  S.TaggedStruct("Undo", {}),
  S.TaggedStruct("Conflict", { now: S.Boolean }),
  S.TaggedStruct("Confirm", { left: S.Int.check(S.isBetween({ minimum: 0, maximum: 9 })) })
]).pipe(S.toTaggedUnion("_tag"))
type Happening = typeof Happening.Type

/** Most arrays drawn have the least length allowed, so that is long enough for a choice to be settled. */
const Walk = S.Array(Happening).check(S.isMinLength(24), S.isMaxLength(40))

interface World {
  readonly draft: SharedDraft
  readonly requests: ReadonlyArray<(world: World) => World>
  readonly answers: ReadonlyArray<(draft: SharedDraft) => SharedDraft>
  readonly recorded: boolean
  readonly withdrawn: boolean
  readonly conflict: boolean
  readonly closed: boolean
  /** True once Undo was pressed on a choice that may have been recorded. */
  readonly undoAsked: boolean
  /** The take-backs made so far, the import's answer to each, and whether one was recorded. */
  readonly undos: number
  readonly answeredUndos: HashMap.HashMap<FrozenCommand["id"], SendAnswer>
  readonly takenBack: boolean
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

/** What the import answers a take-back. A refusal names a change or a confirm that never goes back, so it stays. */
const undoAnswer = (world: World): SendAnswer => {
  if (world.closed) return SendAnswer.cases.Refused.make({ reason: NotOpen.make({}) })
  return world.conflict
    ? SendAnswer.cases.Refused.make({ reason: MatchedSince.make({ matching: 2 }) })
    : SendAnswer.cases.Recorded.make({ change: 5 })
}

const takeBackOf =
  (undo: FrozenCommand["id"]) =>
  (world: World): World => {
    const answeredUndos = HashMap.modifyAt(
      world.answeredUndos,
      undo,
      O.orElseSome(() => undoAnswer(world))
    )
    const answer = HashMap.getUnsafe(answeredUndos, undo)
    return {
      ...world,
      answeredUndos,
      takenBack: world.takenBack || SendAnswer.guards.Recorded(answer),
      answers: A.append(world.answers, (draft: SharedDraft) => takeBackAnswered({ draft, id, undo, answer }))
    }
  }

/** Saves the take-back's command, as a read of the import would let the device make it. */
const builds = (world: World): World => {
  const undos = world.undos + 1
  const undo = sentWith(`00000000-0000-4000-8000-${Str.padStart(12, "0")(String(undos))}`)
  return { ...world, undos, draft: frozen({ draft: world.draft, id, sent: undo }) }
}

const request = (world: World): World => {
  const next = nextDelivery(world.draft)
  if (NextDelivery.guards.TakeBack(next)) return builds(world)
  const asks = [
    ...(NextDelivery.guards.Send(next) ? [copyOf(deliveryIn(world.draft))] : []),
    ...(NextDelivery.guards.Withdraw(next) ? [withdrawal] : []),
    ...(NextDelivery.guards.SendTakeBack(next) ? [takeBackOf(next.undo.id)] : [])
  ]
  return { ...world, requests: A.appendAll(world.requests, asks) }
}

/** One of those under way, whichever number was drawn, or none when nothing is. */
const drawn = <Item>({
  items,
  which
}: {
  readonly items: ReadonlyArray<Item>
  readonly which: number
}): O.Option<Item> => (A.isReadonlyArrayNonEmpty(items) ? A.get(items, which % A.length(items)) : O.none())

const happened: {
  (happening: Happening): (world: World) => World
  (world: World, happening: Happening): World
} = dual(2, (world: World, happening: Happening): World =>
  Happening.match(happening, {
    Request: () => request(world),
    Arrive: ({ which }) =>
      O.match(drawn({ items: world.requests, which }), { onNone: () => world, onSome: (arrive) => arrive(world) }),
    Hear: ({ which }) =>
      O.match(drawn({ items: world.answers, which }), {
        onNone: () => world,
        onSome: (hear) => ({ ...world, draft: hear(world.draft) })
      }),
    Undo: () => ({
      ...world,
      undoAsked: world.undoAsked || !ChoiceDelivery.guards.Accepted(deliveryIn(world.draft)),
      draft: undone({ draft: world.draft, id, withdrawalId })
    }),
    Conflict: ({ now }) => ({ ...world, conflict: now }),
    Confirm: ({ left }) => ({ ...world, closed: world.closed || left === 0 })
  })
)

const nothing: World = {
  draft: start,
  requests: [],
  answers: [],
  recorded: false,
  withdrawn: false,
  conflict: false,
  closed: false,
  undoAsked: false,
  undos: 0,
  answeredUndos: HashMap.empty(),
  takenBack: false
}

/** Undo was pressed before the choice was heard to be recorded, so a take-back is owed: chance rarely gets this far. */
const takeBackOwed = A.reduce(
  [
    Happening.cases.Request.make({}),
    Happening.cases.Arrive.make({ which: 0 }),
    Happening.cases.Undo.make({}),
    Happening.cases.Hear.make({ which: 0 })
  ],
  nothing,
  happened
)

/** What the draft says has become of the choice. */
interface End {
  readonly taken: boolean
  readonly stopped: boolean
  readonly back: boolean
}

const endOf = (world: World): End => {
  const delivery = deliveryIn(world.draft)
  return {
    taken: ChoiceDelivery.guards.Accepted(delivery),
    stopped: ChoiceDelivery.guards.Cancelled(delivery),
    back: ChoiceDelivery.guards.TakenBack(delivery)
  }
}

/** Which of the ends the draft claims are not so at the server. */
const untrueOf = ({ world, end }: { readonly world: World; readonly end: End }): End => {
  const { recorded, withdrawn, closed, undoAsked, takenBack } = world
  const canLand = recorded || (!withdrawn && !closed)
  return {
    taken: end.taken && (!recorded || undoAsked),
    stopped: end.stopped && canLand,
    back: end.back && !takenBack
  }
}

const allTrue: End = { taken: false, stopped: false, back: false }

describe("a choice whose requests and answers cross", () => {
  // Breaks when a withdrawal alone cancels a choice, when an answer to an earlier send settles a later state, or when
  // a choice that turns out to be recorded reads as accepted after its Undo.
  it.effect.prop(
    "is accepted or taken back only once it is, and cancelled only when no copy can be recorded any more",
    [Arbitrary.schema(Walk), Arbitrary.schema(S.Boolean)],
    ([happenings, isTakeBackOwed]) =>
      Effect.sync(() => {
        const worlds = A.scan(happenings, isTakeBackOwed ? takeBackOwed : nothing, happened)
        A.forEach(worlds, (world, at) => {
          const delivery = deliveryIn(world.draft)
          const end = endOf(world)
          expect({ end, untrue: untrueOf({ world, end }) }).toEqual({ end, untrue: allTrue })
          const isOver = end.taken || end.stopped || end.back
          expect(O.isNone(confirmBlock(world.draft))).toBe(isOver)
          // What is settled stays as it is, whatever is heard after it.
          const after = A.drop(worlds, at)
          const same = A.every(after, ({ draft }) => deliveryIn(draft).kind === delivery.kind)
          expect(isOver ? same : true).toBe(true)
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

const shown = ShownImport.make({ matching: 0, decidedAt: 7, reads: O.some("Birch") })
const why = HoldReason.cases.RowDecided.make({
  mine: "Walnut",
  reads: O.some("Birch"),
  by: O.some("Dana"),
  decision: O.none()
})
const hold = ChoiceHold.make({ shown: O.some(shown), why })
const later = ChoiceHold.make({ shown: O.some(ShownImport.make({ matching: 0, decidedAt: 9 })), why })
const unsent = chosen({ draft: shared, id })

describe("a choice that waits for the person", () => {
  // Breaks when a press on an old screen answers a hold the person has not seen.
  it("takes no pick made on another hold than the one it has now", () => {
    const waiting = held({ draft: held({ draft: unsent, id, hold }), id, hold: later })
    expect(holdOf({ draft: waiting, id })).toEqual(O.some(later))
    expect(useMine({ draft: waiting, id, hold })).toEqual(waiting)
    expect(useTheirs({ draft: waiting, id, hold })).toEqual(waiting)
  })

  // Breaks when "Use mine" is offered as a way into an import that takes no choice.
  it("lets nothing pass where nothing was shown", () => {
    const closed = ChoiceHold.make({
      shown: O.none(),
      why: HoldReason.cases.ImportClosed.make({ standing: "Imported" })
    })
    const waiting = held({ draft: unsent, id, hold: closed })
    expect(useMine({ draft: waiting, id, hold: closed })).toEqual(waiting)
  })

  // Breaks when Confirm cannot tell a choice that needs the person from one that has still to go out.
  it("is counted apart from one that waits to go", () => {
    const other = Uuid.make("c4a86d13-2f7b-49e0-8c35-90d1b7e6a2f4")
    const draft = chosen({ draft: held({ draft: unsent, id, hold }), id: other })
    expect(confirmBlock(draft)).toEqual(O.some({ waiting: 1, held: 1, uncertain: 0, refused: 0 }))
  })

  // Breaks when a choice that is not next is settled or held out of its turn.
  it("is held or settled only when its turn has come", () => {
    const next = Uuid.make("c4a86d13-2f7b-49e0-8c35-90d1b7e6a2f4")
    const draft = chosen({ draft: start, id: next })
    expect(alreadySo({ draft, id: next })).toEqual(draft)
    expect(held({ draft, id: next, hold })).toEqual(draft)
  })
})
