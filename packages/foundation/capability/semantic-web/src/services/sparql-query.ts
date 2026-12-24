/**
 * Drivers implementing {@link SparqlQueryService} must choose the result that matches the requested profile.
 * The result union alone cannot enforce that match. {@link UnsupportedSparqlQueryServiceLive} fails every
 * query with `Unimplemented`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import { Dataset, Term } from "@beep/rdf/Rdf"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../internal/identity.ts"
import { serviceContractMetadata } from "../internal/serviceContractMetadata.ts"

const contractMetadata = serviceContractMetadata({
  specifications: [{ name: "SPARQL 1.1", disposition: "Informative" }],
  equivalenceBasis: "Exact query and result equality within a bounded execution envelope.",
  representations: [{ kind: "RDF/JS" }]
})

/**
 * Minimal v1 SPARQL profile.
 *
 * **Details**
 *
 * The three members are the SPARQL query forms the contract answers: `SELECT`, `ASK` and `CONSTRUCT`.
 *
 * **Example** (Check a profile)
 *
 * ```ts
 * import { SparqlQueryProfile } from "@beep/semantic-web/services/sparql-query"
 *
 * SparqlQueryProfile.is.Ask("Ask") // => true
 * ```
 *
 * @see {@link SparqlQueryProfile.Encoded} for the three query form names
 * @category models
 */
export const SparqlQueryProfile = LiteralKit(["Select", "Ask", "Construct"]).pipe(
  $I.annotate("SparqlQueryProfile", {
    description: "Minimal v1 SPARQL profile."
  })
)

export type SparqlQueryProfile = typeof SparqlQueryProfile.Type

export declare namespace SparqlQueryProfile {
  /**
   * Encoded string literal for {@link SparqlQueryProfile}.
   *
   * @see {@link SparqlQueryProfile} for the schema that recognizes supported query forms
   * @category models
   */
  export type Encoded = "Select" | "Ask" | "Construct"
}

/**
 * SPARQL query request.
 *
 * **Details**
 *
 * `timeoutMs`, when given, bounds how long an engine may run the query.
 *
 * **Example** (Make an ASK request)
 *
 * ```ts
 * import { makeDataset } from "@beep/rdf/Rdf"
 * import { SparqlQueryRequest } from "@beep/semantic-web/services/sparql-query"
 *
 * const request = SparqlQueryRequest.make({ query: "ASK { ?s ?p ?o }", profile: "Ask", dataset: makeDataset([]) })
 * request.profile // => "Ask"
 * ```
 *
 * @see {@link SparqlQueryRequest.Encoded} for the query text, profile, dataset and optional timeout
 * @see {@link SparqlQueryProfile} for the supported query forms
 * @category models
 */
