/**
 * The failure of the Oxigraph SPARQL driver: why the engine could not be loaded, could not hold a dataset, could not
 * run a query or returned an answer the RDF model cannot hold.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Oxigraph SPARQL driver failure reason.
 *
 * **Details**
 *
 * `ImportFailed` is the WebAssembly package that would not load, `AdapterInvariant` a module or store the driver could
 * not use, `DatasetLoadFailed` a quad the store refused, `QueryFailed` a query the engine refused, and
 * `UnsupportedResult` an answer whose shape or terms the RDF model cannot hold.
 *
 * **Example** (Check a reason)
 *
 * ```ts
 * import { OxigraphSparqlErrorReason } from "@beep/oxigraph/Oxigraph"
 *
 * OxigraphSparqlErrorReason.is.QueryFailed("QueryFailed") // => true
 * ```
 *
 * @see {@link OxigraphSparqlErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const OxigraphSparqlErrorReason = LiteralKit([
  "ImportFailed",
  "AdapterInvariant",
  "DatasetLoadFailed",
  "QueryFailed",
  "UnsupportedResult"
]).pipe(
  $I.annotate("OxigraphSparqlErrorReason", {
    description: "Oxigraph SPARQL driver failure reason."
  })
)

export type OxigraphSparqlErrorReason = typeof OxigraphSparqlErrorReason.Type

export declare namespace OxigraphSparqlErrorReason {
  /**
   * Encoded string literal for {@link OxigraphSparqlErrorReason}.
   *
   * @see {@link OxigraphSparqlErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "ImportFailed" | "AdapterInvariant" | "DatasetLoadFailed" | "QueryFailed" | "UnsupportedResult"
}

/**
 * Typed Oxigraph SPARQL driver error.
 *
 * **Details**
 *
 * `message` is the engine's own words when it gave any, or a sentence naming what the driver could not do.
 *
 * **Example** (Make a query failure)
 *
 * ```ts
 * import { OxigraphSparqlError } from "@beep/oxigraph/Oxigraph"
 *
 * const error = OxigraphSparqlError.make({ reason: "QueryFailed", message: "Oxigraph rejected the query." })
 * error.reason // => "QueryFailed"
 * ```
 *
 * @see {@link OxigraphSparqlError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class OxigraphSparqlError extends S.TaggedError<OxigraphSparqlError, { readonly brand: unique symbol }>(
  $I.id("OxigraphSparqlError")
)(
  "OxigraphSparqlError",
  {
    reason: OxigraphSparqlErrorReason,
    message: S.String
  },
  {
    description: "Typed Oxigraph SPARQL driver error."
  }
) {
  static readonly equivalence = S.toEquivalence(OxigraphSparqlError)
}

export declare namespace OxigraphSparqlError {
  /**
   * Wire shape of a {@link OxigraphSparqlError}.
   *
   * @see {@link OxigraphSparqlError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OxigraphSparqlError"
    readonly reason: OxigraphSparqlErrorReason.Encoded
    readonly message: string
  }
}
