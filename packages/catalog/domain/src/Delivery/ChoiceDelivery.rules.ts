/**
 * How each choice of a shared draft is delivered: which one thing comes next, what an answer proves, what Undo does
 * and what still keeps the import from being confirmed.
 *
 * **Details**
 *
 * Every rule reads the saved record and the answer alone, because an answer can be lost, come late or come twice.
 * Choices are sent one at a time in the order they were made: everything after the first unsettled choice is unsent.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import type { RequestId } from "@inventory/kernel/Ids"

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

const { Unsent, Sent, Cancelling, Accepted, TakeBackOwed, TakeBackSent, TakenBack, Cancelled, Refused } =
  ChoiceDelivery.cases
const sameDelivery = S.toEquivalence(ChoiceDelivery)

const unchanged = (delivery: ChoiceDelivery): ChoiceDelivery => delivery

/** An accepted choice, or one whose Undo is under way or done, for an answer or a press that changes neither. */
const settledUnchanged = {
  Accepted: unchanged,
  TakeBackOwed: unchanged,
  TakeBackSent: unchanged,
  TakenBack: unchanged,
  Cancelled: unchanged
}

/** True once nothing more has to be sent for the choice: the import has it, holds it no longer, or never will. */
const isSettled = ({ delivery }: SharedChoice): boolean =>
  ChoiceDelivery.guards.Accepted(delivery)
  || ChoiceDelivery.guards.TakenBack(delivery)
  || ChoiceDelivery.guards.Cancelled(delivery)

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
    : TakeBackOwed.make({ sent: delivery.sent, change: delivery.change, held, allowed })
}

const deliveryOf = ({ draft, id }: { readonly draft: SharedDraft; readonly id: Uuid }): O.Option<ChoiceDelivery> =>
  O.map(
    A.findFirst(draft.choices, (choice) => choice.id === id),
    ({ delivery }) => delivery
  )

/** The draft with one choice's delivery worked out from the one it has. An id it does not hold changes nothing. */
const moved = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly to: (delivery: ChoiceDelivery) => ChoiceDelivery
}): SharedDraft =>
  SharedDraft.make(
    Struct.assign(input.draft, {
      choices: A.map(input.draft.choices, (choice) =>
        choice.id === input.id ? SharedChoice.make({ id: choice.id, delivery: input.to(choice.delivery) }) : choice
      )
    })
  )

/** The command of the newest change this draft recorded for a choice: its own, or the one that took it back. */
const recordedBy = ({ delivery }: SharedChoice): O.Option<FrozenCommand> => {
  if (ChoiceDelivery.guards.Accepted(delivery)) return O.map(delivery.sent, (sent) => FrozenCommand.make(sent))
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
 * The draft with a choice settled without a send, because the import reads as the choice, or its take-back, asks.
 *
 * **Details**
 *
 * No change of this draft recorded it, so what a colleague did there still counts as unseen for a later choice.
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
            : Accepted.make({ sent: O.none(), change: 0 })
      })
    : input.draft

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
  Accepted.make({ sent: O.some(FrozenCommand.make(sent)), change })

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

/** The choice was stopped before it was recorded. Only a choice being withdrawn can learn that. */
const stopped = (delivery: ChoiceDelivery): ChoiceDelivery =>
  ChoiceDelivery.guards.Cancelling(delivery) ? Cancelled.make({}) : delivery

/** True when the refusal holds for every later copy of the command too: a confirm has closed what it was made on. */
const isFinal = (reason: ChoiceRefusal): boolean =>
  ChoiceRefusal.guards.NotOpen(reason) || ChoiceRefusal.guards.ConfirmedSince(reason)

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
    Sent: (state): ChoiceDelivery => (current ? Refused.make({ sent: state.sent, reason }) : state),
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
 * choice was sent after the withdrawal was accepted, or when a confirm has closed the import to it for good.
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
  return moved({
    ...input,
    to: (delivery) =>
      SendAnswer.match(answer, {
        Recorded: ({ change }) => recorded({ delivery, change }),
        Refused: ({ reason }) => refused({ delivery, asked, reason }),
        Withdrawn: () => stopped(delivery)
      })
  })
}

/**
 * What the answer to a sent take-back does to the draft. `undo` is the id it was sent under.
 *
 * **Details**
 *
 * A refused take-back is still owed: the import changed while it was on its way, so the choice waits for the person
 * until it is read against the import again. A copy of the refused one cannot land later, for each refusal names a
 * change, a matching or a confirm that never goes back.
 *
 * @category converting
 */
export const takeBackAnswered = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly undo: RequestId
  readonly answer: SendAnswer
}): SharedDraft =>
  moved({
    ...input,
    to: (delivery) => {
      if (!ChoiceDelivery.guards.TakeBackSent(delivery) || delivery.undo.id !== input.undo) return delivery
      const { sent, change, undo } = delivery
      return SendAnswer.match(input.answer, {
        Recorded: (answer): ChoiceDelivery =>
          TakenBack.make({ change, undo: O.some({ sent: undo, change: answer.change }) }),
        Refused: ({ reason }): ChoiceDelivery => {
          const why = HoldReason.cases.TakeBackRefused.make({ reason })
          return TakeBackOwed.make({ sent, change, held: O.some(ChoiceHold.make({ shown: O.none(), why })) })
        },
        // Nothing withdraws a take-back, so this answer settles nothing.
        Withdrawn: (): ChoiceDelivery => delivery
      })
    }
  })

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
          choices: A.append(draft.choices, SharedChoice.make({ id, delivery: Unsent.make({}) }))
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
