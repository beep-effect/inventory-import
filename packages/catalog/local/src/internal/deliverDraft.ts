/**
 * Brings one draft to its shared import: the file first, then each choice in the order it was made.
 *
 * **Details**
 *
 * Every step starts from the saved record and is saved before the request it names is sent. A run that ends for any
 * reason, a reload included, is taken up by the next one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { DatabaseFailure } from "@beep/pglite/Database"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { UploadStart } from "@inventory/catalog-contract/Staging/Upload.payload"
import { UploadStanding } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { editBuild, matchBuild } from "@inventory/catalog-domain/Delivery/ChoiceCommand.rules"
import {
  alreadySo,
  answered,
  dropped,
  frozen,
  held,
  holdOf,
  isInImport,
  nextDelivery,
  takeBackAnswered,
  withdrawn,
  withdrawnFromNothing
} from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { columnsAfter } from "@inventory/catalog-domain/Delivery/ColumnPick.rules"
import { begun, finished, notTaken, paused } from "@inventory/catalog-domain/Delivery/DraftSharing.rules"
import { editTakeBack, matchTakeBack } from "@inventory/catalog-domain/Delivery/TakeBack.rules"
import { ChoiceBuild } from "@inventory/catalog-domain/Delivery/values/ChoiceBuild.value"
import { ChoiceHold } from "@inventory/catalog-domain/Delivery/values/ChoiceHold.value"
import { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import type { NextDeliveryKind } from "@inventory/catalog-domain/Delivery/values/NextDelivery.value"
import { NextDelivery, RestReason } from "@inventory/catalog-domain/Delivery/values/NextDelivery.value"
import type { ImportReviewRead } from "@inventory/catalog-domain/Draft/values/ImportReviewRead.value"
import type { FieldColumns } from "@inventory/catalog-domain/Import/values/FieldColumns.value"

import { Change, Intent, Source } from "../Draft.schema.ts"
import type { DeliveryStopped, FileNotTaken } from "./draftDelivery.ts"
import { DraftDelivery, StopReason } from "./draftDelivery.ts"
import type { KeptDraft } from "./draftRecord.ts"
import { DraftRecord } from "./draftRecord.ts"
import { $I } from "./identity.ts"

/**
 * Rested: nothing to send. Held: a choice needs the person. Stopped: a request had no answer. Unsettled: the answers
 * settled nothing. Gone: no such draft
 *
 * @see {@link DeliveryRunKind.Encoded} for the input alternatives including `"Rested"` and `"Held"`
 * @see {@link DeliveryRun} for the cases these tags distinguish
 * @category models
 */
export const DeliveryRunKind = LiteralKit(["Rested", "Held", "Stopped", "Unsettled", "Gone"]).pipe(
  $I.annotate("DeliveryRunKind", {
    description:
      "Rested: nothing to send. Held: a choice needs the person. Stopped: a request had no answer. Unsettled: the answers settled nothing. Gone: no such draft"
  })
)
export type DeliveryRunKind = typeof DeliveryRunKind.Type
export declare namespace DeliveryRunKind {
  /**
   * The encoded value of `DeliveryRunKind`, written out.
   *
   * @see {@link DeliveryRunKind} for the schema that distinguishes cases such as `"Rested"` and `"Held"`
   * @category models
   */
  export type Encoded = "Rested" | "Held" | "Stopped" | "Unsettled" | "Gone"
}

class RunRested extends S.Opaque<RunRested, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Rested"), why: RestReason }).pipe(
    $I.annotate("RunRested", { description: "The record names nothing to send" })
  )
) {}

class RunHeld extends S.Opaque<RunHeld, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Held"),
    choice: Uuid.annotateKey({ description: "The choice's id in the draft" }),
    hold: ChoiceHold.annotateKey({ description: "What the choice waits for the person with, as it is saved" })
  }).pipe(
    $I.annotate("RunHeld", { description: "A choice, or its take-back, waits because the import has changed under it" })
  )
) {}

class RunStopped extends S.Opaque<RunStopped, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Stopped"), why: StopReason }).pipe(
    $I.annotate("RunStopped", { description: "A request ended without an answer. The next run asks again" })
  )
) {}

