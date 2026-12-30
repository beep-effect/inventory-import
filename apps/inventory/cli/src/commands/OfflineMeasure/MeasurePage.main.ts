/**
 * The page the measuring command drives. It takes a synthetic file through the app's own reader, permission check,
 * database worker and review. It draws nothing, so its times hold no rendering.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Clock from "effect/Clock"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { constVoid } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { OfflineAnswer, OfflineClaim } from "@inventory/access-contract/Session/OfflineAccess.payload"
import { Coverage } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import type { RefusedBecause } from "@inventory/catalog-local/Draft"
import { Enrollment, Reply, Source } from "@inventory/catalog-local/Draft"
import { readLocalFile } from "@inventory/catalog-web/Reading/LocalFile.rules"
import type { LocalFile } from "@inventory/catalog-web/Reading/values/LocalFile.value"
import { MemberKey } from "@inventory/kernel/Member"

import { $I } from "../../../../src/internal/identity.ts"
import { choose as chooseMembership } from "../../../../src/web/Offline/Access.rules.ts"
import { restore } from "../../../../src/web/Offline/Files.browser.ts"
import { withIndex } from "../../../../src/web/Offline/Index.browser.ts"
import type { Operation, Owner } from "../../../../src/web/Offline/Owner.browser.ts"
import { connect, operation } from "../../../../src/web/Offline/Owner.browser.ts"
import type { Access } from "../../../../src/web/Offline/Permission.browser.ts"
import { authorize } from "../../../../src/web/Offline/Permission.browser.ts"
import { cutoff } from "../../../../src/web/Offline/values/OfflineIndex.value.ts"
import type { OfflineRefusal } from "../../../../src/web/Offline/values/OfflineRefusal.value.ts"
import { Prepared } from "../../../../src/web/Offline/values/Prepared.value.ts"
import { Ask, Outcome, Seen } from "./OfflineMeasure.schema.ts"
import { quantityColumn } from "./SyntheticFile.rules.ts"

declare global {
  interface Window {
    /** Starts what is asked. The answer appears in `offlineAnswer` when it is done. */
    offlineMeasure: (ask: unknown) => void
    offlineAnswer: Outcome.Encoded | undefined
  }
}

type Draft = O.Option.Value<Effect.Success<ReturnType<Owner["send"]>>>

class NotReady extends S.TaggedError<NotReady, { readonly brand: unique symbol }>($I.id("NotReady"))(
  "NotReady",
  { reason: S.String.annotateKey({ description: "What has to happen first" }) },
  { description: "The page was asked for something that needs an earlier step" }
) {
  static readonly because = (reason: string) => () => this.make({ reason })
}

const connected = MutableRef.make(O.none<{ readonly owner: Owner; readonly access: Access }>())
const saved = MutableRef.make(O.none<Draft>())
const table = MutableRef.make(O.none<StagedTable>())
/** The worker's own word for its last refusal. The app's page does not pass it on yet. */
const refusedBecause = MutableRef.make(O.none<RefusedBecause>())

const held = <T>(input: { readonly ref: MutableRef.MutableRef<O.Option<T>>; readonly reason: string }) =>
  Effect.suspend(() => input.ref.pipe(MutableRef.get, Effect.fromOption)).pipe(
    Effect.mapError(NotReady.because(input.reason))
  )

const since = (start: number) => Clock.currentTimeMillis.pipe(Effect.map((now) => now - start))

const chosenFile = Effect.suspend(() => {
  const input = document.querySelector<HTMLInputElement>("input[type=file]")
  return Effect.fromOption(O.fromNullishOr(input?.files?.item(0)))
}).pipe(Effect.mapError(NotReady.because("No file is chosen")))

const handle = Effect.sync(() =>
  A.join(
    A.map(A.fromIterable(crypto.getRandomValues(new Uint8Array(32))), (byte) =>
      Str.padStart(byte.toString(16), 2, "0")
    ),
    ""
  )
)

