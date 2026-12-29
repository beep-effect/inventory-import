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
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import type { RequestId } from "@inventory/kernel/Ids"

import { ChoiceDelivery } from "./values/ChoiceDelivery.value.ts"
import { ChoiceRefusal } from "./values/ChoiceRefusal.value.ts"
import { ConfirmBlock } from "./values/ConfirmBlock.value.ts"
import { FrozenCommand } from "./values/FrozenCommand.value.ts"
import { NextDelivery } from "./values/NextDelivery.value.ts"
import { SendAnswer } from "./values/SendAnswer.value.ts"
import { SharedChoice, SharedDraft } from "./values/SharedDraft.value.ts"
import { SharingState } from "./values/Sharing.value.ts"

const { Unsent, Sent, Cancelling, Accepted, Cancelled, Refused } = ChoiceDelivery.cases
const sameDelivery = S.toEquivalence(ChoiceDelivery)

/** True once nothing can change how the choice stands: the import has it, or never will. */
const isSettled = ({ delivery }: SharedChoice): boolean =>
  ChoiceDelivery.guards.Accepted(delivery) || ChoiceDelivery.guards.Cancelled(delivery)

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

/** The command of the last choice the import accepted. */
const lastAccepted = (choices: ReadonlyArray<SharedChoice>): O.Option<FrozenCommand> =>
  O.map(
    A.last(
      A.filter(
        A.map(choices, ({ delivery }) => delivery),
        ChoiceDelivery.guards.Accepted
      )
    ),
    ({ sent }) => FrozenCommand.make(sent)
  )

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
          Accepted: (): NextDelivery => NextDelivery.cases.Rest.make({ why: "Settled" }),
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
 * A refused choice holds back the ones after it until the person settles it, for they were made on top of it.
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

/**
 * The draft with a choice's command saved, which has to happen before the command is first sent.
 *
 * **Details**
 *
 * Only the choice whose turn it is takes a command. One that already has a command keeps it: a later read never
 * replaces what may have been sent.
 *
 * @category converting
 */
export const frozen = (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly sent: FrozenCommand
}): SharedDraft => {
  const next = nextDelivery(input.draft)
  return NextDelivery.guards.Build(next) && next.choice === input.id
    ? moved({ ...input, to: () => Sent.make({ sent: input.sent }) })
    : input.draft
}

/** The import has the choice, whatever was believed. A settled choice stays as it was settled. */
const recorded = ({
  delivery,
  change
}: {
  readonly delivery: ChoiceDelivery
  readonly change: number
}): ChoiceDelivery =>
  ChoiceDelivery.match(delivery, {
    Unsent: (unsent): ChoiceDelivery => unsent,
    Sent: ({ sent }): ChoiceDelivery => Accepted.make({ sent, change }),
    Cancelling: ({ sent }): ChoiceDelivery => Accepted.make({ sent, change }),
    Accepted: (accepted): ChoiceDelivery => accepted,
    Cancelled: (cancelled): ChoiceDelivery => cancelled,
    Refused: ({ sent }): ChoiceDelivery => Accepted.make({ sent, change })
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
    Unsent: (unsent): ChoiceDelivery => unsent,
    Sent: (state): ChoiceDelivery => (current ? Refused.make({ sent: state.sent, reason }) : state),
    Cancelling: (state): ChoiceDelivery =>
      isFinal(reason) || (current && state.withdrawal.answer === "Withdrawn") ? Cancelled.make({}) : state,
    Accepted: (accepted): ChoiceDelivery => accepted,
    Cancelled: (cancelled): ChoiceDelivery => cancelled,
    Refused: (state): ChoiceDelivery => state
  })
}

/**
 * What the answer to a sent choice does to the draft.
 *
 * **Details**
 *
 * `asked` is how the choice stood when it was sent. A recorded choice is accepted even while it is being withdrawn.
 * A refusal settles a withdrawal only when the choice was sent after the withdrawal was accepted, or when a confirm
 * has closed the import to it for good.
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
 * under an id saved here before anything is sent. One that is settled or already being withdrawn stays as it is: an
 * accepted choice is taken back in the shared review.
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
    return SharedDraft.make(Struct.assign(draft, { choices: A.filter(draft.choices, (choice) => choice.id !== id) }))
  }
  const cancelling = ({ sent }: { readonly sent: Pick<FrozenCommand, "id" | "command"> }): ChoiceDelivery =>
    Cancelling.make({ sent, withdrawal: { id: withdrawalId, answer: "NotYetKnown" } })
  return moved({
    draft,
    id,
    to: ChoiceDelivery.match({
      Unsent: (unsent): ChoiceDelivery => unsent,
      Sent: cancelling,
      Cancelling: (state): ChoiceDelivery => state,
      Accepted: (accepted): ChoiceDelivery => accepted,
      Cancelled: (cancelled): ChoiceDelivery => cancelled,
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
  const block = ConfirmBlock.make({
    waiting: count(ChoiceDelivery.guards.Unsent),
    uncertain: count(ChoiceDelivery.guards.Sent) + count(ChoiceDelivery.guards.Cancelling),
    refused: count(ChoiceDelivery.guards.Refused)
  })
  return block.waiting + block.uncertain + block.refused === 0 ? O.none() : O.some(block)
}
