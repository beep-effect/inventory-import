/**
 * `DraftDelivery` in memory: a server that can lose, delay and repeat each request and each answer. It checks a command
 * as the model does, answers one it has recorded from its receipt, and refuses one that was withdrawn.
 *
 * **Details**
 *
 * Group decisions and a colleague's undo are not in it: a draft made on a device sends neither.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import type { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { UploadChunk } from "@inventory/catalog-contract/Staging/Upload.payload"
import { UploadStart } from "@inventory/catalog-contract/Staging/Upload.payload"
import { AttemptAnswer, UploadStanding } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import type { CancelAnswer } from "@inventory/catalog-domain/Delivery/values/CancelAnswer.value"
import type { ChoiceRefusal } from "@inventory/catalog-domain/Delivery/values/ChoiceRefusal.value"
import type { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { ChoiceCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { SendAnswer } from "@inventory/catalog-domain/Delivery/values/SendAnswer.value"
import { choicesAt } from "@inventory/catalog-domain/Draft/ReviewChoices.rules"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { DraftStanding } from "@inventory/catalog-domain/Draft/values/DraftStanding.value"
import { ImportReviewRead, ReviewProgress } from "@inventory/catalog-domain/Draft/values/ImportReviewRead.value"
import {
  ConfirmedSince,
  ImportNotFound,
  MatchedSince,
  NoImportThere,
  NotOpen
} from "@inventory/catalog-domain/Import/Import.rejection"
import type * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import type { ColumnsAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { ColumnsText, FieldColumns, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { chunkProblem } from "@inventory/catalog-domain/Staging/Upload.rules"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"

import type { DraftDeliveryShape } from "./draftDelivery.ts"
import { DeliveryStopped, DraftDelivery, FileNotTaken } from "./draftDelivery.ts"
import { $I } from "./identity.ts"

/**
 * Answered: as it should be. LostRequest: it never arrives. LostReply: it is done and nobody hears. Late: it arrives
 * after the next one. Repeated: it arrives twice. Behind: a read is as old as it may be. SessionEnded, NotPermitted: it is turned away
 *
 * @see {@link Fate.Encoded} for the input alternatives including `"Answered"` and `"LostRequest"`
 * @category models
 */
export const Fate = LiteralKit([
  "Answered",
  "LostRequest",
  "LostReply",
  "Late",
  "Repeated",
  "Behind",
  "SessionEnded",
  "NotPermitted"
]).pipe(
  $I.annotate("Fate", {
    description:
      "Answered: as it should be. LostRequest: it never arrives. LostReply: it is done and nobody hears. Late: it arrives after the next one. Repeated: it arrives twice. Behind: a read is as old as it may be. SessionEnded, NotPermitted: it is turned away"
  })
)
export type Fate = typeof Fate.Type
export declare namespace Fate {
  /**
   * The encoded value of `Fate`, written out.
   *
   * @see {@link Fate} for the schema that distinguishes cases such as `"Answered"` and `"LostRequest"`
   * @category models
   */
  export type Encoded =
    | "Answered"
    | "LostRequest"
    | "LostReply"
    | "Late"
    | "Repeated"
    | "Behind"
    | "SessionEnded"
    | "NotPermitted"
}

/** A row's decision, with the text the command carried it in. */
interface ServerRow {
  readonly row: DecisionRow["row"]
  readonly change: number
  readonly madeOn: number
  readonly by: string
  readonly flags: string
  readonly decision: RowDecision
}

/**
 * One import as the server holds it.
 *
 * @category models
 */
export interface ServerImport {
  readonly start: UploadStart
  readonly standing: DraftStanding
  /** The confirms counted so far. A command made before one is refused after it. */
  readonly opening: number
  readonly changes: number
  readonly columnsAt: ColumnsAt
  readonly rows: R.ReadonlyRecord<string, ServerRow>
}

interface ServerAttempt {
  readonly id: ImportId
  readonly start: UploadStart
  readonly stands: UploadStanding
  readonly pieces: HashMap.HashMap<number, UploadChunk>
}

/**
 * Everything the server holds, and what is to become of the next requests.
 *
 * @category models
 */
