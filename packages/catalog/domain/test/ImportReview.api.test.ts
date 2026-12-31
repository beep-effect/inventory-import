/**
 * `ImportReview` in process, through the `Session` middleware and the member's Api, on the memory host, its rows
 * written by `DraftRows` to the draft rows' twin: a member reads what an import's review is as stored, right after
 * their own act, by passing the act's receipt. A fresh import reads as staged; an act on a row reads as that row's
 * decision under its maker, at its change; an act on a group reads as each of its rows with the group's decision laid
 * on, once every commit of its receipt is handled; a match adds the columns at the new matching. Who may read is the
 * query's own check: every member of the import's organization while the member record holds them, and no one else.
 * Before the projection has handled an act, a read without its receipt answers as before it and a read with it waits;
 * a projection that never handles the receipt fails the read `ConsistencyTimeout`. Said plainly: a test of each
 * read, not a proof: the query has no rule the prover reads.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type { RpcClientError } from "effect/rpc/RpcClientError"

import type { QueryError } from "@alchemy.run/domain/Api"
import type { CommandIdReused } from "@alchemy.run/domain/Command"
import { ConsistencyTimeout } from "@alchemy.run/domain/View"
import { vi } from "vitest"

import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import type { DraftRowsMemoryShape } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { DraftRowsMemory, DraftStoreMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { DraftUploadActivity } from "@inventory/catalog-domain/Draft/values/DraftUploadActivity.value"
import type { ImportReviewRead } from "@inventory/catalog-domain/Draft/values/ImportReviewRead.value"
import { ReviewProgress } from "@inventory/catalog-domain/Draft/values/ImportReviewRead.value"
import type { ConfirmedSince, WithdrawnSince } from "@inventory/catalog-domain/Import/Import.rejection"
import type { MatchedSince } from "@inventory/catalog-domain/Import/Import.rejection"
import type { NotOpen } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import { ImportNotFound, NoImportThere, NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { AlreadyStaged } from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import type {
  DecidedBeforeTheConfirm,
  GroupedAfter,
  GroupedSince,
  NotYourStep,
  UndoneSince
} from "@inventory/catalog-domain/Review/Review.rejection"
import type { StepTaken } from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import type {
  DecidedSince,
  NoLongerThere,
  PutBackSince
} from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ImportReview } from "../src/Draft/ImportReview.query.ts"
import { columnsByHeading, skuInA, uomUnit, uomUnitTagsNone } from "./columnTexts.ts"
import { confirmStock } from "./confirmFixture.ts"
import { manualMemoryOnTestClock, memoryOnTestClock } from "./memory.ts"
import { noSession, sessionAs } from "./session.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")
const neverStaged = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61")
/** An import staged with no file the memory twin compares it against. */
const noFileStaged = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c62")
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana at save",
  role: "editor",
  agent: O.none()
})
const priya: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "priya",
  name: "Priya",
  role: "viewer",
  agent: O.none()
})
// An admin of the second organization: a role is no key to another organization's imports.
const elena: Actor = Actor.make({
  organizationId: "org_northline",
  memberId: "elena",
  name: "Elena",
  role: "admin",
  agent: O.none()
})

// The texts as the screen writes them: a decision's flags, a group's patch and the rows that got it.
const typed = '{"edits":{"name":"Hex bolt M8"}}'
const leaveOutPatch = '[{"kind":"LeaveOut"}]'
const rowsThreeAndFour = '[["row-3","row-4"]]'

/** What the import's review is compared against: a file of its own, and a row an earlier confirm created. */
const compared = {
  table: StagedTable.make({
    fileName: "items.csv",
    kind: "Csv",
    sheet: O.none(),
    headerRowNumber: 1,
    // The file the column texts are written for: A "Name", B "Cost", C "SKU", D "Unit", E "Tags", F to J headed by
    // nothing the app knows.
    columns: A.map(
      ["Name", "Cost", "SKU", "Unit", "Tags", "Bin", "Shelf", "Remark", "Supplier ref", "Notes"],
      (label, index) => StagedColumn.make({ index, letter: String.fromCharCode(65 + index), label })
    ),
    // No column for Category: every row waits for one, so each needs the person until it is left out.
    rows: A.map(
      [
        ["Hex bolt M8", "0.42", "HBM-0008", "pcs", "steel"],
        ["", "1.05", "WSH-0002", "pcs", ""],
        ["Nut M8", "0.10", "NUT-0008", "pcs", ""]
      ],
      (line, index) => ({
        rowNumber: index + 2,
        cells: A.map(line, (text) => StagedCell.make({ text, shown: O.none() }))
      })
    ),
    notes: []
  }),
  storedItems: [],
  createdIds: ["row-7"],
  suggestions: []
}

/** The columns a text says, as the model reads them. */

