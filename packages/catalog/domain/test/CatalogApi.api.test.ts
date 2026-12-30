/**
 * `CatalogApi` served in process, through the `Session` middleware every command names, on the memory host: each
 * command it serves is sent by nobody, by a viewer, and by a member of another organization, and each is refused, with
 * nothing committed. Verify assumes the middleware lets every caller in and the stories provide `CurrentActor`
 * themselves, so this is where `Session` runs and where "another organization starts from nothing" is held for every
 * call a client can send. The item's four commands, which name an organization and no import, have their own cases
 * and their own refusal for another organization. Each view, stream and query it serves is asked by nobody too, by
 * every way its client reads it. Said plainly: a test of each served call, not a proof.
 *
 * The one thing not to break: the cases are the Api's own list. The no-session test walks what the Api serves, and an
 * entry with no case here fails by name, so a command or a read served later cannot join untested.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { ConsistencyTimeout } from "@alchemy.run/domain"
import type * as Api from "@alchemy.run/domain/Api"
import type { CommandIdReused } from "@alchemy.run/domain/Command"
import * as DomainHttp from "@alchemy.run/domain/Http"

import { UnknownValue } from "@beep/schema/Wire"

import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { CatalogApi } from "@inventory/catalog-domain/Catalog.api"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import type { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import {
  MatchedSince,
  NoImportThere,
  NotPermitted,
  ReviewMovedOn
} from "@inventory/catalog-domain/Import/Import.rejection"
import { NotClosed } from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import { AlreadyStaged } from "@inventory/catalog-domain/Import/commands/StageImport.command"
import { NotImported } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import { CreatedOn } from "@inventory/catalog-domain/Item/values/CreatedOn.value"
import { NotYourStep } from "@inventory/catalog-domain/Review/Review.rejection"
import { NotUploading } from "@inventory/catalog-domain/Upload/Upload.rejection"
import { AlreadyBegun } from "@inventory/catalog-domain/Upload/commands/BeginUpload.command"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { columnsByHeading, skuInA } from "./columnTexts.ts"
import { memoryOnTestClock } from "./memory.ts"
import { told } from "./refusals.ts"
import { CatalogHandlersAnyone, noSession, sessionAs } from "./session.ts"
import { recordOf, valuesOf } from "./support.ts"

it("keeps the catalog request context key", () => {
  expect(CurrentActor.key).toBe("@inventory/catalog-domain/Actor/CurrentActor")
})

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
const row = RowId.make("row-2")
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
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

/** The client of `CatalogApi`, as a caller holds it. */
type Client = Context.Service.Shape<typeof CatalogApi.Client>

/** A call's answer as data: what it was refused with, or that it was taken. */
const answer = <A, E>(call: Effect.Effect<A, E>): Effect.Effect<unknown> =>
  Effect.match(call, { onFailure: told, onSuccess: (receipt) => ({ accepted: receipt }) })

/** One decision on a row, as it is sent in process and over HTTP: the redo and the notice may be left out. */
const decided = {
  importId,
  row,
  step: "s1",
  sawGroup: 0,
  covered: false,
  asItReads: false,
  opening: 0,
  saw: 0,
  sawUndone: 0,
  flags: '{"out":true}',
  madeOn: 0,
  label: "Decide"
}

/**
 * One call of each command the Api serves, on the import `ana` staged, sent in this order. They are not all valid as
 * written: from an editor of Prairie most are refused by the import's state (staged already, moved on, not closed),
 * and only the first match, the withdrawal and the suggestion are taken. So a test of who sends them compares each refusal exactly,
 * by its tag and its fields, never "refused or not"; the editor's own answers are held below, so a case that starts
 * being refused for who sends it fails by name.
 */
