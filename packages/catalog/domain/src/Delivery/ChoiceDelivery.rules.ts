/**
 * How each choice of a shared draft is delivered: which one thing comes next, what an answer proves, what Undo does
 * and what still keeps the import from being confirmed.
 *
 * **Details**
 *
 * Every rule reads the saved record and the answer alone, because an answer can be lost, come late or come twice.
 * Choices are sent one at a time in the order they were made: everything after the first unsettled choice is unsent.
 * A confirm of the import drops every choice that still waits, and names it: a choice made before it is not taken.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import type { RequestId } from "@inventory/kernel/Ids"

import { WithdrawnSince } from "../Import/Import.rejection.ts"
import { ChoiceDelivery } from "./values/ChoiceDelivery.value.ts"
import type { ShownImport } from "./values/ChoiceHold.value.ts"
import { ChoiceHold, HoldReason } from "./values/ChoiceHold.value.ts"
import { ChoiceRefusal } from "./values/ChoiceRefusal.value.ts"
import { ConfirmBlock } from "./values/ConfirmBlock.value.ts"
import { FrozenCommand } from "./values/FrozenCommand.value.ts"
import { NextDelivery } from "./values/NextDelivery.value.ts"
import { SendAnswer } from "./values/SendAnswer.value.ts"
import { SharedChoice, SharedDraft } from "./values/SharedDraft.value.ts"
import { SharingState } from "./values/Sharing.value.ts"

const { Unsent, Sent, Cancelling, Accepted, TakeBackOwed, TakeBackSent, TakenBack, Cancelled, Refused, Dropped } =
  ChoiceDelivery.cases
const sameDelivery = S.toEquivalence(ChoiceDelivery)

const unchanged = (delivery: ChoiceDelivery): ChoiceDelivery => delivery

/** An accepted choice, or one whose Undo is under way or done, for an answer or a press that changes neither. */
const settledUnchanged = {
  Accepted: unchanged,
  TakeBackOwed: unchanged,
  TakeBackSent: unchanged,
  TakenBack: unchanged,
  Cancelled: unchanged,
  Dropped: unchanged
}

/** True once nothing more has to be sent for the choice: the import has it, holds it no longer, or never will. */
const isSettled = ({ delivery }: SharedChoice): boolean =>
  ChoiceDelivery.isAnyOf(["Accepted", "TakenBack", "Cancelled", "Dropped"])(delivery)

/** The two deliveries whose command has still to be made, which are the ones that can wait for the person. */
type Unmade = Extract<ChoiceDelivery, { readonly kind: "Unsent" | "TakeBackOwed" }>

const isUnmade = (delivery: ChoiceDelivery): delivery is Unmade =>
  ChoiceDelivery.guards.Unsent(delivery) || ChoiceDelivery.guards.TakeBackOwed(delivery)

/** The same delivery with another hold and another thing the person let pass. */
const unmadeWith = (input: {
  readonly delivery: Unmade
  readonly held: O.Option<ChoiceHold>
  readonly allowed: O.Option<ShownImport>
}): ChoiceDelivery => {
  const { delivery, held, allowed } = input
  return ChoiceDelivery.guards.Unsent(delivery)
    ? Unsent.make({ held, allowed })
    : TakeBackOwed.make(Struct.assign(delivery, { held, allowed }))
}

const deliveryOf = ({ draft, id }: { readonly draft: SharedDraft; readonly id: Uuid }): O.Option<ChoiceDelivery> =>
  O.map(
    A.findFirst(draft.choices, (choice) => choice.id === id),
    ({ delivery }) => delivery
  )

/** The choice as it was made, with another delivery. */
const withDelivery = (input: { readonly choice: SharedChoice; readonly delivery: ChoiceDelivery }): SharedChoice =>
  SharedChoice.make(Struct.assign(input.choice, { delivery: input.delivery }))

/** The draft with one choice's delivery worked out from the one it has. An id it does not hold changes nothing. */
const moved = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly to: (delivery: ChoiceDelivery) => ChoiceDelivery
}): SharedDraft =>
  SharedDraft.make(
    Struct.assign(input.draft, {
      choices: A.map(input.draft.choices, (choice) =>
        choice.id === input.id ? withDelivery({ choice, delivery: input.to(choice.delivery) }) : choice
      )
    })
  )

