/**
 * The review's draft against the server's own handler, over the in-memory twins: a save of hers partly written (a part
 * not applied, or one a match took back since) whose answer was lost goes again over what this tab sent, and the server
 * finds it as hers, in either order and after a reload. Where the server still cannot tell (a decision sent before a
 * match, named by a save made after it), the line says what is saved and never that somebody else decided it.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { SaveRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type {
  AlreadyImported,
  ColumnNotFound,
  DraftBusy,
  ImportNotFound,
  RevisionAhead,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { UploadChunk } from "@inventory/catalog-contract/Staging/Upload.payload"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { UploadHead } from "@inventory/catalog-contract/Staging/values/UploadHead.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import type { Answerer } from "@inventory/catalog-domain/Answer/Answerer.port"
import type { ModelAllowance } from "@inventory/catalog-domain/Answer/ModelAllowance.port"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import type { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import * as DraftState from "@inventory/catalog-web/Draft/Draft.state"
import { shown } from "@inventory/catalog-web/Draft/DraftHolds.rules"
import { waiting } from "@inventory/catalog-web/Draft/DraftSends.rules"
import { keptForm } from "@inventory/catalog-web/Draft/StoredWaiting.rules"
import type { Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

const App = Layer.mergeAll(catalogMemory, SecureRandom.layerWebCrypto)

const member: {
  (name: string): (id: string) => Member
  (id: string, name: string): Member
} = dual(2, (id: string, name: string): Member =>
  Member.make({
    id: MemberId.make(id),
    name,
    role: "admin",
    organizationId: OrganizationId.make("org_prairie"),
    organizationName: "Example Works (test)"
  })
)
const dana = member("mem_dana", "Dana Whitfield")
const marcus = member("mem_marcus", "Marcus Oyelaran")
const as =
  (who: Member) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, Exclude<R, CurrentActor>> =>
    Effect.provideService(effect, CurrentActor, who)

const headings = ["sku", "name", "category", "uom", "unit_cost", "quantity_on_hand", "Net cost"] as const
const table = StagedTable.make({
  fileName: "waited.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: A.map(headings, (label, index) =>
    StagedColumn.make({ index, letter: String.fromCharCode(65 + index), label })
  ),
  notes: [],
  rows: A.map(["BBB-0001", "BBB-0002", "BBB-0003"], (sku, index) => ({
    rowNumber: index + 2,
    cells: A.map(headings, (heading) =>
      StagedCell.make({
        text:
          heading === "sku" ? sku : heading === "name" ? `Rope ${index}` : heading === "category" ? "packaging" : "1",
        shown: O.none()
      })
    )
  }))
})

const acceptedOut = decisionFromFlags({ out: true, accepted: ["unitCost"] })
const out = decisionFromFlags({ out: true })

/** A view of the import as the screen hands it to the draft. */
const arrived = (view: ImportView): DraftState.Message =>
  DraftState.Message.cases.ViewArrived.make(
    {
      waiting: false,
      revision: view.revision,
      decisions: view.decisions,
      open: view.status === "Open",
      confirms: A.filter(view.history, ImportEvent.guards.Confirmed).length,
      matches: A.map(view.choices, (choice) => choice.at),
      takenBack: A.map(view.takenBack, (taken) => ({ revision: taken.revision, rows: taken.rows }))
    },
    { disableChecks: true }
  )

let uploads = 0

type Imports = Effect.Success<typeof importsEndpoints>
type SaveAnswer = Effect.Success<ReturnType<Imports["decide"]>>
type SaveRefusal = Effect.Error<ReturnType<Imports["decide"]>>
type MatchRefusal = Effect.Error<ReturnType<Imports["match"]>>
type ReadRefusal = Effect.Error<ReturnType<Imports["get"]>>

interface Opened {
  readonly id: ImportId
  readonly happen: (event: DraftState.Message) => void
  readonly taken: () => Effect.Effect<
    { readonly answer: SaveAnswer; readonly arrives: (lost: boolean) => void },
    SaveRefusal
  >
  readonly save: (lost: boolean) => Effect.Effect<SaveAnswer, SaveRefusal>
  readonly elsewhere: {
    (decision: SavedDecisions[string]): (row: string) => Effect.Effect<SaveAnswer, SaveRefusal>
    (row: string, decision: SavedDecisions[string]): Effect.Effect<SaveAnswer, SaveRefusal>
  }
  readonly look: Effect.Effect<void, ReadRefusal>
  readonly match: {
    (heading: (typeof headings)[number]): (field: Field) => Effect.Effect<ImportView, MatchRefusal>
    (field: Field, heading: (typeof headings)[number]): Effect.Effect<ImportView, MatchRefusal>
  }
  readonly stored: (row: string) => Effect.Effect<O.Option<SavedDecisions[string]>, ReadRefusal>
  readonly draft: () => DraftState.State
  readonly reload: () => void
}