const cases: R.ReadonlyRecord<string, (client: Client) => Effect.Effect<unknown>> = {
  StageImport: (client) =>
    answer(client.StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })),
  MatchColumn: (client) =>
    answer(client.MatchColumn({ importId, columns: skuInA, saw: 0, opening: 0, step: O.none() })),
  WithdrawAct: (client) => answer(client.WithdrawAct({ importId, step: "5b2f8a40-6c1d-4e7a-8f33-1a9c0d2e4b61" })),
  RecordSuggestion: (client) => answer(client.RecordSuggestion({ importId })),
  EndSuggestionPass: (client) => answer(client.EndSuggestionPass({ importId, pass: 1, opening: 0, outcome: "" })),
  ConfirmImport: (client) =>
    answer(
      client.ConfirmImport({
        importId,
        seen: 0,
        planAt: 0,
        shown: "plan",
        plan: "plan",
        planId: "confirm-1",
        created: 3,
        updated: 0,
        already: 0,
        notImported: 0
      })
    ),
  AuthorizeConfirmPlanExpiry: (client) =>
    answer(
      client.AuthorizeConfirmPlanExpiry({
        importId,
        plan: ConfirmId.make("00000000-0000-4000-8000-000000000025")
      })
    ),
  MarkItemsWritten: (client) =>
    answer(client.MarkItemsWritten({ importId, plan: "confirm-1", created: 0, updated: 0, skipped: [] })),
  TakeBackImport: (client) => answer(client.TakeBackImport({ importId, seen: 0, kept: 0, keptReplaced: 0 })),
  MarkItemsTakenBack: (client) =>
    answer(
      client.MarkItemsTakenBack({
        importId,
        takeBack: 0,
        removed: 0,
        restored: 0,
        kept: 0,
        keptReplaced: 0,
        keptRows: [],
        undoneRows: []
      })
    ),
  ReopenImport: (client) => answer(client.ReopenImport({ importId, seen: 0 })),
  RemoveImport: (client) => answer(client.RemoveImport({ importId, seen: 0 })),
  DecideRow: (client) => answer(client.DecideRow({ ...decided, redoes: O.none(), notice: "" })),
  UndoRowStep: (client) =>
    answer(
      client.UndoRowStep({
        importId,
        row,
        undo: 1,
        step: "s2",
        sawGroup: 0,
        covered: false,
        madeOn: 0,
        sawUndone: 0,
        opening: 0,
        next: noLevel,
        below: ""
      })
    ),
  DecideGroup: (client) =>
    answer(
      client.DecideGroup({
        importId,
        step: "g1",
        opening: 0,
        seen: 0,
        madeOn: 0,
        patch: '[{"kind":"accept","column":"unitCost","lift":false}]',
        rows: '[["row-2","row-3"]]',
        count: 2,
        label: "2 fixes accepted",
        redoes: O.none(),
        notice: ""
      })
    ),
  UndoGroup: (client) => answer(client.UndoGroup({ importId, step: "g1", undo: 1, opening: 0, seen: 0 }))
}

/** The item every case below names: one SKU of Prairie's. */
const bolt = { organizationId: "org_prairie", sku: "BLT-0042" }
const original = recordOf({ sku: bolt.sku, name: "Bolt", unitCost: "2", quantityOnHand: 4 })

/**
 * One call of each command of the item, sent in this order after the import's cases. From an editor of Prairie each
 * is taken: the create makes version `v1`, the replace names it and makes `v2`, the restore names `v2` and puts `v1`
 * back, the edit names `v1` and gets a fresh version, and the removal names `v1`, which the item is no longer on, so it is
 * accepted and keeps the item.
 */
const itemCases: R.ReadonlyRecord<string, (client: Client) => Effect.Effect<unknown>> = {
  CreateItem: (client) =>
    answer(
      client.CreateItem({
        ...bolt,
        fields: original,
        version: "v1",
        importId,
        confirm: "confirm-1",
        row: 2,
        part: 0,
        aisle: "",
        createdOn: CreatedOn.cases.AtCommit.make({})
      })
    ),
  ReplaceItem: (client) =>
    answer(
      client.ReplaceItem({
        ...bolt,
        expect: "v1",
        fields: recordOf({ sku: bolt.sku, name: "Bolt", unitCost: "3", quantityOnHand: 4 }),
        version: "v2",
        importId,
        confirm: "confirm-2"
      })
    ),
  RestoreItem: (client) =>
    answer(client.RestoreItem({ ...bolt, after: "v2", fields: original, version: "v1", importId })),
  EditItem: (client) =>
    answer(
      client.EditItem({
        ...bolt,
        expect: "v1",
        values: valuesOf({ name: "Bolt, zinc", unitCost: "3", quantityOnHand: 4 }),
        aisle: "A-12"
      })
    ),
  RemoveItem: (client) => answer(client.RemoveItem({ ...bolt, after: "v1", importId }))
}

