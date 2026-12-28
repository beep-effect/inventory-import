/**
 * `PastImports` and `ImportChanges` in process, as `Catalog` registers them and `CatalogMemberApi` serves them, through
 * the `Session` middleware on a memory host. Their store is the twin over the catalog's state in memory, which the
 * import's endpoints reach as the screens do: Marcus stages and confirms a file of five rows (three items created), one
 * name trimmed with Dana's yes. Then: `PastImports` answers him what `ImportStore`'s own `listPast` reads for his
 * organization and `ImportChanges` the trimmed name with who accepted it, the import is listed with its three items and
 * none after its take-back, when the name is marked taken back, with one confirmed import more than the list shows
 * `PastImports` answers the newest and counts the one left out as older, a member of the second organization is
 * answered an empty list by both, and a caller with no session is refused `NotSignedIn` by both. Said plainly: tests of
 * who is answered what, not a proof: a query has no rule the prover reads.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import { pastImportsShown } from "@inventory/catalog-contract/Import/Import.read"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { CatalogMemoryRef, decisionLanded } from "@inventory/catalog-domain/Catalog.memory"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { ImportListStoreMemory } from "@inventory/catalog-domain/Import/ImportListStore.memory"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import type { Member as Person } from "@inventory/kernel/Member"

import { memoryOnTestClock } from "./memory.ts"
import { catalogOverTwin } from "./modelOverTwin.ts"
import { told } from "./refusals.ts"
import { EveryoneStillIn, noSession, sessionAs } from "./session.ts"
import { as, confirmPress, dana, elena, fiveLines, marcus, stage, tableOf, takeBackPress } from "./support.ts"

/** A member as the model's session names them. */
const actorOf = (who: Person): Actor =>
  Actor.make({ organizationId: who.organizationId, memberId: who.id, name: who.name, role: who.role, agent: O.none() })

/** A member's client of `CatalogMemberApi`. */
type Client = Context.Service.Shape<typeof CatalogMemberApi.Client>

/** What the catalog's model is, built: a client of each aggregate and a host of each read. */
type Model = Context.Context<Layer.Success<ReturnType<typeof Catalog.layer>>>

/** The catalog's stores in memory, as the import's endpoints write them. */
const twinsLayer = Layer.mergeAll(catalogOverTwin, SecureRandom.layerWebCrypto)

/** The catalog's model on a memory host, its lists' store the twin over the endpoints' tables. */
type Hosted = {
  readonly twins: Context.Context<Layer.Success<typeof twinsLayer>>
  readonly clientAs: (session: Layer.Layer<Session>) => Effect.Effect<Client, never, Scope.Scope>
}

/** The catalog's model ports, each by its memory twin: what a host gives in place of D1 and the member table. */
const ports = Layer.mergeAll(
  EveryoneStillIn,
  Layer.provideMerge(HeldItemsMemory, itemRowsMemory),
  draftRowsMemory,
  Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory),
  suggestionPassTwins
)

const hosted = Effect.fnUntraced(function* (): Effect.fn.Return<Hosted, never, Scope.Scope> {
  const twins = yield* Layer.build(twinsLayer)
  const memory = yield* memoryOnTestClock
  // The lists' store over the state `twins` holds, given after `ports`: the Layer given last is the one the queries
  // are built with, not the one `importResultsMemory` gives over a state of its own.
  const lists = ImportListStoreMemory.pipe(Layer.provide(Layer.succeedContext(twins)))
  const model: Model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(Layer.provide(memory.layer), Layer.provide(ports), Layer.provide(lists))
  ).pipe(Effect.orDie)
  const clientAs = Effect.fnUntraced(function* (
    session: Layer.Layer<Session>
  ): Effect.fn.Return<Client, never, Scope.Scope> {
    const over: Layer.Layer<Session | Layer.Success<ReturnType<typeof Catalog.layer>>> = Layer.merge(
      session,
      Layer.succeedContext(model)
    )
    const client = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(over)))
    return Context.get(client, CatalogMemberApi.Client)
  })
  return { twins, clientAs }
})

/** The five rows, the first one's name with a space on each side of it. */
const lines = A.map(fiveLines, (line, index) => (index === 0 ? { ...line, name: " Oak Crate " } : line))

/**
 * Marcus stages the five rows, Dana accepts the first one's trimmed name, and Marcus confirms them through the
 * endpoints: three items created, two rows left out.
 */
const confirmed = Effect.fnUntraced(function* (host: Hosted): Effect.fn.Return<ImportId> {
  const imports = yield* importsEndpoints.pipe(Effect.provide(host.twins))
  const view = yield* stage(tableOf({ fileName: "five.csv", lines })).pipe(
    as(marcus),
    Effect.provide(host.twins),
    Effect.orDie
  )
  yield* decisionLanded({
    memory: Context.get(host.twins, CatalogMemoryRef),
    id: view.id,
    row: "row-2",
    decision: RowDecision.fromFlags({ accepted: ["name"] }),
    author: dana
  })
  yield* imports
    .commit({
      params: { id: view.id },
      payload: ConfirmRequest.make(confirmPress())
    })
    .pipe(as(marcus), Effect.provide(host.twins), Effect.orDie)
  return view.id
})

