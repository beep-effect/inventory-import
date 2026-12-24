/**
 * A rebuild can list and read evidence and publish a complete generation of Witness tables.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Briefing } from "./Briefing.schema.ts"
import { GitHubLogin, MachineName, RepositoryName } from "./Common.schema.ts"
import { EvidenceFile, RunName } from "./Ingest.schema.ts"
import { CommitId, Merge } from "./Outcome.schema.ts"
import { WitnessTable } from "./Witness.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A physical table published in a rebuild generation.
 *
 * @see {@link GenerationTable.Encoded} for the input alternatives `WitnessTable.Encoded` and `"claim"`
 * @category models
 */
// literal-case: These are the physical Parquet table names used in generation paths.
export const GenerationTable = LiteralKit([...WitnessTable.literals, "claim"]).pipe(
  $I.annotate("GenerationTable", { description: "A physical table published in a rebuild generation." })
)
export type GenerationTable = typeof GenerationTable.Type

export declare namespace GenerationTable {
  /**
   * The table name used in a rebuild partition path.
   *
   * @see {@link GenerationTable} for the schema that distinguishes the cases `WitnessTable.Encoded` and `"claim"`
   * @category models
   */
  // literal-case: The physical Parquet table name.
  export type Encoded = WitnessTable.Encoded | "claim"
}

const errors = [HttpApiError.Unauthorized, HttpApiError.InternalServerError] as const
const binary = S.Uint8Array.pipe(HttpApiSchema.asUint8Array())
const generation = S.String.check(S.isPattern(/^[0-9a-f-]{36}$/))
const partition = S.String.check(S.isPattern(/^date=\d{4}-\d{2}-\d{2}\/part-[a-f0-9]{64}\.parquet$/))

/**
 * The evidence keys on one page of the private bucket
 *
 * **Details**
 *
 * The continuation is absent after the final page.
 *
 * @see {@link EvidencePage.Encoded} for the `keys` and `cursor` fields
 * @category models
 */
export class EvidencePage extends S.Opaque<EvidencePage, { readonly brand: unique symbol }>()(
  S.Struct({ keys: S.Array(S.String), cursor: S.optionalKey(S.String) }).pipe(
    $I.annotate("EvidencePage", { description: "The evidence keys on one page of the private bucket" })
  )
) {}

export declare namespace EvidencePage {
  /**
   * The encoded form accepted by the `EvidencePage` schema, with `keys`, `cursor`.
   *
   * @see {@link EvidencePage} for the schema that checks the `keys` and `cursor` fields
   * @category models
   */
  export interface Encoded {
    readonly keys: ReadonlyArray<string>
    readonly cursor?: string
  }
}

/**
 * The complete Witness generation readers can open
 *
 * **Details**
 *
 * The current generation is absent before the first publication.
 *
 * @see {@link WitnessGeneration.Encoded} for the `generation` field
 * @category models
 */
export class WitnessGeneration extends S.Opaque<WitnessGeneration, { readonly brand: unique symbol }>()(
  S.Struct({ generation: S.optionalKey(generation) }).pipe(
    $I.annotate("WitnessGeneration", { description: "The complete Witness generation readers can open" })
  )
) {}

export declare namespace WitnessGeneration {
  /**
   * The encoded form accepted by the `WitnessGeneration` schema, with `generation`.
   *
   * @see {@link WitnessGeneration} for the schema that checks the `generation` field
   * @category models
   */
  export interface Encoded {
    readonly generation?: string
  }
}

/**
 * Only these operations accept the independent rebuild credential.
 *
 * @category constants
 */
export const rebuildGroup = HttpApiGroup.make("rebuild").add(
  HttpApiEndpoint.get("checkpoint", "/outcomes/checkpoint", {
    query: { repository: RepositoryName },
    success: S.NullOr(CommitId),
    error: errors
  }),
  HttpApiEndpoint.put("record", "/outcomes/merge", {
    query: { previous: S.optionalKey(CommitId) },
    payload: Merge,
    success: S.Boolean,
    error: [...errors, HttpApiError.Conflict]
  }),
  HttpApiEndpoint.get("list", "/rebuild/evidence", {
    query: { cursor: S.optionalKey(S.String) },
    success: EvidencePage,
    error: errors
  }),
  HttpApiEndpoint.get("read", "/rebuild/object", {
    query: { person: GitHubLogin, machine: MachineName, run: RunName, file: EvidenceFile },
    success: binary,
    error: [...errors, HttpApiError.NotFound]
  }),
  HttpApiEndpoint.get("current", "/rebuild/current", { success: WitnessGeneration, error: errors }),
  HttpApiEndpoint.put("briefing", "/rebuild/briefing", {
    query: { generation },
    payload: Briefing,
    error: [...errors, HttpApiError.Conflict]
  }),
  HttpApiEndpoint.put("partition", "/rebuild/partition", {
    query: { generation, table: GenerationTable, partition, repository: S.optionalKey(RepositoryName) },
    payload: binary,
    error: [...errors, HttpApiError.Conflict]
  }),
  HttpApiEndpoint.put("publish", "/rebuild/current", {
    query: {
      generation,
      previous: S.optionalKey(generation),
      briefings: S.optionalKey(S.Literals(["Replace", "Retain"]))
    },
    error: [...errors, HttpApiError.Conflict]
  })
)