export interface ServerState {
  /** What becomes of each request to come, next first. Every request after these is answered. */
  readonly fates: ReadonlyArray<Fate>
  readonly late: ReadonlyArray<(state: ServerState) => ServerState>
  readonly attempts: HashMap.HashMap<UploadKey, ServerAttempt>
  readonly imports: HashMap.HashMap<ImportId, ServerImport>
  /** Each import after every command it accepted, oldest first, for a read that is behind. */
  readonly past: ReadonlyArray<readonly [ImportId, ServerImport]>
  /** The change each accepted command was answered with, and the import's last change at that answer. */
  readonly receipts: HashMap.HashMap<FrozenCommand["id"], { readonly change: number; readonly at: number }>
  readonly withdrawn: HashMap.HashMap<Uuid, FrozenCommand["id"]>
  /** The choice of each accepted command, in the order they were accepted. */
  readonly accepted: ReadonlyArray<Uuid>
  /** Every command that arrived, copies included. */
  readonly heard: ReadonlyArray<{ readonly step: Uuid; readonly sent: FrozenCommand }>
}

/**
 * What a test does with the server's state: read it, and change it as a colleague or the clock would.
 *
 * @category services
 */
export interface DeliveryServerShape {
  /** The state as it is now. */
  readonly state: Effect.Effect<ServerState>
  /** Changes the state in one step, between two requests. */
  readonly change: (step: (state: ServerState) => ServerState) => Effect.Effect<void>
}

/**
 * The server's state beside its requests.
 *
 * @category services
 */
export class DeliveryServer extends Context.Service<DeliveryServer, DeliveryServerShape>()($I.id("DeliveryServer")) {}

type Answer<A, E = never> = readonly [Result.Result<A, E | DeliveryStopped>, ServerState]

/** A command with its text read, so that recording it is one step. */
type Readable =
  | { readonly command: MatchColumn.Command; readonly columns: FieldColumns }
  | { readonly command: DecideRow.Command; readonly decision: RowDecision }

const sameStart = S.toEquivalence(UploadStart)
const member = "member"

const headTable = (start: UploadStart) => StagedTable.make(Struct.assign(start.head, { rows: [] }))
const stop = (why: DeliveryStopped["why"]) => Result.fail(DeliveryStopped.make({ why }))
const matchingOf = ({ columnsAt }: ServerImport) =>
  O.match(A.last(columnsAt), { onNone: () => 0, onSome: ({ matching }) => matching })

const attemptWith = ({ state, id }: { readonly state: ServerState; readonly id: ImportId }) =>
  state.attempts.pipe(
    HashMap.toEntries,
    A.findFirst(([, attempt]) => attempt.id === id)
  )

const beginIn = (input: {
  readonly state: ServerState
  readonly start: UploadStart
  readonly id: ImportId
}): Answer<AttemptAnswer, FileNotTaken> => {
  const { state, start, id } = input
  const found = HashMap.get(state.attempts, start.key)
  if (O.isNone(found)) {
    const attempt: ServerAttempt = { id, start, stands: "Uploading", pieces: HashMap.empty() }
    const attempts = HashMap.set(state.attempts, start.key, attempt)
    return Tuple.make(Result.succeed(AttemptAnswer.make({ id, stands: "Uploading" })), { ...state, attempts })
  }
  const bound = found.value
  return Tuple.make(
    sameStart(bound.start, start)
      ? Result.succeed(AttemptAnswer.make({ id: bound.id, stands: bound.stands }))
      : Result.fail(FileNotTaken.make({ reason: UploadKeyReused.make({}) })),
    state
  )
}

const putIn = (input: {
  readonly state: ServerState
  readonly uploadId: ImportId
  readonly chunk: UploadChunk
}): Answer<void> => {
  const { state, uploadId, chunk } = input
  const found = attemptWith({ state, id: uploadId })
  if (O.isNone(found)) return Tuple.make(stop("NotFound"), state)
  const [key, attempt] = found.value
  if (UploadStanding.is.Finished(attempt.stands)) return Tuple.make(Result.void, state)
  if (!UploadStanding.is.Uploading(attempt.stands)) return Tuple.make(stop("NotFound"), state)
  const pieces = attempt.pieces.pipe(HashMap.set(chunk.seq, chunk))
  return Tuple.make(Result.void, { ...state, attempts: HashMap.set(state.attempts, key, { ...attempt, pieces }) })
}

const staged = (start: UploadStart): ServerImport => ({
  start,
  standing: "Open",
  opening: 0,
  changes: 1,
  columnsAt: [
    MatchingColumns.make({
      matching: 0,
      change: 0,
      columns: fieldColumnsOf(matchColumns({ table: headTable(start), choices: [] }))
    })
  ],
  rows: {}
})