// The app verifies a signed grant before each request. This synthetic membership signs its own, on this origin only.
const enroll = Effect.fnUntraced(function* (feed: boolean): Effect.fn.Return<Seen, OfflineRefusal | S.SchemaError> {
  const keys = yield* Effect.promise(() => crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]))
  const raw = yield* Effect.promise(() => crypto.subtle.exportKey("raw", keys.publicKey))
  const publicKey = new Uint8Array(raw)
  const scope = yield* handle
  const account = yield* handle
  const checkedAt = yield* DateTime.now
  const sessionEnds = DateTime.add(checkedAt, { hours: 12 })
  const payload = yield* OfflineClaim.encodeJson(
    OfflineClaim.cases.Granted.make({
      version: 1,
      origin: location.origin,
      account,
      scope,
      checkedAt,
      sessionEnds,
      deadline: cutoff({ sessionEnds, checkedAt }),
      role: "admin",
      feed
    })
  )
  const signature = yield* Effect.promise(() =>
    crypto.subtle.sign("Ed25519", keys.privateKey, new TextEncoder().encode(payload))
  )
  const row = Prepared.make({
    enrollment: Prepared.fields.enrollment.make({ scope, grant: SecureRandom.uuidV4Unsafe() }),
    account,
    cleanupOwner: account,
    member: MemberKey.make("measure/measure"),
    proof: OfflineAnswer.make({ payload, signature: new Uint8Array(signature), publicKey }),
    pin: publicKey,
    session: O.none(),
    observed: checkedAt,
    file: O.none(),
    revision: O.none(),
    pending: 0,
    locked: false,
    clearing: false
  })
  yield* withIndex(({ index, put }) => put(chooseMembership({ index, row })))
  return Seen.make({})
})

const keep = (draft: Draft) => {
  MutableRef.set(saved, O.some(draft))
  return Seen.make({ revision: O.some(draft.revision), pending: O.some(draft.pending.length) })
}

const look = Effect.gen(function* () {
  const { owner } = yield* held({ ref: connected, reason: "The worker is not open" })
  const draft = yield* owner.send(operation({ _tag: "Read" }))
  return O.match(draft, { onNone: () => Seen.make({}), onSome: keep })
})

const open = Effect.gen(function* () {
  const access = yield* authorize({ expected: O.none(), write: false })
  const { feed, row } = access
  new BroadcastChannel(Enrollment.channel(row.enrollment)).onmessage = (event: MessageEvent<unknown>) =>
    Reply.decodeUnknownOption(event.data).pipe(
      O.filter(Reply.guards.Failed),
      O.map(({ because }) => MutableRef.set(refusedBecause, O.some(because)))
    )
  const owner = yield* connect({
    enrollment: row.enrollment,
    feed,
    changed: constVoid,
    takeover: constVoid,
    denied: constVoid
  })
  MutableRef.set(connected, O.some({ access, owner }))
  return yield* look
})

const tableOf = ({ chunks, start }: Pick<LocalFile, "chunks" | "start">) =>
  StagedTable.make(Struct.assign(start.head, { rows: A.flatMap(chunks, (part) => part.rows) }))

const read = Effect.gen(function* () {
  const file = yield* chosenFile
  const key = UploadKey.make(SecureRandom.uuidV4Unsafe())
  const found = yield* readLocalFile({ file, sheet: O.none(), key, onProgress: constVoid })
  // Choosing a CSV gives the review its rows. Kept here too, they would count in the memory of every later phase.
  if (O.isSome(found.workbook)) MutableRef.set(table, O.some(tableOf(found)))
  return Seen.make({ rows: O.some(found.start.rowCount) })
})

// The one place that times the save alone, inside the app's own path from a chosen file to a draft.
const timing = (owner: Owner) => {
  const saving = MutableRef.make(O.none<number>())
  const send = Effect.fnUntraced(function* (asked: Operation): Effect.fn.Return<O.Option<Draft>, OfflineRefusal> {
    const start = yield* Clock.currentTimeMillis
    const draft = yield* owner.send(asked)
    const took = yield* since(start)
    if (asked.command._tag === "Stage") MutableRef.set(saving, O.some(took))
    return draft
  })
  return { saving, owner: { send, compare: owner.compare, close: owner.close } }
}

const choose = Effect.gen(function* () {
  const file = yield* chosenFile
  const { access, owner } = yield* held({ ref: connected, reason: "The worker is not open" })
  const timed = timing(owner)
  const draft = yield* restore({ access, owner: timed.owner, file: O.some(file), progress: constVoid })
  const found = yield* Effect.fromOption(draft).pipe(Effect.mapError(NotReady.because("No draft was saved")))
  const { source } = found
  MutableRef.set(table, O.some(tableOf(source)))
  return Seen.make(
    Struct.assign(keep(found), {
      rows: O.some(source.start.rowCount),
      saving: timed.saving.pipe(MutableRef.get, O.map(Duration.millis))
    })
  )
})