/** An upload `ana` began and nobody finished: what the upload's own two cases are sent on. */
const pending = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c77")

/** The two commands of an upload a person sends, on the upload `ana` began. */
const uploadCases: R.ReadonlyRecord<string, (client: Client) => Effect.Effect<unknown>> = {
  BeginUpload: (client) => answer(client.BeginUpload({ uploadId: pending, rows: 3, pieces: 1 })),
  DiscardUpload: (client) => answer(client.DiscardUpload({ uploadId: pending }))
}

/** The command an upload's deadline sends: no person's, so it has no case of who sends it. */
const deadlineCommand = "ExpireUpload"

/** The command a suggestion pass's deadline sends: it is refused only with no session, and has a test of its own below. */
const passDeadlineCommand = "ExpireSuggestionPass"

/** What a live read says first: its first frame, or what refused it. */
const firstOf = <A, E>(frames: Stream.Stream<A, E>): Effect.Effect<unknown> =>
  answer(frames.pipe(Stream.take(1), Stream.runDrain))

/** The calls a case sends: never none, so no case is refused by having asked nothing. */
type Calls = (client: Client) => A.NonEmptyReadonlyArray<Effect.Effect<unknown>>

/**
 * Every way a client asks for each read the Api serves, on the import `ana` staged, or on its organization where that
 * is the read's key: a view's five, a stream's four and a query's one. What a signed-in member is answered is each read's
 * own file (`ImportReview.api.test.ts` and the like).
 */
const readCases: R.ReadonlyRecord<string, Calls> = {
  ImportStatus: ({ ImportStatus: view }) => [
    answer(view.get(importId)),
    answer(view.snapshot(importId)),
    answer(view.list(importId)),
    firstOf(view.watch(importId)),
    firstOf(view.events(importId))
  ],
  // Nothing has settled there yet: `events` still says first that it is caught up, so no read here waits.
  ItemsSettled: ({ ItemsSettled: view }) => [
    answer(view.get(ana.organizationId)),
    answer(view.snapshot(ana.organizationId)),
    answer(view.list(ana.organizationId)),
    firstOf(view.watch(ana.organizationId)),
    firstOf(view.events(ana.organizationId))
  ],
  ImportActs: ({ ImportActs: stream }) => [
    answer(stream.peek(importId)),
    answer(stream.list(importId)),
    firstOf(stream.watch(importId)),
    firstOf(stream.events(importId))
  ],
  ImportHistory: ({ ImportHistory: stream }) => [
    answer(stream.peek(importId)),
    answer(stream.list(importId)),
    firstOf(stream.watch(importId)),
    firstOf(stream.events(importId))
  ],
  ImportReview: (client) => [answer(client.ImportReview({ importId }))],
  ImportReviewItems: (client) => [answer(client.ImportReviewItems({ importId }))],
  MySteps: (client) => [answer(client.MySteps({ importId }))],
  MyStepUnder: (client) => [answer(client.MyStepUnder({ importId, change: 1 }))],
  ImportResultCounts: (client) => [answer(client.ImportResultCounts({ importId }))],
  ImportOutcomes: (client) => [answer(client.ImportOutcomes({ importId }))],
  TakeBackPreview: (client) => [answer(client.TakeBackPreview({ importId }))],
  ItemsPage: (client) => [
    answer(
      client.ItemsPage(
        ItemQuery.make({ page: 1, perPage: 50, sorting: [], filters: [], joinOperator: "and", search: "" })
      )
    )
  ],
  ItemFacets: (client) => [answer(client.ItemFacets({}))],
  ItemsBySku: (client) => [answer(client.ItemsBySku({}))],
  PastImports: (client) => [answer(client.PastImports({}))],
  ImportChanges: (client) => [answer(client.ImportChanges({}))]
}