/** The command of the newest answer the import gave for a choice: to its own, or to the one that took it back. */
const recordedBy = ({ delivery }: SharedChoice): O.Option<FrozenCommand> => {
  if (ChoiceDelivery.guards.Accepted(delivery)) return O.some(FrozenCommand.make(delivery.sent))
  if (ChoiceDelivery.guards.Dropped(delivery)) return O.map(delivery.recorded, ({ sent }) => FrozenCommand.make(sent))
  return ChoiceDelivery.guards.TakenBack(delivery)
    ? O.map(delivery.undo, ({ sent }) => FrozenCommand.make(sent))
    : O.none()
}

/** The last command the import accepted: a choice's own, or the one that took a choice back. */
const lastAccepted = (choices: ReadonlyArray<SharedChoice>): O.Option<FrozenCommand> =>
  A.last(A.filterMap(choices, Filter.fromPredicateOption(recordedBy)))

const nextChoice = ({ draft, importId }: { readonly draft: SharedDraft; readonly importId: ImportId }): NextDelivery =>
  O.match(
    A.findFirst(draft.choices, (choice) => !isSettled(choice)),
    {
      onNone: () => NextDelivery.cases.Rest.make({ why: "Settled" }),
      onSome: ({ id: choice, delivery }) =>
        ChoiceDelivery.match(delivery, {
          Unsent: (): NextDelivery =>
            NextDelivery.cases.Build.make({ choice, importId, after: lastAccepted(draft.choices) }),
          Sent: ({ sent }): NextDelivery => NextDelivery.cases.Send.make({ choice, sent }),
          // Only a resend of the choice itself tells whether it was recorded before it was withdrawn.
          Cancelling: ({ sent, withdrawal }): NextDelivery =>
            withdrawal.answer === "Withdrawn"
              ? NextDelivery.cases.Send.make({ choice, sent })
              : NextDelivery.cases.Withdraw.make({ choice, sent, withdrawal: withdrawal.id }),
          TakeBackOwed: ({ sent, change }): NextDelivery =>
            NextDelivery.cases.TakeBack.make({ choice, importId, sent, change }),
          TakeBackSent: ({ undo }): NextDelivery => NextDelivery.cases.SendTakeBack.make({ choice, undo }),
          Accepted: (): NextDelivery => NextDelivery.cases.Rest.make({ why: "Settled" }),
          TakenBack: (): NextDelivery => NextDelivery.cases.Rest.make({ why: "Settled" }),
          Cancelled: (): NextDelivery => NextDelivery.cases.Rest.make({ why: "Settled" }),
          Dropped: (): NextDelivery => NextDelivery.cases.Rest.make({ why: "Settled" }),
          Refused: (): NextDelivery => NextDelivery.cases.Rest.make({ why: "Waiting" })
        })
    }
  )

/**
 * The one thing to do next for a draft.
 *
 * **Details**
 *
 * A refused choice holds back the ones after it until the person settles it, for they were made on top of it. So does
 * one that is held, which is read against the import again each time: what kept it may be gone.
 *
 * @category getters
 */
export const nextDelivery = (draft: SharedDraft): NextDelivery =>
  draft.sharing.paused
    ? NextDelivery.cases.Rest.make({ why: "Paused" })
    : SharingState.match(draft.sharing.state, {
        Private: () => NextDelivery.cases.Rest.make({ why: "Waiting" }),
        Uploading: ({ key }) => NextDelivery.cases.Upload.make({ key }),
        Shared: ({ importId }) => nextChoice({ draft, importId }),
        Refused: () => NextDelivery.cases.Rest.make({ why: "Waiting" })
      })

const without = ({ draft, id }: { readonly draft: SharedDraft; readonly id: Uuid }): SharedDraft =>
  SharedDraft.make(Struct.assign(draft, { choices: A.filter(draft.choices, (choice) => choice.id !== id) }))

/** True for the one choice whose command, or whose take-back's command, is to be made now. */
const isNextToMake = ({ draft, id }: { readonly draft: SharedDraft; readonly id: Uuid }): boolean => {
  const next = nextDelivery(draft)
  return (NextDelivery.guards.Build(next) || NextDelivery.guards.TakeBack(next)) && next.choice === id
}

/**
 * The draft with a choice's command saved, which has to happen before the command is first sent.
 *
 * **Details**
 *
 * Only the choice whose turn it is takes a command. One that already has a command keeps it: a later read never
 * replaces what may have been sent. For a choice that has to be taken back it is the command that does so.
 *
 * @category converting
 */
