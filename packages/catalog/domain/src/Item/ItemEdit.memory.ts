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

import type { ClientOf } from "@alchemy.run/domain/Api"
import * as InMemory from "@alchemy.run/domain/InMemory"

import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemPageRow } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import type { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Session } from "../Actor/Session.middleware.ts"
import { Catalog, CatalogHandlers } from "../Catalog.model.ts"
import { CatalogMemberApi } from "../CatalogMember.api.ts"
import { ConfirmPlanStoreMemory } from "../Confirm/ConfirmPlanStore.memory.ts"
import { draftRowsMemory } from "../Draft/DraftStore.memory.ts"
import { importResultsMemory } from "../Draft/ImportResultStore.memory.ts"
import { suggestionPassTwins } from "../Suggestion/SuggestionPass.memory.ts"
import type { HeldItems } from "./HeldItems.port.ts"
import { commandAisle } from "./ItemEdit.rules.ts"
import type { ItemPages } from "./ItemPages.port.ts"
import type { ItemRowStore } from "./ItemRowStore.port.ts"
import { ItemsBeforeTheModel } from "./ItemsBeforeTheModel.port.ts"
import { seedItems } from "./SeedItems.handler.ts"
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

type Ports = HeldItems | ItemPages | ItemRowStore | ItemsBeforeTheModel

/** Seed rows created by the import adapters and run the real catalog projections against those same stores.
 *
 * @category constructors
 */
export const seededEdits = Effect.fn("test.seededEdits")(function* ({
  session,
  lookup,
  organizationId
}: {
  readonly session: Layer.Layer<Session>
  readonly lookup: Layer.Layer<SessionLookup>
  readonly organizationId: string
}): Effect.fn.Return<
  ReturnType<typeof memberEdits> & { readonly seed: Effect.Effect<void, StorageUnavailable> },
  StorageUnavailable,
  Ports | Scope.Scope
> {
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
  const seed = seedItems().pipe(
    Effect.provideContext(Context.merge(ports, model)),
    Effect.andThen(Effect.yieldNow.pipe(Effect.andThen(memory.control.idle), Effect.repeat({ until: (idle) => idle }))),
    Effect.asVoid
  )
  yield* seed
  const client = yield* Layer.build(
    CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(session), Layer.provide(Layer.succeedContext(model)))
  )
  return { ...memberEdits({ member: Context.get(client, CatalogMemberApi.Client), headers: {}, organizationId }), seed }
})
