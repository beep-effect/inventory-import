/**
 * Hosts the catalog’s member and server APIs with separate sessions. The deployed Worker writes projections through
 * the D1 adapters. Tests can supply in-memory stores. Confirm and take-back commands require the server API. The
 * confirm and take-back lines the model keeps are read from here for Activity, by the site and by the access model.
 *
 * **Details**
 *
 * decision: 2026-11-22-start-model-storage-empty
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as SqlClient from "effect/sql/SqlClient"

import type { D1 } from "@beep/d1/D1"

import type { ImportLineSourceShape } from "@inventory/access-domain/Activity/ImportLineSource.port"
import { ImportLineSource } from "@inventory/access-domain/Activity/ImportLineSource.port"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { ModelLineStore } from "@inventory/catalog-domain/Draft/ModelLineStore.port"
import { ConfirmPlanStoreD1 } from "@inventory/catalog-host/ConfirmPlanStoreD1"
import { DeciderFromSettings } from "@inventory/catalog-host/Decider"
import { DraftStoreD1 } from "@inventory/catalog-host/DraftStoreD1"
import { HeldItemsD1 } from "@inventory/catalog-host/HeldItemsD1"
import { ImportBatchStoreD1 } from "@inventory/catalog-host/ImportBatchStoreD1"
import { ImportListStoreD1 } from "@inventory/catalog-host/ImportListStoreD1"
import { ImportResultStoreD1 } from "@inventory/catalog-host/ImportResultStoreD1"
import { ItemPagesD1 } from "@inventory/catalog-host/ItemPagesD1"
import { ItemRowStoreD1 } from "@inventory/catalog-host/ItemRowStoreD1"
import { ModelLineStoreD1 } from "@inventory/catalog-host/ModelLineStoreD1"
import { SuggesterFromSettings } from "@inventory/catalog-host/Suggester"
import { SuggestionStoreD1 } from "@inventory/catalog-host/SuggestionStoreD1"
import { TakeBackPreviewStoreD1 } from "@inventory/catalog-host/TakeBackPreviewStoreD1"
import { TeamChannelFromSettings } from "@inventory/catalog-host/TeamChannel"
import { TeamChannelSettingD1 } from "@inventory/catalog-host/TeamChannelSettingD1"

import { NoticeMailersFromSettings } from "./Notices.layer.ts"

/**
 * How the Worker hosts the catalog's model, apart from its handlers.
 *
 * **Details**
 *
 * - `legacyData: false`: the catalog starts without an earlier Durable Object class to adopt.
 * - `lazy`: `ImportStatus` reads one aggregate, the import, and is keyed by it, so each import's status is folded from
 *   its own history the first time it is read, and a deploy that bumps its `version` waits on no backfill for it.
 *   `ItemsSettled` is keyed by the organization, so it cannot be lazy, and a deploy that adds it fills it.
 *   `ImportActs` is a stream, which a deploy does not fill. `ImportHistory` is a stream too, and its writer
 *   `ImportHistoryWriter` is a projection: the deploy that first carries it waits on the backfill that hands it every
 *   import's earlier events (`backfillWait`), and nothing is listed here for it.
 * - `telemetry`: no span for each event a view applies. A group act records one event a row, so a span each would be
 *   the busiest span of the Worker for large groups. Commands, decisions and reads are traced
 *   all the same.
 *
 * @category constants
 */
export const catalogLayerOptions = {
  legacyData: false,
  lazy: ["ImportStatus"],
  telemetry: { views: false }
} as const

/**
 * The catalog's model hosted, on the platform provided to it, with its handlers on the ports a host gives
 * (`CatalogModelPorts`: the kernel's `SessionLookup`, `DraftStore`, `ItemRowStore`, `ConfirmPlanStore`,
 * `HeldItems`, `ImportBatchStore`, `ImportResultStore`, `TakeBackPreviewStore`, `ItemPages` and `ImportListStore`).
 *
 * @category layers
 */
export const CatalogHosted = Catalog.layer(CatalogHandlers, catalogLayerOptions)

/**
 * The model a suggestion pass asks, from the Worker's own settings, sent with `fetch`.
 *
 * **Details**
 *
 * A Worker given no `AI_MODEL` has no model: the rules answer. A setting that does not read is a defect of the
 * deployment, not a refusal a pass could answer.
 *
 * @category layers
 */