export const frozen = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly sent: FrozenCommand
}): SharedDraft => {
  const { draft, id, sent } = input
  if (!isNextToMake({ draft, id })) return draft
  return moved({
    draft,
    id,
    to: (delivery) =>
      ChoiceDelivery.guards.TakeBackOwed(delivery)
        ? TakeBackSent.make({ sent: delivery.sent, change: delivery.change, undo: sent })
        : Sent.make({ sent })
  })
}

/**
 * The draft with a take-back settled without a send, because the import took the choice back already.
 *
 * **Details**
 *
 * An undo in the import never turns round, so a read of any age proves it. That the import reads as a choice asks
 * proves nothing: a colleague may have changed it since the read, so a choice is settled by an answer alone.
 *
 * @category converting
 */
export const alreadySo = (input: { readonly draft: SharedDraft; readonly id: Uuid }): SharedDraft =>
  isNextToMake(input)
    ? moved({
        ...input,
        to: (delivery) =>
          ChoiceDelivery.guards.TakeBackOwed(delivery)
            ? TakenBack.make({ change: delivery.change, undo: O.none() })
            : delivery
      })
    : input.draft

/** A choice that waits, once a confirm has closed the import to it. One that was sent is settled by its answer. */
const droppedDelivery = (delivery: ChoiceDelivery): ChoiceDelivery => {
  if (ChoiceDelivery.guards.Unsent(delivery)) return Dropped.make({ recorded: O.none() })
  return ChoiceDelivery.guards.TakeBackOwed(delivery)
    ? Dropped.make({ recorded: O.some({ sent: delivery.sent, change: delivery.change }) })
    : delivery
}

/**
 * The draft once the import is known to have been confirmed since its waiting choices were made.
 *
 * **Details**
 *
 * `opening` is how often the import has been confirmed. A choice or take-back that still waits is dropped if the
 * choice was made under an older opening, and stays in the record to be named. A choice made afterwards counts from
 * the new opening, also while an older one is still refused or uncertain. That one is settled by its own answer. If a
 * take-back is owed for it then, the choice's opening is what keeps the take-back from going out under the new one.
 *
 * @category converting
 */
export const dropped = ({ draft, opening }: { readonly draft: SharedDraft; readonly opening: number }): SharedDraft =>
  SharedDraft.make(
    Struct.assign(draft, {
      opening: Num.max(opening, draft.opening),
      choices: A.map(draft.choices, (choice) =>
        choice.opening < opening ? withDelivery({ choice, delivery: droppedDelivery(choice.delivery) }) : choice
      )
    })
  )

/**
 * The draft once an online review showed how often the import has been confirmed.
 *
 * **Details**
 *
 * It says which opening the next choice is made under. A choice that waits keeps its own, older one: the next
 * delivery drops it by name. An older opening than the draft's changes nothing.
 *
 * @category converting
 */
export const reopened = ({ draft, opening }: { readonly draft: SharedDraft; readonly opening: number }): SharedDraft =>
  SharedDraft.make(Struct.assign(draft, { opening: Num.max(opening, draft.opening) }))

/** The draft once a refusal says that the import was confirmed after the refused command was made. */
const droppedSince = (input: {
  readonly draft: SharedDraft
  readonly sent: SentCommand
  readonly answer: SendAnswer
}): SharedDraft => {
  const { draft, sent, answer } = input
  const isConfirmedSince = SendAnswer.guards.Refused(answer) && ChoiceRefusal.guards.ConfirmedSince(answer.reason)
  return isConfirmedSince ? dropped({ draft, opening: sent.command.opening + 1 }) : draft
}

/**
 * The draft with the reason a choice waits for the person saved with it.
 *
 * @category converting
 */
export const held = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly hold: ChoiceHold
}): SharedDraft =>
  isNextToMake(input)
    ? moved({
        ...input,
        to: (delivery) =>
          isUnmade(delivery) ? unmadeWith({ delivery, held: O.some(input.hold), allowed: delivery.allowed }) : delivery
      })
    : input.draft

/**
 * How often the import had been confirmed when a choice was made, or none for a choice the draft does not hold.
 *
 * @category getters
 */
export const openingOf = ({ draft, id }: { readonly draft: SharedDraft; readonly id: string }): O.Option<number> =>
  O.map(
    A.findFirst(draft.choices, (choice) => choice.id === id),
    ({ opening }) => opening
  )

/**
 * What a choice waits for the person with, or none.
 *
 * @category getters
 */
export const holdOf = (input: { readonly draft: SharedDraft; readonly id: Uuid }): O.Option<ChoiceHold> =>
  O.flatMap(deliveryOf(input), (delivery) => (isUnmade(delivery) ? delivery.held : O.none()))