/** What a refusal says, as plain data a test compares; anything else is left as it came, so a diff shows it whole. */
const told = (refusal: unknown): unknown =>
  ImportNotFound.is(refusal)
    ? { refused: refusal._tag, reason: refusal.pipe(ImportNotFound.encodeResult, Result.getOrThrow).reason }
    : NotSignedIn.is(refusal)
      ? { refused: refusal._tag }
      : S.is(ConsistencyTimeout)(refusal)
        ? { refused: refusal._tag }
        : refusal

/** A read's answer as data: what it was refused with, or what it read. */
const answer = <A, E>(read: Effect.Effect<A, E>): Effect.Effect<unknown> =>
  Effect.match(read, { onFailure: told, onSuccess: (read) => ({ read }) })

/** The one answer for an import that is not there for the person asking. */
const notThere = { refused: "ImportNotFound", reason: NoImportThere }

const decisionRow = (stored: {
  readonly row: string
  readonly flags: Parameters<typeof RowDecision.fromFlags>[0]
  readonly holds: number
  readonly by: string
}) =>
  DecisionRow.make({
    row: RowId.make(stored.row),
    decision: RowDecision.fromFlags(stored.flags),
    holds: stored.holds,
    by: stored.by
  })

/** The member record the test keeps, in which a person can be removed. */
const recordOf = (removed: Ref.Ref<HashSet.HashSet<string>>): Layer.Layer<SessionLookup> => {
  const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(
    function* (): Effect.fn.Return<never, NotSignedIn> {
      return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
    }
  )
  const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(
    function* (asked): Effect.fn.Return<O.Option<Member>> {
      const gone = yield* Ref.get(removed)
      return HashSet.has(gone, asked.id)
        ? O.none()
        : O.some(
            Member.make({
              id: asked.id,
              name: `Member ${asked.id}`,
              role: "viewer",
              organizationId: asked.organizationId,
              organizationName: `Organization ${asked.organizationId}`
            })
          )
    }
  )
  const operatorOf: SessionLookupShape["operatorOf"] = noOperator
  return Layer.succeed(SessionLookup, SessionLookup.of({ verdictOf, memberNow, operatorOf }))
}

/** A client of each Api, every call acting as one session. */
type Clients = {
  readonly member: Context.Service.Shape<typeof CatalogMemberApi.Client>
  readonly server: Context.Service.Shape<typeof CatalogServerApi.Client>
}

/** The model hosted: clients for a session, and the removal of a member from the record. */
type Hosted = {
  readonly clientsAs: (session: Layer.Layer<Session>) => Effect.Effect<Clients, never, Scope.Scope>
  readonly remove: (who: Actor) => Effect.Effect<void>
  readonly written: DraftRowsMemoryShape["ref"]
  readonly commits: () => number
  /** Has every commit not handled yet handled: what a manual host waits for. */
  readonly drain: Effect.Effect<void>
}

/**
 * The model on the memory host `memoryOf` makes, its rows written to `drafts`, over a member record the test keeps.
 * `clientsAs` builds a client of each Api whose every call runs through `session`, as a Worker builds one per request.
 */
const hostedOver = Effect.fnUntraced(function* ({
  drafts,
  memoryOf
}: {
  readonly drafts: Layer.Layer<DraftStore | DraftRowsMemory>
  readonly memoryOf: typeof memoryOnTestClock
}): Effect.fn.Return<Hosted, never, Scope.Scope> {
  const removed = yield* Ref.make(HashSet.empty<string>())
  const store = yield* Layer.build(drafts)
  yield* Ref.update(Context.get(store, DraftRowsMemory).ref, (state) =>
    Struct.assign(state, {
      compared: HashMap.set(state.compared, importId, compared)
    })
  )
  const memory = yield* memoryOf
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(suggestionPassTwins),
      Layer.provide(recordOf(removed)),
      Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
      Layer.provide(Layer.succeedContext(store))
    )
  )
  const clientsAs = Effect.fnUntraced(function* (
    session: Layer.Layer<Session>
  ): Effect.fn.Return<Clients, never, Scope.Scope> {
    const over = Layer.merge(session, Layer.succeedContext(model))
    const member = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(over)))
    const server = yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over)))
    return {
      member: Context.get(member, CatalogMemberApi.Client),
      server: Context.get(server, CatalogServerApi.Client)
    }
  })
  const remove = (who: Actor) => Ref.update(removed, HashSet.add(who.memberId))
  return {
    clientsAs,
    remove,
    written: Context.get(store, DraftRowsMemory).ref,
    commits: () => memory.control.commits.length,
    drain: memory.control.drain
  }
})

/** The model on a memory host of its own, which handles every commit by itself. */
const hostedOn = (drafts: Layer.Layer<DraftStore | DraftRowsMemory>) =>
  hostedOver({ drafts, memoryOf: memoryOnTestClock })

/** The draft rows' twin in memory, as every other test of the model gives it. */
const drafts = DraftStoreMemory.pipe(Layer.provideMerge(DraftRowsMemory.layer))

