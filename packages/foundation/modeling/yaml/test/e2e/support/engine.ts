import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as P from "effect/Predicate"

import type { YamlNode } from "@beep/yaml/YamlNode"

import { buildAnchorMap, getNodeValue } from "../../../src/internal/composer/anchors.ts"
import { composeAllDocuments, composeFirstDocument } from "../../../src/internal/composer/document.ts"
import type { RawDiagnostic } from "../../../src/internal/diagnostics.ts"
import { isFatalCode } from "../../../src/internal/diagnostics.ts"
import { ParseOptionsInput } from "../../../src/internal/options.ts"
import { StringifyOptionsInput } from "../../../src/internal/options.ts"
import type { RawYamlDocument } from "../../../src/internal/rawDocument.ts"
import { stringifyDocument as stringifyRawDocument, stringifyValue } from "../../../src/internal/stringifier.ts"

export { buildAnchorMap, getNodeValue }

/** Raw aggregate parse failure (the facade will materialize YamlParseError). */
export interface RawParseFailure {
  readonly errors: ReadonlyArray<RawDiagnostic>
}

/** v3 `parseDocument` semantics: fail when any fatal-code diagnostic exists. */
export function parseDocument(
  text: string,
  options?: ParseOptionsInput
): Effect.Effect<RawYamlDocument, RawParseFailure>
export function parseDocument(
  options?: ParseOptionsInput
): (text: string) => Effect.Effect<RawYamlDocument, RawParseFailure>
export function parseDocument(
  ...args: [text: string, options?: ParseOptionsInput | undefined] | [options?: ParseOptionsInput | undefined]
):
  | Effect.Effect<RawYamlDocument, RawParseFailure>
  | ((text: string) => Effect.Effect<RawYamlDocument, RawParseFailure>) {
  return dual<
    (
      ...args: [text: string, options?: ParseOptionsInput | undefined] | [options?: ParseOptionsInput | undefined]
    ) =>
      | Effect.Effect<RawYamlDocument, RawParseFailure>
      | ((text: string) => Effect.Effect<RawYamlDocument, RawParseFailure>),
    (text: string, options?: ParseOptionsInput) => Effect.Effect<RawYamlDocument, RawParseFailure>
  >(
    (args) => P.isString(args[0]),
    function parseDocument(text: string, options?: ParseOptionsInput): Effect.Effect<RawYamlDocument, RawParseFailure> {
      return Effect.suspend(() => {
        const doc = composeFirstDocument(text, ParseOptionsInput.fromOptions(options))
        const fatal = A.filter(doc.errors, (e) => isFatalCode(e.code))
        return A.isReadonlyArrayNonEmpty(fatal) ? Effect.fail({ errors: fatal }) : Effect.succeed(doc)
      })
    }
  )(...args)
}

/** v3 `parseAllDocuments` semantics: stream-level InvalidDirective + per-doc fatals. */
export function parseAllDocuments(
  text: string,
  options?: ParseOptionsInput
): Effect.Effect<ReadonlyArray<RawYamlDocument>, RawParseFailure>
export function parseAllDocuments(
  options?: ParseOptionsInput
): (text: string) => Effect.Effect<ReadonlyArray<RawYamlDocument>, RawParseFailure>
export function parseAllDocuments(
  ...args: [text: string, options?: ParseOptionsInput | undefined] | [options?: ParseOptionsInput | undefined]
):
  | Effect.Effect<ReadonlyArray<RawYamlDocument>, RawParseFailure>
  | ((text: string) => Effect.Effect<ReadonlyArray<RawYamlDocument>, RawParseFailure>) {
  return dual<
    (
      ...args: [text: string, options?: ParseOptionsInput | undefined] | [options?: ParseOptionsInput | undefined]
    ) =>
      | Effect.Effect<ReadonlyArray<RawYamlDocument>, RawParseFailure>
      | ((text: string) => Effect.Effect<ReadonlyArray<RawYamlDocument>, RawParseFailure>),
    (text: string, options?: ParseOptionsInput) => Effect.Effect<ReadonlyArray<RawYamlDocument>, RawParseFailure>
  >(
    (args) => P.isString(args[0]),
    function parseAllDocuments(
      text: string,
      options?: ParseOptionsInput
    ): Effect.Effect<ReadonlyArray<RawYamlDocument>, RawParseFailure> {
      return Effect.suspend(() => {
        const { documents, streamErrors } = composeAllDocuments(text, ParseOptionsInput.fromOptions(options))
        const fatal = [
          ...A.filter(streamErrors, (e) => e.code === "InvalidDirective"),
          ...A.flatMap(documents, (d) => A.filter(d.errors, (e) => isFatalCode(e.code)))
        ]
        return A.isReadonlyArrayNonEmpty(fatal) ? Effect.fail({ errors: fatal }) : Effect.succeed(documents)
      })
    }
  )(...args)
}

/** v3 `parse` semantics: single-doc value parse with DuplicateKey promotion. */
export function parse(text: string, options?: ParseOptionsInput): Effect.Effect<unknown, RawParseFailure>
export function parse(options?: ParseOptionsInput): (text: string) => Effect.Effect<unknown, RawParseFailure>
export function parse(
  ...args: [text: string, options?: ParseOptionsInput | undefined] | [options?: ParseOptionsInput | undefined]
): Effect.Effect<unknown, RawParseFailure> | ((text: string) => Effect.Effect<unknown, RawParseFailure>) {
  return dual<
    (
      ...args: [text: string, options?: ParseOptionsInput | undefined] | [options?: ParseOptionsInput | undefined]
    ) => Effect.Effect<unknown, RawParseFailure> | ((text: string) => Effect.Effect<unknown, RawParseFailure>),
    (text: string, options?: ParseOptionsInput) => Effect.Effect<unknown, RawParseFailure>
  >(
    (args) => P.isString(args[0]),
    function parse(text: string, options?: ParseOptionsInput): Effect.Effect<unknown, RawParseFailure> {
      const uniqueKeys = (P.isUndefined(options) ? ParseOptionsInput.make({}) : options).uniqueKeys
      return parseDocument(text, options).pipe(
        Effect.flatMap((doc) => {
          if (uniqueKeys) {
            const dupErrors = A.filter(doc.warnings, (w) => w.code === "DuplicateKey")
            if (A.isReadonlyArrayNonEmpty(dupErrors)) {
              return Effect.fail({ errors: dupErrors })
            }
          }
          const anchors = MutableHashMap.empty<string, YamlNode>()
          return Effect.succeed(getNodeValue(doc.contents, anchors))
        })
      )
    }
  )(...args)
}

/** Sync stringify of a plain value (engine `stringifyValue`), with the engine's default options. */
export const stringify = (value: unknown): string => stringifyValue(value, StringifyOptionsInput.make({}))

/** Sync stringify of a raw composed document. */
export const stringifyDocument: {
  (options: StringifyOptionsInput): (doc: RawYamlDocument) => string
  (doc: RawYamlDocument, options: StringifyOptionsInput): string
} = dual(2, (doc: RawYamlDocument, options: StringifyOptionsInput): string => stringifyRawDocument(doc, options))