/**
 * What the person let a choice pass over, or none.
 *
 * @category getters
 */
export const allowedOf = (input: { readonly draft: SharedDraft; readonly id: Uuid }): O.Option<ShownImport> =>
  O.flatMap(deliveryOf(input), (delivery) => (isUnmade(delivery) ? delivery.allowed : O.none()))

/**
 * Why the import refused the last take-back of a choice, or none.
 *
 * @category getters
 */
export const refusalOf = (input: { readonly draft: SharedDraft; readonly id: Uuid }): O.Option<ChoiceRefusal> =>
  O.flatMap(deliveryOf(input), (delivery) =>
    ChoiceDelivery.guards.TakeBackOwed(delivery) ? delivery.refusal : O.none()
  )

const isHeldAs = (input: { readonly draft: SharedDraft; readonly id: Uuid; readonly hold: ChoiceHold }): boolean =>
  O.exists(holdOf(input), (hold) => ChoiceHold.equivalence(hold, input.hold))

/**
 * The draft once the person chose their own value over the shared one.
 *
 * **Details**
 *
 * `hold` is what the screen showed. The choice may pass over that part of the import and nothing newer: a further
 * change by a colleague holds it again. A press on a hold that another one has replaced changes nothing, and neither
 * does one where the import takes no choice at all.
 *
 * @category converting
 */
export const useMine = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly hold: ChoiceHold
}): SharedDraft =>
  isHeldAs(input) && O.isSome(input.hold.shown)
    ? moved({
        ...input,
        to: (delivery) =>
          isUnmade(delivery) ? unmadeWith({ delivery, held: O.none(), allowed: input.hold.shown }) : delivery
      })
    : input.draft

/**
 * The draft once the person kept the shared value over their own.
 *
 * **Details**
 *
 * `hold` is what the screen showed. A choice that never left the device is taken out of the record. A choice that was
 * to be taken back stays in the import, and is settled as accepted.
 *
 * @category converting
 */
export const useTheirs = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly hold: ChoiceHold
}): SharedDraft => {
  const { draft, id } = input
  if (!isHeldAs(input)) return draft
  if (O.exists(deliveryOf(input), ChoiceDelivery.guards.Unsent)) return without({ draft, id })
  return moved({
    draft,
    id,
    to: (delivery) =>
      ChoiceDelivery.guards.TakeBackOwed(delivery)
        ? accepted({ sent: delivery.sent, change: delivery.change })
        : delivery
  })
}

/** A sent command as a delivery holds it. */
type SentCommand = Pick<FrozenCommand, "id" | "command">

const accepted = ({ sent, change }: { readonly sent: SentCommand; readonly change: number }): ChoiceDelivery =>
  Accepted.make({ sent: FrozenCommand.make(sent), change })

/** A choice that was recorded although its withdrawal was asked for has to be taken back, if it recorded anything. */
const toTakeBack = ({ sent, change }: { readonly sent: SentCommand; readonly change: number }): ChoiceDelivery =>
  change === 0 ? TakenBack.make({ change, undo: O.none() }) : TakeBackOwed.make({ sent, change })

/** The import has the choice, whatever was believed. An Undo asked for since is owed; a settled choice stays so. */
const recorded = ({
  delivery,
  change
}: {
  readonly delivery: ChoiceDelivery
  readonly change: number
}): ChoiceDelivery =>
  ChoiceDelivery.match(delivery, {
    Unsent: unchanged,
    Sent: ({ sent }): ChoiceDelivery => accepted({ sent, change }),
    Cancelling: ({ sent }): ChoiceDelivery => toTakeBack({ sent, change }),
    ...settledUnchanged,
    Refused: ({ sent }): ChoiceDelivery => accepted({ sent, change })
  })

/**
 * The choice was stopped before it was recorded, and never will be. A device that has lost its own record of the
 * withdrawal shows the choice as refused, so that it is not sent again for ever. The ones after it wait until the person
 * settles it.
 */
const stopped = (delivery: ChoiceDelivery): ChoiceDelivery => {
  if (ChoiceDelivery.guards.Cancelling(delivery)) return Cancelled.make({})
  return ChoiceDelivery.guards.Sent(delivery)
    ? Refused.make({ sent: delivery.sent, reason: WithdrawnSince.make({}) })
    : delivery
}