/** A command's one call as the calls of a case. */
const sentOnce =
  (send: (client: Client) => Effect.Effect<unknown>): Calls =>
  (client) => [send(client)]

/** The calls of every entry the Api serves, by the entry's name. */
const everyCase: R.ReadonlyRecord<string, Calls> = {
  ...R.map(cases, sentOnce),
  ...R.map(itemCases, sentOnce),
  ...R.map(uploadCases, sentOnce),
  [deadlineCommand]: (client) => [answer(client.ExpireUpload({ uploadId: pending }))],
  [passDeadlineCommand]: (client) => [answer(client.ExpireSuggestionPass({ importId, pass: 1, outcome: "" }))],
  ...readCases
}

/** The name of an entry an Api serves: a command's tag, a view's, stream's or query's name. */
const nameOf = Match.type<Api.Servable>().pipe(
  Match.discriminatorsExhaustive("kind")({
    Command: (entry) => entry.tag,
    View: (entry) => entry.viewName,
    Stream: (entry) => entry.streamName,
    Query: (entry) => entry.queryName
  })
)

/**
 * The model on a memory host of its own, and the record of every event a command committed. `clientAs` builds a client
 * of `CatalogApi` over it whose every call runs through `session`, as a Worker builds one per request. `servedAs` is
 * what serves the Api that way: the session and the model.
 */
const hosted = Effect.gen(function* () {
  const memory = yield* memoryOnTestClock
  const model = yield* Layer.build(Catalog.layer(CatalogHandlersAnyone).pipe(Layer.provide(memory.layer)))
  const servedAs = (session: Layer.Layer<Session>) => Layer.merge(session, Layer.succeedContext(model))
  const clientAs = (session: Layer.Layer<Session>) =>
    CatalogApi.layerClientInProcess.pipe(
      Layer.provide(servedAs(session)),
      Layer.build,
      Effect.map(Context.get(CatalogApi.Client))
    )
  return { clientAs, servedAs, control: memory.control }
})

/**
 * Sends every case as `caller`, after `ana` staged the import, and gives each one's answer and how many events were
 * committed once `ana` had staged and once every case had been sent.
 */
const answersOf = Effect.fnUntraced(function* (caller: Layer.Layer<Session>): Effect.fn.Return<
  {
    readonly answers: Record<string, unknown>
    readonly items: Record<string, unknown>
    readonly staged: number
    readonly after: number
  },
  Effect.Error<ReturnType<Client["StageImport"]>>,
  Scope.Scope
> {
  const { clientAs, control } = yield* hosted
  const asAna = yield* clientAs(sessionAs(ana))
  yield* asAna.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
  yield* asAna
    .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })
    .pipe(Effect.catchTag("NotUploading", Effect.die))
  const staged = control.commits.length
  const client = yield* clientAs(caller)
  const answers = yield* Effect.forEach(
    R.toEntries(cases),
    ([name, send]) => Effect.map(send(client), (said) => [name, said] as const),
    { concurrency: 1 }
  )
  const items = yield* Effect.forEach(
    R.toEntries(itemCases),
    ([name, send]) => Effect.map(send(client), (said) => [name, said] as const),
    { concurrency: 1 }
  )
  return { answers: R.fromEntries(answers), items: R.fromEntries(items), staged, after: control.commits.length }
}, Effect.scoped)

/**
 * The refusals the import's state answers an editor's calls with, each under the name a test reads it by. A refusal is
 * told apart by its own class, never by its tag.
 */
const byState = [
  ["AlreadyStaged", AlreadyStaged],
  ["ReviewMovedOn", ReviewMovedOn],
  ["NotImported", NotImported],
  ["NotClosed", NotClosed],
  ["MatchedSince", MatchedSince],
  ["NotYourStep", NotYourStep]
] as const

