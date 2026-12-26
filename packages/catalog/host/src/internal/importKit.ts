/**
 * What every part of the import store is handed: the row schemas its statements share, what cuts a long list into
 * pieces, and the layer's clients (Drizzle's reads, D1's batch and run, randomness). `ImportStoreD1` builds its
 * parts on it, so a statement is defined once.
 *
 * **Gotchas**
 *
 * The one thing not to break: each schema here is the shape a statement binds or reads; a change to one changes the
 * SQL parameters of every part that reads it.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { D1Shape } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { changeFromStored, changeHowWords } from "@inventory/catalog-contract/Import/values/Change.value"
import { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { optionalPart } from "@inventory/catalog-domain/values/SplitPart.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Instant } from "@inventory/kernel/Text"

import { currentChange, previousChange } from "./changeInsert.ts"
import { $I } from "./identity.ts"
import { jsonPieces } from "./pieces.ts"

const RowsJson = StagedRow.Collection.FromJson
const DecisionJson = S.fromJsonString(RowDecision)
const ChoicesJson = MappingChoice.Collection.FromJson
/**
 * One row of one organization, by id
 *
 * **Details**
 *
 * The organization and id a statement uses to find one import.
 *
 * @see {@link Scope.Encoded} for the `org` and `id` fields
 * @category models
 */
export class Scope extends S.Opaque<Scope, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, id: S.String }).pipe(
    $I.annotate("Scope", {
      description: "One row of one organization, by id"
    })
  )
) {}
export declare namespace Scope {
  /**
   * The SQL parameters that restrict an import operation to its scope.
   *
   * @see {@link Scope} for the schema that checks the `org` and `id` fields
   * @category models
   */
  export interface Encoded {
    readonly org: OrganizationId.Encoded
    readonly id: string
  }
}
const Ids = S.Array(S.Struct({ id: S.String })).annotate({ description: "The ids a write returned" })

// The pieces the long lists travel in (`pieces.ts`): as many values as a statement reads well, and never more
// bytes than a bound value may have.
const textPieces = jsonPieces({ of: S.String, most: 5000 })

const changeReadFields = {
  importId: ImportId,
  fileName: S.String,
  rowNumber: S.Int,
  part: optionalPart(S.Int),
  sku: S.String,
  decidedByName: S.OptionFromNullOr(S.String),
  createdAt: Instant,
  takenBack: S.BooleanFromBit
}
const StoredChangeRow = S.Union([
  S.Struct({ ...changeReadFields, ...currentChange }),
  S.Struct({ ...changeReadFields, ...previousChange })
]).pipe(S.toTaggedUnion("basisFormat"))

const ChangeRow = StoredChangeRow.pipe(
  S.decodeTo(S.toType(ChangeRecord), {
    decode: SchemaGetter.transform((row) =>
      ChangeRecord.make({
        ...Struct.pick(row, [
          "importId",
          "fileName",
          "rowNumber",
          "part",
          "sku",
          "decidedByName",
          "createdAt",
          "takenBack"
        ]),
        recordedHow: StoredChangeRow.guards.Legacy(row) ? O.some(changeHowWords[row.how]) : O.none(),
        change: changeFromStored(row)
      })
    ),
    encode: SchemaGetter.forbiddenEncoding
  }),
  S.annotate({
    description:
      "A changed value as stored, with its part (0 for a row that is one item) and whether its item was taken back as 0 or 1"
  })
)

const now = DateTime.now

class UploadScope extends S.Opaque<UploadScope, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, actor: MemberId, id: S.String }).pipe(
    $I.annotate("UploadScope", { description: "The organization and member that own an upload, with its ID." })
  )
) {}

// What every part of the store in `internal/` is handed: the schemas above and
// what cuts a list into pieces.
const shared = {
  RowsJson,
  DecisionJson,
  ChoicesJson,
  Scope,
  Ids,
  textPieces,
  ChangeRow,
  now,
  UploadScope
}

/**
 * What a part of the store is handed: the shared schemas and the layer's clients.
 *
 * @category models
 */
export type ImportStoreKit = typeof shared & {
  readonly query: Effect.Success<typeof drizzleReads>
  readonly batch: D1Shape["batch"]
  readonly run: D1Shape["run"]
  readonly random: SecureRandom.SecureRandom["Service"]
}

/**
 * What every part of the store is handed, built from the layer's clients: the shared schemas, Drizzle's reads,
 * D1's batch and run, and randomness. A part that writes with Drizzle resolves its statements from the `Drizzle` in
 * context. `ImportStoreD1` builds its parts on it, so a statement is defined once.
 *
 * @category programs
 */
export const importStoreKit: Effect.Effect<ImportStoreKit, never, D1 | Drizzle | SecureRandom.SecureRandom> =
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const d1 = yield* D1
    const { batch, run } = d1
    const random = yield* SecureRandom.SecureRandom
    return { ...shared, query, batch, run, random }
  })