export class SparqlQueryRequest extends S.Opaque<SparqlQueryRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    query: S.NonEmptyString,
    profile: SparqlQueryProfile,
    dataset: Dataset,
    timeoutMs: S.OptionFromOptionalKey(S.Natural).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe(
    $I.annotate("SparqlQueryRequest", {
      description: "SPARQL query request.",
      semanticSchemaMetadata: contractMetadata({
        canonicalName: "SparqlQueryRequest",
        overview: "SPARQL query request."
      })
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(SparqlQueryRequest)
  static readonly encodeEffect = S.encodeEffect(SparqlQueryRequest)
}

export declare namespace SparqlQueryRequest {
  /**
   * Wire shape of a {@link SparqlQueryRequest}.
   *
   * @see {@link SparqlQueryRequest} for the schema that checks query text and timeout
   * @category models
   */
  export interface Encoded {
    readonly query: string
    readonly profile: SparqlQueryProfile.Encoded
    readonly dataset: Dataset.Encoded
    readonly timeoutMs?: number
  }
}

/**
 * SPARQL select result.
 *
 * **Details**
 *
 * Each row binds a variable's name to the term it matched.
 *
 * **Example** (Make an empty select result)
 *
 * ```ts
 * import { SparqlSelectResult } from "@beep/semantic-web/services/sparql-query"
 *
 * const result = SparqlSelectResult.make({ profile: "Select", rows: [] })
 * result.rows // => []
 * ```
 *
 * @see {@link SparqlSelectResult.Encoded} for the variable bindings in each row
 * @category models
 */
export class SparqlSelectResult extends S.Opaque<SparqlSelectResult, { readonly brand: unique symbol }>()(
  S.Struct({
    profile: S.tag("Select"),
    rows: S.Array(S.Record(S.String, Term))
  }).pipe(
    $I.annotate("SparqlSelectResult", {
      description: "SPARQL select result.",
      semanticSchemaMetadata: contractMetadata({
        canonicalName: "SparqlSelectResult",
        overview: "SPARQL select result."
      })
    })
  )
) {}

export declare namespace SparqlSelectResult {
  /**
   * Wire shape of a {@link SparqlSelectResult}.
   *
   * @see {@link SparqlSelectResult} for the schema that reads RDF terms from SELECT rows
   * @category models
   */
  export interface Encoded {
    readonly profile: "Select"
    readonly rows: ReadonlyArray<{ readonly [variable: string]: Term.Encoded }>
  }
}

/**
 * SPARQL ask result.
 *
 * **Example** (Make a true ASK result)
 *
 * ```ts
 * import { SparqlAskResult } from "@beep/semantic-web/services/sparql-query"
 *
 * const result = SparqlAskResult.make({ profile: "Ask", value: true })
 * result.value // => true
 * ```
 *
 * @see {@link SparqlAskResult.Encoded} for the boolean answer and its profile tag
 * @category models
 */
export class SparqlAskResult extends S.Opaque<SparqlAskResult, { readonly brand: unique symbol }>()(
  S.Struct({
    profile: S.tag("Ask"),
    value: S.Boolean
  }).pipe(
    $I.annotate("SparqlAskResult", {
      description: "SPARQL ask result.",
      semanticSchemaMetadata: contractMetadata({ canonicalName: "SparqlAskResult", overview: "SPARQL ask result." })
    })
  )
) {}

export declare namespace SparqlAskResult {
  /**
   * Wire shape of a {@link SparqlAskResult}.
   *
   * @see {@link SparqlAskResult} for the schema that checks an ASK response
   * @category models
   */
  export interface Encoded {
    readonly profile: "Ask"
    readonly value: boolean
  }
}

/**
 * SPARQL construct result.
 *
 * **Example** (Make an empty construct result)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 * import { makeDataset } from "@beep/rdf/Rdf"
 * import { SparqlConstructResult } from "@beep/semantic-web/services/sparql-query"
 *
 * const result = SparqlConstructResult.make({ profile: "Construct", dataset: makeDataset([]) })
 * HashSet.size(result.dataset.quads) // => 0
 * ```
 *
 * @see {@link SparqlConstructResult.Encoded} for the dataset returned with the Construct tag
 * @category models
 */
export class SparqlConstructResult extends S.Opaque<SparqlConstructResult, { readonly brand: unique symbol }>()(
  S.Struct({
    profile: S.tag("Construct"),
    dataset: Dataset
  }).pipe(
    $I.annotate("SparqlConstructResult", {
      description: "SPARQL construct result.",
      semanticSchemaMetadata: contractMetadata({
        canonicalName: "SparqlConstructResult",
        overview: "SPARQL construct result."
      })
    })
  )
) {}

export declare namespace SparqlConstructResult {
  /**
   * Wire shape of a {@link SparqlConstructResult}.
   *
   * @see {@link SparqlConstructResult} for the schema that reads the constructed graph
   * @category models
   */
  export interface Encoded {
    readonly profile: "Construct"
    readonly dataset: Dataset.Encoded
  }
}

/**
 * SPARQL result union.
 *
 * **Example** (Decode an ASK result)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { SparqlQueryResult } from "@beep/semantic-web/services/sparql-query"
 *
 * const result = SparqlQueryResult.decodeUnknownResult({ profile: "Ask", value: false })
 * Result.isSuccess(result) // => true
 * ```
 *
 * @see {@link SparqlQueryResult.Encoded} for the three tagged response formats
 * @see {@link SparqlSelectResult} for variable bindings
 * @see {@link SparqlAskResult} for a boolean answer
 * @see {@link SparqlConstructResult} for a constructed dataset
 * @category models
 */
export const SparqlQueryResult = S.Union([SparqlSelectResult, SparqlAskResult, SparqlConstructResult]).pipe(
  S.toTaggedUnion("profile"),
  $I.annotate("SparqlQueryResult", {
    description: "SPARQL result union."
  }),
  withStatics((schema) => ({ decodeUnknownResult: S.decodeUnknownResult(schema) }))
)

export type SparqlQueryResult = typeof SparqlQueryResult.Type

export declare namespace SparqlQueryResult {
  /**
   * Wire shape of a {@link SparqlQueryResult}.
   *
   * @see {@link SparqlQueryResult} for the schema that selects a result by query profile
   * @category models
   */
  export type Encoded = SparqlSelectResult.Encoded | SparqlAskResult.Encoded | SparqlConstructResult.Encoded
}

/**
 * SPARQL query error reason.
 *
 * **Example** (Check a reason)
 *
 * ```ts
 * import { SparqlQueryErrorReason } from "@beep/semantic-web/services/sparql-query"
 *
 * SparqlQueryErrorReason.is.UnsupportedProfile("UnsupportedProfile") // => true
 * ```
 *
 * @see {@link SparqlQueryErrorReason.Encoded} for the failure codes a driver can report
 * @category models
 */
export const SparqlQueryErrorReason = LiteralKit(["UnsupportedProfile", "Unimplemented"]).pipe(
  $I.annotate("SparqlQueryErrorReason", {
    description: "SPARQL query error reason.",
    semanticSchemaMetadata: contractMetadata({
      canonicalName: "SparqlQueryErrorReason",
      overview: "SPARQL query error reason."
    })
  })
)

export type SparqlQueryErrorReason = typeof SparqlQueryErrorReason.Type

export declare namespace SparqlQueryErrorReason {
  /**
   * Encoded string literal for {@link SparqlQueryErrorReason}.
   *
   * @see {@link SparqlQueryErrorReason} for the schema that recognizes query failure reasons
   * @category models
   */
  export type Encoded = "UnsupportedProfile" | "Unimplemented"
}

/**
 * Typed SPARQL query error.
 *
 * **Example** (Refuse a profile)
 *
 * ```ts
 * import { SparqlQueryError } from "@beep/semantic-web/services/sparql-query"
 *
 * const error = SparqlQueryError.make({
 *   reason: "UnsupportedProfile",
 *   message: "The adapter only supports ASK queries."
 * })
 * error.reason // => "UnsupportedProfile"
 * ```
 *
 * @see {@link SparqlQueryError.Encoded} for the failure tag, reason and message
 * @category errors
 */
export class SparqlQueryError extends S.TaggedError<SparqlQueryError, { readonly brand: unique symbol }>(
  $I.id("SparqlQueryError")
)(
  "SparqlQueryError",
  {
    reason: SparqlQueryErrorReason,
    message: S.String
  },
  {
    description: "Typed SPARQL query error.",
    semanticSchemaMetadata: contractMetadata({
      canonicalName: "SparqlQueryError",
      overview: "Typed SPARQL query error."
    })
  }
) {
  static readonly equivalence = S.toEquivalence(SparqlQueryError)
}

export declare namespace SparqlQueryError {
  /**
   * Wire shape of a {@link SparqlQueryError}.
   *
   * @see {@link SparqlQueryError} for the typed failure returned by the query service
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SparqlQueryError"
    readonly reason: SparqlQueryErrorReason.Encoded
    readonly message: string
  }
}

/**
 * SPARQL query service contract shape: run one query over a dataset.
 *
 * @see {@link SparqlQueryService} for the service tag a query engine provides
 * @category services
 */
export interface SparqlQueryServiceShape {
  readonly execute: (request: SparqlQueryRequest) => Effect.Effect<SparqlQueryResult, SparqlQueryError>
}

/**
 * SPARQL query service tag: a driver provides it, a program asks for it.
 *
 * **Example** (Execute with a stand-in service)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { makeDataset } from "@beep/rdf/Rdf"
 * import { SparqlAskResult, SparqlQueryRequest, SparqlQueryService } from "@beep/semantic-web/services/sparql-query"
 * import type { SparqlQueryServiceShape } from "@beep/semantic-web/services/sparql-query"
 *
 * const execute: SparqlQueryServiceShape["execute"] = () =>
 *   Effect.succeed(SparqlAskResult.make({ profile: "Ask", value: true }))
 *
 * const request = SparqlQueryRequest.make({ query: "ASK { ?s ?p ?o }", profile: "Ask", dataset: makeDataset([]) })
 * const program = SparqlQueryService.use((service) => service.execute(request))
 *
 * const result = Effect.runSync(
 *   program.pipe(Effect.provideService(SparqlQueryService, SparqlQueryService.of({ execute })))
 * )
 * result.profile // => "Ask"
 * ```
 *
 * @see {@link SparqlQueryServiceShape} for the execute operation a driver implements
 * @category services
 */
export class SparqlQueryService extends Context.Service<SparqlQueryService, SparqlQueryServiceShape>()(
  $I.id("SparqlQueryService")
) {}

const execute: SparqlQueryServiceShape["execute"] = Effect.fn("UnsupportedSparqlQueryService.execute")(
  function* (): Effect.fn.Return<never, SparqlQueryError> {
    return yield* SparqlQueryError.make({
      reason: "Unimplemented",
      message: "No SPARQL engine is wired into the v1 semantic-web package."
    })
  }
)

/**
 * Unsupported default live layer for the minimal v1 SPARQL contract: every query fails with `Unimplemented`.
 *
 * **When to use**
 *
 * Where a program needs the service in its context and no engine is wired yet; a driver's layer replaces it.
 *
 * **Example** (Run the unsupported layer)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { makeDataset } from "@beep/rdf/Rdf"
 * import {
 *   SparqlQueryRequest,
 *   SparqlQueryService,
 *   UnsupportedSparqlQueryServiceLive
 * } from "@beep/semantic-web/services/sparql-query"
 *
 * const request = SparqlQueryRequest.make({ query: "ASK { ?s ?p ?o }", profile: "Ask", dataset: makeDataset([]) })
 * const error = Effect.runSync(
 *   SparqlQueryService.use((service) => Effect.flip(service.execute(request))).pipe(
 *     Effect.provide(UnsupportedSparqlQueryServiceLive)
 *   )
 * )
 * error.reason // => "Unimplemented"
 * ```
 *
 * @see {@link SparqlQueryService} for the service this layer provides
 * @see {@link SparqlQueryError} for the failure returned for every query
 * @category layers
 */
export const UnsupportedSparqlQueryServiceLive = Layer.succeed(SparqlQueryService, SparqlQueryService.of({ execute }))