/** What both queries answer a client, as plain data: each list, or what refused it. */
const answersOf = Effect.fnUntraced(function* (client: Client): Effect.fn.Return<{
  readonly past: unknown
  readonly changes: unknown
}> {
  const past = yield* client.PastImports({}).pipe(Effect.match({ onFailure: told, onSuccess: (read) => read }))
  const changes = yield* client.ImportChanges({}).pipe(Effect.match({ onFailure: told, onSuccess: (read) => read }))
  return { past, changes }
})

/** What `ImportStore` itself lists for Marcus's organization: the past imports the query must answer. */
const storedPast = Effect.fnUntraced(function* (host: Hosted): Effect.fn.Return<unknown> {
  const store = Context.get(host.twins, ImportStore)
  const { imports, total } = yield* store
    .listPast(PastImportListQuery.make({ organizationId: marcus.organizationId, limit: O.some(pastImportsShown) }))
    .pipe(Effect.orDie)
  return { imports, older: total - imports.length }
})

/** The one value the import wrote that differs from its file, as `ImportChanges` answers it. */
const trimmedName = ({ importId, takenBack }: { readonly importId: ImportId; readonly takenBack: boolean }) => ({
  importId,
  fileName: "five.csv",
  rowNumber: 2,
  sku: "AAA-0001",
  change: { field: "name", from: " Oak Crate ", to: "Oak Crate" },
  decidedByName: O.some(dana.name),
  takenBack
})

describe("PastImports and ImportChanges on the catalog's model, served by CatalogMemberApi", () => {
  it.effect(
    "a member is answered their own organization's past imports and changed values, and another's none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const host = yield* hosted()
      const id = yield* confirmed(host)
      const asMarcus = yield* host.clientAs(sessionAs(actorOf(marcus)))
      const asElena = yield* host.clientAs(sessionAs(actorOf(elena)))
      const marcuss = yield* answersOf(asMarcus)
      const elenas = yield* answersOf(asElena)
      const held = yield* storedPast(host)
      expect(marcuss.past).toEqual(held)
      expect(marcuss.past).toMatchObject({ imports: [{ id, fileName: "five.csv", items: 3 }], older: 0 })
      expect(marcuss.changes).toMatchObject([trimmedName({ importId: id, takenBack: false })])
      expect(elenas).toEqual({ past: { imports: [], older: 0 }, changes: [] })
    }, Effect.scoped)
  )

  it.effect(
    "reconnecting after a take-back replaces the old item count, marks the value taken back and keeps one entry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const host = yield* hosted()
      const id = yield* confirmed(host)
      const before = yield* Effect.scoped(host.clientAs(sessionAs(actorOf(marcus))).pipe(Effect.flatMap(answersOf)))
      expect(before.past).toMatchObject({ imports: [{ id, items: 3 }], older: 0 })
      const imports = yield* importsEndpoints.pipe(Effect.provide(host.twins))
      yield* imports
        .takeBack({ params: { id }, payload: takeBackPress() })
        .pipe(as(marcus), Effect.provide(host.twins), Effect.orDie)
      const asMarcus = yield* host.clientAs(sessionAs(actorOf(marcus)))
      const after = yield* answersOf(asMarcus)
      const again = yield* answersOf(asMarcus)
      expect(again).toEqual(after)
      const held = yield* storedPast(host)
      expect(after.past).toEqual(held)
      expect(after.past).toMatchObject({ imports: [{ id, items: 0 }], older: 0 })
      expect(after.changes).toMatchObject([trimmedName({ importId: id, takenBack: true })])
    }, Effect.scoped)
  )

  it.effect(
    "with one confirmed import more than the list shows, the newest are answered and the one left out is counted older",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const host = yield* hosted()
      yield* Effect.forEach(A.range(1, pastImportsShown + 1), () => confirmed(host), { concurrency: 1, discard: true })
      const asMarcus = yield* host.clientAs(sessionAs(actorOf(marcus)))
      const asElena = yield* host.clientAs(sessionAs(actorOf(elena)))
      const marcuss = yield* asMarcus.PastImports({}).pipe(Effect.orDie)
      expect([marcuss.imports.length, marcuss.older]).toEqual([pastImportsShown, 1])
      expect((yield* answersOf(asElena)).past).toEqual({ imports: [], older: 0 })
    }, Effect.scoped)
  )

  it.effect(
    "a caller with no session is refused by both",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const host = yield* hosted()
      yield* confirmed(host)
      const asNobody = yield* host.clientAs(noSession)
      const nobodys = yield* answersOf(asNobody)
      expect(nobodys).toEqual({ past: { refused: "NotSignedIn" }, changes: { refused: "NotSignedIn" } })
    }, Effect.scoped)
  )
})
