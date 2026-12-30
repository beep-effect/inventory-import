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
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import {
  alreadySo,
  answered,
  chosen,
  confirmBlock,
  dropped,
  frozen,
  held,
  holdOf,
  nextDelivery,
  takeBackAnswered,
  undone,
  useMine,
  useTheirs,
  withdrawn,
  withdrawnFromNothing
} from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { ChoiceHold, HoldReason, ShownImport } from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
import { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { NextDelivery } from "@inventory/catalog-domain/Delivery/values/NextDelivery.value"
import { SendAnswer } from "@inventory/catalog-domain/Delivery/values/SendAnswer.value"
import { SharedChoice, SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import {
  ConfirmedSince,
  MatchedSince,
  NotOpen,
  WithdrawnSince
} from "@inventory/catalog-domain/Import/Import.rejection"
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
 * stops every choice made before it for good, so it comes only when nothing is `left` to wait for, one time in ten.
 * Reopen lets the import take choices again, though none of those.
 */
const Happening = S.Union([
  S.TaggedStruct("Request", {}),
  S.TaggedStruct("Arrive", { which: S.Int.check(S.isBetween({ minimum: 0, maximum: 5 })) }),
  S.TaggedStruct("Hear", { which: S.Int.check(S.isBetween({ minimum: 0, maximum: 5 })) }),
  S.TaggedStruct("Undo", {}),
  S.TaggedStruct("Conflict", { now: S.Boolean }),
  S.TaggedStruct("Confirm", { left: S.Int.check(S.isBetween({ minimum: 0, maximum: 9 })) }),
  S.TaggedStruct("Reopen", {})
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
  /** True from the first confirm on, and whether the import was opened again after it. */
  readonly closed: boolean
  readonly openAgain: boolean
  /** True once Undo was pressed on a choice that may have been recorded. */
  readonly undoAsked: boolean
  /** The take-backs made so far, the import's answer to each, and whether one was recorded. */
  readonly undos: number
  readonly answeredUndos: HashMap.HashMap<FrozenCommand["id"], SendAnswer>
  readonly takenBack: boolean
}

const deliveryIn = ({ choices }: SharedDraft): ChoiceDelivery =>
  A.matchLeft(choices, { onEmpty: () => ChoiceDelivery.cases.Unsent.make({}), onNonEmpty: ({ delivery }) => delivery })

/** What the import answers a command made before its confirm. */
const afterConfirm = ({ openAgain }: World): SendAnswer =>
  SendAnswer.cases.Refused.make({ reason: openAgain ? ConfirmedSince.make({}) : NotOpen.make({}) })

/** What the import answers a copy of the choice: its receipt first, then the withdrawal, then its own rules. */
const answerTo = (world: World): SendAnswer => {
  if (world.recorded) return SendAnswer.cases.Recorded.make({ change: 4 })
  if (world.withdrawn) return SendAnswer.cases.Withdrawn.make({})
  if (world.closed) return afterConfirm(world)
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
  world.closed && !world.openAgain
    ? world
    : {
        ...world,
        withdrawn: true,
        answers: A.append(world.answers, (draft: SharedDraft) => withdrawn({ draft, id, withdrawalId }))
      }

/** What the import answers a take-back it has not recorded. */
const undoAnswer = (world: World): SendAnswer => {
  if (world.closed) return afterConfirm(world)
  return world.conflict
    ? SendAnswer.cases.Refused.make({ reason: MatchedSince.make({ matching: 2 }) })
    : SendAnswer.cases.Recorded.make({ change: 5 })
}

const takeBackOf =
  (undo: FrozenCommand["id"]) =>
  (world: World): World => {
    // An earlier refusal stays, for a matching never goes back. A confirm since refuses for its own reason.
    const stands = O.filter((given: SendAnswer) => !world.closed || SendAnswer.guards.Recorded(given))
    const answeredUndos = HashMap.modifyAt(world.answeredUndos, undo, (given) =>
      stands(given).pipe(O.orElseSome(() => undoAnswer(world)))
    )
    const answer = HashMap.getUnsafe(answeredUndos, undo)
    return {
      ...world,
      answeredUndos,
      takenBack: world.takenBack || SendAnswer.guards.Recorded(answer),
      answers: A.append(world.answers, (draft: SharedDraft) => takeBackAnswered({ draft, id, undo, answer }))
    }
  }

/** Saves the take-back's command, as a read would let the device make it, or drops it where the read tells of a confirm. */
const builds = (world: World): World => {
  if (world.openAgain) return { ...world, draft: dropped({ draft: world.draft, opening: 1 }) }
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
    Confirm: ({ left }) => ({ ...world, closed: world.closed || left === 0 }),
    Reopen: () => ({ ...world, openAgain: world.closed })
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
  openAgain: false,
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
  readonly keptOut: boolean
  readonly keptIn: boolean
}

const endOf = (world: World): End => {
  const delivery = deliveryIn(world.draft)
  return {
    taken: ChoiceDelivery.guards.Accepted(delivery),
    stopped: ChoiceDelivery.guards.Cancelled(delivery),
    back: ChoiceDelivery.guards.TakenBack(delivery),
    keptOut: ChoiceDelivery.guards.Dropped(delivery) && O.isNone(delivery.recorded),
    keptIn: ChoiceDelivery.guards.Dropped(delivery) && O.isSome(delivery.recorded)
  }
}

/** The ends that would be true of the server now. */
const trueOf = ({ recorded, withdrawn, closed, undoAsked, takenBack }: World): End => ({
  taken: recorded && !undoAsked,
  stopped: !recorded && (withdrawn || closed),
  back: takenBack,
  keptOut: !recorded && closed,
  keptIn: recorded && closed && !takenBack
})

/** The names of the ends that are so. */
const named = (end: End): ReadonlyArray<string> => R.keys(R.filter({ ...end }, (is) => is))

describe("a choice whose requests and answers cross", () => {
  // Breaks when a withdrawal alone cancels a choice, when an answer to an earlier send settles a later state, or when
  // a choice that turns out to be recorded reads as accepted after its Undo.
  it.effect.prop(
    "is accepted or taken back only once it is, and cancelled or dropped only when no copy can be recorded any more",
    [Arbitrary.schema(Walk), Arbitrary.schema(S.Boolean), Arbitrary.schema(S.Boolean)],
    ([happenings, isTakeBackOwed, isConfirmed]) =>
      Effect.sync(() => {
        const start = isTakeBackOwed ? takeBackOwed : nothing
        const worlds = A.scan(happenings, { ...start, closed: isConfirmed }, happened)
        A.forEach(worlds, (world, at) => {
          const delivery = deliveryIn(world.draft)
          const end = endOf(world)
          expect(named(trueOf(world)), "the server agrees").toEqual(expect.arrayContaining([...named(end)]))
          const isOver = A.isReadonlyArrayNonEmpty(named(end))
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

  // Breaks when an import that is not there leaves the choice uncertain for ever, or settles one whose Undo is not out.
  it("ends once the server says there is no such import, and only for the withdrawal that asked", () => {
    const uncertain = undone({ draft: start, id, withdrawalId })
    expect(deliveryIn(uncertain).kind).toBe("Cancelling")
    expect(deliveryIn(withdrawnFromNothing({ draft: uncertain, id, withdrawalId }))).toEqual(
      ChoiceDelivery.cases.Cancelled.make({})
    )
    expect(withdrawnFromNothing({ draft: uncertain, id, withdrawalId: sent.id })).toEqual(uncertain)
    expect(withdrawnFromNothing({ draft: start, id, withdrawalId })).toEqual(start)
  })
})

describe("a confirm that came since", () => {
  // Breaks when a choice made after the import was opened again is dropped with the ones made before the confirm.
  it("drops what waits, and nothing that is chosen after it", () => {
    const before = dropped({ draft: chosen({ draft: shared, id }), opening: 1 })
    expect(deliveryIn(before)).toEqual(ChoiceDelivery.cases.Dropped.make({ recorded: O.none() }))
    const next = Uuid.make("c4a86d13-2f7b-49e0-8c35-90d1b7e6a2f4")
    const after = chosen({ draft: before, id: next })
    expect(dropped({ draft: after, opening: 1 })).toEqual(after)
  })

  // Breaks when a confirm settles a choice whose command may still be answered or withdrawn.
  it("leaves a choice whose command is out to its own answer", () => {
    const asked = { id: withdrawalId, answer: "NotYetKnown" } as const
    const { Cancelling, Refused, Sent, TakeBackSent } = ChoiceDelivery.cases
    const unknown = [
      Sent.make({ sent }),
      Cancelling.make({ sent, withdrawal: asked }),
      TakeBackSent.make({ sent, change: 4, undo: sent }),
      Refused.make({ sent, reason: MatchedSince.make({ matching: 2 }) })
    ]
    const drafts = A.map(unknown, (delivery) =>
      SharedDraft.make(Struct.assign(shared, { choices: [SharedChoice.make({ id, opening: 0, delivery })] }))
    )
    expect(A.map(drafts, (draft) => deliveryIn(dropped({ draft, opening: 1 })))).toEqual(unknown)
  })

  // Breaks when a choice made after the reopening is dropped with the refused one it waited behind, or when a choice
  // made before it is not.
  it("drops only what was chosen before it, also behind a refused choice", () => {
    const early = Uuid.make("c4a86d13-2f7b-49e0-8c35-90d1b7e6a2f4")
    const late = Uuid.make("e27f9b40-6c15-4d8a-b3f2-08a5d1c96e73")
    const reason = MatchedSince.make({ matching: 2 })
    const asked = ChoiceDelivery.cases.Sent.make({ sent })
    const refused = answered({ draft: start, id, asked, answer: SendAnswer.cases.Refused.make({ reason }) })
    const reopened = dropped({ draft: chosen({ draft: refused, id: early }), opening: 1 })
    expect(A.map(reopened.choices, ({ delivery }) => delivery.kind)).toEqual(["Refused", "Dropped"])
    const draft = undone({ draft: chosen({ draft: reopened, id: late }), id, withdrawalId })
    const answer = SendAnswer.cases.Refused.make({ reason: ConfirmedSince.make({}) })
    const ended = answered({ draft, id, asked: deliveryIn(draft), answer })
    expect(A.map(ended.choices, ({ delivery }) => delivery.kind)).toEqual(["Cancelled", "Dropped", "Unsent"])
  })

  // Breaks when the opening a choice was made under is lost on the way, so that its late take-back goes out as new.
  it("drops a take-back that is owed only after the draft knew of it", () => {
    const uncertain = undone({ draft: start, id, withdrawalId })
    const known = dropped({ draft: uncertain, opening: 1 })
    const answer = SendAnswer.cases.Recorded.make({ change: 4 })
    const owed = answered({ draft: known, id, asked: deliveryIn(known), answer })
    expect(deliveryIn(owed).kind).toBe("TakeBackOwed")
    expect(deliveryIn(dropped({ draft: owed, opening: 1 }))).toEqual(
      ChoiceDelivery.cases.Dropped.make({ recorded: O.some({ sent, change: 4 }) })
    )
  })

  // Breaks when a take-back stays owed because an earlier choice had told of the confirm already.
  it("drops a take-back that hears of it after the draft did", () => {
    const delivery = ChoiceDelivery.cases.TakeBackSent.make({ sent, change: 4, undo: sent })
    const draft = SharedDraft.make(
      Struct.assign(shared, { opening: 1, choices: [SharedChoice.make({ id, opening: 0, delivery })] })
    )
    const answer = SendAnswer.cases.Refused.make({ reason: ConfirmedSince.make({}) })
    expect(deliveryIn(takeBackAnswered({ draft, id, undo: sent.id, answer }))).toEqual(
      ChoiceDelivery.cases.Dropped.make({ recorded: O.some({ sent, change: 4 }) })
    )
  })

  // Breaks when a choice that was withdrawn by a record this device has lost is sent for ever, with every later one.
  it("is refused when the import says that it was withdrawn and the device does not know of it", () => {
    const asked = ChoiceDelivery.cases.Sent.make({ sent })
    const after = answered({ draft: start, id, asked, answer: SendAnswer.cases.Withdrawn.make({}) })
    const delivery = ChoiceDelivery.cases.Refused.make({ sent, reason: WithdrawnSince.make({}) })
    expect(deliveryIn(after)).toEqual(delivery)
    expect(nextDelivery(after)).toMatchObject({ kind: "Rest" })
  })

  // Breaks when the next read may be older than a choice that is in the import although its take-back was dropped.
  it("leaves the next choice to be made on a read that holds the recorded one", () => {
    const delivery = ChoiceDelivery.cases.Dropped.make({ recorded: O.some({ sent, change: 4 }) })
    const next = Uuid.make("c4a86d13-2f7b-49e0-8c35-90d1b7e6a2f4")
    const before = SharedDraft.make(
      Struct.assign(shared, { opening: 1, choices: [SharedChoice.make({ id, opening: 0, delivery })] })
    )
    expect(nextDelivery(chosen({ draft: before, id: next }))).toEqual(
      NextDelivery.cases.Build.make({ choice: next, importId, after: O.some(sent) })
    )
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
    expect(alreadySo({ draft: unsent, id }), "no read settles a choice that was not sent").toEqual(unsent)
    expect(held({ draft, id: next, hold })).toEqual(draft)
  })
})
