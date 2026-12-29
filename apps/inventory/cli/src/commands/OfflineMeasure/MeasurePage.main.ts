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
import * as Queue from "effect/Queue"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { OfflineAnswer, OfflineClaim } from "@inventory/access-contract/Session/OfflineAccess.payload"
import { Coverage } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { readLocalCsv } from "@inventory/catalog-web/Reading/LocalCsv.rules"
import { ReadMessage, isLast } from "@inventory/catalog-web/Reading/Reader.rules"
import { ReadRequest } from "@inventory/catalog-web/Reading/values/ReadRequest.value"
import { ReaderReply } from "@inventory/catalog-web/Reading/values/ReaderReply.value"
import { StagedRows } from "@inventory/catalog-web/Reading/values/StagedRows.value"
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

// The reader worker the upload screen starts. The screen's own starter is private to its package.
const reader = (request: ReadRequest) =>
  Stream.callback<ReadMessage, NotReady | S.SchemaError>(
    Effect.fnUntraced(function* (queue): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const wire = yield* ReadRequest.encodeEffect(request)
      const worker = yield* Effect.acquireRelease(
        Effect.sync(
          () =>
            new Worker(new URL("../../../../../../packages/catalog/web/src/Reading/Reader.main.ts", import.meta.url), {
              type: "module"
            })
        ),
        (worker) => Effect.sync(() => worker.terminate())
      )
      yield* Effect.sync(() => {
        const fail = (reason: string) => Queue.failCauseUnsafe(queue, Cause.fail(NotReady.make({ reason })))
        worker.onmessage = ({ data }: MessageEvent<unknown>) =>
          O.match(ReaderReply.decodeUnknownOption(data), {
            onNone: () => fail("The reader sent an unreadable answer"),
            onSome: (message) => {
              Queue.offerUnsafe(queue, message)
              if (isLast(message)) Queue.endUnsafe(queue)
            }
          })
        worker.onerror = () => fail("The reader stopped")
        worker.postMessage(wire)
      })
    })
  )

const readWorkbook = Effect.fnUntraced(function* (file: File): Effect.fn.Return<StagedTable, NotReady | S.SchemaError> {
  let head = O.none<StagedHead>()
  let rows = A.empty<StagedRows>()
  const problem = (reason: string) => Effect.fail(NotReady.make({ reason }))
  yield* reader(ReadRequest.make({ file, sheet: O.none() })).pipe(
    Stream.runForEach(
      ReadMessage.$match({
        Progress: () => Effect.void,
        Head: Effect.fnUntraced(function* (message): Effect.fn.Return<void, S.SchemaError> {
          head = yield* S.decodeEffect(StagedHead)(message.head).pipe(Effect.asSome)
        }),
        Chunk: Effect.fnUntraced(function* (message): Effect.fn.Return<void, S.SchemaError> {
          const part = yield* StagedRows.decodeEffect(message.rows)
          rows = A.append(rows, part)
        }),
        Done: () => Effect.void,
        Refused: (message) => problem(message.problem.problem),
        Moved: () => problem("The file moved while it was read"),
        Outdated: () => problem("The reader did not load"),
        Crashed: ({ message }) => problem(message)
      })
    )
  )
  const found = yield* Effect.fromOption(head).pipe(Effect.mapError(NotReady.because("The reader sent no heading")))
  return StagedTable.make(Struct.assign(found, { rows: A.flatten(rows) }))
})

const read = Effect.gen(function* () {
  const file = yield* chosenFile
  if (Str.endsWith(".csv")(file.name)) {
    const { start } = yield* readLocalCsv({ file, key: SecureRandom.uuidV4Unsafe(), onProgress: constVoid })
    return Seen.make({ rows: O.some(start.rowCount) })
  }
  const found = yield* readWorkbook(file)
  MutableRef.set(table, O.some(found))
  return Seen.make({ rows: O.some(found.rows.length) })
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
  const rows = A.flatMap(source.chunks, (part) => part.rows)
  MutableRef.set(table, O.some(StagedTable.make(Struct.assign(source.start.head, { rows }))))
  return Seen.make(
    Struct.assign(keep(found), {
      rows: O.some(rows.length),
      saving: timed.saving.pipe(MutableRef.get, O.map(Duration.millis))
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
  Review: () => reviewed,
  Edit: ({ nth }) => edit(nth),
  Look: () => look,
  Compare: ({ sku }) => compare(sku)
})

const reasonOf = (error: { readonly _tag: string }) =>
  "reason" in error
    ? `${error._tag}: ${error.reason}`
    : "problem" in error
      ? `${error._tag}: ${error.problem}`
      : error._tag

const answer = Effect.fnUntraced(function* (message: unknown): Effect.fn.Return<Outcome.Encoded, S.SchemaError> {
  const ask = yield* Ask.decodeUnknownEffect(message)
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
