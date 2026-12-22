/**
 * `ImportResultCounts` and `ImportOutcomes`, the Result step's numbers and rows, on an isolated model of their own (the
 * `Import` aggregate, `ImportBatches` and the two queries, unregistered in `Catalog` until `ImportBatches` is), served
 * in process through a member's Api on a memory host whose deliveries wait for the test (`manual`). The import's events
 * are recorded as decided elsewhere, as `ImportBatches`' own test records them.
 *
 * What is held: asked with a receipt while `ImportBatches` has not run, a read answers only once it has; with the
 * confirm's receipt the answer is that the items are being written, with who and when and no count; with the receipt
 * of the items written, the counts add up to the file's rows and each is the rows of its outcome the paged query
 * returns to its last page. A read that waits past the limit fails `ConsistencyTimeout`, never a result of zeros. A
 * member of another organization, and anyone naming an import never staged, is answered `ImportNotFound`. Said
 * plainly: tests of each read, not a proof; the queries have no rule the prover reads.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"

import * as Domain from "@alchemy.run/domain"
import type { QueryError } from "@alchemy.run/domain/Api"
import * as InMemory from "@alchemy.run/domain/InMemory"
import { ConsistencyTimeout } from "@alchemy.run/domain/View"
import { vi } from "vitest"

import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { RowOutcome, outcomeOf } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { importBatchesMemory } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
import { outcomesPageOf } from "@inventory/catalog-domain/Draft/ImportResult.rules"
import { ImportResultStoreMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { ResultCounts } from "@inventory/catalog-domain/Draft/values/ResultCounts.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { ImportNotFound, NoImportThere } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ImportBatchesInput } from "../src/Draft/ImportBatches.projection.ts"
import { ImportBatches, ImportBatchesLive } from "../src/Draft/ImportBatches.projection.ts"
import { ImportOutcomes, ImportOutcomesLive } from "../src/Draft/ImportOutcomes.query.ts"
import { ImportResultCounts, ImportResultCountsLive } from "../src/Draft/ImportResultCounts.query.ts"
import { columnsByHeading } from "./columnTexts.ts"
import { confirmStock, confirmTable, reviewForConfirm } from "./confirmFixture.ts"
import { EveryoneStillIn, sessionAs } from "./session.ts"

const org = "org_prairie"
const importId = ImportId.make("00000000-0000-4000-8000-000000000191")
const neverStaged = ImportId.make("00000000-0000-4000-8000-000000000193")
const planId = ConfirmId.make("00000000-0000-4000-8000-000000000192")
const ana: Actor = Actor.make({ organizationId: org, memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
// An admin of the second organization: a role is no key to another organization's imports.
const elena: Actor = Actor.make({
  organizationId: "org_northline",
  memberId: "elena",
  name: "Elena",
  role: "admin",
  agent: O.none()
})

// The file of four rows: row 2 is created, row 3 replaces the stored bolt, row 4 is already there, and row 5, with no
// name, is not imported.
const plan = confirmPlan({
  draft: importId,
  review: reviewForConfirm({ storedItems: confirmStock, out: false }),
  authors: {}
})
const staged = StagedConfirmPlan.make({
  commandId: planId,
  seen: 0,
  shown: "screen digest",
  planAt: 0,
  digest: "screen digest",
  plan,
  replacements: []
})
const fileRows = plan.rows.length

const stagedEvent = ImportStaged.Event.make({
  organizationId: org,
  fileName: confirmTable.fileName,
  rows: fileRows,
  columns: columnsByHeading,
  by: "ana"
})
const confirmedEvent = ImportConfirmed.Event.make({
  change: 1,
  plan: planId,
  created: 1,
  updated: 1,
  already: 1,
  notImported: 1,
  by: "ana"
})
const writtenEvent = ItemsWritten.Event.make({ plan: planId, created: 1, updated: 1, skipped: [] })

/** The model the two queries are tested on until `ImportBatches` is registered in `Catalog`. */
class ImportResultModel extends Domain.Model("ImportResultModel", {
  aggregates: [Import],
  projections: [ImportBatches],
  queries: [ImportResultCounts, ImportOutcomes]
}) {}