/** A file of 20 rows staged by `ana`, each Api's client as `ana`, and the staging's receipt. */
const staged = Effect.gen(function* () {
  const host = yield* hostedOn(drafts)
  const asAna = yield* host.clientsAs(sessionAs(ana))
  yield* asAna.server.BeginUpload({ uploadId: importId, rows: 20, pieces: 1 }).pipe(Effect.orDie)
  const receipt = yield* asAna.server
    .StageImport({
      importId,
      fileName: "items.csv",
      rows: 20,
      columns: columnsByHeading
    })
    .pipe(Effect.catchTag("NotUploading", Effect.die))
  return { ...host, asAna, receipt }
})

/** The act on row 3 that types its name, as the screen sends it on a fresh import. */
const typeRowThree = {
  importId,
  row: RowId.make("row-3"),
  step: "s1",
  sawGroup: 0,
  covered: false,
  asItReads: false,
  opening: 0,
  saw: 0,
  sawUndone: 0,
  flags: typed,
  madeOn: 0,
  label: "Decide",
  redoes: O.none(),
  notice: ""
}

/** The act that leaves rows 3 and 4 out, on an import whose last change is 1. */
const leaveOutThreeAndFour = {
  importId,
  step: "g1",
  opening: 0,
  seen: 1,
  madeOn: 0,
  patch: leaveOutPatch,
  rows: rowsThreeAndFour,
  count: 2,
  label: "2 rows",
  redoes: O.none(),
  notice: ""
}

const boltFields = A.head(confirmStock).pipe(O.getOrThrow, fieldsOf)

/** Three stored items under the file's codes, each 5 MB long: together over what one answer holds. */
const longItems = A.map(["HBM-0008", "NUT-0008", "WSH-0002"], (sku) =>
  ItemFields.make(Struct.assign(boltFields, { sku, description: O.some(Str.repeat(5 * 1024 * 1024)("a")) }))
)

describe("the stored items a review is compared against, when they are more than one answer holds", () => {
  it.effect(
    "come with it as far as they fit, and the rest in a page of their own, each once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { asAna, receipt, written } = yield* staged
      yield* Ref.update(written, (state) =>
        Struct.assign(state, {
          compared: HashMap.set(state.compared, importId, Struct.assign(compared, { storedItems: longItems }))
        })
      )
      const read = yield* asAna.member.ImportReview({ importId }, { atLeast: receipt.commits })
      expect([A.map(read.storedItems, skuKey), read.itemsAfter]).toEqual([["HBM-0008", "NUT-0008"], O.some("NUT-0008")])
      const page = yield* asAna.member.ImportReviewItems({ importId }, { after: "NUT-0008" })
      expect([A.map(page.entries, skuKey), page.cursor]).toEqual([["WSH-0002"], null])
      // Asked with no cursor, from the start; and as few as the caller says.
      const one = yield* asAna.member.ImportReviewItems({ importId }, { take: 1 })
      expect([A.map(one.entries, skuKey), one.cursor]).toEqual([["HBM-0008"], "HBM-0008"])
      // Removed between two pieces: an empty last page would end the review as whole, with items missing.
      const removed = yield* asAna.server.RemoveImport({ importId, seen: 0 })
      const gone = yield* asAna.member
        .ImportReviewItems({ importId }, { after: "NUT-0008", atLeast: removed.commits })
        .pipe(Effect.flip)
      expect(gone).toEqual(ImportNotFound.make({ reason: NoImportThere }))
    }, Effect.scoped)
  )
})

