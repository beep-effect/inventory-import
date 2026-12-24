/**
 * A read credential can open only the current repository-specific Witness partitions.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Hex from "effect/encoding/Hex"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"

import { Briefing } from "./Briefing.schema.ts"
import type { RepositoryName as Repository } from "./Common.schema.ts"
import { RepositoryName, Sha256 } from "./Common.schema.ts"
import { EvidencePage, WitnessGeneration } from "./RebuildApi.ts"
import { WitnessTable } from "./Witness.schema.ts"
import { $I } from "./internal/identity.ts"

const errors = [HttpApiError.Unauthorized, HttpApiError.Forbidden, HttpApiError.InternalServerError] as const
const generation = S.String.check(S.isPattern(/^[0-9a-f-]{36}$/))
const partition = S.String.check(S.isPattern(/^date=\d{4}-\d{2}-\d{2}\/part-[a-f0-9]{64}\.parquet$/))

/**
 * The table and relative Parquet filename
 *
 * @see {@link WitnessPartition.Encoded} for the `table` and `partition` fields
 * @category models
 */
export class WitnessPartition extends S.Opaque<WitnessPartition, { readonly brand: unique symbol }>()(
  S.Struct({
    table: WitnessTable,
    partition
  }).pipe($I.annotate("WitnessPartition", { description: "The table and relative Parquet filename" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(WitnessPartition)
}

export declare namespace WitnessPartition {
  /**
   * The WitnessPartition representation on the wire.
   *
   * @see {@link WitnessPartition} for the schema that checks the `table` and `partition` fields
   * @category models
   */
  export interface Encoded {
    readonly table: WitnessTable.Encoded
    readonly partition: string
  }
}

/**
 * The private Witness read token issued to an enrolled machine
 *
 * @see {@link WitnessReadToken.Encoded} for the witness read token supplied as a string
 * @category models
 */
export const WitnessReadToken = S.RedactedFromValue(S.String.check(S.isPattern(/^[a-f0-9]{64}$/))).pipe(
  $I.annotate("WitnessReadToken", { description: "The private Witness read token issued to an enrolled machine" })
)
export type WitnessReadToken = typeof WitnessReadToken.Type
export declare namespace WitnessReadToken {
  /**
   * The WitnessReadToken representation on the wire.
   *
   * @see {@link WitnessReadToken} for the schema that checks the witness read token supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Reader administration and the scoped queries for reading the current partitions.
 *
 * @category constants
 */
export const witnessReadGroup = HttpApiGroup.make("witness").add(
  HttpApiEndpoint.post("issue", "/witness/readers", {
    payload: S.Struct({ writer: Sha256 }),
    success: WitnessReadToken.pipe(HttpApiSchema.asText()),
    error: [...errors, HttpApiError.NotFound]
  }),
  HttpApiEndpoint.delete("revoke", "/witness/readers/:digest", { params: { digest: Sha256 }, error: errors }),
  HttpApiEndpoint.get("current", "/witness/current", {
    query: { repository: RepositoryName },
    success: WitnessGeneration,
    error: [...errors, HttpApiError.Conflict]
  }),
  HttpApiEndpoint.get("briefing", "/witness/briefing", {
    query: { repository: RepositoryName, generation, ...Briefing.fields.subject.fields },
    success: Briefing,
    error: [...errors, HttpApiError.Conflict, HttpApiError.NotFound]
  }),
  HttpApiEndpoint.get("list", "/witness/partitions", {
    query: { repository: RepositoryName, generation, cursor: S.optionalKey(S.String) },
    success: EvidencePage,
    error: [...errors, HttpApiError.Conflict]
  }),
  HttpApiEndpoint.get("read", "/witness/partition", {
    query: { repository: RepositoryName, generation, table: WitnessTable, partition },
    success: S.Uint8Array.pipe(HttpApiSchema.asUint8Array()),
    error: [...errors, HttpApiError.Conflict, HttpApiError.NotFound]
  })
)

/**
 * The prefix for one repository in a Witness generation.
 *
 * @category converting
 */
export const witnessRepositoryPrefix = (input: { readonly generation: string; readonly repository: Repository }) =>
  `witness/${input.generation}/reader/${Hex.encode(new TextEncoder().encode(input.repository))}/`

/**
 * Locate one briefing alongside its generation, outside the SQL partition listing.
 *
 * @category converting
 */
export const briefingKey = (input: {
  readonly generation: string
  readonly repository: Repository
  readonly subject: Briefing["subject"]
}) =>
  `witness/${input.generation}/briefings/${Hex.encode(new TextEncoder().encode(input.repository))}/${input.subject.kind}/${Hex.encode(new TextEncoder().encode(input.subject.name))}.json`