/** A call's answer by its name alone: who it was refused to, the import's state that refused it, or "accepted". */
const named = (said: unknown): string =>
  S.is(S.Struct({ refused: S.String }))(said)
    ? said.refused
    : O.match(
        A.findFirst(byState, ([, refusal]) => S.is(refusal)(said)),
        {
          onSome: ([name]) => name,
          onNone: () => (S.is(S.Struct({ accepted: S.Unknown }))(said) ? "accepted" : "something else")
        }
      )

/** What each call of the entry `name` answered `client`, named; an entry with no case fails by its name. */
const answeredTo = Effect.fnUntraced(function* ({
  name,
  client
}: {
  readonly name: string
  readonly client: Client
}): Effect.fn.Return<{ readonly name: string; readonly answers: ReadonlyArray<string> }> {
  const calls = yield* R.get(everyCase, name).pipe(
    Effect.fromOption,
    Effect.mapError(() => Invariant.make({ message: `the Api serves ${name}, which has no case here` })),
    Effect.orDie
  )
  const answers = yield* Effect.forEach(calls(client), (call) => Effect.map(call, named), { concurrency: 1 })
  return { name, answers }
})

/**
 * Only the host indexes ownership through CatalogRecords. MailOnConfirm and TellTheChannelWhenWritten read
 * ImportNoticeRecipient.
 * Neither view has a session check, so neither may be exposed to a client.
 */
const viewsNoClientReads = ["CatalogRecords", "ImportNoticeRecipient"]

