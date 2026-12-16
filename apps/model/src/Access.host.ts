/**
 * Hosts the access model's member and server APIs behind the Worker's session. The deployed Worker writes `MemberRows`
 * and reads the two queries through the D1 adapters, the names of the people through Better Auth's adapter, and the
 * audit trail with the confirm and take-back lines the catalog's model keeps, as the Activity page reads it; tests
 * supply the in-memory stores. Nothing a person sees reaches it yet: no route of the site forwards to it, and no
 * organization is founded, so it records nothing.
 *
 * **Details**
 *
 * decision: 2026-11-22-start-model-storage-empty
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Layer from "effect/Layer"

import type { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { D1 } from "@beep/d1/D1"

import type { AccessModelPorts } from "@inventory/access-domain/Access.model"
import { Access, AccessHandlers } from "@inventory/access-domain/Access.model"
import { AuditTrailStoreD1 } from "@inventory/access-host/AuditTrailStoreD1"
import { MemberRowStoreD1 } from "@inventory/access-host/MemberRowStoreD1"
import { PeopleListD1 } from "@inventory/access-host/PeopleListD1"

import { ImportLinesFromCatalogD1 } from "./Catalog.host.ts"

/**
 * How the Worker hosts the access model, apart from its handlers.
 *
 * **Details**
 *
 * - `legacyData: false`: the access model starts without an earlier Durable Object class to adopt.
 * - `telemetry`: no span for each event a view applies, as the catalog's. The model has no view yet; commands,
 *   decisions and reads are traced all the same.
 *
 * @category constants
 */
export const accessLayerOptions = {
  legacyData: false,
  telemetry: { views: false }
} as const

/**
 * The access model hosted, on the platform provided to it, with its handlers on the ports a host gives
 * (`AccessModelPorts`: `MemberRowStore`, `PeopleList` and `AuditTrailStore`).
 *
 * @category layers
 */
export const AccessHosted = Access.layer(AccessHandlers, accessLayerOptions)

/**
 * The access model's stores on D1: where `MemberRows` writes (`MemberRowStoreD1`), where `People` reads
 * (`PeopleListD1`), both naming people through Better Auth's adapter, and where `AuditTrail` reads
 * (`AuditTrailStoreD1`, with the catalog model's confirm and take-back lines merged in as the site's Activity page
 * merges them), on whatever D1 client and Better Auth the context holds.
 *
 * @category layers
 */
export const AccessStoresD1: Layer.Layer<AccessModelPorts, never, BetterAuth | D1 | D1Client.D1Client> = Layer.mergeAll(
  MemberRowStoreD1,
  PeopleListD1,
  AuditTrailStoreD1.pipe(Layer.provide(ImportLinesFromCatalogD1))
)