describe("StageImport through CatalogServerApi", () => {
  // Deliberately differs from the comparison table's name so the review must read the event's name.
  const upload = { importId, fileName: "November stock.csv", rows: 3, columns: columnsByHeading }
  const finish = { commandId: importId }

  it.effect(
    "the same command id returns the original receipt and records one staging",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<Clients["server"]["StageImport"]>>
      | Effect.Error<ReturnType<Clients["member"]["ImportStatus"]["list"]>>,
      Scope.Scope
    > {
      const host = yield* hostedOn(drafts)
      const { member, server } = yield* host.clientsAs(sessionAs(ana))
      const withPadding = { ...upload, fileName: `  ${upload.fileName}  ` }
      yield* server.BeginUpload({ uploadId: importId, rows: upload.rows, pieces: 1 }).pipe(Effect.orDie)
      const first = yield* server
        .StageImport(withPadding, { ...finish, consistency: "strong" })
        .pipe(Effect.catchTag("NotUploading", Effect.die))
      const again = yield* server.StageImport(withPadding, finish).pipe(Effect.catchTag("NotUploading", Effect.die))
      expect(again).toEqual(first)
      const history = yield* member.ImportStatus.list(importId, { atLeast: again.commits })
      expect(A.map(history.entries, (entry) => entry.event)).toEqual([
        ImportStaged.Event.make({
          organizationId: ana.organizationId,
          fileName: upload.fileName,
          rows: upload.rows,
          columns: upload.columns,
          by: ana.memberId
        })
      ])
      // The upload's beginning, then its finish and the staging, recorded together.
      expect(host.commits()).toBe(3)
    }, Effect.scoped)
  )

  it.effect(
    "a viewer cannot stage a file",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Success<ReturnType<Clients["server"]["StageImport"]>>,
      Scope.Scope
    > {
      const host = yield* hostedOn(drafts)
      const { server } = yield* host.clientsAs(sessionAs(priya))
      const refused = yield* Effect.flip(server.StageImport(upload, finish))
      expect(refused).toEqual(NotPermitted.make({ required: "editor" }))
      expect(host.commits()).toBe(0)
    }, Effect.scoped)
  )

  it.effect(
    "a second command id for the same import is refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<ReturnType<Clients["server"]["StageImport"]>>
      | Effect.Success<ReturnType<Clients["server"]["StageImport"]>>,
      Scope.Scope
    > {
      const host = yield* hostedOn(drafts)
      const { server } = yield* host.clientsAs(sessionAs(ana))
      yield* server.BeginUpload({ uploadId: importId, rows: upload.rows, pieces: 1 }).pipe(Effect.orDie)
      yield* server.StageImport(upload, finish)
      const refused = yield* Effect.flip(server.StageImport(upload, { commandId: "second-finish" }))
      expect(refused).toEqual(AlreadyStaged.make({}))
      // The upload's beginning, then its finish and the staging, recorded together.
      expect(host.commits()).toBe(3)
    }, Effect.scoped)
  )

  it.effect(
    "staging opens the named draft at change 0 with the initial count and one upload Activity line",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<Clients["server"]["StageImport"]>> | QueryError<typeof ImportReview>,
      Scope.Scope
    > {
      const host = yield* hostedOn(drafts)
      const { member, server } = yield* host.clientsAs(sessionAs(ana))
      yield* server.BeginUpload({ uploadId: importId, rows: upload.rows, pieces: 1 }).pipe(Effect.orDie)
      const receipt = yield* server.StageImport(upload, finish).pipe(Effect.catchTag("NotUploading", Effect.die))
      const read = yield* member.ImportReview({ importId }, { atLeast: receipt.commits })
      expect(read.place).toEqual(DraftPlace.make({ standing: "Open", change: 0 }))
      expect(read.fileName).toBe("November stock.csv")
      expect(read.progress.needsAtStart).toBe(3)
      const written = yield* Ref.get(host.written)
      expect(HashMap.get(written.starts, importId)).toMatchObject({
        value: { fileName: "November stock.csv", needsAtStart: 3 }
      })
      expect(HashMap.get(written.places, importId)).toEqual(O.some(read.place))
      expect(HashMap.get(written.activity, importId)).toEqual(
        O.some([
          DraftUploadActivity.make({
            by: ana.memberId,
            action: "UploadedAFile",
            fact: O.some(ActivityFact.cases.Uploaded.make({ fileName: "November stock.csv", rows: 3 })),
            detail: "November stock.csv: 3 rows staged, nothing imported yet"
          })
        ])
      )
    }, Effect.scoped)
  )
})

