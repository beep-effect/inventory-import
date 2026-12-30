/**
 * What a device keeps about sharing a draft is read again after every reload, so each part of it must come back as it
 * was written. The draft's own id must never be taken for the upload key or the import's id.
 *
 * A command's generated text is not one its own codec reads, so the commands here carry texts written by that codec.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { CancelAnswer } from "@inventory/catalog-domain/Delivery/values/CancelAnswer.value"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { ChoiceHold, HoldReason, ShownImport } from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
import { ChoiceRefusal } from "@inventory/catalog-domain/Delivery/values/ChoiceRefusal.value"
import { ConfirmBlock } from "@inventory/catalog-domain/Delivery/values/ConfirmBlock.value"
import { ChoiceCommand, FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { SendAnswer } from "@inventory/catalog-domain/Delivery/values/SendAnswer.value"
import { SharedChoice, SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { UploadAttempt } from "@inventory/catalog-domain/Delivery/values/UploadAttempt.value"
import { WithdrawalAnswer } from "@inventory/catalog-domain/Delivery/values/WithdrawalAnswer.value"
import { NotOpen, NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import { ColumnsText, FieldColumns } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { ActionNotice } from "@inventory/catalog-domain/Review/values/ActionNotice.value"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"

const schemas: R.ReadonlyRecord<string, S.Codec<unknown, unknown>> = {
  UploadAttempt,
  WithdrawalAnswer,
  ChoiceRefusal,
  Sharing,
  SendAnswer,
  CancelAnswer,
  ConfirmBlock,
  ShownImport,
  HoldReason,
  ChoiceHold
}

class CommandTexts extends S.Opaque<CommandTexts, { readonly brand: unique symbol }>()(
  S.Struct({ flags: RowDecision, notice: ActionNotice, columns: FieldColumns })
) {}

/** The command with texts its codecs wrote in place of the generated ones. */
const readableCommand = Effect.fnUntraced(function* (input: {
  readonly command: ChoiceCommand
  readonly texts: CommandTexts
}): Effect.fn.Return<ChoiceCommand, S.SchemaError> {
  const flags = yield* FlagsText.encodeEffect(input.texts.flags)
  const notice = yield* S.encodeEffect(S.fromJsonString(ActionNotice))(input.texts.notice)
  const columns = yield* ColumnsText.encodeEffect(input.texts.columns)
  return ChoiceCommand.match(input.command, {
    MatchColumn: (command) => MatchColumn.Command.make(Struct.assign(command, { columns })),
    DecideRow: (command) => DecideRow.Command.make(Struct.assign(command, { flags, notice })),
    UndoRowStep: (command) => command
  })
})

/** One delivery of every kind, with and without each part that may be missing. */
const deliveriesOf = ({
  sent,
  hold
}: {
  readonly sent: FrozenCommand
  readonly hold: ChoiceHold
}): ReadonlyArray<ChoiceDelivery> => [
  ChoiceDelivery.cases.Unsent.make({}),
  ChoiceDelivery.cases.Unsent.make({ held: O.some(hold), allowed: hold.shown }),
  ChoiceDelivery.cases.Sent.make({ sent }),
  ChoiceDelivery.cases.Cancelling.make({ sent, withdrawal: { id: sent.id, answer: "NotYetKnown" } }),
  ChoiceDelivery.cases.Accepted.make({ sent, change: 3 }),
  ChoiceDelivery.cases.Accepted.make({ sent, change: 0 }),
  ChoiceDelivery.cases.TakeBackOwed.make({ sent, change: 3, held: O.some(hold), allowed: hold.shown }),
  ChoiceDelivery.cases.TakeBackOwed.make({ sent, change: 3, refusal: O.some(NotOpen.make({})) }),
  ChoiceDelivery.cases.TakeBackSent.make({ sent, change: 3, undo: sent }),
  ChoiceDelivery.cases.TakenBack.make({ change: 3, undo: O.some({ sent, change: 4 }) }),
  ChoiceDelivery.cases.TakenBack.make({ change: 3, undo: O.none() }),
  ChoiceDelivery.cases.Cancelled.make({}),
  ChoiceDelivery.cases.Refused.make({ sent, reason: NotOpen.make({}) }),
  ChoiceDelivery.cases.Dropped.make({ recorded: O.none() }),
  ChoiceDelivery.cases.Dropped.make({ recorded: O.some({ sent, change: 3 }) })
]

const same = S.toEquivalence(SharedDraft)

const draftId = "3f2b8c1e-5d47-4a90-9b6e-0c8a7d21f4b3"
const other = "9a1d6e52-7c38-4f0b-8e24-b5f3c60d17a9"

const readsSharing = (state: unknown) =>
  Effect.isSuccess(
    S.decodeUnknownEffect(SharedDraft)({ draftId, sharing: { state, paused: false }, opening: 0, choices: [] })
  )

describe("what a device keeps about sharing a draft", () => {
  for (const [name, schema] of R.toEntries(schemas)) {
    it.effect(
      `${name} is written and read back as itself`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        yield* new TestSchema.Asserts(schema).verifyRoundTripEffect()
      })
    )
  }

  it.effect.prop(
    "a draft is read back with every choice at the point it had reached, and the command it was sent with",
    [
      Arbitrary.schema(FrozenCommand),
      Arbitrary.schema(CommandTexts),
      Arbitrary.schema(Sharing),
      Arbitrary.schema(ChoiceHold)
    ],
    Effect.fnUntraced(function* ([generated, texts, sharing, hold]): Effect.fn.Return<void, S.SchemaError> {
      const command = yield* readableCommand({ command: generated.command, texts })
      const deliveries = deliveriesOf({ sent: FrozenCommand.make({ id: generated.id, command }), hold })
      const choices = A.map(deliveries, (delivery) => SharedChoice.make({ id: Uuid.make(other), opening: 2, delivery }))
      const draft = SharedDraft.make({ draftId: Uuid.make(draftId), sharing, choices })
      const saved = yield* S.encodeEffect(S.fromJsonString(SharedDraft))(draft)
      const again = yield* S.decodeEffect(S.fromJsonString(SharedDraft))(saved)
      expect(same(again, draft)).toBe(true)
    }),
    { arbitrary: { runs: 100 } }
  )

  it.effect(
    "refuses a draft whose id is also its upload key or its import's id",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const sameKey = yield* readsSharing({ kind: "Uploading", key: draftId, uploadId: null })
      const otherKey = yield* readsSharing({ kind: "Uploading", key: other, uploadId: null })
      const sameImport = yield* readsSharing({ kind: "Shared", importId: draftId })
      const otherImport = yield* readsSharing({ kind: "Shared", importId: other })
      expect({ sameKey, otherKey, sameImport, otherImport }).toEqual({
        sameKey: false,
        otherKey: true,
        sameImport: false,
        otherImport: true
      })
    })
  )

  it("does not take a role that is too low for the import's refusal of a choice", () => {
    const isRefusal = S.is(ChoiceRefusal)
    expect(isRefusal(NotPermitted.make({ required: "editor" }))).toBe(false)
    expect(isRefusal(NotOpen.make({}))).toBe(true)
  })
})
