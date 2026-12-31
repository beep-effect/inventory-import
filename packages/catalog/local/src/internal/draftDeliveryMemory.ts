/**
 * `DraftDelivery` in memory: a server that can lose, delay and repeat each request and each answer. It checks a command
 * as the model does, answers one it has recorded from its receipt, and refuses one that was withdrawn.
 *
 * **Details**
 *
 * A row is held as the model holds it, with the decisions under the current one, so an undo puts back what was there.
 * A colleague's group decisions lie over the rows, as in the model. A draft made on a device sends none itself.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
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
import { isWhole } from "@inventory/catalog-domain/Draft/WholeReview.rules"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { DraftStanding } from "@inventory/catalog-domain/Draft/values/DraftStanding.value"
import { ImportReviewRead, ReviewProgress } from "@inventory/catalog-domain/Draft/values/ImportReviewRead.value"
import { UndoLevel } from "@inventory/catalog-domain/Draft/values/UndoLevel.value"
import {
  ConfirmedSince,
  ImportNotFound,
  MatchedSince,
  NoImportThere,
  NotOpen
} from "@inventory/catalog-domain/Import/Import.rejection"
import { outOfForce } from "@inventory/catalog-domain/Import/Rematch.rules"
import type * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import type { ColumnsAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { DecisionsMade } from "@inventory/catalog-domain/Import/values/DecisionsMade.value"
import { ColumnsText, FieldColumns, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import {
  DecidedBeforeTheConfirm,
  GroupedAfter,
  GroupedSince,
  NotYourStep,
  UndoneSince
} from "@inventory/catalog-domain/Review/Review.rejection"
import { itemsOfRow } from "@inventory/catalog-domain/Review/Review.rules"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { Row } from "@inventory/catalog-domain/Row/Row.aggregate"
import * as RowState from "@inventory/catalog-domain/Row/Row.state"
import * as RowDecided from "@inventory/catalog-domain/Row/events/RowDecided.event"
import * as StepUndone from "@inventory/catalog-domain/Row/events/StepUndone.event"
import { chunkProblem } from "@inventory/catalog-domain/Staging/Upload.rules"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { letGo, noLevel, seal, sizesAreTrue } from "@inventory/catalog-domain/values/Level.value"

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

/** A row as the import holds it, and every decision under its current one, oldest first. */
interface ServerRow {
  readonly state: RowState.State
  readonly under: ReadonlyArray<RowState.Decided>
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
  /** The change of the last confirm. A decision made up to it is not taken back in the review. */
  readonly confirmedAt: number
  readonly changes: number
  readonly columnsAt: ColumnsAt
  readonly rows: R.ReadonlyRecord<string, ServerRow>
  /** The group decisions in force, oldest first. */
  readonly groups: ImportReviewRead["groups"]
  /** The change of the last group decision, or of the last one taken back. */
  readonly lastGroup: number
  /** The name of whoever made each change, by its number. */
  readonly names: R.ReadonlyRecord<string, string>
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

/** A command with its text read: what it makes of the import, the same import when it changes nothing, or its refusal. */
type Step = (held: ServerImport) => Result.Result<ServerImport, ChoiceRefusal>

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
  confirmedAt: 0,
  changes: 1,
  columnsAt: [
    MatchingColumns.make({
      matching: 0,
      change: 0,
      columns: fieldColumnsOf(matchColumns({ table: headTable(start), choices: [] }))
    })
  ],
  rows: {},
  groups: [],
  lastGroup: 0,
  names: {}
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
  // A hash map keeps no order of its own.
  const chunks = attempt.pieces.pipe(
    HashMap.values,
    A.sortWith(({ seq }) => seq, Order.Number)
  )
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

const rowOf = ({ held, row }: { readonly held: ServerImport; readonly row: string }): ServerRow => {
  const at = R.get(held.rows, row)
  return {
    state: O.match(at, { onNone: () => Row.definition.initial, onSome: ({ state }) => state }),
    under: O.match(at, { onNone: () => [], onSome: ({ under }) => under })
  }
}

/** The import once a member's match was recorded. */
const matchedBy = (input: {
  readonly held: ServerImport
  readonly by: string
  readonly columns: FieldColumns
}): ServerImport => {
  const { held, by, columns } = input
  const change = held.changes + 1
  const next = MatchingColumns.make({ matching: matchingOf(held) + 1, change, columns })
  return {
    ...held,
    changes: change,
    columnsAt: A.append(held.columnsAt, next),
    names: R.set(held.names, String(change), by)
  }
}

/** The import once a member's decision on a row was recorded. */
const decidedBy = (input: {
  readonly held: ServerImport
  readonly by: string
  readonly decision: Pick<DecideRow.Command, "importId" | "row" | "step" | "flags" | "madeOn" | "label">
}): ServerImport => {
  const { held, by, decision } = input
  const { importId, row, step, flags, madeOn, label } = decision
  const change = held.changes + 1
  const { state, under } = rowOf({ held, row })
  const event = RowDecided.Event.make({ importId, organizationId: "org-1", change, by, step, flags, madeOn, label })
  const next: ServerRow = {
    state: RowDecided.evolve(state, event),
    under: RowState.guards.Decided(state) ? A.append(under, state) : under
  }
  return {
    ...held,
    changes: change,
    rows: R.set(held.rows, row, next),
    names: R.set(held.names, String(change), by)
  }
}

/** What an undo of the row's current decision has to bring, as the row's own history has it. */
const levelOf = ({ under }: ServerRow): Pick<UndoLevel, "next" | "below"> =>
  O.match(A.last(under), {
    onNone: () => ({ next: noLevel, below: "" }),
    onSome: (prior) => ({ next: prior.under, below: prior.below })
  })

/** The import once a member took the row's current decision back. One that is kept in place stays, as the import refuses. */
const undoneBy = (input: {
  readonly held: ServerImport
  readonly by: string
  readonly row: string
  readonly step: string
}): ServerImport => {
  const { held, by, row, step } = input
  const at = rowOf({ held, row })
  if (!RowState.guards.Decided(at.state)) return held
  const decidedAt = at.state.change
  const covered = A.some(
    held.groups,
    (group) => group.change > decidedAt && A.some(group.parts, (part) => A.contains(part.rows, row))
  )
  if (O.isSome(keptRefusal({ held, state: at.state, covered }))) return held
  const change = held.changes + 1
  const event = StepUndone.Event.make({ ...levelOf(at), undo: decidedAt, step, by })
  const next: ServerRow = { state: StepUndone.evolve(at.state, event), under: A.dropRight(at.under, 1) }
  return {
    ...held,
    changes: change,
    rows: R.set(held.rows, row, next),
    names: R.set(held.names, String(change), by)
  }
}

/** The import once a member decided a group of rows in one act. */
const groupedBy = (input: {
  readonly held: ServerImport
  readonly by: string
  readonly step: string
  readonly part: ServerImport["groups"][number]["parts"][number]
}): ServerImport => {
  const { held, by, step, part } = input
  const change = held.changes + 1
  return {
    ...held,
    changes: change,
    groups: A.append(held.groups, { step, change, madeOn: matchingOf(held), by, parts: [part] }),
    lastGroup: change,
    names: R.set(held.names, String(change), by)
  }
}

/** The import once a member took its last group decision back. */
const ungroupedBy = ({ held, by }: { readonly held: ServerImport; readonly by: string }): ServerImport => {
  if (A.isReadonlyArrayEmpty(held.groups)) return held
  const change = held.changes + 1
  return {
    ...held,
    changes: change,
    groups: A.dropRight(held.groups, 1),
    lastGroup: change,
    names: R.set(held.names, String(change), by)
  }
}

/** The import once it was confirmed and opened again. */
const confirmedAndReopened = (held: ServerImport): ServerImport => {
  const change = held.changes + 1
  return { ...held, standing: "Open", opening: held.opening + 1, confirmedAt: change, changes: change }
}

/** The import once the decisions under a row's current one were let go, as a history that grew too long is. */
const historyCut = ({ held, row }: { readonly held: ServerImport; readonly row: string }): ServerImport => {
  const { state } = rowOf({ held, row })
  if (!RowState.guards.Decided(state)) return held
  const cut = RowState.cases.Decided.make(Struct.assign(state, { under: letGo, below: "" }))
  return { ...held, rows: R.set(held.rows, row, { state: cut, under: [] }) }
}

/**
 * What a colleague does to an import while a draft is on its way to it.
 *
 * @category converting
 */
export const colleagueDoes = {
  matchedBy,
  decidedBy,
  undoneBy,
  groupedBy,
  ungroupedBy,
  confirmedAndReopened,
  historyCut
}

/** The refusal of any act on an import that is confirmed, or was confirmed since the act was made. */
const openRefusal = (input: {
  readonly held: ServerImport
  readonly command: ChoiceCommand
}): O.Option<ChoiceRefusal> => {
  const { held, command } = input
  if (!DraftStanding.is.Open(held.standing)) return O.some(NotOpen.make({}))
  return command.opening === held.opening ? O.none() : O.some(ConfirmedSince.make({}))
}

/** The refusal of an act on a row whose sender had not received the last act on a group. */
const groupedRefusal = (input: { readonly held: ServerImport; readonly sawGroup: number }): O.Option<ChoiceRefusal> =>
  input.sawGroup === input.held.lastGroup ? O.none() : O.some(GroupedSince.make({}))

/** The refusal of a decision made on another state of the row than the import holds. */
const rowRefusal = (input: { readonly state: RowState.State; readonly saw: number }): O.Option<ChoiceRefusal> => {
  const { state, saw } = input
  if (!RowState.guards.Decided(state)) return saw === 0 ? O.none() : O.some(DecideRow.NoLongerThere.make({}))
  const { by, change } = state
  if (saw === change) return O.none()
  return O.some(
    saw > change ? DecideRow.PutBackSince.make({ by, change }) : DecideRow.DecidedSince.make({ by, change })
  )
}

const undoneRefusal = (input: {
  readonly state: RowState.State
  readonly sawUndone: number
}): O.Option<ChoiceRefusal> => {
  const { by, change } = input.state.undone
  return change === input.sawUndone ? O.none() : O.some(UndoneSince.make({ by, change }))
}

const matchingRefusal = (input: { readonly held: ServerImport; readonly madeOn: number }): O.Option<ChoiceRefusal> => {
  const matching = matchingOf(input.held)
  return input.madeOn === matching ? O.none() : O.some(MatchedSince.make({ matching }))
}

/** The first of some refusals, or what the act makes of the import. */
const unless = (input: {
  readonly refusals: ReadonlyArray<O.Option<ChoiceRefusal>>
  readonly next: () => Result.Result<ServerImport, ChoiceRefusal>
}): Result.Result<ServerImport, ChoiceRefusal> =>
  O.match(O.firstSomeOf(input.refusals), { onNone: input.next, onSome: (refusal) => Result.fail(refusal) })

const matchStep =
  (input: { readonly command: MatchColumn.Command; readonly columns: FieldColumns }): Step =>
  (held) => {
    const { command, columns } = input
    return unless({
      refusals: [openRefusal({ held, command }), matchingRefusal({ held, madeOn: command.saw })],
      next: () =>
        Result.succeed(
          O.exists(A.last(held.columnsAt), (now) => FieldColumns.equivalence(now.columns, columns))
            ? held
            : matchedBy({ held, by: member, columns })
        )
    })
  }

const decideStep =
  (command: DecideRow.Command): Step =>
  (held) => {
    const { state } = rowOf({ held, row: command.row })
    const { madeOn, saw, sawGroup, sawUndone } = command
    return unless({
      refusals: [
        openRefusal({ held, command }),
        groupedRefusal({ held, sawGroup }),
        rowRefusal({ state, saw }),
        matchingRefusal({ held, madeOn })
      ],
      next: () =>
        // The same text on a newer matching is a change, for the decision holds on the columns it was made on.
        DecideRow.changesNothing({ row: state, command })
          ? Result.succeed(held)
          : unless({
              refusals: [undoneRefusal({ state, sawUndone })],
              next: () => Result.succeed(decidedBy({ held, by: member, decision: command }))
            })
    })
  }

/** Refuses an undo that puts back something other than what lies under the row's current step. */
const underRefusal = (input: {
  readonly state: RowState.State
  readonly command: UndoRowStep.Command
}): O.Option<ChoiceRefusal> => {
  const { next, below } = input.command
  const under = O.map(O.liftPredicate(input.state, RowState.guards.Decided), (decided) => decided.below)
  const isTrue = (sealed: string): boolean =>
    Str.isEmpty(sealed) || (sizesAreTrue(next) && seal({ level: next, below }) === sealed)
  return O.exists(under, (sealed) => !isTrue(sealed)) ? O.some(UndoRowStep.NotWhatWasUnder.make({})) : O.none()
}

/** The refusal of an undo of a decision that a group, a confirm or a history let go keeps in place. */
const keptRefusal = (input: {
  readonly held: ServerImport
  readonly state: RowState.State
  readonly covered: boolean
}): O.Option<ChoiceRefusal> => {
  const { held, state, covered } = input
  if (!RowState.guards.Decided(state)) return O.none()
  const last = O.match(A.last(held.groups), { onNone: () => 0, onSome: ({ change }) => change })
  if (covered) return O.some(GroupedAfter.make({ last }))
  if (state.change <= held.confirmedAt) return O.some(DecidedBeforeTheConfirm.make({}))
  return state.under.change < 0 ? O.some(UndoRowStep.HistoryEnds.make({})) : O.none()
}

const undoStep =
  (command: UndoRowStep.Command): Step =>
  (held) => {
    const { row, step, undo, covered, madeOn, sawGroup, sawUndone } = command
    const at = rowOf({ held, row })
    const { state } = at
    const holdsStep = RowState.guards.Decided(state) && state.change === undo
    const isTheirs = holdsStep && state.by === member
    return unless({
      refusals: [
        openRefusal({ held, command }),
        groupedRefusal({ held, sawGroup }),
        isTheirs ? O.none() : O.some(NotYourStep.make({ otherAuthor: holdsStep })),
        undoneRefusal({ state, sawUndone }),
        matchingRefusal({ held, madeOn }),
        keptRefusal({ held, state, covered }),
        holdsStep ? underRefusal({ state, command }) : O.none()
      ],
      next: () => Result.succeed(undoneBy({ held, by: member, row, step }))
    })
  }

const sendIn = (input: {
  readonly state: ServerState
  readonly step: Uuid
  readonly sent: FrozenCommand
  readonly take: Step
}): Answer<SendAnswer> => {
  const { step, sent, take } = input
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
  return Result.match(take(held.value), {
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
const reviewOf = (held: ServerImport): ImportReviewRead => {
  const { start, standing, opening, changes, columnsAt, rows, groups, lastGroup, names } = held
  const { head, rowCount } = start
  const own = R.getSomes(
    R.map(rows, ({ state }) =>
      RowState.guards.Decided(state)
        ? O.map(FlagsText.decodeOption(state.flags), (decision) => ({
            change: state.change,
            madeOn: state.madeOn,
            by: state.by,
            decision
          }))
        : O.none()
    )
  )
  // A match puts parts of a decision out of force, and a row then reads as less than was decided for it.
  const { reads } = outOfForce({
    table: headTable(start),
    storedItems: [],
    takenKeys: [],
    createdIds: [],
    suggestions: [],
    itemsOf: itemsOfRow,
    columnsAt,
    made: DecisionsMade.make({
      own: R.map(own, ({ change, madeOn, decision }) => ({ change, madeOn, decision })),
      groups: A.map(groups, ({ change, madeOn, parts }) => ({ change, undoneAt: 0, madeOn, parts }))
    })
  })
  const reached = A.dedupe([...R.keys(own), ...A.flatMap(groups, ({ parts }) => A.flatMap(parts, (part) => part.rows))])
  const decisions = A.filterMap(
    reached,
    Filter.fromPredicateOption((row) =>
      O.map(R.get(reads, row), (decision) => {
        const acts = [
          ...A.map(R.get(own, row).pipe(O.toArray), (one) => ({ change: one.change, by: one.by })),
          ...A.map(
            A.filter(groups, ({ parts }) => A.some(parts, (part) => A.contains(part.rows, row))),
            (one) => ({ change: one.change, by: one.by })
          )
        ]
        const last = A.reduce(acts, { change: 0, by: "" }, (newest, one) => (one.change > newest.change ? one : newest))
        return DecisionRow.make({ row: DecisionRow.fields.row.make(row), decision, holds: last.change, by: last.by })
      })
    )
  )
  const undone = R.filter(
    R.map(rows, ({ state }) => state.undone.change),
    (change) => change > 0
  )
  const choices = choicesAt({ head: StagedHead.make(head), columnsAt })
  return ImportReviewRead.make({
    place: DraftPlace.make({ change: changes, standing }),
    press: PressPicture.make({ seen: changes, shown: "" }),
    decisions,
    own,
    namesByChange: names,
    undone,
    lastGroup,
    opening,
    groups,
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
    itemsAfter: O.none(),
    takenKeys: [],
    createdIds: [],
    suggestions: []
  })
}

/** What an undo of the member's own current decision brings, or none. */
const underIn = (input: {
  readonly state: ServerState
  readonly importId: ImportId
  readonly change: number
}): Answer<O.Option<UndoLevel>> => {
  const { state, importId, change } = input
  const held = HashMap.get(state.imports, importId)
  if (O.isNone(held)) return Tuple.make(stop("NotFound"), state)
  const found = A.findFirst(
    R.toEntries(held.value.rows),
    ([, at]) => RowState.guards.Decided(at.state) && at.state.change === change && at.state.by === member
  )
  const level = O.map(found, ([row, at]) => UndoLevel.make({ row: DecisionRow.fields.row.make(row), ...levelOf(at) }))
  return Tuple.make(Result.succeed(level), state)
}

const stepOf = (command: ChoiceCommand): Effect.Effect<Step, S.SchemaError> =>
  ChoiceCommand.match(command, {
    MatchColumn: (match) =>
      Effect.map(ColumnsText.decodeEffect(match.columns), (columns) => matchStep({ command: match, columns })),
    DecideRow: (decide) => Effect.as(FlagsText.decodeEffect(decide.flags), decideStep(decide)),
    UndoRowStep: (undo) => Effect.succeed(undoStep(undo))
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
        const whole = found.pipe(O.map(reviewOf), O.filter(isWhole))
        const answer = O.isSome(whole) ? Result.succeed(whole.value) : stop("NotFound")
        return Tuple.make(answer, state)
      })
    const under: DraftDeliveryShape["under"] = (asked) => request(({ state }) => underIn({ state, ...asked }))
    const send: DraftDeliveryShape["send"] = Effect.fnUntraced(function* ({
      step,
      sent
    }): Effect.fn.Return<SendAnswer, DeliveryStopped> {
      const take = yield* stepOf(sent.command).pipe(Effect.mapError(() => DeliveryStopped.make({ why: "NoAnswer" })))
      return yield* request(({ state }) => sendIn({ state, step, sent, take }))
    })
    const cancel: DraftDeliveryShape["cancel"] = (asked) => request(({ state }) => cancelIn({ state, ...asked }))

    const state: DeliveryServerShape["state"] = Ref.get(ref)
    const change: DeliveryServerShape["change"] = (step) => Ref.update(ref, step)

    return Context.make(DraftDelivery, DraftDelivery.of({ begin, put, finish, read, under, send, cancel })).pipe(
      Context.add(DeliveryServer, DeliveryServer.of({ state, change }))
    )
  })
)
