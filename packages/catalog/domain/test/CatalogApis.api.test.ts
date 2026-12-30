/**
 * Exercise both catalog APIs through Session on the memory host. Each refusal must leave the commit count unchanged.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { ConsistencyTimeout } from "@alchemy.run/domain"
import type * as Api from "@alchemy.run/domain/Api"
import type { CommandIdReused } from "@alchemy.run/domain/Command"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import type { ImportNotFound, NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { NoImportThere } from "@inventory/catalog-domain/Import/Import.rejection"
import { Command as AuthorizePlanExpiry } from "@inventory/catalog-domain/Import/commands/AuthorizeConfirmPlanExpiry.command"
import { Command as EndSuggestionPass } from "@inventory/catalog-domain/Import/commands/EndSuggestionPass.command"
import { Command as ExpireSuggestionPass } from "@inventory/catalog-domain/Import/commands/ExpireSuggestionPass.command"
import type { AlreadyStaged } from "@inventory/catalog-domain/Import/commands/StageImport.command"
import { ItemsStillBeingWritten } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import { NotUploading } from "@inventory/catalog-domain/Upload/Upload.rejection"
import { AlreadyBegun } from "@inventory/catalog-domain/Upload/commands/BeginUpload.command"
import { Command as ExpireUpload } from "@inventory/catalog-domain/Upload/commands/ExpireUpload.command"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { columnsByHeading, skuInA } from "./columnTexts.ts"
import { memoryOnTestClock } from "./memory.ts"
import { told } from "./refusals.ts"
import { CatalogHandlersAnyone, noSession, sessionAs } from "./session.ts"
import { recordOf, valuesOf } from "./support.ts"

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

/** A member's client, and the server's, as a caller holds each. */
type Member = Context.Service.Shape<typeof CatalogMemberApi.Client>
type Server = Context.Service.Shape<typeof CatalogServerApi.Client>

/** A call's answer as data: what it was refused with, or that it was taken. */
const answer = <A, E>(call: Effect.Effect<A, E>): Effect.Effect<unknown> =>
  Effect.match(call, { onFailure: told, onSuccess: () => "accepted" })

/** One call of each command a member's browser may send, on the import `ana` staged. */
const memberCases: R.ReadonlyRecord<string, (client: Member) => Effect.Effect<unknown>> = {
  RecordSuggestion: (client) => answer(client.RecordSuggestion({ importId })),
  MatchColumn: (client) =>
    answer(client.MatchColumn({ importId, columns: skuInA, saw: 0, opening: 0, step: O.none() })),
  WithdrawAct: (client) => answer(client.WithdrawAct({ importId, step: "5b2f8a40-6c1d-4e7a-8f33-1a9c0d2e4b61" })),
  ReopenImport: (client) => answer(client.ReopenImport({ importId, seen: 0 })),
  DecideRow: (client) =>
    answer(
      client.DecideRow({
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
        label: "Decide",
        redoes: O.none(),
        notice: ""
      })
    ),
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

/** One call of each command only the server sends, on the same import. */
const serverCases: R.ReadonlyRecord<string, (client: Server) => Effect.Effect<unknown>> = {
  StageImport: (client) =>
    answer(client.StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })),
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
  RemoveImport: (client) => answer(client.RemoveImport({ importId, seen: 0 }))
}

const prairieKey = { organizationId: ana.organizationId, sku: "BLT-0042" }
const prairieEdit = {
  ...prairieKey,
  expect: "v1",
  values: valuesOf({ name: "Bolt, zinc", unitCost: "3", quantityOnHand: 4 }),
  aisle: "A-12"
}

/** The commands of an item the server sends, on an item of Prairie's: a take-back's removal. */
const serverItemCases: R.ReadonlyRecord<string, (client: Server) => Effect.Effect<unknown>> = {
  RemoveItem: (client) =>
    answer(
      client.RemoveItem({
        organizationId: "org_prairie",
        sku: "BLT-0042",
        after: "v1",
        importId
      })
    )
}

/** An upload `ana` began and nobody finished: what the upload's own two cases are sent on. */
const pending = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c77")