describe("ImportReview, read right after the act it follows", () => {
  it.effect(
    "a fresh import: no row decided, change 0, the staging's columns, and what it is compared against",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      AlreadyStaged | S.SchemaError | QueryError<typeof ImportReview> | CommandIdReused,
      Scope.Scope
    > {
      const { asAna, receipt } = yield* staged
      const read = yield* asAna.member.ImportReview({ importId }, { atLeast: receipt.commits })
      expect(read.place).toEqual(DraftPlace.make({ change: 0, standing: "Open" }))
      expect(read.decisions).toEqual([])
      expect(read.takenBack).toEqual([])
      const byHeading = yield* ColumnsText.decodeUnknownEffect(columnsByHeading)
      expect(read.columnsAt).toEqual([MatchingColumns.make({ matching: 0, change: 0, columns: byHeading })])
      expect(read.createdIds).toEqual(["row-7"])
      expect(read.progress).toEqual(
        ReviewProgress.make({
          needsAtStart: 3,
          needs: 3,
          decision: 0,
          cannot: 3,
          ready: 0,
          fixedRows: 0,
          fixedCells: 0,
          rows: 3
        })
      )
    }, Effect.scoped)
  )

  it.effect(
    "an act on a row: that row as decided, under its maker, at its change, and the place at it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | GroupedSince
      | DecidedSince
      | PutBackSince
      | NoLongerThere
      | UndoneSince
      | QueryError<typeof ImportReview>
      | CommandIdReused,
      Scope.Scope
    > {
      const { asAna } = yield* staged
      const act = yield* asAna.member.DecideRow(typeRowThree)
      const read = yield* asAna.member.ImportReview({ importId }, { atLeast: act.commits })
      expect(read).toMatchObject({ namesByChange: { "1": "Ana at save" } })
      expect(read.decisions).toEqual([
        decisionRow({ row: "row-3", flags: { edits: { name: "Hex bolt M8" } }, holds: 1, by: "ana" })
      ])
      expect(read.place).toEqual(DraftPlace.make({ change: 1, standing: "Open" }))
    }, Effect.scoped)
  )

  it.effect(
    "an act on a group: each of its rows with the group's decision laid on, once every commit is in",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | ReviewMovedOn
      | GroupedSince
      | GroupedAfter
      | NotYourStep
      | DecidedBeforeTheConfirm
      | DecidedSince
      | PutBackSince
      | NoLongerThere
      | UndoneSince
      | StepTaken
      | QueryError<typeof ImportReview>
      | CommandIdReused,
      Scope.Scope
    > {
      const { asAna } = yield* staged
      const first = yield* asAna.member.DecideRow(typeRowThree)
      yield* asAna.member.ImportReview({ importId }, { atLeast: first.commits })
      const group = yield* asAna.member.DecideGroup(leaveOutThreeAndFour)
      // The group's commit and the import's, each waited for: the group's rows come on the group's stream.
      const read = yield* asAna.member.ImportReview({ importId }, { atLeast: group.commits })
      expect(read.decisions).toEqual([
        decisionRow({ row: "row-3", flags: { out: true, edits: { name: "Hex bolt M8" } }, holds: 2, by: "ana" }),
        decisionRow({ row: "row-4", flags: { out: true }, holds: 2, by: "ana" })
      ])
      expect(read.place).toEqual(DraftPlace.make({ change: 2, standing: "Open" }))
      expect(read).toMatchObject({
        own: {
          "row-3": {
            change: 1,
            madeOn: 0,
            by: "ana",
            decision: RowDecision.fromFlags({ edits: { name: "Hex bolt M8" } })
          }
        },
        groups: [
          {
            step: "g1",
            change: 2,
            madeOn: 0,
            by: "ana",
            parts: [{ patch: { kind: "LeaveOut" }, rows: ["row-3", "row-4"] }]
          }
        ]
      })
      // Rows 3 and 4 left out: only row 2 still needs the person, as it did at the start.
      expect([read.progress.needsAtStart, read.progress.needs, read.progress.cannot, read.progress.rows]).toEqual([
        3, 1, 1, 3
      ])
      const undo = yield* asAna.member.UndoGroup({ importId, step: "g1", undo: 2, opening: 0, seen: 2 })
      const after = yield* asAna.member.ImportReview({ importId }, { atLeast: undo.commits })
      expect(after.place).toEqual(DraftPlace.make({ change: 3, standing: "Open" }))
      expect(after.groups).toEqual([])
      expect(after.own).toEqual(read.own)
      expect(after.decisions).toEqual([
        decisionRow({ row: "row-3", flags: { edits: { name: "Hex bolt M8" } }, holds: 1, by: "ana" })
      ])
    }, Effect.scoped)
  )

  it.effect(
    "a match: the columns at the staging and at the new matching, the place at the match",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | S.SchemaError
      | QueryError<typeof ImportReview>
      | CommandIdReused,
      Scope.Scope
    > {
      const { asAna } = yield* staged
      const match = yield* asAna.member.MatchColumn({ importId, columns: skuInA, saw: 0, opening: 0, step: O.none() })
      const read = yield* asAna.member.ImportReview({ importId }, { atLeast: match.commits })
      expect(read).toMatchObject({ namesByChange: { "1": "Ana at save" } })
      const byHeading = yield* ColumnsText.decodeUnknownEffect(columnsByHeading)
      const byHand = yield* ColumnsText.decodeUnknownEffect(skuInA)
      expect(read.columnsAt).toEqual([
        MatchingColumns.make({ matching: 0, change: 0, columns: byHeading }),
        MatchingColumns.make({ matching: 1, change: 1, columns: byHand })
      ])
      expect(read.place).toEqual(DraftPlace.make({ change: 1, standing: "Open" }))
    }, Effect.scoped)
  )
})

describe("ImportReview, the review it runs", () => {
  it.effect(
    "a hand match: the choices read back from the columns, each with its matching, and the mapping",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | QueryError<typeof ImportReview>
      | CommandIdReused,
      Scope.Scope
    > {
      const { asAna } = yield* staged
      const first = yield* asAna.member.MatchColumn({ importId, columns: uomUnit, saw: 0, opening: 0, step: O.none() })
      yield* asAna.member.ImportReview({ importId }, { atLeast: first.commits })
      const second = yield* asAna.member.MatchColumn({
        importId,
        columns: uomUnitTagsNone,
        saw: 1,
        opening: 0,
        step: O.none()
      })
      const read = yield* asAna.member.ImportReview({ importId }, { atLeast: second.commits })
      // The unit from column G since the first matching, the tags none on purpose since the second; the fields whose
      // columns their headings give are no choice.
      expect(read.choices).toEqual([
        MappingChoice.make({ field: "uom", column: O.some(6), by: "Person", at: 1 }),
        MappingChoice.make({ field: "tags", column: O.none(), by: "Person", at: 2 })
      ])
      const how = A.map(
        read.mapping,
        (match) => [match.field, match.how, O.map(matchedColumn(match), (column) => column.index)] as const
      )
      expect(A.filter(how, ([, kind]) => kind !== "None")).toEqual([
        ["sku", "Heading", O.some(2)],
        ["name", "Heading", O.some(0)],
        ["uom", "Person", O.some(6)],
        ["unitCost", "Heading", O.some(1)]
      ])
      expect(read.fileName).toBe("items.csv")
      expect(A.map(read.unusedColumns, (column) => column.index)).toEqual([3, 4, 5, 7, 8, 9])
    }, Effect.scoped)
  )
})