// The app's own path takes the clean CSV only. This one skips the kept file and saves what the reader gave.
const keepAlone = Effect.gen(function* () {
  const { owner } = yield* held({ ref: connected, reason: "The worker is not open" })
  const file = yield* chosenFile
  const key = UploadKey.make(SecureRandom.uuidV4Unsafe())
  const { chunks, start } = yield* readLocalFile({ file, sheet: O.none(), key, onProgress: constVoid })
  const source = yield* Source.makeEffect({ id: SecureRandom.uuidV4Unsafe(), start, chunks })
  const draft = yield* owner.send(operation({ _tag: "Stage", source }))
  return yield* Effect.fromOption(draft).pipe(
    Effect.mapBoth({
      onSuccess: (found) => Struct.assign(keep(found), { rows: O.some(found.source.start.rowCount) }),
      onFailure: NotReady.because("No draft was saved")
    })
  )
})

const edit = Effect.fnUntraced(function* (nth: number): Effect.fn.Return<Seen, OfflineRefusal | NotReady> {
  const { owner } = yield* held({ ref: connected, reason: "The worker is not open" })
  const draft = yield* held({ ref: saved, reason: "No draft is open" })
  const rows = A.flatMap(draft.source.chunks, (part) => part.rows)
  const row = yield* Effect.fromOption(A.get(rows, nth)).pipe(Effect.mapError(NotReady.because("No such row")))
  const observed = A.get(row.cells, quantityColumn).pipe(
    O.map((cell) => cell.text),
    O.getOrElse(() => "")
  )
  const after = yield* owner.send(
    operation({
      _tag: "Apply",
      id: draft.source.id,
      revision: draft.revision,
      change: {
        _tag: "Edit",
        row: rowId({ rowNumber: row.rowNumber, part: O.none() }),
        patch: Patch.cases.Edit.make({ column: "quantityOnHand", value: `${7000 + nth}` }),
        observed
      }
    })
  )
  return O.match(after, { onNone: () => Seen.make({}), onSome: keep })
})

const reviewed = Effect.gen(function* () {
  const found = yield* held({ ref: table, reason: "No table was read" })
  const { counts, rows } = review({
    formatters: englishReviewFormatters,
    table: found,
    choices: [],
    decisions: {},
    storedItems: [],
    ...noHistory
  })
  return Seen.make({ rows: O.some(rows.length), ready: O.some(counts.ready) })
})

const compare = Effect.fnUntraced(function* (sku: string): Effect.fn.Return<Seen, OfflineRefusal | NotReady> {
  const { owner } = yield* held({ ref: connected, reason: "The worker is not open" })
  const { coverage } = yield* owner.compare([sku])
  return Seen.make({
    copied: Coverage.guards.Verified(coverage) ? O.some(coverage.marker.cut.count) : O.none()
  })
})

const run = Ask.match({
  Enroll: ({ feed }) => enroll(feed),
  Open: () => open,
  Read: () => read,
  Choose: () => choose,
  Keep: () => keepAlone,
  Review: () => reviewed,
  Edit: ({ nth }) => edit(nth),
  Look: () => look,
  Compare: ({ sku }) => compare(sku)
})

const wordOf = (error: { readonly _tag: string }) =>
  "reason" in error
    ? `${error._tag}: ${error.reason}`
    : "problem" in error
      ? `${error._tag}: ${error.problem}`
      : error._tag

const reasonOf = (error: { readonly _tag: string }) =>
  refusedBecause.pipe(
    MutableRef.get,
    O.match({
      onNone: () => wordOf(error),
      onSome: (because) => `${wordOf(error)}, and the worker said ${because}`
    })
  )

const answer = Effect.fnUntraced(function* (message: unknown): Effect.fn.Return<Outcome.Encoded, S.SchemaError> {
  const ask = yield* Ask.decodeUnknownEffect(message)
  MutableRef.set(refusedBecause, O.none())
  const start = yield* Clock.currentTimeMillis
  const outcome = yield* run(ask).pipe(
    Effect.matchEffect({
      onFailure: (error) =>
        since(start).pipe(
          Effect.map((ms) => Outcome.cases.Refused.make({ took: Duration.millis(ms), why: reasonOf(error) }))
        ),
      onSuccess: (seen) =>
        since(start).pipe(Effect.map((ms) => Outcome.cases.Done.make({ took: Duration.millis(ms), seen })))
    })
  )
  return yield* Outcome.encodeEffect(outcome)
})

window.offlineMeasure = (message) => {
  window.offlineAnswer = undefined
  Effect.runFork(
    answer(message).pipe(
      Effect.catchCause((cause) =>
        Effect.succeed<Outcome.Encoded>({ _tag: "Refused", took: 0, why: `The page broke: ${Cause.pretty(cause)}` })
      ),
      Effect.map((outcome) => {
        window.offlineAnswer = outcome
      })
    )
  )
}
