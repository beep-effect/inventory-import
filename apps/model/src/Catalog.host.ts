/**
 * The catalog's model as the model's Worker hosts it (host-14): the model's Layer with every handler it asks for
 * (`CatalogHandlers`: the validators of `ImportStatus` and `ImportActs`, the projections `ItemRows`, `DraftRows` and
 * `ImportBatches`, the queries `ImportReview`, `MySteps`, `MyStepUnder`, `ImportResultCounts`, `ImportOutcomes` and
 * `TakeBackPreview`, the confirm's policy and item writer, and the take-back's policy and walk), and its two Apis,
 * which the Worker's `fetch` serves at the catalog's two addresses, `/catalog/member` and `/catalog/server`
 * (`Model.route.ts`). Like the usage model's, it is written against whatever platform, session and stores it is given:
 * the Worker gives it Durable Objects, its session and the two stores on D1 (`catalogStoresOn`), a test gives it
 * `Domain.InMemory`, a test session and either the D1 stores on a test database or their twins. The one thing not to
 * break: a hosted path writes the projections through the D1 adapters, never through a twin, and `ConfirmImport` and
 * the other server commands are served at the server address only.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"
import type * as SqlClient from "effect/sql/SqlClient"

import type { D1 } from "@beep/d1/D1"

import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ConfirmPlanStoreD1 } from "@inventory/catalog-host/ConfirmPlanStoreD1"
import { DraftStoreD1 } from "@inventory/catalog-host/DraftStoreD1"
import { HeldItemsD1 } from "@inventory/catalog-host/HeldItemsD1"
import { ImportBatchStoreD1 } from "@inventory/catalog-host/ImportBatchStoreD1"
import { ImportResultStoreD1 } from "@inventory/catalog-host/ImportResultStoreD1"
import { ItemRowStoreD1 } from "@inventory/catalog-host/ItemRowStoreD1"
import { TakeBackPreviewStoreD1 } from "@inventory/catalog-host/TakeBackPreviewStoreD1"

import type { ServedApis } from "./Model.route.ts"

/**
 * How the Worker hosts the catalog's model, apart from its handlers:
 *
 * - `legacyData: false`: nothing was hosted under the catalog's names before Domain version 0, so it takes over no
 *   earlier Durable Object class (decision 37, "Start empty"). Its classes are named after the model (`Catalog.` and
 *   the class of each block); the names are open until the first deploy Benjamin keeps.
 * - `lazy`: `ImportStatus` reads one aggregate, the import, and is keyed by it, so each import's status is folded from
 *   its own history the first time it is read, and a deploy that bumps its `version` waits on no backfill for it.
 *   `ImportActs` is a stream, which a deploy does not fill.
 * - `telemetry`: no span for each event a view applies. A group act records one event a row, so a span each would be
 *   the busiest span of the Worker (`usageLayerOptions`, host-05, host-13). Commands, decisions and reads are traced
 *   all the same.
 */
export const catalogLayerOptions = {
  legacyData: false,
  lazy: ["ImportStatus"],
  telemetry: { views: false }
} as const

/**
 * The catalog's model hosted, on the platform provided to it, with its handlers on the ports a host gives
 * (`CatalogModelPorts`: the kernel's `SessionLookup`, `DraftStore`, `ItemRowStore`, `ConfirmPlanStore`,
 * `HeldItems`, `ImportBatchStore`, `ImportResultStore` and `TakeBackPreviewStore`).
 */
export const CatalogHosted = Catalog.layer(CatalogHandlers, catalogLayerOptions)

/**
 * The catalog's stores on D1: `DraftStoreD1` (with the import and
 * suggestion readers it is built on) and `ItemRowStoreD1`, the confirm plans through `ConfirmPlanStoreD1`, what a
 * take-back's walk reaches through `HeldItemsD1` (read from the rows `ItemRowStoreD1` writes), and what each confirm and
 * take-back did through `ImportBatchStoreD1`, in tables of its own, which `ImportResultStoreD1` reads (the batch store
 * reads the confirm plans through the same `ConfirmPlanStoreD1` it gives the model), and what a take-back would do now
 * through `TakeBackPreviewStoreD1` (today's `item`, `importReplaced` and `importBatch`), on whatever D1 client
 * the context holds: the site's under plain Vite (`bun run --cwd apps/inventory dev`), where the site's Worker hosts
 * the models in its memory. The Web Crypto random source is the ids' of
 * the rows the import store writes.
 */
export const CatalogStoresD1 = Layer.mergeAll(
  DraftStoreD1,
  ItemRowStoreD1,
  HeldItemsD1,
  ImportResultStoreD1,
  TakeBackPreviewStoreD1,
  ImportBatchStoreD1.pipe(Layer.provideMerge(ConfirmPlanStoreD1))
).pipe(Layer.provide(SecureRandom.layerWebCrypto))

/**
 * `CatalogStoresD1` over `database`: the model Worker's D1 client (`modelD1`), or a test database.
 */
export const catalogStoresOn = <E, R>(database: Layer.Layer<D1 | SqlClient.SqlClient, E, R>) =>
  CatalogStoresD1.pipe(Layer.provide(database))

/**
 * The catalog's two Apis as the Worker serves them: the member's (the acts a page may send, `ImportStatus`,
 * `ImportActs` and the six reads) at `/catalog/member` and the server's (`StageImport`, `ConfirmImport`,
 * `MarkItemsWritten`, `TakeBackImport`, `RemoveImport`, `RecordSuggestion`) at `/catalog/server`. Resolved once at startup.
 */
export const catalogServed = Effect.gen(function* () {
  const member = yield* CatalogMemberApi
  const server = yield* CatalogServerApi
  const served: ServedApis = { member, server }
  return served
})
