/**
 * The data passed between the CSV reader's stages.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"
import { CsvDiagnostic } from "../CsvDiagnostic.schema.ts"
import { CsvDelimiter } from "../CsvOptions.schema.ts"
import { CsvDelimiterFound, CsvEncodingFound } from "../CsvRead.schema.ts"
import { $CsvId } from "./identity.ts"
import { MachineConfig, RawRecord } from "./machine.ts"

const $I = $CsvId.create("Csv.codec")

const SepLineMatch = S.Tuple([
  S.String.annotateKey({ description: "The complete Excel separator hint" }),
  CsvDelimiter.annotateKey({ description: "The delimiter declared by the hint" }),
  S.String.annotateKey({ description: "The hint's line ending" })
]).pipe($I.annoteSchema("SepLineMatch", { description: "An Excel separator hint with a supported delimiter" }))

class Prepared extends S.Opaque<Prepared, { readonly brand: unique symbol }>()(
  S.Struct({ text: S.String, bom: S.Boolean, delimiter: CsvDelimiterFound, config: MachineConfig }).pipe(
    $I.annoteSchema("Prepared", { description: "Text and parser rules after settling the delimiter" })
  )
) {}

class Ran extends S.Opaque<Ran, { readonly brand: unique symbol }>()(
  S.Struct({ records: S.Array(RawRecord), diagnostics: S.Array(CsvDiagnostic) }).pipe(
    $I.annoteSchema("Ran", { description: "The records and diagnostics collected from the parser" })
  )
) {}

class Decoded extends S.Opaque<Decoded, { readonly brand: unique symbol }>()(
  S.Struct({ text: S.String, encoding: CsvEncodingFound }).pipe(
    $I.annoteSchema("Decoded", { description: "Decoded text and how its encoding was selected" })
  )
) {}

export type { Prepared, Ran, Decoded }

/** Schemas for the reader's stages and separator hint. */
export const readSchemas = { Prepared, Ran, Decoded, SepLineMatch }