/** The two commands of an upload the server sends as the person, on the upload `ana` began. */
const serverUploadCases: R.ReadonlyRecord<string, (client: Server) => Effect.Effect<unknown>> = {
  BeginUpload: (client) => answer(client.BeginUpload({ uploadId: pending, rows: 3, pieces: 1 })),
  DiscardUpload: (client) => answer(client.DiscardUpload({ uploadId: pending }))
}

/** The tags of the commands an Api or the model holds, in one order. */
const tagsOf = (commands: ReadonlyArray<{ readonly tag: string }>): ReadonlyArray<string> =>
  A.sort(
    A.map(commands, (command) => command.tag),
    Order.String
  )

/** A client of each Api, as one session sends through it. */
type Clients = {
  readonly member: Api.ClientOf<typeof CatalogMemberApi>
  readonly server: Api.ClientOf<typeof CatalogServerApi>
}

/**
 * The model on a memory host of its own, and the record of every event a command committed. `clientsAs` builds a
 * client of each Api over it whose every call runs through `session`, as a Worker builds one per request.
 */
const hosted = Effect.gen(function* () {
  const memory = yield* memoryOnTestClock
  const model = yield* Layer.build(Catalog.layer(CatalogHandlersAnyone).pipe(Layer.provide(memory.layer)))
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
  return { clientsAs, control: memory.control, model }
})

/**
 * Sends every case as `caller`, each through the Api that serves it, after the server staged the import as `ana`, and
 * gives each one's answer and how many events were committed once it was staged and once every case had been sent.
 */
const answersOf = Effect.fnUntraced(function* (caller: Layer.Layer<Session>): Effect.fn.Return<
  {
    readonly member: Record<string, unknown>
    readonly server: Record<string, unknown>
    readonly items: Record<string, unknown>
    readonly staged: number
    readonly after: number
  },
  Effect.Error<ReturnType<Api.ClientOf<typeof CatalogServerApi>["StageImport"]>>,
  Scope.Scope
> {
  const { clientsAs, control } = yield* hosted
  const asAna = yield* clientsAs(sessionAs(ana))
  yield* asAna.server.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
  yield* asAna.server
    .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })
    .pipe(Effect.catchTag("NotUploading", Effect.die))
  const staged = control.commits.length
  const { member, server } = yield* clientsAs(caller)
  const byMember = yield* Effect.forEach(
    R.toEntries(memberCases),
    ([name, send]) => Effect.map(send(member), (said) => [name, said] as const),
    { concurrency: 1 }
  )
  const byServer = yield* Effect.forEach(
    R.toEntries(serverCases),
    ([name, send]) => Effect.map(send(server), (said) => [name, said] as const),
    { concurrency: 1 }
  )
  const ofItems = yield* Effect.forEach(
    R.toEntries(serverItemCases),
    ([name, send]) => Effect.map(send(server), (said) => [name, said] as const),
    { concurrency: 1 }
  )
  return {
    member: R.fromEntries(byMember),
    server: R.fromEntries(byServer),
    items: R.fromEntries(ofItems),
    staged,
    after: control.commits.length
  }
}, Effect.scoped)

type ServerSendError = Effect.Error<ReturnType<Server[keyof Server]>>
type ViewError = Effect.Error<ReturnType<Member["ImportStatus"]["list"]>>
type ReopenError = Effect.Error<ReturnType<Member["ReopenImport"]>>

const confirmInput = {
  importId,
  seen: 0,
  planAt: 0,
  shown: "same-digest",
  plan: "same-digest",
  planId: "confirm-1",
  created: 0,
  updated: 0,
  already: 3,
  notImported: 0
}

const stageForWrite = Effect.fnUntraced(function* (): Effect.fn.Return<
  Clients & { readonly control: Effect.Success<typeof hosted>["control"] },
  ServerSendError,
  Scope.Scope
> {
  const { clientsAs, control } = yield* hosted
  const clients = yield* clientsAs(sessionAs(ana))
  yield* clients.server.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
  yield* clients.server
    .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading }, { consistency: "strong" })
    .pipe(Effect.catchTag("NotUploading", Effect.die))
  return { ...clients, control }
})

