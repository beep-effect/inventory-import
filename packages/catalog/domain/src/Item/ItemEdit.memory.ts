/**
 * Member saves against the same projection the Items page reads. A captured version lets a test hold an
 * open tab across a competing edit or removal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { Identifier } from "@alchemy.run/domain/Aggregate"
import type { ClientOf } from "@alchemy.run/domain/Api"
import * as InMemory from "@alchemy.run/domain/InMemory"

import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemPageRow } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant, ownValue } from "@inventory/kernel/Invariant"
import type { SessionLookup } from "@inventory/kernel/SessionLookup"

import { Actor, CurrentActor } from "../Actor/Actor.context.ts"
import type { Session } from "../Actor/Session.middleware.ts"
import { Catalog, CatalogHandlers } from "../Catalog.model.ts"
import { CatalogMemberApi } from "../CatalogMember.api.ts"
import { ConfirmPlanStoreMemory } from "../Confirm/ConfirmPlanStore.memory.ts"
import { draftRowsMemory } from "../Draft/DraftStore.memory.ts"
import { importResultsMemory } from "../Draft/ImportResultStore.memory.ts"
import { suggestionPassTwins } from "../Suggestion/SuggestionPass.memory.ts"
import type { HeldItems } from "./HeldItems.port.ts"
import { Item } from "./Item.aggregate.ts"
import { commandAisle } from "./ItemEdit.rules.ts"
import type { ItemPages } from "./ItemPages.port.ts"
import type { ItemRowStore } from "./ItemRowStore.port.ts"
import * as CreateItem from "./commands/CreateItem.command.ts"
import * as RemoveItem from "./commands/RemoveItem.command.ts"
import { CreateVersion } from "./values/CreateVersion.value.ts"
import { CreatedOn } from "./values/CreatedOn.value.ts"
import { ItemValues } from "./values/ItemValues.value.ts"

type Client = ClientOf<typeof CatalogMemberApi>
type Receipt = Effect.Success<ReturnType<Client["EditItem"]>>

/** Read the version with the row, then read through the write before returning to a legacy-table assertion.
 *
 * @category constructors
 */
export const memberEdits = ({
  member,
  headers,
  organizationId
}: {
  readonly organizationId: string
  readonly member: Client
  readonly headers: R.ReadonlyRecord<string, string>
}) => {
  const read = ({ sku, atLeast }: { readonly sku: string; readonly atLeast: Receipt["commits"] }) =>
    member
      .ItemsPage(
        ItemQuery.make({
          page: 1,
          perPage: 10,
          sorting: [],
          filters: [ItemFilter.make({ id: "sku", value: sku, variant: "text", operator: "eq" })],
          joinOperator: "and",
          search: ""
        }),
        { headers, atLeast }
      )
      .pipe(
        Effect.flatMap((page) =>
          A.findFirst(page.data, (row) => row.sku === sku).pipe(O.filter(ItemPageRow.is), Effect.fromOption)
        )
      )
  const current = (sku: string) => read({ sku, atLeast: [] })
  const send = Effect.fn("test.send")(function* ({
    edit,
    expect
  }: {
    readonly edit: ItemEdit
    readonly expect: string
  }): Effect.fn.Return<
    ItemPageRow,
    S.SchemaError | Effect.Error<ReturnType<Client["EditItem"]>> | Effect.Error<ReturnType<typeof read>>
  > {
    const values = yield* ItemValues.FromJson.encodeEffect(ItemValues.make(edit))
    const aisle = yield* commandAisle(edit.aisleLabel)
    const receipt = yield* member.EditItem(
      { organizationId, sku: skuKey(edit), expect, values, aisle },
      { commandId: SecureRandom.uuidV4Unsafe(), headers }
    )
    return yield* read({ sku: edit.sku, atLeast: receipt.commits })
  })
  const save = (edit: ItemEdit) => current(edit.sku).pipe(Effect.flatMap((row) => send({ edit, expect: row.version })))
  return { current, send, save }
}

type Ports = HeldItems | ItemPages | ItemRowStore

/** An item an import stored, with the confirm's row that stored it and the member who confirmed. */
type Imported = Pick<CreateItem.Command, "importId" | "confirm" | "row" | "part"> & {
  readonly item: StoredItem
  readonly organizationId: OrganizationId
  readonly createdById: MemberId
}