const finishIn = ({
  state,
  id
}: {
  readonly state: ServerState
  readonly id: ImportId
}): Answer<ImportId, FileNotTaken> => {
  const found = attemptWith({ state, id })
  if (O.isNone(found)) return Tuple.make(stop("NotFound"), state)
  const [key, attempt] = found.value
  if (UploadStanding.is.Finished(attempt.stands)) return Tuple.make(Result.succeed(id), state)
  if (!UploadStanding.is.Uploading(attempt.stands)) return Tuple.make(stop("NotFound"), state)
  const { head, rowCount, chunkCount } = attempt.start
  const chunks = attempt.pieces.pipe(HashMap.values, A.fromIterable)
  const problem = chunkProblem({
    rowCount,
    chunkCount,
    fileName: head.fileName,
    chunks
  })
  if (O.isSome(problem)) return Tuple.make(Result.fail(FileNotTaken.make({ reason: problem.value })), state)
  return Tuple.make(Result.succeed(id), {
    ...state,
    attempts: HashMap.set(state.attempts, key, { ...attempt, stands: "Finished" }),
    imports: HashMap.set(state.imports, id, staged(attempt.start)),
    past: A.append(state.past, Tuple.make(id, staged(attempt.start)))
  })
}

/** The refusal of a decision made on another state of the row than the import holds. */
const rowRefusal = (input: { readonly held: O.Option<ServerRow>; readonly saw: number }): O.Option<ChoiceRefusal> =>
  O.match(input.held, {
    onNone: () => (input.saw === 0 ? O.none() : O.some(DecideRow.NoLongerThere.make({}))),
    onSome: ({ by, change }) => {
      if (input.saw === change) return O.none()
      return O.some(
        input.saw > change ? DecideRow.PutBackSince.make({ by, change }) : DecideRow.DecidedSince.make({ by, change })
      )
    }
  })

/** The import with the command recorded, the import unchanged where it reads that way already, or the refusal. */
const decided = (input: {
  readonly held: ServerImport
  readonly readable: Readable
}): Result.Result<ServerImport, ChoiceRefusal> => {
  const { held, readable } = input
  const { command } = readable
  const matching = matchingOf(held)
  const change = held.changes + 1
  if (!DraftStanding.is.Open(held.standing)) return Result.fail(NotOpen.make({}))
  if (command.opening !== held.opening) return Result.fail(ConfirmedSince.make({}))
  if ("columns" in readable) {
    if (readable.command.saw !== matching) return Result.fail(MatchedSince.make({ matching }))
    const { columns } = readable
    if (O.exists(A.last(held.columnsAt), (now) => FieldColumns.equivalence(now.columns, columns)))
      return Result.succeed(held)
    const next = MatchingColumns.make({ matching: matching + 1, change, columns })
    return Result.succeed({ ...held, changes: change, columnsAt: A.append(held.columnsAt, next) })
  }
  const { row, saw, madeOn, flags } = readable.command
  const now = R.get(held.rows, row)
  const refusal = rowRefusal({ held: now, saw })
  if (O.isSome(refusal)) return Result.fail(refusal.value)
  if (madeOn !== matching) return Result.fail(MatchedSince.make({ matching }))
  if (O.exists(now, (current) => current.flags === flags)) return Result.succeed(held)
  const next: ServerRow = { row, change, madeOn, by: member, flags, decision: readable.decision }
  return Result.succeed({ ...held, changes: change, rows: R.set(held.rows, row, next) })
}

