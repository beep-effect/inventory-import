/**
 * The data passed between the CSV reader's stages.
 *
 * @packageDocumentation
 */

import { flow } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { CsvDiagnostic } from "../CsvDiagnostic.schema.ts"
import { CsvDelimiter } from "../CsvOptions.schema.ts"
import { CsvDelimiterFound, CsvEncodingFound } from "../CsvRead.schema.ts"
import { $I } from "./identity.ts"
import { MachineConfig, RawRecord } from "./machine.ts"

const SepLineMatch = S.Tuple([
  S.String.annotateKey({ description: "The complete Excel separator hint" }),
  CsvDelimiter.annotateKey({ description: "The delimiter declared by the hint" })
]).pipe(
  $I.annotate("SepLineMatch", { description: "An Excel separator hint with a supported delimiter" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

/** Recognizes a supported Excel separator hint at the start of the text.
 *
 * @category getters
 */
export const readSepLine = flow(Str.match(/^sep=([^\r\n])(?:\r\n|\n|\r)/), O.flatMap(SepLineMatch.decodeUnknownOption))

class Prepared extends S.Opaque<Prepared, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({ description: "The text after removing any BOM and recognized separator hint" }),
    bom: S.Boolean.annotateKey({ description: "Whether text preparation stripped a byte-order mark" }),
    delimiter: CsvDelimiterFound.annotateKey({ description: "The chosen delimiter and how it was selected" }),
    config: MachineConfig
  }).pipe($I.annotate("Prepared", { description: "Text and parser rules after settling the delimiter" }))
) {}

class Ran extends S.Opaque<Ran, { readonly brand: unique symbol }>()(
  S.Struct({
    records: S.Array(RawRecord).annotateKey({ description: "The records collected from the parser" }),
    diagnostics: S.Array(CsvDiagnostic.annotateKey({ description: "A finding reported by the parser" })).annotateKey({
      description: "The findings collected from the parser"
    })
  }).pipe($I.annotate("Ran", { description: "The records and diagnostics collected from the parser" }))
) {}

class Decoded extends S.Opaque<Decoded, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({ description: "The text decoded from the input bytes" }),
    encoding: CsvEncodingFound.annotateKey({
      description: "The encoding used to decode the bytes and how it was selected"
    })
  }).pipe($I.annotate("Decoded", { description: "Decoded text and how its encoding was selected" }))
) {}

/**
 * Text and parser rules after settling the delimiter
 *
 * @category models
 */
export type { Prepared }

/**
 * The records and diagnostics collected from the parser
 *
 * @category models
 */
export type { Ran }

/**
 * Decoded text and how its encoding was selected
 *
 * @category models
 */
export type { Decoded }

/**
 * Schemas for the reader's stages and separator hint.
 *
 * @category constants
 */
export const readSchemas = { Prepared, Ran, Decoded, SepLineMatch }