/** A member's Api over it: the two reads, and nothing to send. */
class ImportResultApi extends Domain.Api("ImportResultApi", {
  model: ImportResultModel,
  commands: [],
  views: [],
  streams: [],
  queries: ["ImportResultCounts", "ImportOutcomes"]
}) {}

type Client = Context.Service.Shape<typeof ImportResultApi.Client>

type Hosted = {
  /** Records `events` on the import as decided elsewhere; nothing reaches `ImportBatches` until `drain`. */
  readonly record: (
    ...events: ReadonlyArray<ImportBatchesInput["event"]>
  ) => Effect.Effect<{ readonly stream: string; readonly version: number }>
  /** Hands `ImportBatches` every event recorded so far. */
  readonly drain: Effect.Effect<void>
  readonly clientAs: (session: Layer.Layer<Session>) => Effect.Effect<Client, never, Scope.Scope>
}

/** The isolated model on a memory host whose deliveries wait for `drain`, with the plan staged. */
const hosted = Effect.fnUntraced(function* (): Effect.fn.Return<Hosted, StorageUnavailable, Scope.Scope> {
  const memory = yield* Effect.clockWith((clock) =>
    Effect.succeed(InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() }))
  )
  const stores = yield* Layer.build(
    ImportResultStoreMemory.pipe(Layer.provideMerge(importBatchesMemory), Layer.provideMerge(ConfirmPlanStoreMemory))
  )
  yield* Context.get(stores, ConfirmPlanStore).stage({ organizationId: org, plan: staged })
  const model = yield* Layer.build(
    ImportResultModel.layer(Layer.mergeAll(ImportBatchesLive, ImportResultCountsLive, ImportOutcomesLive)).pipe(
      Layer.provide(memory.layer),
      Layer.provide(EveryoneStillIn),
      Layer.provide(Layer.succeedContext(stores))
    )
  ).pipe(Effect.orDie)
  const imports = Context.get(model, Import)
  const recorded = yield* Ref.make(0)
  const record: Hosted["record"] = Effect.fnUntraced(function* (
    ...events: ReadonlyArray<ImportBatchesInput["event"]>
  ): Effect.fn.Return<{ readonly stream: string; readonly version: number }> {
    // The instance's version is the count of events recorded so far, which each import must name.
    const version = yield* Ref.getAndUpdate(recorded, (count) => count + events.length)
    const receipt = yield* imports
      .import(Import.ref(importId), events, { commandId: `recorded-${version}`, expectedVersion: version })
      .pipe(Effect.orDie)
    return { stream: receipt.stream, version: receipt.version }
  })
  const clientAs = Effect.fnUntraced(function* (
    session: Layer.Layer<Session>
  ): Effect.fn.Return<Client, never, Scope.Scope> {
    const built = yield* Layer.build(
      ImportResultApi.layerClientInProcess.pipe(Layer.provide(Layer.merge(session, Layer.succeedContext(model))))
    )
    return Context.get(built, ImportResultApi.Client)
  })
  return { record, drain: memory.control.drain, clientAs }
})

type ReadError = QueryError<typeof ImportResultCounts> | QueryError<typeof ImportOutcomes>

/** Every row of the import, read one row a page to the last page. */
const everyRow = Effect.fnUntraced(function* (
  client: Client
): Effect.fn.Return<ReadonlyArray<RowOutcome>, QueryError<typeof ImportOutcomes>> {
  return yield* Stream.paginate(O.none<string>(), (cursor) =>
    Effect.map(
      client.ImportOutcomes(
        { importId },
        O.match(cursor, { onNone: () => ({ take: 1 }), onSome: (after) => ({ after, take: 1 }) })
      ),
      (page) => [page.entries, O.map(O.fromNullOr(page.cursor), O.some)] as const
    )
  ).pipe(Stream.runCollect)
})

/** Lets the real clock pass `millis`: the library's wait polls on it, not on the test's. */
const realPause = (millis: number): Effect.Effect<void> => Clock.Clock.defaultValue().sleep(Duration.millis(millis))

