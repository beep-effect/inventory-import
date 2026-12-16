/**
 * One real catalog on a manual memory host, with a separate in-process member client for each simulated tab.
 * Tests choose when the model delivers its recorded events to the draft projection and stream.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type { Identifier } from "@alchemy.run/domain/Aggregate"
import * as InMemory from "@alchemy.run/domain/InMemory"

import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { DraftRowsMemory, draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import { suggestionPassMemory } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { provideApi } from "@inventory/client/Api.runtime"
import { provideMember } from "@inventory/client/Member.runtime"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import type { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"

type MemberClient = Context.Service.Shape<typeof CatalogMemberApi.Client>

interface ModelWorld {
  readonly server: Context.Service.Shape<typeof CatalogServerApi.Client>
  readonly memberAs: (who: Member) => Effect.Effect<MemberClient, never, Scope.Scope>
  readonly registryAs: (who: Member) => Effect.Effect<AtomRegistry.AtomRegistry, never, Scope.Scope>
  /** A page of `who` whose requests go through `client`: a member client the test wraps, to see how it is asked. */
  readonly registryOver: (page: {
    readonly who: Member
    readonly client: MemberClient
  }) => Effect.Effect<AtomRegistry.AtomRegistry, never, Scope.Scope>
  readonly drain: Effect.Effect<void>
  /**
   * Sends `CreateItem` to the model's `Item` as the owner, under the create's own version as its command id, as a
   * confirm's writer sends it; its row is written at the next `drain`.
   */
  readonly createItem: (command: CreateItem.Command) => Effect.Effect<void>
}

/** The actor a member acts as in the model. */
const actorOf = (who: Member): Actor =>
  Actor.make({
    organizationId: who.organizationId,
    memberId: who.id,
    name: who.name,
    role: who.role,
    agent: O.none()
  })

const sessionBy = (who: Member): Context.Service.Shape<typeof Session> =>
  Session.of((effect) =>
    Effect.provideService(effect, CurrentActor, actorOf(who)).pipe(
      Effect.annotateLogs("session", "session given by a test, with no sign-in")
    )
  )

/** Open one hosted import with the file's rows available to the real review query. */
export const modelWorld = Effect.fn("ModelWorld.make")(function* (input: {
  readonly importId: ImportId
  readonly table: StagedTable
  readonly owner: Member
  readonly members: ReadonlyArray<Member>
}): Effect.fn.Return<ModelWorld, never, Scope.Scope> {
  const memory = yield* Effect.clockWith((clock) =>
    Effect.succeed(InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() }))
  )
  const drafts = yield* Layer.build(draftRowsMemory)
  yield* Ref.update(Context.get(drafts, DraftRowsMemory).ref, (state) =>
    Struct.assign(state, {
      compared: HashMap.set(state.compared, input.importId, {
        table: input.table,
        storedItems: [],
        createdIds: [],
        suggestions: []
      })
    })
  )
  const directory = Layer.sync(SessionLookup, () => {
    const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("ModelWorld.verdictOf")(function* (): Effect.fn.Return<
      never,
      NotSignedIn
    > {
      return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
    })
    const memberNow: SessionLookupShape["memberNow"] = Effect.fn("ModelWorld.memberNow")(
      function* (asked): Effect.fn.Return<O.Option<Member>> {
        return A.findFirst(input.members, (who) => who.id === asked.id && who.organizationId === asked.organizationId)
      }
    )
    const operatorOf: SessionLookupShape["operatorOf"] = noOperator
    return SessionLookup.of({ verdictOf, memberNow, operatorOf })
  })
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(suggestionPassMemory.pipe(Layer.provide(Layer.succeedContext(drafts)))),
      Layer.provide(directory),
      Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
      Layer.provide(Layer.succeedContext(drafts))
    )
  )
  const memberAs: ModelWorld["memberAs"] = (who) =>
    CatalogMemberApi.clientInProcess.pipe(Effect.provideService(Session, sessionBy(who)), Effect.provideContext(model))
  const server = yield* CatalogServerApi.clientInProcess.pipe(
    Effect.provideService(Session, sessionBy(input.owner)),
    Effect.provideContext(model)
  )
  const createItem: ModelWorld["createItem"] = Effect.fn("ModelWorld.createItem")(function* (
    command: CreateItem.Command
  ): Effect.fn.Return<void, never, Identifier<typeof Item>> {
    const items = yield* Item
    yield* items
      .send(command, { commandId: command.version })
      .pipe(Effect.orDie, Effect.provideService(CurrentActor, actorOf(input.owner)))
  }, Effect.provideContext(model))
  const registryOver: ModelWorld["registryOver"] = Effect.fn("ModelWorld.registryOver")(function* ({
    who,
    client
  }: {
    readonly who: Member
    readonly client: MemberClient
  }): Effect.fn.Return<AtomRegistry.AtomRegistry, never, Scope.Scope> {
    const api = Layer.succeedContext(Context.make(CatalogMemberApi.Client, client))
    const registry = yield* Layer.build(
      AtomRegistry.layerOptions({
        initialValues: [provideApi(api), O.some(who).pipe(Atom.make, provideMember)]
      })
    )
    return Context.get(registry, AtomRegistry.AtomRegistry)
  })
  const registryAs: ModelWorld["registryAs"] = (who) =>
    Effect.flatMap(memberAs(who), (client) => registryOver({ who, client }))
  const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf([])).pipe(Effect.orDie)
  yield* server.BeginUpload({ uploadId: input.importId, rows: input.table.rows.length, pieces: 1 }).pipe(Effect.orDie)
  yield* server
    .StageImport({
      importId: input.importId,
      fileName: input.table.fileName,
      rows: input.table.rows.length,
      columns
    })
    .pipe(Effect.orDie)
  yield* memory.control.drain
  return { server, memberAs, registryAs, registryOver, drain: memory.control.drain, createItem }
})