/** The file staged by Marcus, and the server's endpoints with Dana's draft driven against them. */
const opened = Effect.fnUntraced(function* (): Effect.fn.Return<
  Opened,
  FileProblem | Forbidden | UploadNotFound | ImportNotFound | StorageUnavailable,
  Effect.Services<typeof importsEndpoints>
> {
  const imports = yield* importsEndpoints
  const { rows, ...head } = table
  uploads += 1
  const begun = yield* imports
    .beginUpload({
      payload: {
        key: UploadKey.make(`draft-server-${uploads}`),
        head: UploadHead.make(head),
        rowCount: rows.length,
        chunkCount: 1
      }
    })
    .pipe(as(marcus))
  const { id } = yield* Effect.fromResult(begun)
  const put = yield* imports.putChunk({ params: { id }, payload: UploadChunk.make({ seq: 0, rows }) }).pipe(as(marcus))
  yield* Effect.fromResult(put)
  const finished = yield* imports.finishUpload({ params: { id } }).pipe(as(marcus))
  yield* Effect.fromResult(finished)
  const params = { id }
  const read = imports.get({ query: { row: [] }, params }).pipe(as(dana))
  let draft: DraftState.State = DraftState.initial
  // What the draft asked to send and has not been answered, by id.
  const sends: Array<Extract<DraftState.Intent, { readonly _tag: "Send" }>> = []
  const happen = (event: DraftState.Message): void => {
    const stepped = DraftState.update(draft, event)
    draft = stepped.state
    for (const effect of stepped.intents) if (DraftState.Intent.guards.Send(effect)) sends.push(effect)
  }
  /** The last save the draft asked for reaches the server; its answer reaches the draft when `arrives` is run. */
  const taken = Effect.fnUntraced(function* (): Effect.fn.Return<
    { readonly answer: SaveAnswer; readonly arrives: (lost: boolean) => void },
    SaveRefusal
  > {
    const expectedSome1 = A.last(sends)
    assertTrue(O.isSome(expectedSome1), "expected A.last(sends)")
    const send = expectedSome1.value
    sends.length = 0
    const payload = SaveRequest.make(
      {
        madeOn: send.madeOn,
        over: send.over,
        ...send.delta
      },
      { disableChecks: true }
    )
    const answer = yield* imports.decide({ params, payload }).pipe(as(dana))
    return {
      answer,
      arrives: (lost: boolean) =>
        happen(
          lost
            ? DraftState.Message.cases.SaveFailed.make({ id: send.id })
            : DraftState.Message.cases.SaveAnswered.make({ id: send.id, ...answer })
        )
    }
  })
  /** The last save the draft asked for reaches the server; `lost`: its answer never comes back. */
  const save = Effect.fnUntraced(function* (lost: boolean): Effect.fn.Return<SaveAnswer, SaveRefusal> {
    const { answer, arrives } = yield* taken()
    arrives(lost)
    return answer
  })

  /** Marcus decides a row on what the server holds now. */
  const elsewhere: {
    (decision: SavedDecisions[string]): (row: string) => Effect.Effect<SaveAnswer, SaveRefusal | StorageUnavailable>
    (row: string, decision: SavedDecisions[string]): Effect.Effect<SaveAnswer, SaveRefusal | StorageUnavailable>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      row: string,
      decision: SavedDecisions[string]
    ): Effect.fn.Return<SaveAnswer, SaveRefusal | StorageUnavailable> {
      const now = yield* read
      return yield* imports
        .decide({
          params,
          payload: SaveRequest.make(
            { over: {}, madeOn: { [row]: now.revision }, set: { [row]: decision }, clear: [] },
            { disableChecks: true }
          )
        })
        .pipe(as(marcus))
    })
  )
  const look = Effect.map(read, (view) => happen(arrived(view)))
  const match: {
    (heading: (typeof headings)[number]): (field: Field) => Effect.Effect<ImportView, MatchRefusal>
    (field: Field, heading: (typeof headings)[number]): Effect.Effect<ImportView, MatchRefusal>
  } = dual(2, (field: Field, heading: (typeof headings)[number]): Effect.Effect<ImportView, MatchRefusal> =>
    imports
      .match({ params, payload: { field, column: A.findFirstIndex(headings, (one) => one === heading) } })
      .pipe(as(marcus))
  )
  happen(DraftState.Message.cases.Opened.make({ kept: O.none() }))
  yield* look
  return {
    id: ImportId.make(id),
    happen,
    taken,
    save,
    elsewhere,
    look,
    match,
    stored: (row: string) => Effect.map(read, (view) => R.get(view.decisions, row)),
    draft: () => draft,
    reload: () => {
      const kept = keptForm(waiting(draft))
      draft = DraftState.initial
      happen(DraftState.Message.cases.Opened.make({ kept }))
    }
  }
})

const decide: {
  (decision: SavedDecisions[string]): (rowId: string) => DraftState.Message.Decided
  (rowId: string, decision: SavedDecisions[string]): DraftState.Message.Decided
} = dual(2, (rowId: string, decision: SavedDecisions[string]): DraftState.Message.Decided =>
  DraftState.Message.cases.Decided.make({ changes: { [rowId]: O.some(decision) } })
)

