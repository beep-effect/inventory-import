/**
 * Confirm-plan piece kinds and the JSON the store binds for each kind.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { StoredJsonChange } from "@inventory/catalog-contract/Import/values/Change.value"
import { StagedReplacement } from "@inventory/catalog-domain/Confirm/values/StagedReplacement.value"
import { PlannedChange, PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"

import { $I } from "./identity.ts"
import { piece } from "./pieces.ts"

/**
 * Which ordered list a stored plan piece belongs to
 *
 * @see {@link PieceKind.Encoded} for the input alternatives `"Rows"` and `"Replacements"`
 * @category models
 */
export const PieceKind = LiteralKit(["Rows", "Replacements"]).pipe(
  $I.annotate("PieceKind", {
    description: "Which ordered list a stored plan piece belongs to"
  })
)
export type PieceKind = typeof PieceKind.Type
export declare namespace PieceKind {
  /**
   * The stored list discriminator, Rows or Replacements.
   *
   * @see {@link PieceKind} for the schema that distinguishes the cases `"Rows"` and `"Replacements"`
   * @category models
   */
  export type Encoded = "Rows" | "Replacements"
}

// The plan pieces store each planned change’s payload in JSON form.
const changes = S.Array(S.Struct({ ...PlannedChange.fields, change: StoredJsonChange }))
const rowCodec = S.Union([
  S.Struct({ ...PlannedRow.cases.Ready.fields, changes }),
  S.Struct({ ...PlannedRow.cases.Update.fields, changes }),
  PlannedRow.cases.Already,
  PlannedRow.cases.NotImported
]).pipe(
  S.toTaggedUnion("status"),
  S.decodeTo(S.toType(PlannedRow)),
  S.toCodecJson,
  $I.annotate("RowCodec", { description: "One planned row as it is stored in a confirm plan piece." })
)
const replacementCodec = S.revealCodec(StagedReplacement)
/**
 * The codec associated with each kind of confirmation plan piece.
 *
 * @category models
 */
export type PieceSchemas = {
  readonly [PieceKind.Enum.Rows]: typeof rowCodec
  readonly [PieceKind.Enum.Replacements]: typeof replacementCodec
}
/**
 * Codecs for a single planned row or replacement, indexed by piece kind.
 *
 * @category constants
 */
export const pieceSchemas: {
  readonly [K in PieceKind]: S.Codec<PieceSchemas[K]["Type"], PieceSchemas[K]["Encoded"]>
} = {
  [PieceKind.Enum.Rows]: rowCodec,
  [PieceKind.Enum.Replacements]: replacementCodec
}

/**
 * JSON codecs for nonempty lists of planned rows or replacements.
 *
 * @category constants
 */
export const piecePayloads: {
  readonly [K in PieceKind]: S.Codec<A.NonEmptyReadonlyArray<PieceSchemas[K]["Type"]>, string>
} = {
  Rows: piece(pieceSchemas.Rows),
  Replacements: piece(pieceSchemas.Replacements)
}