/** What a refusal says, as plain data a test compares. */
const told = (refusal: unknown): unknown =>
  ImportNotFound.is(refusal)
    ? { refused: refusal._tag, reason: refusal.reason }
    : S.is(ConsistencyTimeout)(refusal)
      ? { refused: refusal._tag }
      : refusal

/** A read's answer as data: what it was refused with, or what it read. */
const answer = <X, E>(read: Effect.Effect<X, E>): Effect.Effect<unknown> =>
  Effect.match(read, { onFailure: told, onSuccess: (read) => ({ read }) })

const notThere = { refused: "ImportNotFound", reason: NoImportThere }

describe("ImportResultCounts and ImportOutcomes, read after ImportBatches has run", () => {
  it.effect(
    "with the confirm's receipt, it answers only once ImportBatches ran: writing, who and when, and no count",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadError, Scope.Scope> {
      const host = yield* hosted()
      const asAna = yield* host.clientAs(sessionAs(ana))
      yield* host.record(stagedEvent)
      yield* host.drain
      const confirm = yield* host.record(confirmedEvent)
      // Without the receipt, the member still sees the staged import while its confirmation waits.
      const earlier = yield* asAna.ImportResultCounts({ importId })
      expect(earlier.kind).toBe("NotConfirmed")
      const pending = yield* asAna.ImportResultCounts({ importId }, { atLeast: confirm }).pipe(Effect.forkScoped)
      yield* realPause(150)
      expect(pending.pollUnsafe()).toBeUndefined()
      yield* host.drain
      const read = yield* Fiber.join(pending)
      expect(ResultCounts.guards.Writing(read)).toBe(true)
      expect(read).toMatchObject({ kind: "Writing", importedBy: "Member ana" })
      expect(read).not.toHaveProperty("created")
      // No row is handed out while the items are being written: an empty last page.
      const page = yield* asAna.ImportOutcomes({ importId }, { atLeast: confirm })
      expect(page).toEqual({ entries: [], cursor: null })
    }, Effect.scoped),
    { timeout: 20_000 }
  )

  it.effect(
    "with the receipt of the items written, the counts add up to the file's rows, each the rows of its outcome paged to the last page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadError, Scope.Scope> {
      const host = yield* hosted()
      const asAna = yield* host.clientAs(sessionAs(ana))
      yield* host.record(stagedEvent, confirmedEvent)
      yield* host.drain
      const written = yield* host.record(writtenEvent)
      const earlier = yield* asAna.ImportResultCounts({ importId })
      expect(earlier.kind).toBe("Writing")
      expect(earlier).not.toHaveProperty("created")
      const pending = yield* asAna.ImportResultCounts({ importId }, { atLeast: written }).pipe(Effect.forkScoped)
      const firstPage = yield* asAna.ImportOutcomes({ importId }, { atLeast: written }).pipe(Effect.forkScoped)
      yield* realPause(150)
      expect(pending.pollUnsafe()).toBeUndefined()
      expect(firstPage.pollUnsafe()).toBeUndefined()
      yield* host.drain
      const read = yield* Fiber.join(pending)
      const first = yield* Fiber.join(firstPage)
      expect(first.entries.length).toBe(fileRows)
      if (!ResultCounts.guards.Written(read)) return expect.fail(`expected the counts, read ${read.kind}`)
      expect({
        created: read.created,
        updated: read.updated,
        already: read.already,
        notImported: read.notImported,
        takenBack: read.takenBack,
        rows: read.rows
      }).toEqual({ created: 1, updated: 1, already: 1, notImported: 1, takenBack: 0, rows: fileRows })
      expect(read.created + read.updated + read.already + read.notImported + read.takenBack).toBe(fileRows)
      // A page of one row at a time, to its last page: each count is the rows of its outcome.
      const rows = yield* everyRow(asAna)
      expect(rows.length).toBe(fileRows)
      expect(A.map(rows, (row) => row.rowNumber)).toEqual([2, 3, 4, 5])
      const tally = (outcome: RowOutcome["outcome"]) => A.countBy(rows, (row) => row.outcome === outcome)
      expect({
        created: tally("Created"),
        updated: tally("Updated"),
        already: tally("Already"),
        notImported: tally("NotImported"),
        takenBack: tally("TakenBack")
      }).toEqual({
        created: read.created,
        updated: read.updated,
        already: read.already,
        notImported: read.notImported,
        takenBack: read.takenBack
      })
    }, Effect.scoped),
    { timeout: 20_000 }
  )

  it.effect(
    "an import staged and not confirmed has no result: no count, and no row",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadError, Scope.Scope> {
      const host = yield* hosted()
      const asAna = yield* host.clientAs(sessionAs(ana))
      const stage = yield* host.record(stagedEvent)
      yield* host.drain
      const read = yield* asAna.ImportResultCounts({ importId }, { atLeast: stage })
      expect(read.kind).toBe("NotConfirmed")
      const page = yield* asAna.ImportOutcomes({ importId })
      expect(page).toEqual({ entries: [], cursor: null })
    }, Effect.scoped),
    { timeout: 20_000 }
  )
})