export const CatalogSuggester = SuggesterFromSettings.pipe(Layer.provide(FetchHttpClient.layer), Layer.orDie)

/**
 * The model that scores proposed fixes, from the Worker's settings, sent with `fetch`.
 *
 * @see {@link DeciderFromSettings} for the settings that enable scoring
 * @category layers
 */
export const CatalogDecider = DeciderFromSettings.pipe(Layer.provide(FetchHttpClient.layer), Layer.orDie)

/**
 * The team channel from the Worker's bot-token setting, with each organization’s destination on D1.
 *
 * **Details**
 *
 * The host uses fetch for Discord delivery.
 *
 * @see {@link TeamChannelFromSettings} for how delivery is enabled
 * @category layers
 */
export const CatalogTeamChannel = TeamChannelFromSettings.pipe(
  Layer.provide(FetchHttpClient.layer),
  Layer.provideMerge(TeamChannelSettingD1),
  Layer.orDie
)

/**
 * The catalog's stores on D1: `DraftStoreD1` (with the import and
 * suggestion readers it is built on) and `ItemRowStoreD1`, the confirm plans through `ConfirmPlanStoreD1`, what a
 * take-back's walk reaches through `HeldItemsD1` (read from the rows `ItemRowStoreD1` writes), and what each confirm and
 * take-back did through `ImportBatchStoreD1`, in tables of its own, which `ImportResultStoreD1` reads (the batch store
 * reads the confirm plans through the same `ConfirmPlanStoreD1` it gives the model), and what a take-back would do now
 * through `TakeBackPreviewStoreD1` (the `importBatchRow`, `itemRow` and `itemRowCopy` rows those stores write), and the Items page's reads of
 * the rows `ItemRowStoreD1` writes through `ItemPagesD1`, and the lists of confirmed imports and of the values imports
 * wrote through `ImportListStoreD1` (`importDraft`, `importBatchRow`, `itemRow` and `importChangeRow`), on whatever D1 client the context holds: the site's under plain Vite in local development, where the site's Worker hosts
 * the models in its memory. The Web Crypto random source is the ids' of
 * the rows the import store writes. This layer also supplies the suggester and scorer from the Worker's settings.
 *
 * @category layers
 */
export const CatalogStoresD1 = Layer.mergeAll(
  DraftStoreD1,
  ItemRowStoreD1,
  ItemPagesD1,
  HeldItemsD1,
  ImportResultStoreD1,
  TakeBackPreviewStoreD1,
  SuggestionStoreD1,
  ImportListStoreD1,
  ImportBatchStoreD1.pipe(Layer.provideMerge(ConfirmPlanStoreD1)),
  CatalogSuggester,
  CatalogDecider,
  CatalogTeamChannel,
  NoticeMailersFromSettings
).pipe(Layer.provide(SecureRandom.layerWebCrypto))

/**
 * `CatalogStoresD1` over `database`: the model Worker's D1 client (`modelD1`), or a test database.
 *
 * @category constructors
 */
export const catalogStoresOn = <E, R>(database: Layer.Layer<D1 | D1Client.D1Client | SqlClient.SqlClient, E, R>) =>
  CatalogStoresD1.pipe(Layer.provide(database))

/**
 * The confirm and take-back lines the catalog's model keeps, as Activity reads them, from `ModelLineStoreD1`: both
 * speak the kernel's `ImportLines`, so the lines pass as they are stored, with the trail's lines they stand in for.
 *
 * **Details**
 *
 * The site's audit trail and the access model's `AuditTrail` read it beneath `AuditTrailStoreD1`, so both say what
 * Activity says.
 *
 * @category layers
 */
export const ImportLinesFromCatalogD1: Layer.Layer<ImportLineSource, never, D1Client.D1Client> = Layer.effect(
  ImportLineSource,
  Effect.gen(function* () {
    const store = yield* ModelLineStore
    const recent: ImportLineSourceShape["recent"] = ({ organization, most }) =>
      store.recent({ organizationId: organization, most })
    const added: ImportLineSourceShape["added"] = (organization) => store.added(organization)
    return ImportLineSource.of({ recent, added })
  })
).pipe(Layer.provide(ModelLineStoreD1))