describe("ImportReview, when a fact is past the place", () => {
  it.effect(
    "a match and group past the place stay out of the first read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      AlreadyStaged | S.SchemaError | QueryError<typeof ImportReview> | CommandIdReused,
      Scope.Scope
    > {
      const { asAna, receipt, written } = yield* staged
      yield* asAna.member.ImportReview({ importId }, { atLeast: receipt.commits })
      // A match's fact written while an act on a group before it waits for its rows: the place stays at 0.
      const later = DraftFact.cases.Matched.make({ matching: 1, change: 3, columns: skuInA })
      const laterGroup = DraftFact.cases.Group.make({
        step: "g1",
        change: 2,
        by: "ana",
        madeOn: 0,
        label: "2 rows",
        patch: leaveOutPatch,
        rows: rowsThreeAndFour
      })
      yield* Ref.update(written, (state) =>
        Struct.assign(state, {
          facts: HashMap.modify(state.facts, importId, (facts) => [...facts, later, laterGroup])
        })
      )
      const read = yield* asAna.member.ImportReview({ importId })
      const byHeading = yield* ColumnsText.decodeUnknownEffect(columnsByHeading)
      expect(read.place).toEqual(DraftPlace.make({ change: 0, standing: "Open" }))
      expect(read.columnsAt).toEqual([MatchingColumns.make({ matching: 0, change: 0, columns: byHeading })])
      expect(read).toMatchObject({ own: {}, groups: [] })
    }, Effect.scoped)
  )
})

describe("ImportReview, on an import the twin holds no file for", () => {
  it.effect(
    "reads as a file of no columns: no choices, nothing to count, and no defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      AlreadyStaged | QueryError<typeof ImportReview> | CommandIdReused,
      Scope.Scope
    > {
      const { asAna } = yield* staged
      yield* asAna.server.BeginUpload({ uploadId: noFileStaged, rows: 2, pieces: 1 }).pipe(Effect.orDie)
      const receipt = yield* asAna.server
        .StageImport({
          importId: noFileStaged,
          fileName: "items.csv",
          rows: 2,
          columns: columnsByHeading
        })
        .pipe(Effect.catchTag("NotUploading", Effect.die))
      const read = yield* asAna.member.ImportReview({ importId: noFileStaged }, { atLeast: receipt.commits })
      expect(read.fileName).toBe("items.csv")
      expect(read.choices).toEqual([])
      expect(read.progress.rows).toBe(0)
    }, Effect.scoped)
  )
})

describe("ImportReview, who may read it", () => {
  it.effect(
    "a viewer of the import's organization reads it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      AlreadyStaged | QueryError<typeof ImportReview> | CommandIdReused,
      Scope.Scope
    > {
      const { clientsAs, receipt } = yield* staged
      const asPriya = yield* clientsAs(sessionAs(priya))
      const read = yield* asPriya.member.ImportReview({ importId }, { atLeast: receipt.commits })
      expect(read.place).toEqual(DraftPlace.make({ change: 0, standing: "Open" }))
    }, Effect.scoped)
  )

  it.effect(
    "another organization's member, an import never staged, and a member removed since read the same",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | ConsistencyTimeout
      | RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { asAna, clientsAs, remove, receipt } = yield* staged
      const asElena = yield* clientsAs(sessionAs(elena))
      const another = yield* answer(asElena.member.ImportReview({ importId }, { atLeast: receipt.commits }))
      expect(another).toEqual(notThere)
      expect(another).toHaveProperty("reason._tag", "MissingImport")
      const unstaged = yield* answer(asAna.member.ImportReview({ importId: neverStaged }))
      expect(unstaged).toEqual(notThere)
      yield* remove(ana)
      const removedSince = yield* answer(asAna.member.ImportReview({ importId }))
      expect(removedSince).toEqual(notThere)
    }, Effect.scoped)
  )

  it.effect(
    "nobody signed in is refused before the import is looked at",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | ConsistencyTimeout
      | RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { clientsAs } = yield* staged
      const nobody = yield* clientsAs(noSession)
      const refused = yield* answer(nobody.member.ImportReview({ importId }))
      expect(refused).toEqual({ refused: "NotSignedIn" })
    }, Effect.scoped)
  )
})