/** True when the refusal holds for every later copy of the command too: a confirm has closed what it was made on. */
const isFinal = (reason: ChoiceRefusal): boolean =>
  ChoiceRefusal.guards.NotOpen(reason) || ChoiceRefusal.guards.ConfirmedSince(reason)

/** A refused choice. One the import was confirmed under is dropped, for no later copy of it can land either. */
const saidNo = ({ sent, reason }: { readonly sent: SentCommand; readonly reason: ChoiceRefusal }): ChoiceDelivery =>
  isFinal(reason) ? Dropped.make({ recorded: O.none() }) : Refused.make({ sent, reason })

const refused = (input: {
  readonly delivery: ChoiceDelivery
  readonly asked: ChoiceDelivery
  readonly reason: ChoiceRefusal
}): ChoiceDelivery => {
  const { delivery, asked, reason } = input
  // An answer to an earlier send says nothing of what a withdrawal or another answer has changed since.
  const current = sameDelivery(delivery, asked)
  return ChoiceDelivery.match(delivery, {
    Unsent: unchanged,
    Sent: (state): ChoiceDelivery => (current ? saidNo({ sent: state.sent, reason }) : state),
    Cancelling: (state): ChoiceDelivery =>
      isFinal(reason) || (current && state.withdrawal.answer === "Withdrawn") ? Cancelled.make({}) : state,
    ...settledUnchanged,
    Refused: unchanged
  })
}

/**
 * What the answer to a sent choice does to the draft.
 *
 * **Details**
 *
 * `asked` is how the choice stood when it was sent. A choice that turns out to be recorded while it is being withdrawn
 * has to be taken back, whichever of its sends the answer belongs to. A refusal settles a withdrawal only when the
 * choice was sent after the withdrawal was accepted, or when a confirm has closed the import to it for good. A
 * confirm drops the choice, and with one that was opened again since every other choice that waits.
 *
 * @category converting
 */
export const answered = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly asked: ChoiceDelivery
  readonly answer: SendAnswer
}): SharedDraft => {
  const { asked, answer } = input
  const draft = moved({
    ...input,
    to: (delivery) =>
      SendAnswer.match(answer, {
        Recorded: ({ change }) => recorded({ delivery, change }),
        Refused: ({ reason }) => refused({ delivery, asked, reason }),
        Withdrawn: () => stopped(delivery)
      })
  })
  return ChoiceDelivery.isAnyOf(["Sent", "Cancelling"])(asked)
    ? droppedSince({ draft, sent: asked.sent, answer })
    : draft
}

/**
 * A take-back the import refused. It is still owed, except after a confirm, which leaves the choice in the import
 * for good.
 */
const takeBackRefused = (input: {
  readonly delivery: Extract<ChoiceDelivery, { readonly kind: "TakeBackSent" }>
  readonly reason: ChoiceRefusal
}): ChoiceDelivery => {
  const { delivery, reason } = input
  const { sent, change } = delivery
  if (ChoiceRefusal.guards.ConfirmedSince(reason)) return Dropped.make({ recorded: O.some({ sent, change }) })
  const why = HoldReason.cases.TakeBackRefused.make({ reason })
  return TakeBackOwed.make({
    sent,
    change,
    held: O.some(ChoiceHold.make({ shown: O.none(), why })),
    refusal: O.some(reason)
  })
}

/**
 * What the answer to a sent take-back does to the draft. `undo` is the id it was sent under.
 *
 * **Details**
 *
 * A refused take-back is still owed: the import changed while it was on its way, so the choice waits for the person
 * until it is read against the import again. A copy of the refused one cannot land later, for each refusal names a
 * change, a matching or a confirm that never goes back. After a confirm the take-back is dropped, and every other
 * choice that waits with it.
 *
 * @category converting
 */
export const takeBackAnswered = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly undo: RequestId
  readonly answer: SendAnswer
}): SharedDraft => {
  const { answer } = input
  const asked = deliveryOf(input).pipe(
    O.filter(ChoiceDelivery.guards.TakeBackSent),
    O.filter(({ undo }) => undo.id === input.undo)
  )
  if (O.isNone(asked)) return input.draft
  const delivery = asked.value
  const { change, undo } = delivery
  const draft = moved({
    ...input,
    to: () =>
      SendAnswer.match(answer, {
        Recorded: (receipt): ChoiceDelivery =>
          TakenBack.make({ change, undo: O.some({ sent: undo, change: receipt.change }) }),
        Refused: ({ reason }) => takeBackRefused({ delivery, reason }),
        // Nothing withdraws a take-back, so this answer settles nothing.
        Withdrawn: (): ChoiceDelivery => delivery
      })
  })
  return droppedSince({ draft, sent: undo, answer })
}