describe("CatalogApi, served in process through Session", () => {
  it("has a case for every entry it serves, and no case for one it does not", () => {
    expect(A.sort([...R.keys(everyCase), ...viewsNoClientReads], Order.String)).toEqual(
      A.sort(A.map(CatalogApi.serves, nameOf), Order.String)
    )
  })

  it("gives no client a view that only the host or a policy reads", () => {
    const given = A.map([...CatalogMemberApi.serves, ...CatalogServerApi.serves], nameOf)
    expect(A.intersection(viewsNoClientReads, given)).toEqual([])
  })

  it.effect(
    "a pass's deadline is refused only with no session: a viewer, another organization and an editor are answered, and the import can still be asked",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<Client["StageImport"]>>,
      Scope.Scope
    > {
      const { clientAs } = yield* hosted
      const asAna = yield* clientAs(sessionAs(ana))
      yield* asAna.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
      yield* asAna
        .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })
        .pipe(Effect.catchTag("NotUploading", Effect.die))
      const said = yield* Effect.forEach(
        [noSession, sessionAs(priya), sessionAs(elena), sessionAs(ana)],
        (session) =>
          clientAs(session).pipe(
            Effect.flatMap((client) => answer(client.ExpireSuggestionPass({ importId, pass: 1, outcome: "" }))),
            Effect.map(named)
          ),
        { concurrency: 1 }
      )
      // No pass runs on the import, so each deadline that is answered records nothing: the next press is taken.
      expect(said).toEqual(["NotSignedIn", "accepted", "accepted", "accepted"])
      const pressed = yield* answer(asAna.RecordSuggestion({ importId }))
      expect(named(pressed)).toBe("accepted")
    }, Effect.scoped)
  )

  it.effect(
    "an editor of the import's organization stages it: the session names who acts",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<Client["StageImport"]>>,
      Scope.Scope
    > {
      const { clientAs, control } = yield* hosted
      const client = yield* clientAs(sessionAs(ana))
      yield* client.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
      yield* client
        .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })
        .pipe(Effect.catchTag("NotUploading", Effect.die))
      // The upload's beginning, then its finish and the import's staging, recorded together.
      expect(A.filter(control.commits, (commit) => commit.aggregate === "Import")).toEqual([
        { aggregate: "Import", id: importId, index: 0 }
      ])
      expect(A.filter(control.commits, (commit) => commit.aggregate === "Upload")).toEqual([
        { aggregate: "Upload", id: importId, index: 0 },
        { aggregate: "Upload", id: importId, index: 1 }
      ])
    }, Effect.scoped)
  )

  it.effect(
    "an upload's begin and cancel are refused to nobody, a viewer and anyone but its starter; its deadline asks no one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { clientAs, control } = yield* hosted
      const asAna = yield* clientAs(sessionAs(ana))
      yield* asAna.BeginUpload({ uploadId: pending, rows: 3, pieces: 1 }).pipe(Effect.orDie)
      const begun = control.commits.length
      const saidTo = Effect.fnUntraced(function* (
        caller: Layer.Layer<Session>
      ): Effect.fn.Return<Record<string, unknown>, never, Scope.Scope> {
        const client = yield* clientAs(caller)
        const said = yield* Effect.forEach(
          R.toEntries(uploadCases),
          ([name, send]) => Effect.map(send(client), (answered) => [name, answered] as const),
          { concurrency: 1 }
        )
        return R.fromEntries(said)
      })
      const seen1 = yield* saidTo(noSession)
      expect(seen1).toEqual(R.map(uploadCases, () => ({ refused: "NotSignedIn" })))
      const seen2 = yield* saidTo(sessionAs(priya))
      expect(seen2).toEqual(R.map(uploadCases, () => ({ refused: "NotPermitted", required: "editor" })))
      // Another organization's admin learns nothing of it: the id is taken, and no upload of theirs is on its way.
      const seen3 = yield* saidTo(sessionAs(elena))
      expect(seen3).toEqual({
        BeginUpload: AlreadyBegun.make({}),
        DiscardUpload: NotUploading.make({})
      })
      expect(control.commits.length).toBe(begun)
      // The deadline's command checks no permission and names no one, which is why no hosted Api serves it.
      const nobody = yield* clientAs(noSession)
      yield* nobody.ExpireUpload({ uploadId: pending }).pipe(Effect.orDie)
      expect(control.commits.length).toBe(begun + 1)
      const seen4 = yield* answer(asAna.DiscardUpload({ uploadId: pending }))
      expect(seen4).toEqual(NotUploading.make({}))
    }, Effect.scoped)
  )

  // The same calls from an editor of Prairie: each is answered by the import's state, and none by who sends it, so
  // the three tests after this one say something about the sender and not about the calls.
  it.effect(
    "an editor of Prairie is answered every case by the import's state, never as the sender",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | NotUploading
      | ConsistencyTimeout
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused
    > {
      const { answers, items } = yield* answersOf(sessionAs(ana))
      // Each of the item's five is taken, in turn: created, replaced, restored, edited, and a removal that keeps it.
      expect(R.map(items, named)).toEqual(R.map(itemCases, () => "accepted"))
      expect(R.map(answers, named)).toEqual({
        StageImport: "AlreadyStaged",
        MatchColumn: "accepted",
        WithdrawAct: "accepted",
        RecordSuggestion: "accepted",
        EndSuggestionPass: "accepted",
        ConfirmImport: "ReviewMovedOn",
        AuthorizeConfirmPlanExpiry: "accepted",
        MarkItemsWritten: "accepted",
        TakeBackImport: "NotImported",
        MarkItemsTakenBack: "accepted",
        ReopenImport: "NotClosed",
        RemoveImport: "ReviewMovedOn",
        DecideRow: "MatchedSince",
        UndoRowStep: "NotYourStep",
        DecideGroup: "ReviewMovedOn",
        UndoGroup: "NotYourStep"
      })
    })
  )

  it.effect(
    "with no session every command is refused NotSignedIn, and nothing is committed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | NotUploading
      | ConsistencyTimeout
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused
    > {
      const { answers, items, staged, after } = yield* answersOf(noSession)
      expect(answers).toEqual(R.map(cases, () => ({ refused: "NotSignedIn" })))
      expect(items).toEqual(R.map(itemCases, () => ({ refused: "NotSignedIn" })))
      expect(after).toBe(staged)
    })
  )

  // Nothing is staged or begun first: a block without `Session` in front of it answers by its own rules, never this.
  // The views no client reads are left out: they ask for no session, and the test above holds that no client is given one.
  it.effect(
    "with no session every entry the Api serves is refused NotSignedIn, but an upload's deadline and the views only the host or a policy reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { clientAs, control } = yield* hosted
      const nobody = yield* clientAs(noSession)
      const said = yield* Effect.forEach(
        A.difference(A.map(CatalogApi.serves, nameOf), viewsNoClientReads),
        (name) => answeredTo({ name, client: nobody }),
        { concurrency: 1 }
      )
      // The deadline's command checks no permission and names no one, which is why no hosted Api serves it.
      expect(A.filter(said, ({ answers }) => A.some(answers, (one) => one !== "NotSignedIn"))).toEqual([
        { name: deadlineCommand, answers: ["accepted"] }
      ])
      expect(control.commits).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "a member who is signed in is refused none of those reads as nobody",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<Client["StageImport"]>>,
      Scope.Scope
    > {
      const { clientAs } = yield* hosted
      const asAna = yield* clientAs(sessionAs(ana))
      yield* asAna.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
      yield* asAna
        .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })
        .pipe(Effect.catchTag("NotUploading", Effect.die))
      const said = yield* Effect.forEach(R.keys(readCases), (name) => answeredTo({ name, client: asAna }), {
        concurrency: 1
      })
      expect(A.filter(said, ({ answers }) => A.contains(answers, "NotSignedIn"))).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "a viewer is refused every command NotPermitted, naming the editor role, and nothing is committed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | NotUploading
      | ConsistencyTimeout
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused
    > {
      const { answers, items, staged, after } = yield* answersOf(sessionAs(priya))
      expect(answers).toEqual(R.map(cases, () => ({ refused: "NotPermitted", required: "editor" })))
      expect(items).toEqual(R.map(itemCases, () => ({ refused: "NotPermitted", required: "editor" })))
      expect(after).toBe(staged)
    })
  )

  it.effect(
    "a viewer's DecideRow published over HTTP answers 403 with the refusal it declares, and nothing is committed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<Client["StageImport"]>>,
      Scope.Scope
    > {
      const { clientAs, servedAs, control } = yield* hosted
      const asAna = yield* clientAs(sessionAs(ana))
      yield* asAna.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
      yield* asAna
        .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })
        .pipe(Effect.catchTag("NotUploading", Effect.die))
      const staged = control.commits.length
      const published = DomainHttp.toHttpApi(CatalogApi, { expose: ["DecideRow"] })
      const mounted = HttpApiBuilder.layer(published.api).pipe(
        Layer.provide(published.layer),
        Layer.provide(HttpServer.layerServices),
        Layer.provide(servedAs(sessionAs(priya)))
      )
      const body = yield* UnknownValue.FromJson.encodeEffect({ input: decided }).pipe(Effect.orDie)
      const refused = yield* Effect.acquireUseRelease(
        Effect.sync(() => HttpRouter.toWebHandler(mounted, { disableLogger: true })),
        Effect.fnUntraced(function* ({ handler }): Effect.fn.Return<{
          readonly status: number
          readonly said: unknown
        }> {
          const response = yield* Effect.promise(() =>
            handler(
              new Request("http://localhost/DecideRow", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body
              })
            )
          )
          const said: unknown = yield* Effect.promise(() => response.json())
          return { status: response.status, said }
        }),
        ({ dispose }) => Effect.promise(() => dispose())
      )
      const declared = yield* NotPermitted.encodeEffect(NotPermitted.make({ required: "editor" })).pipe(Effect.orDie)
      expect(refused).toEqual({ status: 403, said: declared })
      expect(control.commits.length).toBe(staged)
    }, Effect.scoped)
  )

  it.effect(
    "a member of another organization is answered every command as for an import that does not exist, and nothing is committed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | NotUploading
      | ConsistencyTimeout
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused
    > {
      const { answers, items, staged, after } = yield* answersOf(sessionAs(elena))
      expect(answers).toEqual(R.map(cases, () => ({ refused: "ImportNotFound", reason: NoImportThere })))
      // An item of Prairie's is answered as one that is not there, the create included.
      expect(items).toEqual(R.map(itemCases, () => ({ refused: "ItemNotFound" })))
      expect(after).toBe(staged)
    })
  )
})