class RunUnsettled extends S.Opaque<RunUnsettled, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Unsettled") }).pipe(
    $I.annotate("RunUnsettled", { description: "The server answered, and the same request is still what comes next" })
  )
) {}

class RunGone extends S.Opaque<RunGone, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Gone") }).pipe($I.annotate("RunGone", { description: "The device does not have the draft" }))
) {}

/**
 * How a run of the delivery ended
 *
 * @see {@link DeliveryRun.Encoded} for the cases, including those tagged `Rested` and `Held`
 * @category models
 */
export const DeliveryRun = DeliveryRunKind.mapMembers(() =>
  Tuple.make(RunRested, RunHeld, RunStopped, RunUnsettled, RunGone)
).pipe($I.annotate("DeliveryRun", { description: "How a run of the delivery ended" }), S.toTaggedUnion("kind"))
export type DeliveryRun = typeof DeliveryRun.Type
export declare namespace DeliveryRun {
  /**
   * The `DeliveryRun` shape as it is encoded.
   *
   * @see {@link DeliveryRun} for the schema that checks the cases, including those tagged `Rested` and `Held`
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Rested"; readonly why: RestReason.Encoded }
    | { readonly kind: "Held"; readonly choice: string; readonly hold: ChoiceHold.Encoded }
    | { readonly kind: "Stopped"; readonly why: StopReason.Encoded }
    | { readonly kind: "Unsettled" }
    | { readonly kind: "Gone" }
}

type Needs = DraftDelivery | DraftRecord

type NextOf<Kind extends NextDeliveryKind> = Extract<NextDelivery, { readonly kind: Kind }>

const sameNext = S.toEquivalence(NextDelivery)

const newKey = () => UploadKey.make(SecureRandom.uuidV4Unsafe())
const newId = () => FrozenCommand.fields.id.make(SecureRandom.uuidV4Unsafe())

/** The draft as it is saved now, or none when the person has paused it or let it go since the run read it. */
const stillSharing = Effect.fnUntraced(function* (
  draftId: Uuid
): Effect.fn.Return<O.Option<KeptDraft>, DatabaseFailure, DraftRecord> {
  const record = yield* DraftRecord
  const found = yield* record.read(draftId)
  return O.filter(found, ({ draft }) => !draft.sharing.paused)
})

/** Sends the file under its key: the begin, every piece and the finish. What the server already has is not doubled. */
const upload = Effect.fnUntraced(function* (input: {
  readonly kept: KeptDraft
  readonly key: UploadKey
}): Effect.fn.Return<O.Option<DeliveryRun>, DeliveryStopped | FileNotTaken | DatabaseFailure, Needs> {
  const { key, kept } = input
  const { draftId } = kept.draft
  const { chunks, start } = kept.source
  const delivery = yield* DraftDelivery
  const record = yield* DraftRecord
  const answer = yield* delivery.begin(UploadStart.make(Struct.assign(start, { key })))
  const nextKey = newKey()
  yield* record.change({ draftId, step: (draft) => begun({ draft, key, answer, nextKey }) })
  if (!UploadStanding.is.Bound(answer.stands) && !UploadStanding.is.Uploading(answer.stands)) return O.none()
  yield* Effect.forEach(chunks, (chunk) => delivery.put({ uploadId: answer.id, chunk }), {
    concurrency: 1,
    discard: true
  })
  // The pieces can take minutes, and the finish is what lets the others see the file.
  const sharing = yield* stillSharing(draftId)
  if (O.isNone(sharing)) return O.none()
  const importId = yield* delivery.finish(answer.id)
  yield* record.change({ draftId, step: (draft) => finished({ draft, key, importId }) })
  return O.none()
})

/** What every field reads on the device just before the next choice: by the headings and the choices accepted so far. */
const deviceColumns = (kept: KeptDraft): FieldColumns => {
  const accepted = A.filter(kept.draft.choices, ({ delivery }) => isInImport(delivery))
  const made = A.flatMap(accepted, ({ id }) => A.filter(kept.intents, (intent) => intent.id === id))
  const head = StagedHead.make(kept.source.start.head)
  return A.lastNonEmpty(columnsAfter({ head, picks: Intent.picks(made) })).columns
}

/** Saves what was worked out for the choice, and ends the run when it has to wait for the person. */
const settle = Effect.fnUntraced(function* (input: {
  readonly draftId: Uuid
  readonly id: Uuid
  readonly commandId: FrozenCommand["id"]
  readonly built: ChoiceBuild
}): Effect.fn.Return<O.Option<DeliveryRun>, DatabaseFailure, DraftRecord> {
  const { draftId, id, commandId, built } = input
  const record = yield* DraftRecord
  return yield* ChoiceBuild.match(built, {
    Ready: ({ command }) =>
      Effect.as(
        record.change({
          draftId,
          step: (draft) => frozen({ draft, id, sent: FrozenCommand.make({ id: commandId, command }) })
        }),
        O.none<DeliveryRun>()
      ),
    AlreadySo: () =>
      Effect.as(record.change({ draftId, step: (draft) => alreadySo({ draft, id }) }), O.none<DeliveryRun>()),
    Held: ({ hold }) =>
      Effect.as(
        record.change({ draftId, step: (draft) => held({ draft, id, hold: ChoiceHold.make(hold) }) }),
        O.some<DeliveryRun>(DeliveryRun.cases.Held.make({ choice: id, hold: ChoiceHold.make(hold) }))
      ),
    Dropped: ({ opening }) =>
      Effect.as(record.change({ draftId, step: (draft) => dropped({ draft, opening }) }), O.none<DeliveryRun>())
  })
})

const intentOf = ({ kept, id }: { readonly kept: KeptDraft; readonly id: Uuid }): O.Option<Intent> =>
  A.findFirst(kept.intents, (made) => made.id === id)

/** One choice's content, with what its command is worked out against. */
interface ReadAgainst {
  readonly made: Change
  readonly against: {
    readonly draft: KeptDraft["draft"]
    readonly id: Uuid
    readonly read: ImportReviewRead
    readonly importId: NextOf<"Build">["importId"]
    readonly table: ReturnType<typeof Source.table>
  }
}

/**
 * A choice's content with a fresh read of the import, or none when the device lost the content or the read is of
 * before a confirm the draft knows of.
 */
const readAgainst = Effect.fnUntraced(function* (input: {
  readonly kept: KeptDraft
  readonly id: Uuid
  readonly importId: NextOf<"Build">["importId"]
  readonly after: NextOf<"Build">["after"]
}): Effect.fn.Return<O.Option<ReadAgainst>, DeliveryStopped, Needs> {
  const { kept, id, importId, after } = input
  const { source, draft } = kept
  const delivery = yield* DraftDelivery
  const intent = intentOf(input)
  if (O.isNone(intent)) return O.none()
  const read = yield* delivery.read({ importId, after })
  if (read.opening < draft.opening) return O.none()
  const against = { draft, id, read, importId, table: Source.table(source) }
  return O.some({ made: intent.value.change, against })
})

/** Reads the import afresh and saves the choice's command, or ends the run when the choice has to stay. */
const build = Effect.fnUntraced(function* (input: {
  readonly kept: KeptDraft
  readonly next: NextOf<"Build">
}): Effect.fn.Return<O.Option<DeliveryRun>, DeliveryStopped | DatabaseFailure | S.SchemaError, Needs> {
  const { kept, next } = input
  const { choice: id, importId, after } = next
  const found = yield* readAgainst({ kept, id, importId, after })
  // A choice whose content the device lost can never be sent, and must not let the ones after it pass. After a read
  // that is too old the next run asks again.
  if (O.isNone(found)) return O.some(DeliveryRun.cases.Unsettled.make({}))
  const { made, against } = found.value
  const built = yield* Change.match(made, {
    Match: ({ choice }) => matchBuild({ ...against, choice, device: deviceColumns(kept) }),
    Edit: ({ row, patch, observed }) => editBuild({ ...against, step: id, row, patch, observed })
  })
  return yield* settle({ draftId: kept.draft.draftId, id, commandId: newId(), built })
})

/** The step a take-back is recorded under, which its saved id gives again for every send. */
const takeBackStep = (id: FrozenCommand["id"]): Uuid => Uuid.make(id)

/** Reads the import afresh and saves the command that takes the recorded choice back, or ends the run. */
const takeBack = Effect.fnUntraced(function* (input: {
  readonly kept: KeptDraft
  readonly next: NextOf<"TakeBack">
}): Effect.fn.Return<O.Option<DeliveryRun>, DeliveryStopped | DatabaseFailure | S.SchemaError, Needs> {
  const { kept, next } = input
  const { choice: id, importId, sent, change } = next
  const delivery = yield* DraftDelivery
  const found = yield* readAgainst({ kept, id, importId, after: O.some(FrozenCommand.make(sent)) })
  if (O.isNone(found)) return O.some(DeliveryRun.cases.Unsettled.make({}))
  const against = { ...found.value.against, change }
  const commandId = newId()
  const built = yield* Change.match(found.value.made, {
    Match: ({ choice }): Effect.Effect<ChoiceBuild, DeliveryStopped | S.SchemaError> =>
      matchTakeBack({ ...against, choice }),
    Edit: ({ row, patch, observed }): Effect.Effect<ChoiceBuild, DeliveryStopped | S.SchemaError> =>
      Effect.flatMap(delivery.under({ importId, change }), (under) =>
        editTakeBack({ ...against, row, patch, observed, step: takeBackStep(commandId), under })
      )
  })
  return yield* settle({ draftId: kept.draft.draftId, id, commandId, built })
})

/** Sends the saved take-back, for the first time or again. A refused one ends the run, for it waits for the person. */
const sendTakeBack = Effect.fnUntraced(function* (input: {
  readonly kept: KeptDraft
  readonly next: NextOf<"SendTakeBack">
}): Effect.fn.Return<O.Option<DeliveryRun>, DeliveryStopped | DatabaseFailure, Needs> {
  const { choice: id, undo } = input.next
  const { draftId } = input.kept.draft
  const delivery = yield* DraftDelivery
  const record = yield* DraftRecord
  const answer = yield* delivery.send({ step: takeBackStep(undo.id), sent: FrozenCommand.make(undo) })
  yield* record.change({ draftId, step: (draft) => takeBackAnswered({ draft, id, undo: undo.id, answer }) })
  const after = yield* record.read(draftId)
  return after.pipe(
    O.flatMap(({ draft }) => holdOf({ draft, id })),
    O.map((hold) => DeliveryRun.cases.Held.make({ choice: id, hold }))
  )
})

/** Sends the saved command, for the first time or again, and saves what the answer proves. */
const send = Effect.fnUntraced(function* (input: {
  readonly kept: KeptDraft
  readonly next: Pick<NextOf<"Send">, "choice" | "sent">
}): Effect.fn.Return<O.Option<DeliveryRun>, DeliveryStopped | DatabaseFailure, Needs> {
  const { kept, next } = input
  const { choice: id } = next
  const { draftId, choices } = kept.draft
  const delivery = yield* DraftDelivery
  const record = yield* DraftRecord
  const asked = A.findFirst(choices, (choice) => choice.id === id)
  if (O.isNone(asked)) return O.none()
  const answer = yield* delivery.send({ step: id, sent: FrozenCommand.make(next.sent) })
  yield* record.change({
    draftId,
    step: (draft) => answered({ draft, id, asked: asked.value.delivery, answer })
  })
  return O.none()
})

/** Withdraws the choice. An import that is confirmed takes no withdrawal, and answers for the choice at once. */
const withdraw = Effect.fnUntraced(function* (input: {
  readonly kept: KeptDraft
  readonly next: NextOf<"Withdraw">
}): Effect.fn.Return<O.Option<DeliveryRun>, DeliveryStopped | DatabaseFailure, Needs> {
  const { kept, next } = input
  const { choice: id, sent, withdrawal: withdrawalId } = next
  const delivery = yield* DraftDelivery
  const record = yield* DraftRecord
  const { importId } = sent.command
  const asked = yield* delivery.cancel({ id: withdrawalId, importId, step: id }).pipe(
    Effect.asSome,
    Effect.catchIf(
      ({ why }) => StopReason.is.NotFound(why),
      () => Effect.succeedNone
    )
  )
  if (O.isNone(asked)) {
    yield* record.change({
      draftId: kept.draft.draftId,
      step: (draft) => withdrawnFromNothing({ draft, id, withdrawalId })
    })
    return O.none()
  }
  const answer = asked.value
  if (answer === "Closed") {
    const sharing = yield* stillSharing(kept.draft.draftId)
    return O.isSome(sharing) ? yield* send({ kept: sharing.value, next }) : O.none()
  }
  yield* record.change({
    draftId: kept.draft.draftId,
    step: (draft) => withdrawn({ draft, id, withdrawalId })
  })
  return O.none()
})

/** Sends the file and saves how that ended, a refusal of the file included. */
const share = Effect.fnUntraced(function* (input: {
  readonly kept: KeptDraft
  readonly key: UploadKey
}): Effect.fn.Return<O.Option<DeliveryRun>, DeliveryStopped | DatabaseFailure, Needs> {
  const { kept, key } = input
  const record = yield* DraftRecord
  return yield* upload(input).pipe(
    Effect.catchTag("FileNotTaken", ({ reason }) =>
      Effect.as(
        record.change({ draftId: kept.draft.draftId, step: (draft) => notTaken({ draft, key, reason }) }),
        O.none()
      )
    )
  )
})

/** What a run has done so far, which tells it when to end. */
interface Progress {
  readonly last: O.Option<NextDelivery>
  readonly uploads: number
}

/** A file is begun again once when its first upload is gone. A server that loses every one is asked by a later run. */
const uploadsInRun = 2

const isStuck = ({ next, progress }: { readonly next: NextDelivery; readonly progress: Progress }): boolean =>
  O.exists(progress.last, (last) => sameNext(last, next)) ||
  (NextDelivery.guards.Upload(next) && progress.uploads >= uploadsInRun)

const steps = Effect.fnUntraced(function* (input: {
  readonly draftId: Uuid
  readonly progress: Progress
}): Effect.fn.Return<DeliveryRun, DeliveryStopped | DatabaseFailure | S.SchemaError, Needs> {
  const { draftId, progress } = input
  const record = yield* DraftRecord
  const found = yield* record.read(draftId)
  if (O.isNone(found)) return DeliveryRun.cases.Gone.make({})
  const kept = found.value
  const next = nextDelivery(kept.draft)
  if (isStuck({ next, progress })) return DeliveryRun.cases.Unsettled.make({})
  const ended = yield* NextDelivery.match(next, {
    Rest: ({ why }) => Effect.succeedSome(DeliveryRun.cases.Rested.make({ why })),
    Upload: ({ key }) => share({ kept, key }),
    Build: (toBuild) => build({ kept, next: toBuild }),
    Send: (toSend) => send({ kept, next: toSend }),
    Withdraw: (toWithdraw) => withdraw({ kept, next: toWithdraw }),
    TakeBack: (toTakeBack) => takeBack({ kept, next: toTakeBack }),
    SendTakeBack: (toSend) => sendTakeBack({ kept, next: toSend })
  })
  if (O.isSome(ended)) return ended.value
  const uploads = progress.uploads + (NextDelivery.guards.Upload(next) ? 1 : 0)
  return yield* steps({ draftId, progress: { last: O.some(next), uploads } })
})

/**
 * Sends what the draft's record says comes next, until nothing does or a request has no answer.
 *
 * **Details**
 *
 * A role that is too low pauses the sharing, which only the person ends. Every other stop leaves the record as it is,
 * and the next run asks the same again. One run at a time may work on a draft.
 *
 * @category programs
 */
export const deliverDraft = Effect.fn("PrivateDraft.deliver")(function* (
  draftId: Uuid
): Effect.fn.Return<DeliveryRun, DatabaseFailure | S.SchemaError, Needs> {
  const record = yield* DraftRecord
  return yield* steps({ draftId, progress: { last: O.none(), uploads: 0 } }).pipe(
    Effect.catchTag(
      "DeliveryStopped",
      Effect.fnUntraced(function* ({ why }): Effect.fn.Return<DeliveryRun, DatabaseFailure> {
        if (!StopReason.is.NotPermitted(why)) return DeliveryRun.cases.Stopped.make({ why })
        yield* record.change({ draftId, step: paused })
        // A newer run may own the draft by now, and then the pause was not saved.
        const owned = yield* record.read(draftId)
        return O.isNone(owned) ? DeliveryRun.cases.Gone.make({}) : DeliveryRun.cases.Rested.make({ why: "Paused" })
      })
    )
  )
})
