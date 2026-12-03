/**
 * The port that reads the Witness tables the rebuild wrote, by table and by the days their partitions cover. Which
 * engine reads them is the implementation's; the model names none.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { TableUnreadable } from "./AgentRecord.errors.ts"
import type { WitnessRow } from "./Witness.schema.ts"
import { WitnessTable } from "./Witness.schema.ts"
import { $AgentRecordModelId } from "./internal/identity.ts"

const $I = $AgentRecordModelId.create("TableReader")

/**
 * A table, and the days of its partitions to read; no days reads them all.
 *
 * @category models
 */
export class TableRequest extends S.Opaque<TableRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    table: WitnessTable.pipe(S.annotateKey({ description: "The table to read" })),
    from: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "The first day to read, when the read is bounded" }),
      S.OptionFromOptionalKey
    ),
    through: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "The last day to read, when the read is bounded" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annoteSchema("TableRequest", { description: "A table, and the days of it to read" }))
) {}

/** `TableRequest` on the wire. */
export declare namespace TableRequest {
  export interface Encoded {
    readonly table: WitnessTable.Encoded
    readonly from?: string
    readonly through?: string
  }
}

/**
 * What a reader of the Witness tables does.
 *
 * @category services
 */
export interface TableReaderShape {
  /** The rows of one table over the days asked for, each with the version of the parser that wrote it. */
  readonly rows: (request: TableRequest) => Effect.Effect<ReadonlyArray<WitnessRow>, TableUnreadable>
}

/**
 * The reader of the Witness tables.
 *
 * @category services
 */
export class TableReader extends Context.Service<TableReader, TableReaderShape>()($I`TableReader`) {}