describe("ImportResultCounts and ImportOutcomes, read by someone the import is not there for", () => {
  it.effect(
    "a member of the second organization, and anyone naming an import never staged, is answered ImportNotFound",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const host = yield* hosted()
      yield* host.record(stagedEvent, confirmedEvent)
      yield* host.drain
      yield* host.record(writtenEvent)
      yield* host.drain
      const asElena = yield* host.clientAs(sessionAs(elena))
      const asAna = yield* host.clientAs(sessionAs(ana))
      const elenaCounts = yield* answer(asElena.ImportResultCounts({ importId }))
      const elenaRows = yield* answer(asElena.ImportOutcomes({ importId }))
      const neverCounts = yield* answer(asAna.ImportResultCounts({ importId: neverStaged }))
      const neverRows = yield* answer(asAna.ImportOutcomes({ importId: neverStaged }))
      expect([elenaCounts, elenaRows, neverCounts, neverRows]).toEqual([notThere, notThere, notThere, notThere])
    }, Effect.scoped),
    { timeout: 20_000 }
  )
})

describe("ImportResultCounts, when ImportBatches does not come", () => {
  it.effect(
    "a read past the limit fails ConsistencyTimeout, never a result of zeros",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const host = yield* hosted()
      const asAna = yield* host.clientAs(sessionAs(ana))
      yield* host.record(stagedEvent, confirmedEvent)
      yield* host.drain
      const written = yield* host.record(writtenEvent)
      // The library polls on Effect's default clock, outside the test's TestClock: its timers are made fake here.
      const late = yield* Effect.acquireUseRelease(
        Effect.sync(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })),
        Effect.fnUntraced(function* (): Effect.fn.Return<unknown> {
          const read = yield* answer(asAna.ImportResultCounts({ importId }, { atLeast: written })).pipe(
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
    }, Effect.scoped),
    { timeout: 30_000 }
  )
})

describe("the Result step's rules", () => {
  it("a written answer whose counts do not add up to its rows is refused", () => {
    const decoded = ResultCounts.decodeExit({
      kind: "Written",
      importedBy: "Ana",
      importedAt: "2026-11-30T12:00:00.000Z",
      created: 1,
      updated: 0,
      already: 0,
      notImported: 0,
      takenBack: 0,
      rows: 2,
      fixedRows: 0,
      fixedCells: 0
    })
    expect(Exit.isFailure(decoded)).toBe(true)
  })

  it("a cursor no page handed out reads as past the end, never the rows again from the start", () => {
    const rows = A.map([2, 3, 4], (rowNumber) =>
      outcomeOf({
        rowNumber,
        part: O.none(),
        sku: `AAA-000${rowNumber}`,
        name: "Crate",
        outcome: "Created",
        reason: "",
        decidedBy: DecidedBy.cases.Nobody.make({})
      })
    )
    const first = outcomesPageOf({ rows, after: undefined, take: 2 })
    expect(first.entries.length).toBe(2)
    expect(first.cursor).toBe("2")
    expect(outcomesPageOf({ rows, after: "2", take: 2 })).toEqual({ entries: [rows[2]], cursor: null })
    expect(outcomesPageOf({ rows, after: "not a cursor", take: 2 })).toEqual({ entries: [], cursor: null })
  })
})