const sendIn = (input: {
  readonly state: ServerState
  readonly step: Uuid
  readonly sent: FrozenCommand
  readonly readable: Readable
}): Answer<SendAnswer> => {
  const { step, sent, readable } = input
  const { importId } = sent.command
  const state = { ...input.state, heard: A.append(input.state.heard, { step, sent }) }
  const refused = (reason: ChoiceRefusal): Answer<SendAnswer> =>
    Tuple.make(Result.succeed(SendAnswer.cases.Refused.make({ reason })), state)
  const receipt = HashMap.get(state.receipts, sent.id)
  if (O.isSome(receipt)) {
    return Tuple.make(Result.succeed(SendAnswer.cases.Recorded.make({ change: receipt.value.change })), state)
  }
  if (HashMap.has(state.withdrawn, step)) {
    return Tuple.make(Result.succeed(SendAnswer.cases.Withdrawn.make({})), state)
  }
  const held = HashMap.get(state.imports, importId)
  if (O.isNone(held)) return refused(ImportNotFound.make({ reason: NoImportThere }))
  return Result.match(decided({ held: held.value, readable }), {
    onFailure: refused,
    onSuccess: (next) => {
      const change = next.changes === held.value.changes ? 0 : next.changes
      return Tuple.make(Result.succeed(SendAnswer.cases.Recorded.make({ change })), {
        ...state,
        imports: HashMap.set(state.imports, importId, next),
        past: A.append(state.past, Tuple.make(importId, next)),
        receipts: HashMap.set(state.receipts, sent.id, { change, at: next.changes }),
        accepted: A.append(state.accepted, step)
      })
    }
  })
}

const cancelIn = (input: {
  readonly state: ServerState
  readonly id: FrozenCommand["id"]
  readonly importId: ImportId
  readonly step: Uuid
}): Answer<CancelAnswer> => {
  const { state, id, importId, step } = input
  const held = HashMap.get(state.imports, importId)
  if (O.isNone(held)) return Tuple.make(stop("NotFound"), state)
  if (!DraftStanding.is.Open(held.value.standing)) return Tuple.make(Result.succeed("Closed"), state)
  return Tuple.make(Result.succeed("Withdrawn"), { ...state, withdrawn: HashMap.set(state.withdrawn, step, id) })
}

/** The import as it is now, or as it was when it answered `after` for a read that is behind. */
const importRead = (input: {
  readonly state: ServerState
  readonly importId: ImportId
  readonly after: O.Option<FrozenCommand>
  readonly behind: boolean
}): O.Option<ServerImport> => {
  const { state, importId, after, behind } = input
  const now = HashMap.get(state.imports, importId)
  if (!behind) return now
  const at = after.pipe(
    O.flatMap(({ id }) => HashMap.get(state.receipts, id)),
    O.match({ onNone: () => 0, onSome: (receipt) => receipt.at })
  )
  return A.findFirst(state.past, ([id, held]) => id === importId && held.changes >= at).pipe(
    O.map(([, held]) => held),
    O.orElse(() => now)
  )
}

/** The review as the server sends it. What only a screen draws is left at nothing. */
const reviewOf = ({ start, standing, opening, changes, columnsAt, rows }: ServerImport): ImportReviewRead => {
  const { head, rowCount } = start
  const choices = choicesAt({ head: StagedHead.make(head), columnsAt })
  return ImportReviewRead.make({
    place: DraftPlace.make({ change: changes, standing }),
    press: PressPicture.make({ seen: changes, shown: "" }),
    decisions: A.map(R.values(rows), ({ row, decision, change, by }) =>
      DecisionRow.make({ row, decision, holds: change, by })
    ),
    own: R.map(rows, ({ change, madeOn, by, decision }) => ({ change, madeOn, by, decision })),
    namesByChange: {},
    undone: {},
    lastGroup: 0,
    opening,
    groups: [],
    takenBack: [],
    columnsAt,
    fileName: head.fileName,
    choices,
    mapping: matchColumns({ table: headTable(start), choices }),
    unusedColumns: [],
    progress: ReviewProgress.make({
      needsAtStart: 0,
      needs: 0,
      decision: 0,
      cannot: 0,
      ready: 0,
      fixedRows: 0,
      fixedCells: 0,
      rows: rowCount
    }),
    storedItems: [],
    createdIds: [],
    suggestions: []
  })
}

const readableOf = (command: ChoiceCommand): Effect.Effect<Readable, S.SchemaError> =>
  ChoiceCommand.match(command, {
    MatchColumn: (match): Effect.Effect<Readable, S.SchemaError> =>
      Effect.map(ColumnsText.decodeEffect(match.columns), (columns) => ({ command: match, columns })),
    DecideRow: (decide): Effect.Effect<Readable, S.SchemaError> =>
      Effect.map(FlagsText.decodeEffect(decide.flags), (decision) => ({ command: decide, decision }))
  })

/** What one request does to the server and hears back. `behind` tells a read how old it may be. */
type Ask<A, E> = (at: { readonly state: ServerState; readonly behind: boolean }) => Answer<A, E>

