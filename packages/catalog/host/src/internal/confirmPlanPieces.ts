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

import { piece } from "./pieces.ts"

export const PieceKind = LiteralKit(["rows", "replacements"]).annotate({
  description: "Which ordered list a stored plan piece belongs to"
})
export type PieceKind = typeof PieceKind.Type
export declare namespace PieceKind {
  export type Encoded = "rows" | "replacements"
}

// The plan pieces store each row's optional author in its JSON representation.
const changes = S.Array(S.Struct({ ...PlannedChange.fields, change: StoredJsonChange }))
const rowCodec = S.Union([
  S.Struct({ ...PlannedRow.cases.ready.fields, changes }),
  S.Struct({ ...PlannedRow.cases.update.fields, changes }),
  PlannedRow.cases.already,
  PlannedRow.cases.notImported
]).pipe(S.toTaggedUnion("status"), S.decodeTo(S.toType(PlannedRow)), S.toCodecJson)
const replacementCodec = S.revealCodec(StagedReplacement)
export type PieceSchemas = {
  readonly [PieceKind.Enum.rows]: typeof rowCodec
  readonly [PieceKind.Enum.replacements]: typeof replacementCodec
}
export const pieceSchemas: {
  readonly [K in PieceKind]: S.Codec<PieceSchemas[K]["Type"], PieceSchemas[K]["Encoded"]>
} = {
  [PieceKind.Enum.rows]: rowCodec,
  [PieceKind.Enum.replacements]: replacementCodec
}

export const piecePayloads: {
  readonly [K in PieceKind]: S.Codec<A.NonEmptyReadonlyArray<PieceSchemas[K]["Type"]>, string>
} = {
  rows: piece(pieceSchemas.rows),
  replacements: piece(pieceSchemas.replacements)
}