/**
 * The draft once the import accepted a withdrawal. The choice is not settled yet: it may have been recorded first.
 *
 * @category converting
 */
export const withdrawn = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly withdrawalId: RequestId
}): SharedDraft => {
  const { withdrawalId } = input
  return moved({
    ...input,
    to: (delivery) =>
      ChoiceDelivery.guards.Cancelling(delivery) && delivery.withdrawal.id === withdrawalId
        ? Cancelling.make({ sent: delivery.sent, withdrawal: { id: withdrawalId, answer: "Withdrawn" } })
        : delivery
  })
}

/**
 * The draft once the server answered a withdrawal with a definite "there is no such import".
 *
 * **Details**
 *
 * No copy of the choice can be recorded any more, so it is settled as cancelled. A lost answer proves nothing of the
 * kind and must never lead here.
 *
 * @category converting
 */
export const withdrawnFromNothing = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly withdrawalId: RequestId
}): SharedDraft =>
  moved({
    ...input,
    to: (delivery) =>
      ChoiceDelivery.guards.Cancelling(delivery) && delivery.withdrawal.id === input.withdrawalId
        ? Cancelled.make({})
        : delivery
  })

/**
 * Whether the import has the choice, one whose take-back came after a confirm included. Undo then belongs to the
 * shared review.
 *
 * @category predicates
 */
export const isInImport = (delivery: ChoiceDelivery): boolean =>
  ChoiceDelivery.guards.Accepted(delivery) || (ChoiceDelivery.guards.Dropped(delivery) && O.isSome(delivery.recorded))

/**
 * What Undo does to a choice.
 *
 * **Details**
 *
 * A choice that never left the device is taken out of the record. One that may have reached the import is withdrawn
 * under an id saved here before anything is sent, and taken back if it was recorded first. One that is settled or
 * already on its way back stays as it is: an accepted choice is taken back in the shared review.
 *
 * @category converting
 */
export const undone = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly withdrawalId: RequestId
}): SharedDraft => {
  const { draft, id, withdrawalId } = input
  if (O.exists(deliveryOf({ draft, id }), ChoiceDelivery.guards.Unsent)) {
    return without({ draft, id })
  }
  const cancelling = ({ sent }: { readonly sent: SentCommand }): ChoiceDelivery =>
    Cancelling.make({ sent, withdrawal: { id: withdrawalId, answer: "NotYetKnown" } })
  return moved({
    draft,
    id,
    to: ChoiceDelivery.match({
      Unsent: unchanged,
      Sent: cancelling,
      Cancelling: unchanged,
      ...settledUnchanged,
      Refused: cancelling
    })
  })
}

/**
 * The draft with a new choice made on this device after all the others.
 *
 * @category converting
 */
export const chosen = ({ draft, id }: { readonly draft: SharedDraft; readonly id: Uuid }): SharedDraft =>
  O.isSome(deliveryOf({ draft, id }))
    ? draft
    : SharedDraft.make(
        Struct.assign(draft, {
          choices: A.append(draft.choices, SharedChoice.make({ id, opening: draft.opening, delivery: Unsent.make({}) }))
        })
      )

/**
 * What keeps the import from being confirmed on this device, or none once every choice is settled.
 *
 * **Gotchas**
 *
 * It speaks for this device's choices alone. A draft without a choice has nothing that blocks, whether or not its
 * file is shared yet.
 *
 * @category getters
 */
export const confirmBlock = (draft: SharedDraft): O.Option<ConfirmBlock> => {
  const count = (is: (delivery: ChoiceDelivery) => boolean): number =>
    A.length(A.filter(draft.choices, ({ delivery }) => is(delivery)))
  const isHeld = (delivery: ChoiceDelivery): boolean => isUnmade(delivery) && O.isSome(delivery.held)
  const uncertain = [ChoiceDelivery.guards.Sent, ChoiceDelivery.guards.Cancelling, ChoiceDelivery.guards.TakeBackSent]
  const block = ConfirmBlock.make({
    waiting: count((delivery) => isUnmade(delivery) && !isHeld(delivery)),
    held: count(isHeld),
    uncertain: count((delivery) => A.some(uncertain, (is) => is(delivery))),
    refused: count(ChoiceDelivery.guards.Refused)
  })
  return A.every(draft.choices, isSettled) ? O.none() : O.some(block)
}