/** One request under its fate. What was late before it arrives after it. */
const underFate = <A, E>(input: {
  readonly before: ServerState
  readonly fate: Fate
  readonly ask: Ask<A, E>
}): Answer<A, E> => {
  const { before, fate, ask } = input
  const state: ServerState = { ...before, late: [] }
  const apply = (at: ServerState) => ask({ state: at, behind: false })
  const [answer, after] = Fate.match(fate, {
    Answered: () => apply(state),
    LostRequest: (): Answer<A, E> => Tuple.make(stop("NoAnswer"), state),
    LostReply: (): Answer<A, E> => Tuple.make(stop("NoAnswer"), apply(state)[1]),
    Late: (): Answer<A, E> => Tuple.make(stop("NoAnswer"), state),
    Repeated: () => apply(apply(state)[1]),
    Behind: () => ask({ state, behind: true }),
    SessionEnded: (): Answer<A, E> => Tuple.make(stop("SessionEnded"), state),
    NotPermitted: (): Answer<A, E> => Tuple.make(stop("NotPermitted"), state)
  })
  const now = landLate({ ...after, late: before.late })
  return Tuple.make(answer, Fate.is.Late(fate) ? { ...now, late: [(at: ServerState) => apply(at)[1]] } : now)
}

/**
 * Lets every request that is still late arrive.
 *
 * @category converting
 */
export const landLate = (state: ServerState): ServerState => {
  const cleared: ServerState = { ...state, late: [] }
  return A.reduce(state.late, cleared, (held, land) => land(held))
}

const nothing: ServerState = {
  fates: [],
  late: [],
  attempts: HashMap.empty(),
  imports: HashMap.empty(),
  past: [],
  receipts: HashMap.empty(),
  withdrawn: HashMap.empty(),
  accepted: [],
  heard: []
}

/**
 * An empty server that answers every request until its state says otherwise.
 *
 * @category layers
 */
export const DraftDeliveryMemory: Layer.Layer<DraftDelivery | DeliveryServer> = Layer.effectContext(
  Effect.gen(function* () {
    const ref = yield* Ref.make(nothing)
    const request = Effect.fnUntraced(function* <A, E>(ask: Ask<A, E>): Effect.fn.Return<A, E | DeliveryStopped> {
      const answer = yield* Ref.modify(ref, (before) =>
        A.matchLeft(before.fates, {
          onEmpty: () => underFate({ before, fate: "Answered", ask }),
          onNonEmpty: (fate, fates) => underFate({ before: { ...before, fates }, fate, ask })
        })
      )
      return yield* Effect.fromResult(answer)
    })

    const begin: DraftDeliveryShape["begin"] = Effect.fnUntraced(function* (start): Effect.fn.Return<
      AttemptAnswer,
      FileNotTaken | DeliveryStopped
    > {
      const id = ImportId.make(SecureRandom.uuidV4Unsafe())
      return yield* request(({ state }) => beginIn({ state, start, id }))
    })
    const put: DraftDeliveryShape["put"] = (piece) => request(({ state }) => putIn({ state, ...piece }))
    const finish: DraftDeliveryShape["finish"] = (id) => request(({ state }) => finishIn({ state, id }))
    const read: DraftDeliveryShape["read"] = (asked) =>
      request(({ state, behind }) => {
        const found = importRead({ state, behind, ...asked })
        const answer = O.isSome(found) ? Result.succeed(reviewOf(found.value)) : stop("NotFound")
        return Tuple.make(answer, state)
      })
    const send: DraftDeliveryShape["send"] = Effect.fnUntraced(function* ({
      step,
      sent
    }): Effect.fn.Return<SendAnswer, DeliveryStopped> {
      const readable = yield* readableOf(sent.command).pipe(
        Effect.mapError(() => DeliveryStopped.make({ why: "NoAnswer" }))
      )
      return yield* request(({ state }) => sendIn({ state, step, sent, readable }))
    })
    const cancel: DraftDeliveryShape["cancel"] = (asked) => request(({ state }) => cancelIn({ state, ...asked }))

    const state: DeliveryServerShape["state"] = Ref.get(ref)
    const change: DeliveryServerShape["change"] = (step) => Ref.update(ref, step)

    return Context.make(DraftDelivery, DraftDelivery.of({ begin, put, finish, read, send, cancel })).pipe(
      Context.add(DeliveryServer, DeliveryServer.of({ state, change }))
    )
  })
)
