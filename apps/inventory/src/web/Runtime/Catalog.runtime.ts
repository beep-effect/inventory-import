/**
 * Binds the catalog screens to the app's one runtime, as this module loads. It exports nothing: the workspace imports
 * it for that, so the binding is made before a catalog screen can run. The one thing a reader must not break: nothing
 * the page loads first imports this module, since it brings the catalog's domain.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { CatalogClient, configureCatalog } from "@inventory/catalog-web/Catalog.runtime"
import { installReviewActFailures } from "@inventory/catalog-web/Draft/ReviewActFailure.rules"
import { makeApi } from "@inventory/client/Call.runtime"

import { apiPrefix } from "../../api/v1/Version.data.ts"
import { appRuntime } from "./Api.runtime.ts"
import { catalogLiveReads } from "./Models.runtime.ts"

// The words Review shows when a queued command was refused.
installReviewActFailures()

// The catalog screens start uploads and prefetch outside any component, so they are bound to the runtime here, once,
// before anything of theirs runs.
configureCatalog({
  ...makeApi(appRuntime, CatalogClient),
  runtime: appRuntime,
  apiPrefix,
  model: O.some(catalogLiveReads)
})