describe("CatalogMemberApi and CatalogServerApi, served in process through Session", () => {
  it.effect(
    "only a Prairie editor can change the stored bolt through the member API",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { clientsAs, control, model } = yield* hosted
      const items = Context.get(model, Item)
      const create = CreateItem.Command.make({
        ...prairieKey,
        fields: recordOf({ sku: prairieKey.sku, name: "Bolt", unitCost: "3", quantityOnHand: 4 }),
        version: prairieEdit.expect,
        importId,
        confirm: "confirm-1",
        row: 2,
        part: 0
      })
      yield* items.send(create).pipe(
        Effect.provideService(CurrentActor, ana),
        Effect.catch(() => Effect.die(Invariant.make({ message: "Prairie could not store its test bolt" })))
      )
      const before = control.commits.length
      for (const [session, refusal] of [
        [noSession, { refused: "NotSignedIn" }],
        [sessionAs(priya), { refused: "NotPermitted", required: "editor" }],
        [sessionAs(elena), { refused: "ItemNotFound" }]
      ] as const) {
        const { member } = yield* clientsAs(session)
        const result = yield* answer(member.EditItem(prairieEdit))
        expect(result).toEqual(refusal)
        expect(control.commits.length).toBe(before)
      }
      const { member } = yield* clientsAs(sessionAs(ana))
      const accepted = yield* answer(member.EditItem(prairieEdit))
      expect(accepted).toBe("accepted")
      expect(control.commits.length).toBe(before + 1)
    }, Effect.scoped)
  )

  it("the commands are disjoint, and only the member API serves reads", () => {
    expect(tagsOf(CatalogMemberApi.commands)).toEqual(A.sort([...R.keys(memberCases), "EditItem"], Order.String))
    expect(tagsOf(CatalogServerApi.commands)).toEqual(
      A.sort([...R.keys(serverCases), ...R.keys(serverUploadCases), ...R.keys(serverItemCases)], Order.String)
    )
    expect(A.intersection(tagsOf(CatalogMemberApi.commands), tagsOf(CatalogServerApi.commands))).toEqual([])
    const served = A.dedupe(tagsOf([...CatalogMemberApi.commands, ...CatalogServerApi.commands]))
    expect(A.intersection(served, tagsOf(Item.definition.commands))).toEqual(["EditItem", "RemoveItem"])
    expect(A.intersection(tagsOf(CatalogMemberApi.commands), tagsOf(Item.definition.commands))).toEqual(["EditItem"])
    expect(served).not.toContain(AuthorizePlanExpiry.tag)
    // The end of a suggestion pass is the pass's own to send, from inside the model: neither Api serves it.
    expect(served).not.toContain(EndSuggestionPass.tag)
    // Nor the deadline of one: the model schedules it for itself, and it refuses nobody.
    expect(served).not.toContain(ExpireSuggestionPass.tag)
    // An upload's deadline is no person's to send: its command checks no permission, so no Api of a client holds it.
    expect(served).not.toContain(ExpireUpload.tag)
    expect(
      A.dedupe(
        tagsOf([
          ...CatalogMemberApi.commands,
          ...CatalogServerApi.commands,
          ...Item.definition.commands,
          AuthorizePlanExpiry,
          EndSuggestionPass,
          ExpireSuggestionPass,
          ExpireUpload
        ])
      )
    ).toEqual(tagsOf(Catalog.commands))
    // The reads are the member's view of an import's status (`ImportStatus.api.test.ts`), the count its
    // organization's Items pages follow (`ItemsSettled.api.test.ts`), an import's acts, the review its
    // Review step opens on (`ImportReview.api.test.ts`) and the member's own history (`MySteps.api.test.ts`).
    expect(A.dedupe(A.map(CatalogMemberApi.serves, (served) => served.kind))).toEqual([
      "Command",
      "View",
      "Stream",
      "Query"
    ])
    expect(A.dedupe(A.map(CatalogServerApi.serves, (served) => served.kind))).toEqual(["Command"])
  })

  it.effect(
    "a member's client has no call for a command only the server sends, and the server's has it",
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
      | CommandIdReused,
      Scope.Scope
    > {
      const { clientsAs, control } = yield* hosted
      const { member, server } = yield* clientsAs(sessionAs(ana))
      expect(A.filter(R.keys(serverCases), (name) => name in member)).toEqual([])
      expect(A.filter(R.keys(memberCases), (name) => name in server)).toEqual([])
      // @ts-expect-error a confirm is the server's to send: a member's client does not hold it
      expect(member.ConfirmImport).toBeUndefined()
      // @ts-expect-error so is a take-back
      expect(member.TakeBackImport).toBeUndefined()
      // @ts-expect-error and a removal
      expect(member.RemoveImport).toBeUndefined()
      // @ts-expect-error and a staging
      expect(member.StageImport).toBeUndefined()
      expect(member.EditItem).toBeDefined()
      // @ts-expect-error only members send edits
      expect(server.EditItem).toBeUndefined()
      expect(server.RemoveItem).toBeDefined()
      // @ts-expect-error only the server can remove an item
      expect(member.RemoveItem).toBeUndefined()
      expect(A.filter(R.keys(serverItemCases), (name) => name in member)).toEqual([])
      // Through the server's Api the staging is taken, and the session names who acts.
      yield* server.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
      yield* server
        .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })
        .pipe(Effect.catchTag("NotUploading", Effect.die))
      expect(A.filter(control.commits, (commit) => commit.aggregate === "Import")).toEqual([
        { aggregate: "Import", id: importId, index: 0 }
      ])
      // The upload's beginning, then its finish and the import's staging, recorded together.
      expect(control.commits.length).toBe(3)
      // And a member's own call reaches the same import: the match is taken.
      const matched = yield* answer(
        member.MatchColumn({ importId, columns: skuInA, saw: 0, opening: 0, step: O.none() })
      )
      expect(matched).toBe("accepted")
      expect(control.commits.length).toBe(4)
    }, Effect.scoped)
  )

  it.effect(
    "an upload's begin and cancel are refused to nobody signed in, a viewer and anyone but its starter",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { clientsAs, control } = yield* hosted
      const asAna = yield* clientsAs(sessionAs(ana))
      yield* asAna.server.BeginUpload({ uploadId: pending, rows: 3, pieces: 1 }).pipe(Effect.orDie)
      const begun = control.commits.length
      const saidTo = Effect.fnUntraced(function* (
        caller: Layer.Layer<Session>
      ): Effect.fn.Return<Record<string, unknown>, never, Scope.Scope> {
        const { server } = yield* clientsAs(caller)
        const said = yield* Effect.forEach(
          R.toEntries(serverUploadCases),
          ([name, send]) => Effect.map(send(server), (answered) => [name, answered] as const),
          { concurrency: 1 }
        )
        return R.fromEntries(said)
      })
      const seen1 = yield* saidTo(noSession)
      expect(seen1).toEqual(R.map(serverUploadCases, () => ({ refused: "NotSignedIn" })))
      const seen2 = yield* saidTo(sessionAs(priya))
      expect(seen2).toEqual(R.map(serverUploadCases, () => ({ refused: "NotPermitted", required: "editor" })))
      // Another organization's admin learns nothing of it: the id is taken, and no upload of theirs is on its way.
      const seen3 = yield* saidTo(sessionAs(elena))
      expect(seen3).toEqual({
        BeginUpload: AlreadyBegun.make({}),
        DiscardUpload: NotUploading.make({})
      })
      expect(control.commits.length).toBe(begun)
      // Its starter cancels it, once.
      const seen4 = yield* answer(asAna.server.DiscardUpload({ uploadId: pending }))
      expect(seen4).toBe("accepted")
      expect(control.commits.length).toBe(begun + 1)
      const seen5 = yield* answer(asAna.server.DiscardUpload({ uploadId: pending }))
      expect(seen5).toEqual(NotUploading.make({}))
    }, Effect.scoped)
  )

  it.effect(
    "take-back records nothing before items are written and accepts the same seen after",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ServerSendError | ViewError, Scope.Scope> {
      const { member, server, control } = yield* stageForWrite()
      yield* server.ConfirmImport(confirmInput)
      const takeBack = { importId, seen: 1, kept: 0, keptReplaced: 0 }
      const before = control.commits.length
      const refusal = yield* Effect.result(server.TakeBackImport(takeBack))
      expect(refusal).toEqual(Result.fail(ItemsStillBeingWritten.make({})))
      expect(control.commits.length).toBe(before)

      const marked = yield* server.MarkItemsWritten({
        importId,
        plan: confirmInput.planId,
        created: 0,
        updated: 0,
        skipped: []
      })
      expect(marked.commits).toHaveLength(1)
      const history = yield* member.ImportStatus.list(importId, { atLeast: marked.commits })
      expect(A.last(A.map(history.entries, (entry) => entry.event))).toEqual(
        O.some(ItemsWritten.Event.make({ plan: confirmInput.planId, created: 0, updated: 0, skipped: [] }))
      )
      yield* server.TakeBackImport(takeBack)
      expect(control.commits.length).toBe(before + 2)
    }, Effect.scoped)
  )

  it.effect(
    "resending a take-back under the same command id returns the first receipt and records one event",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ServerSendError | ViewError, Scope.Scope> {
      const { member, server, control } = yield* stageForWrite()
      yield* server.ConfirmImport(confirmInput)
      yield* server.MarkItemsWritten({ importId, plan: confirmInput.planId, created: 0, updated: 0, skipped: [] })

      const takeBack = { importId, seen: 1, kept: 0, keptReplaced: 0 }
      const options = { commandId: "take-back-first" }
      const before = control.commits.length
      const first = yield* server.TakeBackImport(takeBack, options)
      const resent = yield* server.TakeBackImport(takeBack, options)
      expect(resent).toEqual(first)
      expect(first.commits).toHaveLength(1)
      expect(control.commits.length).toBe(before + 1)

      const history = yield* member.ImportStatus.list(importId, { atLeast: first.commits })
      expect(
        A.filter(
          A.map(history.entries, (entry) => entry.event),
          ImportTakenBack.Event.is
        )
      ).toEqual([
        ImportTakenBack.Event.make({ change: 2, removed: 0, kept: 0, restored: 0, keptReplaced: 0, by: "ana" })
      ])
    }, Effect.scoped)
  )

  it.effect(
    "a repeat for the same plan under a different send id records no second completion",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ServerSendError, Scope.Scope> {
      const { server, control } = yield* stageForWrite()
      yield* server.ConfirmImport(confirmInput)
      const mark = { importId, plan: confirmInput.planId, created: 0, updated: 0, skipped: [] }
      const before = control.commits.length
      yield* server.MarkItemsWritten(mark, { commandId: "mark-first" })
      expect(control.commits.length).toBe(before + 1)
      yield* server.MarkItemsWritten(mark, { commandId: "mark-repeat" })
      expect(control.commits.length).toBe(before + 1)
    }, Effect.scoped)
  )

  it.effect(
    "after a reopen only the new confirm's own plan can mark it written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ServerSendError | ReopenError, Scope.Scope> {
      const { member, server, control } = yield* stageForWrite()
      yield* server.ConfirmImport(confirmInput)
      yield* server.MarkItemsWritten({ importId, plan: confirmInput.planId, created: 0, updated: 0, skipped: [] })
      yield* member.ReopenImport({ importId, seen: 1 })
      const nextPlan = "confirm-2"
      yield* server.ConfirmImport({ ...confirmInput, planId: nextPlan, seen: 2, planAt: 2 })

      const takeBack = { importId, seen: 3, kept: 0, keptReplaced: 0 }
      const before = control.commits.length
      yield* server.MarkItemsWritten({ importId, plan: confirmInput.planId, created: 0, updated: 0, skipped: [] })
      expect(control.commits.length).toBe(before)
      yield* server.MarkItemsWritten({ importId, plan: "never-confirmed", created: 0, updated: 0, skipped: [] })
      const refusal = yield* Effect.result(server.TakeBackImport(takeBack))
      expect(refusal).toEqual(Result.fail(ItemsStillBeingWritten.make({})))
      expect(control.commits.length).toBe(before)

      const marked = yield* server.MarkItemsWritten({ importId, plan: nextPlan, created: 0, updated: 0, skipped: [] })
      expect(marked.commits).toHaveLength(1)
      yield* server.TakeBackImport(takeBack)
    }, Effect.scoped)
  )

  it.effect(
    "the walk of the last take-back is recorded once; a repeat, an unknown take-back and a superseded one record nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ServerSendError | ReopenError, Scope.Scope> {
      const { member, server, control } = yield* stageForWrite()
      yield* server.ConfirmImport(confirmInput)
      yield* server.MarkItemsWritten({ importId, plan: confirmInput.planId, created: 0, updated: 0, skipped: [] })
      yield* server.TakeBackImport({ importId, seen: 1, kept: 0, keptReplaced: 0 })
      const walk = {
        importId,
        takeBack: 2,
        removed: 0,
        restored: 0,
        kept: 0,
        keptReplaced: 0,
        keptRows: [],
        undoneRows: []
      }
      const before = control.commits.length
      // A take-back the import never had records nothing.
      yield* server.MarkItemsTakenBack({ ...walk, takeBack: 9 })
      expect(control.commits.length).toBe(before)
      const marked = yield* server.MarkItemsTakenBack(walk, { commandId: "walk-first" })
      expect(marked.commits).toHaveLength(1)
      // The same walk again, under another send id, records nothing.
      yield* server.MarkItemsTakenBack(walk, { commandId: "walk-repeat" })
      expect(control.commits.length).toBe(before + 1)

      // Opened, confirmed and taken back again: the first take-back's walk is superseded and records nothing.
      yield* member.ReopenImport({ importId, seen: 2 })
      yield* server.ConfirmImport({ ...confirmInput, planId: "confirm-2", seen: 3, planAt: 3 })
      yield* server.MarkItemsWritten({ importId, plan: "confirm-2", created: 0, updated: 0, skipped: [] })
      yield* server.TakeBackImport({ importId, seen: 4, kept: 0, keptReplaced: 0 })
      const after = control.commits.length
      yield* server.MarkItemsTakenBack(walk, { commandId: "walk-superseded" })
      expect(control.commits.length).toBe(after)
      const last = yield* server.MarkItemsTakenBack({ ...walk, takeBack: 5 })
      expect(last.commits).toHaveLength(1)
    }, Effect.scoped)
  )

  it.effect(
    "with no session every command of either Api is refused NotSignedIn, and nothing is committed",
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
      const { member, server, items, staged, after } = yield* answersOf(noSession)
      expect(member).toEqual(R.map(memberCases, () => ({ refused: "NotSignedIn" })))
      expect(server).toEqual(R.map(serverCases, () => ({ refused: "NotSignedIn" })))
      expect(items).toEqual(R.map(serverItemCases, () => ({ refused: "NotSignedIn" })))
      expect(after).toBe(staged)
    })
  )

  it.effect(
    "a viewer is refused every command of either Api NotPermitted, naming the editor role",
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
      const { member, server, items, staged, after } = yield* answersOf(sessionAs(priya))
      expect(member).toEqual(R.map(memberCases, () => ({ refused: "NotPermitted", required: "editor" })))
      expect(server).toEqual(R.map(serverCases, () => ({ refused: "NotPermitted", required: "editor" })))
      expect(items).toEqual(R.map(serverItemCases, () => ({ refused: "NotPermitted", required: "editor" })))
      expect(after).toBe(staged)
    })
  )

  it.effect(
    "a member of another organization is answered every command of either Api as for an import that does not exist",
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
      const { member, server, items, staged, after } = yield* answersOf(sessionAs(elena))
      expect(member).toEqual(R.map(memberCases, () => ({ refused: "ImportNotFound", reason: NoImportThere })))
      expect(server).toEqual(R.map(serverCases, () => ({ refused: "ImportNotFound", reason: NoImportThere })))
      // An item of Prairie's is answered as one that is not there: a foreign admin cannot remove it.
      expect(items).toEqual(R.map(serverItemCases, () => ({ refused: "ItemNotFound" })))
      expect(after).toBe(staged)
    })
  )
})
