/**
 * Canonical source-text resolver service contract.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"

import { $I } from "../internal/identity.ts"
import type { SourceTextResolverError } from "./SourceText.errors.ts"
import type { ResolvedSourceText, ResolveSourceTextRequest } from "./SourceText.schema.ts"

/**
 * Service shape implemented by authority-owning source providers.
 *
 * **Example** (Name the resolver method)
 *
 * ```ts
 * import type { SourceTextResolverShape } from "@beep/file-processing/SourceText/SourceTextResolverService"
 *
 * const method: keyof SourceTextResolverShape = "resolve"
 * method // => "resolve"
 * ```
 *
 * @category services
 */
export interface SourceTextResolverShape {
  readonly resolve: (request: ResolveSourceTextRequest) => Effect.Effect<ResolvedSourceText, SourceTextResolverError>
}

/**
 * Runtime-neutral port for resolving verified canonical source text.
 *
 * **Example** (Read the service key)
 *
 * ```ts
 * import { SourceTextResolver } from "@beep/file-processing/SourceText/SourceTextResolverService"
 *
 * SourceTextResolver.key // => "@beep/file-processing/SourceTextResolver"
 * ```
 *
 * @category services
 */
export class SourceTextResolver extends Context.Service<SourceTextResolver, SourceTextResolverShape>()(
  $I.id("SourceTextResolver")
) {}
