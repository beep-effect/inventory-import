/**
 * Credential-keyed toolkit composition.
 *
 * **Details**
 *
 * Build-time helper that folds a set of `SourceAuthRegistration`-tagged
 * layers into a single layer, applying the hybrid gate policy from
 * `SourceAuth`: `hard`-gated layers vanish from the fold entirely when their
 * credential is absent; `none`/`soft`-gated layers always fold in (they
 * degrade at call time instead — see `ApiKeyRequired`).
 *
 * Mounted layers fold via `Layer.mergeAll` (`Layer.orElse` does not exist in
 * Effect 4). Credential-conditional layer selection happens inside an effect
 * that a `Layer.unwrap` promotes back into a `Layer`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { SourceAuthRegistration } from "./SourceAuth.ts"
import { SourceAuthDecision, decideSourceAuthMount } from "./SourceAuth.ts"

/**
 * One credential-gated layer entry: a `SourceAuthRegistration` paired with
 * the layer that registers that source's toolkit into the host.
 *
 * **Example** (Construct a gated layer entry)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { SourceAuthRegistration } from "@beep/mcp-kit/SourceAuth"
 * import type { GatedLayer } from "@beep/mcp-kit/ToolkitComposition"
 *
 * const registration = SourceAuthRegistration.make({
 *   name: "Example",
 *   envVar: "MCP_KIT_EXAMPLE_DOES_NOT_EXIST",
 *   gate: "none"
 * })
 *
 * const entry: GatedLayer<never, never, never> = { layer: Layer.empty, registration }
 * entry.registration.name // => "Example"
 * ```
 *
 * @category models
 */
export interface GatedLayer<ROut, E, RIn> {
  /**
   * The layer to fold in when the registration decides to mount.
   */
  readonly layer: Layer.Layer<ROut, E, RIn>
  /**
   * The credential-gate registration that governs whether `layer` mounts.
   */
  readonly registration: SourceAuthRegistration
}

/**
 * Pairs a `SourceAuthRegistration` with the layer it gates, producing a
 * {@link GatedLayer} entry for {@link composeGatedLayers}.
 *
 * @category constructors
 */
export const gatedLayer: {
  /**
   * Data-first: the registration and the layer in one call.
   *
   * **Example** (Create an entry)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { SourceAuthRegistration } from "@beep/mcp-kit/SourceAuth"
   * import { gatedLayer } from "@beep/mcp-kit/ToolkitComposition"
   *
   * const registration = SourceAuthRegistration.make({
   *   name: "Example",
   *   envVar: "MCP_KIT_EXAMPLE_DOES_NOT_EXIST",
   *   gate: "none"
   * })
   *
   * gatedLayer(registration, Layer.empty).registration.name // => "Example"
   * ```
   */
  <ROut, E, RIn>(registration: SourceAuthRegistration, layer: Layer.Layer<ROut, E, RIn>): GatedLayer<ROut, E, RIn>
  /**
   * Data-last: the layer first, giving a function over a registration.
   *
   * **Example** (Create an entry in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Layer from "effect/Layer"
   *
   * import { SourceAuthRegistration } from "@beep/mcp-kit/SourceAuth"
   * import { gatedLayer } from "@beep/mcp-kit/ToolkitComposition"
   *
   * const registration = SourceAuthRegistration.make({
   *   name: "Example",
   *   envVar: "MCP_KIT_EXAMPLE_DOES_NOT_EXIST",
   *   gate: "none"
   * })
   *
   * pipe(registration, gatedLayer(Layer.empty)).registration.name // => "Example"
   * ```
   */
  <ROut, E, RIn>(layer: Layer.Layer<ROut, E, RIn>): (registration: SourceAuthRegistration) => GatedLayer<ROut, E, RIn>
} = dual(
  2,
  <ROut, E, RIn>(registration: SourceAuthRegistration, layer: Layer.Layer<ROut, E, RIn>): GatedLayer<ROut, E, RIn> => ({
    registration,
    layer
  })
)

const mountedLayer = <E, RIn>(
  entry: GatedLayer<never, E, RIn>
): Effect.Effect<O.Option<Layer.Layer<never, E, RIn>>, Config.ConfigError> =>
  decideSourceAuthMount(entry.registration).pipe(
    Effect.map((decision) => (SourceAuthDecision.$is("Mount")(decision) ? O.some(entry.layer) : O.none()))
  )

/**
 * Folds credential-gated layers into a single layer, applying the hybrid
 * gate policy: `hard`-gated entries vanish from the fold when their
 * credential is absent; `none`/`soft`-gated entries always fold in.
 *
 * **When to use**
 *
 * Use when composing an MCP host to build one `McpServer`-mountable layer
 * from several credential-gated source toolkits, so a missing hard-gated
 * credential removes that source's tools entirely rather than registering
 * broken tools.
 *
 * **Example** (Compose a hard-gated layer without its credential)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 *
 * import { SourceAuthRegistration } from "@beep/mcp-kit/SourceAuth"
 * import { composeGatedLayers, gatedLayer } from "@beep/mcp-kit/ToolkitComposition"
 *
 * const hardGated = SourceAuthRegistration.make({
 *   name: "Example",
 *   envVar: "MCP_KIT_EXAMPLE_DOES_NOT_EXIST",
 *   gate: "hard"
 * })
 *
 * const composed = composeGatedLayers(gatedLayer(hardGated, Layer.empty))
 * const built = Layer.build(composed).pipe(Effect.as("built"), Effect.scoped)
 * Effect.runSync(built) // => "built"
 * ```
 *
 * @category layers
 */
export const composeGatedLayers = <E = never, RIn = never>(
  ...entries: ReadonlyArray<GatedLayer<never, E, RIn>>
): Layer.Layer<never, Config.ConfigError | E, RIn> =>
  Layer.unwrap(
    Effect.forEach(entries, mountedLayer, { concurrency: 1 }).pipe(
      Effect.map(A.getSomes),
      Effect.map(
        A.match({
          onEmpty: (): Layer.Layer<never, E, RIn> => Layer.empty,
          onNonEmpty: (nonEmpty) => Layer.mergeAll(...nonEmpty)
        })
      )
    )
  )