describe("ImportReview, before the rows of an act are written", () => {
  it.effect(
    "a read without the act's receipt answers as before the act, and one with it waits and answers the act",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | GroupedSince
      | DecidedSince
      | PutBackSince
      | NoLongerThere
      | UndoneSince
      | QueryError<typeof ImportReview>
      | CommandIdReused,
      Scope.Scope
    > {
      const host = yield* hostedOver({ drafts, memoryOf: manualMemoryOnTestClock })
      const { member, server } = yield* host.clientsAs(sessionAs(ana))
      yield* server.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
      yield* server
        .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })
        .pipe(Effect.catchTag("NotUploading", Effect.die))
      yield* host.drain
      const act = yield* member.DecideRow(typeRowThree)
      const waiting = yield* member
        .ImportReview({ importId }, { atLeast: act.commits })
        .pipe(Effect.forkChild({ startImmediately: true }))
      const before = yield* member.ImportReview({ importId }, { atLeast: [] })
      expect([before.decisions, before.place]).toEqual([[], DraftPlace.make({ change: 0, standing: "Open" })])
      // The read that names the act has answered nothing: it waits for the rows.
      expect(waiting.pollUnsafe()).toBeUndefined()
      yield* host.drain
      const after = yield* Fiber.join(waiting)
      expect([after.decisions, after.place]).toEqual([
        [decisionRow({ row: "row-3", flags: { edits: { name: "Hex bolt M8" } }, holds: 1, by: "ana" })],
        DraftPlace.make({ change: 1, standing: "Open" })
      ])
    }, Effect.scoped)
  )
})

/** A second matching of the import: the SKU read from the sixth column, "Bin", which no field had until now. */
const skuInBin = DraftFact.cases.Matched.make({
  matching: 1,
  change: 1,
  columns: pipe(
    matchColumns({
      table: compared.table,
      choices: [MappingChoice.make({ field: "sku", column: O.some(5), by: "Person", at: 1 })]
    }),
    fieldColumnsOf,
    ColumnsText.encodeOption,
    O.getOrThrow
  )
})

/** The facts the twin holds of the import. */
const heldFacts = (state: { readonly facts: HashMap.HashMap<string, ReadonlyArray<DraftFact>> }) =>
  state.facts.pipe(HashMap.get(importId), O.toArray, A.flatten)

/** The draft rows' twin, where the second matching is stored as soon as the review has read its facts or the file. */
const matchedBetween: Layer.Layer<DraftStore | DraftRowsMemory> = Layer.effect(
  DraftStore,
  Effect.gen(function* (): Effect.fn.Return<DraftStoreShape, never, DraftStore | DraftRowsMemory> {
    const store = yield* DraftStore
    const { ref } = yield* DraftRowsMemory
    const matchOnce = Ref.update(ref, (state) => {
      // `DraftRows` reads the facts too: what is waited for is the review's own read, once the start is written.
      const again = A.some(heldFacts(state), (fact) => DraftFact.guards.Matched(fact) && fact.matching === 1)
      if (again || !HashMap.has(state.starts, importId)) return state
      return Struct.assign(state, {
        facts: HashMap.modify(state.facts, importId, A.append(skuInBin)),
        places: HashMap.set(state.places, importId, DraftPlace.make({ change: skuInBin.change, standing: "Open" }))
      })
    })
    const facts: DraftStoreShape["facts"] = (id) => Effect.tap(store.facts(id), matchOnce)
    const compared: DraftStoreShape["compared"] = (asked) => Effect.tap(store.compared(asked), matchOnce)
    const comparedInFull: DraftStoreShape["comparedInFull"] = store.comparedInFull
    const organizationOf: DraftStoreShape["organizationOf"] = store.organizationOf
    const itemsNamed: DraftStoreShape["itemsNamed"] = store.itemsNamed
    const read: DraftStoreShape["read"] = store.read
    const unwritten: DraftStoreShape["unwritten"] = store.unwritten
    const mySteps: DraftStoreShape["mySteps"] = store.mySteps
    const undoLevel: DraftStoreShape["undoLevel"] = store.undoLevel
    const write: DraftStoreShape["write"] = store.write
    const dropExpiredUpload: DraftStoreShape["dropExpiredUpload"] = store.dropExpiredUpload
    return DraftStore.of({
      compared,
      comparedInFull,
      dropExpiredUpload,
      facts,
      itemsNamed,
      mySteps,
      organizationOf,
      read,
      undoLevel,
      unwritten,
      write
    })
  })
).pipe(Layer.provide(DraftStoreMemory), Layer.provideMerge(DraftRowsMemory.layer))

