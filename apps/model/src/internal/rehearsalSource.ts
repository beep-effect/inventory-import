/**
 * Opt-in source entry for the staged Durable Object rehearsal. The bundle must resolve the required alias to the
 * reviewed native Worker artifact. The original Worker handlers and unrelated class exports keep their existing code.
 * @packageDocumentation
 */

import {
  "Catalog.Domain" as OriginalCatalogDomain,
  "Usage.Domain" as OriginalUsageDomain
} from "rehearsal-original-model-worker"

import { withRehearsalCapture } from "./rehearsalEntrypoints.ts"

export { default } from "rehearsal-original-model-worker"
export * from "rehearsal-original-model-worker"

const CatalogDomain = withRehearsalCapture({ base: OriginalCatalogDomain, model: "Catalog" })
const UsageDomain = withRehearsalCapture({ base: OriginalUsageDomain, model: "Usage" })

export { CatalogDomain as "Catalog.Domain", UsageDomain as "Usage.Domain" }
