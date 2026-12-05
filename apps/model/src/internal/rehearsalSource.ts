/**
 * Opt-in source entry for the staged Durable Object rehearsal. The bundle must resolve the required alias to the
 * reviewed native Worker artifact. The original Worker handlers and unrelated class exports keep their existing code:
 * this module forwards every export of the artifact it does not override, whatever the artifact names.
 *
 * @packageDocumentation
 */

import { withRehearsalCapture } from "./rehearsalEntrypoints.ts"
import {
  "Catalog.Domain" as OriginalCatalogDomain,
  "Usage.Domain" as OriginalUsageDomain
} from "./rehearsalSourceArtifact.ts"

/**
 * The native Worker's own default export, unchanged.
 *
 * @category services
 */
export { default } from "./rehearsalSourceArtifact.ts"
export * from "./rehearsalSourceArtifact.ts"

const CatalogDomain = withRehearsalCapture({ base: OriginalCatalogDomain, model: "Catalog" })
const UsageDomain = withRehearsalCapture({ base: OriginalUsageDomain, model: "Usage" })

/**
 * The native catalog model class with the capture RPC added.
 *
 * @category services
 */
export { CatalogDomain as "Catalog.Domain" }

/**
 * The native usage model class with the capture RPC added.
 *
 * @category services
 */
export { UsageDomain as "Usage.Domain" }
