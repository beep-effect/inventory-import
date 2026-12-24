/**
 * The read-only SQL port for an enrolled machine's Witness snapshot.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * A bounded SQL query over the Witness tables
 *
 * @see {@link WitnessSqlRequest.Encoded} for the `sql` field
 * @category models
 */
export class WitnessSqlRequest extends S.Opaque<WitnessSqlRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    sql: S.String.check(S.isMinLength(1), S.isMaxLength(20_000)).pipe(
      S.annotateKey({ description: "One read-only SELECT statement over the Witness tables" })
    )
  }).pipe($I.annotate("WitnessSqlRequest", { description: "A bounded SQL query over the Witness tables" }))
) {}

export declare namespace WitnessSqlRequest {
  /**
   * The WitnessSqlRequest representation on the wire.
   *
   * @see {@link WitnessSqlRequest} for the schema that checks the `sql` field
   * @category models
   */
  export interface Encoded {
    readonly sql: string
  }
}

/**
 * Column names and a bounded page of Witness query rows
 *
 * @see {@link WitnessSqlResult.Encoded} for fields such as `columns` and `rows`
 * @category models
 */
export class WitnessSqlResult extends S.Opaque<WitnessSqlResult, { readonly brand: unique symbol }>()(
  S.Struct({
    columns: S.Array(S.String).pipe(S.annotateKey({ description: "The names of the selected columns" })),
    rows: S.Json.pipe(S.Array, S.Array, S.annotateKey({ description: "Rows in the order returned by the statement" })),
    truncated: S.Boolean.pipe(S.annotateKey({ description: "Whether the result exceeded the row limit" }))
  }).pipe($I.annotate("WitnessSqlResult", { description: "Column names and a bounded page of Witness query rows" }))
) {}

export declare namespace WitnessSqlResult {
  /**
   * The WitnessSqlResult representation on the wire.
   *
   * @see {@link WitnessSqlResult} for the schema that checks fields such as `columns` and `rows`
   * @category models
   */
  export interface Encoded {
    readonly columns: ReadonlyArray<string>
    readonly rows: ReadonlyArray<ReadonlyArray<S.Json>>
    readonly truncated: boolean
  }
}

/**
 * The SQL tool could not read the snapshot
 *
 * @see {@link WitnessSqlRefused.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class WitnessSqlRefused extends S.TaggedError<WitnessSqlRefused, { readonly brand: unique symbol }>(
  $I.id("WitnessSqlRefused")
)(
  "WitnessSqlRefused",
  { reason: S.String.pipe(S.annotateKey({ description: "Why the statement did not return rows" })) },
  { description: "The SQL tool could not read the snapshot" }
) {
  override get message(): string {
    return this.reason
  }
}

export declare namespace WitnessSqlRefused {
  /**
   * The WitnessSqlRefused representation on the wire.
   *
   * @see {@link WitnessSqlRefused} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "WitnessSqlRefused"
    readonly reason: string
  }
}

/**
 * The effect that reads a configured snapshot.
 *
 * @category services
 */
export interface WitnessSqlShape {
  readonly query: (request: WitnessSqlRequest) => Effect.Effect<WitnessSqlResult, WitnessSqlRefused>
}

/**
 * SQL over a snapshot prepared for the machine before the query runs.
 *
 * @category services
 */
export class WitnessSql extends Context.Service<WitnessSql, WitnessSqlShape>()($I.id("WitnessSql")) {}