/** An item of the Items page to take out of the model, as the take-back of its import would. */
type Removal = Pick<Imported, "importId" | "createdById"> & { readonly row: ItemPageRow }

type ImportedEdits = ReturnType<typeof memberEdits> & {
  readonly create: (items: ReadonlyArray<Imported>) => Effect.Effect<void>
  readonly remove: (removal: Removal) => Effect.Effect<void>
}

const editorOf = (input: Pick<Actor, "organizationId" | "memberId" | "name">) =>
  Actor.make({ ...input, role: "editor", agent: O.none() })

/** Create an imported item in the model as the member who confirmed it, on the date it was stored.
 *
 * @category constructors
 */
export const createImported = Effect.fn("test.createImported")(function* ({
  item,
  organizationId,
  createdById,
  importId,
  confirm,
  row,
  part
}: Imported): Effect.fn.Return<void, never, Identifier<typeof Item>> {
  const items = yield* Item
  const actor = editorOf({ organizationId, memberId: createdById, name: item.createdBy })
  yield* Effect.all(
    {
      version: CreateVersion.encodeUnknownEffect({ confirm, row, part }),
      fields: ItemFields.WriteFromJson.encodeEffect(fieldsOf(item)),
      aisle: commandAisle(item.aisleLabel)
    },
    { concurrency: 1 }
  ).pipe(
    ownValue("createImported: the item could not be encoded"),
    Effect.flatMap((encoded) =>
      items.send(
        CreateItem.Command.make({
          ...encoded,
          organizationId,
          sku: skuKey(item),
          importId,
          confirm,
          row,
          part,
          createdOn: CreatedOn.cases.On.make({ at: item.createdAt })
        }),
        { commandId: `fixture/${item.id}` }
      )
    ),
    Effect.provideService(CurrentActor, actor),
    // A fixture's own command refused is a broken fixture, never a refusal a test asks about.
    Effect.catchTag(["CommandIdReused", "ItemNotFound", "NotPermitted"], () =>
      Effect.die(Invariant.make({ message: "createImported: the model refused the item" }))
    )
  )
})

/** Create the imported items in the model and run the real catalog projections against the given stores.
 *
 * @category constructors
 */
export const importedEdits = Effect.fn("test.importedEdits")(function* ({
  session,
  lookup,
  organizationId,
  imported
}: {
  readonly session: Layer.Layer<Session>
  readonly lookup: Layer.Layer<SessionLookup>
  readonly organizationId: OrganizationId
  readonly imported: ReadonlyArray<Imported>
}): Effect.fn.Return<ImportedEdits, never, Ports | Scope.Scope> {
  const memory = yield* Effect.clockWith((clock) =>
    Effect.succeed(InMemory.make({ now: () => clock.currentTimeMillisUnsafe() }))
  )
  const ports = yield* Effect.context<Ports>()
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(suggestionPassTwins),
      Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provide(lookup),
      Layer.provide(Layer.succeedContext(ports)),
      Layer.provide(draftRowsMemory)
    )
  )
  const written = Effect.yieldNow.pipe(
    Effect.andThen(memory.control.idle),
    Effect.repeat({ until: (idle) => idle }),
    Effect.asVoid
  )
  const create = Effect.fn("test.create")(function* (items: ReadonlyArray<Imported>): Effect.fn.Return<void> {
    yield* Effect.forEach(items, createImported, { concurrency: 16, discard: true }).pipe(Effect.provideContext(model))
    yield* written
  })
  const remove = Effect.fn("test.remove")(function* ({ row, importId, createdById }: Removal): Effect.fn.Return<void> {
    const items = Context.get(model, Item)
    const actor = editorOf({ organizationId, memberId: createdById, name: row.createdBy })
    yield* items
      .send(RemoveItem.Command.make({ organizationId, sku: skuKey(row), after: row.version, importId }), {
        commandId: `fixture-removal/${row.id}`
      })
      .pipe(
        Effect.provideService(CurrentActor, actor),
        Effect.catchTag(["CommandIdReused", "ItemNotFound", "NotPermitted"], () =>
          Effect.die(Invariant.make({ message: "importedEdits: the model refused the removal" }))
        )
      )
    yield* written
  })
  yield* create(imported)
  const client = yield* Layer.build(
    CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(session), Layer.provide(Layer.succeedContext(model)))
  )
  const edits = memberEdits({ member: Context.get(client, CatalogMemberApi.Client), headers: {}, organizationId })
  return { ...edits, create, remove }
})