describe("a save of hers partly written, its answer lost", () => {
  layer(App)("is found as hers by the server", (it) => {
    it.effect(
      "the accept not applied (its column matched before she pressed): sent again, it writes, and no line",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | ImportNotFound
        | AlreadyImported
        | ColumnNotFound
        | DraftBusy
        | RevisionAhead
        | StorageUnavailable,
        ImportStore | SuggestionStore | ModelAllowance | Answerer | SecureRandom.SecureRandom
      > {
        const t = yield* opened()
        // Marcus matches Unit cost to another column before Dana's screen has read it.
        yield* t.match("unitCost", "Net cost")
        t.happen(decide("row-2", acceptedOut))
        const first = yield* t.save(true)
        expect([first.notApplied.length, yield* t.stored("row-2")]).toEqual([1, O.some(out)])
        // Save again names what the server may hold of it from this tab: nothing, and the decision sent.
        t.happen(DraftState.Message.cases.SaveAgain.make({}))
        const again = yield* t.save(false)
        expect(again.decidedSince).toEqual([])
        yield* t.look
        expect([R.keys(t.draft().lines), shown(t.draft())["row-2"]]).toEqual([[], out])
      })
    )

    it.effect(
      "the accept taken back by a match after it was written: sent again, it writes, and no line",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | ImportNotFound
        | AlreadyImported
        | ColumnNotFound
        | DraftBusy
        | RevisionAhead
        | StorageUnavailable,
        ImportStore | SuggestionStore | ModelAllowance | Answerer | SecureRandom.SecureRandom
      > {
        const t = yield* opened()
        t.happen(decide("row-3", acceptedOut))
        yield* t.save(true)
        yield* t.match("unitCost", "Net cost")
        const taken = yield* t.stored("row-3")
        expect(taken).toEqual(O.some(out))
        t.happen(DraftState.Message.cases.SaveAgain.make({}))
        const again = yield* t.save(false)
        expect(again.decidedSince).toEqual([])
        yield* t.look
        expect(R.keys(t.draft().lines)).toEqual([])
      })
    )

    it.effect(
      "after a reload: what the browser kept goes over what this tab sent, and the server writes it",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | ImportNotFound
        | AlreadyImported
        | ColumnNotFound
        | DraftBusy
        | RevisionAhead
        | StorageUnavailable,
        ImportStore | SuggestionStore | ModelAllowance | Answerer | SecureRandom.SecureRandom
      > {
        const t = yield* opened()
        t.happen(decide("row-3", acceptedOut))
        yield* t.save(true)
        yield* t.match("unitCost", "Net cost")
        t.reload()
        yield* t.look
        const again = yield* t.save(false)
        expect(again.decidedSince).toEqual([])
        yield* t.look
        expect(R.keys(t.draft().lines)).toEqual([])
      })
    )

    it.effect(
      "decided again after a match took part of it back: the server finds her own decision as the match left it, and writes, with no line",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | ImportNotFound
        | AlreadyImported
        | ColumnNotFound
        | DraftBusy
        | RevisionAhead
        | StorageUnavailable,
        ImportStore | SuggestionStore | ModelAllowance | Answerer | SecureRandom.SecureRandom
      > {
        const t = yield* opened()
        t.happen(decide("row-2", acceptedOut))
        yield* t.save(true)
        yield* t.match("unitCost", "Net cost")
        // Her screen reads the match; the resend fails too; then she accepts Unit of measure on the row as well.
        yield* t.look
        yield* t.save(true)
        const again = decisionFromFlags({ out: true, accepted: ["uom"] })
        t.happen(decide("row-2", again))
        const answer = yield* t.save(false)
        // The decision named was sent before the match, the save is dated after it. She decided and last saved what
        // is stored, so the server counts the match after her save as taking from it: hers, and written.
        expect(answer.decidedSince).toEqual([])
        yield* t.look
        expect([R.keys(t.draft().lines), yield* t.stored("row-2")]).toEqual([[], O.some(again)])
      })
    )

    it.effect(
      "her save of what a colleague decided, sent unchanged, then taken from by a match: his still, and she is asked",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        | FileProblem
        | Forbidden
        | UploadNotFound
        | ImportNotFound
        | AlreadyImported
        | ColumnNotFound
        | DraftBusy
        | RevisionAhead
        | StorageUnavailable,
        ImportStore | SuggestionStore | ModelAllowance | Answerer | SecureRandom.SecureRandom
      > {
        const t = yield* opened()
        t.happen(decide("row-2", acceptedOut))
        // Marcus decides the same before her save reaches the server: it changes nothing, and the decision is his.
        yield* t.elsewhere("row-2", acceptedOut)
        const first = yield* t.taken()
        expect(first.answer.changed).toBe(false)
        yield* t.match("unitCost", "Net cost")
        yield* t.look
        t.happen(decide("row-2", decisionFromFlags({ kept: true })))
        first.arrives(false)
        const answer = yield* t.save(false)
        expect(A.map(answer.decidedSince, (row) => row.rowId)).toEqual(["row-2"])
        yield* t.look
        expect([R.keys(t.draft().lines), yield* t.stored("row-2")]).toEqual([["row-2"], O.some(out)])
      })
    )
  })
})