describe("ImportReview, when a matching is stored while it reads", () => {
  // Breaks when the query reads what the review is compared with before its place.
  it.effect(
    "answers the review under the matchings it read, whose cells the file still has",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const [calm, raced] = yield* Effect.forEach(
        [drafts, matchedBetween],
        Effect.fnUntraced(function* (
          over
        ): Effect.fn.Return<{ readonly read: ImportReviewRead; readonly matchings: number }, unknown, Scope.Scope> {
          const host = yield* hostedOn(over)
          const asAna = yield* host.clientsAs(sessionAs(ana))
          yield* asAna.server.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
          const receipt = yield* asAna.server
            .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })
            .pipe(Effect.catchTag("NotUploading", Effect.die))
          yield* Ref.update(host.written, (state) =>
            Struct.assign(state, {
              // The three rows with a sixth cell each, so that every row has one in the column matched later.
              compared: HashMap.set(
                state.compared,
                importId,
                Struct.assign(compared, {
                  table: StagedTable.make(
                    Struct.assign(compared.table, {
                      rows: A.map(compared.table.rows, ({ cells, rowNumber }) => ({
                        rowNumber,
                        cells: [...cells, StagedCell.make({ text: `BIN-000${rowNumber}`, shown: O.none() })]
                      }))
                    })
                  )
                })
              )
            })
          )
          const read = yield* asAna.member.ImportReview({ importId }, { atLeast: receipt.commits })
          const stored = yield* Ref.get(host.written)
          const matchings = A.filter(heldFacts(stored), DraftFact.guards.Matched)
          return { read, matchings: matchings.length }
        }, Effect.orDie),
        { concurrency: 1 }
      )
      expect([calm?.matchings, raced?.matchings]).toEqual([1, 2])
      expect(raced?.read).toEqual(calm?.read)
    }, Effect.scoped)
  )
})

/** The draft rows' twin, whose writes never finish: `DraftRows` never handles what it is given. */
const stalled: Layer.Layer<DraftStore | DraftRowsMemory> = Layer.effect(
  DraftStore,
  Effect.gen(function* (): Effect.fn.Return<DraftStoreShape, never, DraftStore> {
    const store = yield* DraftStore
    const write: DraftStoreShape["write"] = Effect.fn("DraftStore.write")(function* (): Effect.fn.Return<void> {
      return yield* Effect.never
    })
    const organizationOf: DraftStoreShape["organizationOf"] = store.organizationOf
    const facts: DraftStoreShape["facts"] = store.facts
    const compared: DraftStoreShape["compared"] = store.compared
    const comparedInFull: DraftStoreShape["comparedInFull"] = store.comparedInFull
    const itemsNamed: DraftStoreShape["itemsNamed"] = store.itemsNamed
    const read: DraftStoreShape["read"] = store.read
    const unwritten: DraftStoreShape["unwritten"] = store.unwritten
    const mySteps: DraftStoreShape["mySteps"] = store.mySteps
    const undoLevel: DraftStoreShape["undoLevel"] = store.undoLevel
    const dropExpiredUpload: DraftStoreShape["dropExpiredUpload"] = store.dropExpiredUpload
    return DraftStore.of({
      organizationOf,
      mySteps,
      undoLevel,
      facts,
      compared,
      comparedInFull,
      itemsNamed,
      read,
      unwritten,
      write,
      dropExpiredUpload
    })
  })
).pipe(Layer.provide(DraftStoreMemory), Layer.provideMerge(DraftRowsMemory.layer))

describe("ImportReview, when the rows do not come", () => {
  it.effect(
    "a read after a staging the projection never handles fails ConsistencyTimeout, the staging still committed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      AlreadyStaged | QueryError<typeof ImportReview> | CommandIdReused,
      Scope.Scope
    > {
      const host = yield* hostedOn(stalled)
      const asAna = yield* host.clientsAs(sessionAs(ana))
      yield* asAna.server.BeginUpload({ uploadId: importId, rows: 20, pieces: 1 }).pipe(Effect.orDie)
      const receipt = yield* asAna.server
        .StageImport({
          importId,
          fileName: "items.csv",
          rows: 20,
          columns: columnsByHeading
        })
        .pipe(Effect.catchTag("NotUploading", Effect.die))
      // Alchemy polls using Effect's default clock, outside the test's TestClock.
      const late = yield* Effect.acquireUseRelease(
        Effect.sync(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })),
        Effect.fnUntraced(function* (): Effect.fn.Return<unknown> {
          const read = yield* answer(asAna.member.ImportReview({ importId }, { atLeast: receipt.commits })).pipe(
            Effect.forkChild({ startImmediately: true })
          )
          yield* Effect.promise(() => vi.runAllTimersAsync())
          return yield* Fiber.join(read)
        }),
        () =>
          Effect.sync(() => {
            vi.useRealTimers()
          })
      )
      expect(late).toEqual({ refused: "ConsistencyTimeout" })
      // Without a receipt, the initial reading uses the committed staging before DraftRows has written it.
      const now = yield* asAna.member.ImportReview({ importId })
      expect(now.fileName).toBe("items.csv")
      expect(now.place).toEqual(DraftPlace.make({ change: 0, standing: "Open" }))
    }, Effect.scoped),
    { timeout: 30_000 }
  )
})
