/**
 * The parsed-document concept: YamlDocument (root AST node plus
 * errors/warnings-as-data, directives and document framing) and
 * YamlDirective.
 *
 * **Details**
 *
 * The recoverable-parse design lives here: non-fatal diagnostics surface as
 * data on `errors`/`warnings` while fatal ones fail `parse`/`parseAll` with a
 * typed `YamlParseError`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"

import * as O from "@beep/utils/Option"

import type { YamlParseOptions, YamlStringifyOptions } from "./Yaml.ts"
import { YamlParseError, YamlStringifyError } from "./Yaml.ts"
import { YamlDiagnostic } from "./YamlDiagnostic.schema.ts"
import type { YamlNode as YamlNodeType } from "./YamlNode.ts"
import { YamlNode } from "./YamlNode.ts"
import { RawDirective, RawYamlDocument } from "./YamlRawDocument.schema.ts"
import { composeAllDocuments, composeFirstDocument } from "./internal/composer/document.ts"
import { isFatalCode } from "./internal/diagnostics.ts"
import { $I } from "./internal/identity.ts"
import { ParseOptionsInput, StringifyOptionsInput } from "./internal/options.ts"
import { stringifyDocumentResult, stringifyErrorDiagnostic } from "./internal/stringifier.ts"

/**
 * A YAML directive appearing before a document (e.g. `%YAML 1.2` or `%TAG ! tag:example.com,2000:`). `"YAML"`
 * and `"TAG"` are the YAML 1.2 spec-defined directives; any other name is a reserved directive preserved for
 * round-trip fidelity.
 *
 * **Example** (Construct a YAML version directive)
 *
 * ```ts
 * import { YamlDirective } from "@beep/yaml/YamlDocument"
 *
 * const directive = YamlDirective.make({ name: "YAML", parameters: ["1.2"] })
 * directive.parameters[0] // => "1.2"
 * ```
 *
 * @see {@link YamlDirective.Encoded} for the `name` and `parameters` fields
 * @category models
 */
export class YamlDirective extends S.Opaque<YamlDirective, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(
      S.annotateKey({
        description: "Directive identifier without the leading `%`, such as `YAML`, `TAG`, or a reserved directive"
      })
    ),
    parameters: S.Array(S.String).pipe(
      S.annotateKey({
        description:
          "Ordered whitespace-separated arguments following the directive identifier, excluding any trailing comment"
      })
    )
  }).pipe(
    $I.annotate("YamlDirective", {
      description:
        'A YAML directive appearing before a document (e.g. `%YAML 1.2` or `%TAG ! tag:example.com,2000:`). `"YAML"` and `"TAG"` are the YAML 1.2 spec-defined directives; any other name is a reserved directive preserved for round-trip fidelity.'
    })
  )
) {}

export declare namespace YamlDirective {
  /**
   * `YamlDirective` as it is encoded.
   *
   * @see {@link YamlDirective} for the schema that checks the `name` and `parameters` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly parameters: ReadonlyArray<string>
  }
}

/**
 * A parsed YAML document: the root (YamlNode:type) (or `null` when empty), recovered `errors` and `warnings` as
 * YamlDiagnostic data, the YamlDirective list, the optional document-level comments and the `---`/`...` framing
 * flags (absent flags read as `false`).
 *
 * **Details**
 *
 * `commentBefore` is a header block sitting AHEAD of a `---` marker; `comment`
 * is the trailing block after the content or the `...` marker. A header with
 * no marker, or one after the marker, belongs to the content rather than the
 * document — it leads the root node, or the first entry when there is no
 * marker to separate it from the item stream.
 *
 * Construct via {@link YamlDocument.parse} or {@link YamlDocument.parseAll}; `YamlDocument.make` is for
 * synthetic documents.
 *
 * **Example** (Parse a YAML document and inspect recovered errors)
 *
 * ```ts
 * import { YamlDocument } from "@beep/yaml/YamlDocument"
 * import * as Effect from "effect/Effect"
 *
 * const program = Effect.gen(function* () {
 *   const doc = yield* YamlDocument.parse("# header\nname: Alice\n")
 *   return doc.errors.length; // 0 — no recovered errors
 * })
 * Effect.runSync(program) // => 0
 * ```
 *
 * @see {@link YamlDocument.Encoded} for fields such as `contents` and `errors`
 * @see {@link YamlNode} for the root node held in `contents`
 * @see {@link YamlDirective} for the directives in the document header
 * @see {@link YamlDiagnostic} for problems reported while reading the document
 * @category models
 */
export class YamlDocument extends S.Class<YamlDocument, { readonly brand: unique symbol }>($I.id("YamlDocument"))(
  {
    contents: S.NullOr(S.suspend((): S.Codec<YamlNode, YamlNode.Encoded> => YamlNode)).pipe(
      S.annotateKey({ description: "Root YAML syntax node, or `null` for an empty document" })
    ),
    errors: S.Array(YamlDiagnostic).pipe(
      S.annotateKey({
        description:
          "Error diagnostics retained during document composition; successful parsing retains only non-fatal errors"
      })
    ),
    warnings: S.Array(YamlDiagnostic).pipe(
      S.annotateKey({ description: "Warning diagnostics retained during document composition" })
    ),
    directives: S.Array(YamlDirective).pipe(
      S.annotateKey({
        description:
          "Ordered directives preceding the document, including YAML version, tag declarations, and reserved directives"
      })
    ),
    commentBefore: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Document header comment block preceding the `---` marker"
      })
    ),
    comment: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Trailing document comment block after the contents or `...` marker"
      })
    ),
    hasDocumentStart: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether the document has an explicit `---` start marker; absence means `false`"
      })
    ),
    hasDocumentEnd: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether the document has an explicit `...` end marker; absence means `false`"
      })
    ),
    hasDocumentStartTab: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description:
          "Whether a tab immediately followed the source `---` marker, prompting a terminator during canonical stringification"
      })
    )
  },
  {
    description:
      "A parsed YAML document: the root (YamlNode:type) (or `null` when empty), recovered `errors` and `warnings` as YamlDiagnostic data, the YamlDirective list, the optional document-level comments and the `---`/`...` framing flags (absent flags read as `false`)."
  }
) {
  /**
   * Parse a single YAML document, keeping the full AST, directives and
   * recovered diagnostics. Fails with the aggregate {@link YamlParseError}
   * when any fatal-code diagnostic is present; non-fatal diagnostics are
   * data on the returned document.
   *
   * **Details**
   *
   * - `text`: The YAML source to parse.
   * - `options`: Optional {@link YamlParseOptions}; defaults apply for omitted fields.
   *
   * Returns an `Effect` that succeeds with the {@link YamlDocument}, or fails with {@link YamlParseError}.
   *
   * **Example** (Parse one document with its framing)
   *
   * ```ts
   * import { YamlDocument } from "@beep/yaml/YamlDocument"
   * import * as Effect from "effect/Effect"
   *
   * const document = Effect.runSync(YamlDocument.parse("---\nname: Alice\n"))
   * document.hasDocumentStart // => true
   * ```
   *
   * @category parsing
   */
  static readonly parse: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Parse a document in a pipe)
     *
     * ```ts
     * import { YamlParseOptions } from "@beep/yaml/Yaml"
     * import { YamlDocument } from "@beep/yaml/YamlDocument"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * const document = Effect.runSync(pipe("---\nname: Alice\n", YamlDocument.parse(YamlParseOptions.make({}))))
     * document.hasDocumentStart // => true
     * ```
     */
    (options?: YamlParseOptions): (text: string) => Effect.Effect<YamlDocument, YamlParseError>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Parse a document with options)
     *
     * ```ts
     * import { YamlParseOptions } from "@beep/yaml/Yaml"
     * import { YamlDocument } from "@beep/yaml/YamlDocument"
     * import * as Effect from "effect/Effect"
     *
     * const document = Effect.runSync(YamlDocument.parse("---\nname: Alice\n", YamlParseOptions.make({})))
     * document.hasDocumentStart // => true
     * ```
     */
    (text: string, options?: YamlParseOptions): Effect.Effect<YamlDocument, YamlParseError>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, options?: YamlParseOptions): Effect.Effect<YamlDocument, YamlParseError> =>
      Effect.suspend(() => {
        const index = YamlDiagnostic.positionIndex(text)
        const raw = composeFirstDocument(text, ParseOptionsInput.fromOptions(options))
        const fatal = A.filter(raw.errors, (e) => isFatalCode(e.code))
        if (A.isReadonlyArrayNonEmpty(fatal)) {
          return Effect.fail(
            YamlParseError.make({
              diagnostics: YamlDiagnostic.fromRawBatch(fatal, text, index),
              input: text
            })
          )
        }
        return Effect.succeed(fromRawDocument(raw, text, index))
      }).pipe(Effect.withSpan("YamlDocument.parse"))
  )

  /**
   * Parse a multi-document YAML stream into one {@link YamlDocument} per
   * document. Any fatal diagnostic in any document — or a stream-level
   * directive-placement error — fails the whole Effect.
   *
   * **Details**
   *
   * - `text`: The YAML stream to parse.
   * - `options`: Optional {@link YamlParseOptions}; defaults apply for omitted fields.
   *
   * Returns an `Effect` that succeeds with one {@link YamlDocument} per document, or fails with {@link YamlParseError}.
   *
   * **Example** (Parse a two document stream)
   *
   * ```ts
   * import { YamlDocument } from "@beep/yaml/YamlDocument"
   * import * as Effect from "effect/Effect"
   *
   * const documents = Effect.runSync(YamlDocument.parseAll("---\na: 1\n---\nb: 2\n"))
   * documents.length // => 2
   * ```
   *
   * @category parsing
   */
  static readonly parseAll: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Parse a stream of documents in a pipe)
     *
     * ```ts
     * import { YamlParseOptions } from "@beep/yaml/Yaml"
     * import { YamlDocument } from "@beep/yaml/YamlDocument"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * const documents = Effect.runSync(pipe("---\na: 1\n---\nb: 2\n", YamlDocument.parseAll(YamlParseOptions.make({}))))
     * documents.length // => 2
     * ```
     */
    (options?: YamlParseOptions): (text: string) => Effect.Effect<ReadonlyArray<YamlDocument>, YamlParseError>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Parse a stream of documents with options)
     *
     * ```ts
     * import { YamlParseOptions } from "@beep/yaml/Yaml"
     * import { YamlDocument } from "@beep/yaml/YamlDocument"
     * import * as Effect from "effect/Effect"
     *
     * const documents = Effect.runSync(YamlDocument.parseAll("---\na: 1\n---\nb: 2\n", YamlParseOptions.make({})))
     * documents.length // => 2
     * ```
     */
    (text: string, options?: YamlParseOptions): Effect.Effect<ReadonlyArray<YamlDocument>, YamlParseError>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, options?: YamlParseOptions): Effect.Effect<ReadonlyArray<YamlDocument>, YamlParseError> =>
      Effect.suspend(() => {
        const index = YamlDiagnostic.positionIndex(text)
        const { documents, streamErrors } = composeAllDocuments(text, ParseOptionsInput.fromOptions(options))
        const fatal = [
          ...A.filter(streamErrors, (e) => isFatalCode(e.code)),
          ...A.flatMap(documents, (d) => A.filter(d.errors, (e) => isFatalCode(e.code)))
        ]
        if (A.isReadonlyArrayNonEmpty(fatal)) {
          return Effect.fail(
            YamlParseError.make({
              diagnostics: YamlDiagnostic.fromRawBatch(fatal, text, index),
              input: text
            })
          )
        }
        return Effect.succeed(A.map(documents, fromRawDocument(text, index)))
      }).pipe(Effect.withSpan("YamlDocument.parseAll"))
  )

  /**
   * A `Schema<YamlDocument, string>` decoding YAML text into a full
   * document (AST, directives, diagnostics) and encoding a document back to
   * YAML text.
   *
   * **Details**
   *
   * Schema-producing: each call returns a fresh schema whose derivation
   * caches are not shared across calls; bind the result to a `const` on hot
   * paths.
   *
   * - `options`: Optional {@link YamlParseOptions} applied on decode.
   *
   * Returns A `Schema.Codec<YamlDocument, string>`.
   *
   * **Example** (Decode YAML through a document codec)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { YamlDocument } from "@beep/yaml/YamlDocument"
   * import * as S from "effect/Schema"
   *
   * const schema = YamlDocument.schema()
   * const document = await S.decodeEffect(schema)("name: Alice\n").pipe(Effect.runPromise)
   * document.errors.length // => 0
   * ```
   *
   * @category schemas
   */
  static schema(options?: YamlParseOptions): S.Codec<YamlDocument, string> {
    return S.String.pipe(
      S.decodeTo(
        S.instanceOf(YamlDocument),
        SchemaTransformation.transformEffect({
          decode: (input: string) =>
            YamlDocument.parse(input, options).pipe(
              Effect.mapError((error) => new SchemaIssue.InvalidValue({ message: error.message }, input))
            ),
          encode: (doc: YamlDocument) =>
            doc
              .stringify()
              .pipe(Effect.mapError((error) => new SchemaIssue.InvalidValue({ message: error.message }, doc)))
        })
      )
    )
  }

  /**
   * Stringify this document (contents, directives and framing) as YAML.
   * Fails with {@link YamlStringifyError} on circular references introduced
   * into a synthetic AST (`CircularReference`) or on a synthetic AST nested
   * deeper than the stringifier's recursion budget (`NestingDepthExceeded`)
   * — both surface through the typed error channel rather than as an
   * unhandled stack-overflow defect.
   *
   * **Details**
   *
   * - `options`: Optional {@link YamlStringifyOptions}; defaults apply for omitted fields.
   *
   * Returns an `Effect` that succeeds with the YAML text, or fails with {@link YamlStringifyError}.
   *
   * **Gotchas**
   *
   * `YamlStringifyOptions.lineWidth` is not honored here: column-based
   * scalar folding exists only on the value path, through the entry points
   * that accept stringify options (`Yaml.stringify` and
   * `Yaml.stringifyResult`). The
   * document/node path threads `lineWidth` into its render context but
   * never reads it, so long scalars are emitted unfolded regardless of the
   * option. Callers that need folding should render the plain value
   * instead — `Yaml.stringifyWith(doc.toValue(), options)` — at the cost of
   * the document-level framing and styles this path preserves.
   *
   * **Example** (Render document framing as YAML)
   *
   * ```ts
   * import { YamlDocument } from "@beep/yaml/YamlDocument"
   * import * as Effect from "effect/Effect"
   *
   * const document = Effect.runSync(YamlDocument.parse("---\nname: Alice\n"))
   * Effect.runSync(document.stringify()) // => "---\nname: Alice\n"
   * ```
   *
   * @category serialization
   */
  stringify(options?: YamlStringifyOptions): Effect.Effect<string, YamlStringifyError> {
    return Effect.suspend(() =>
      stringifyDocumentResult(toRawDocument(this), StringifyOptionsInput.fromOptions(options)).pipe(
        Result.mapError((error) =>
          YamlStringifyError.make({ diagnostics: [stringifyErrorDiagnostic(error)], value: this })
        ),
        Effect.fromResult
      )
    )
  }

  /**
   * Reconstruct the plain JavaScript value of this document's contents,
   * resolving anchors and aliases. `null` for an empty document. Pure and
   * total.
   *
   * **Example** (Read the value of an empty document)
   *
   * ```ts
   * import { YamlDocument } from "@beep/yaml/YamlDocument"
   *
   * const document = YamlDocument.make({
   *   contents: null, errors: [], warnings: [], directives: []
   * })
   * document.toValue() // => null
   * ```
   *
   * @category destructors
   */
  toValue(): unknown {
    if (P.isNull(this.contents)) return null
    const anchors = MutableHashMap.empty<string, YamlNodeType>()
    return this.contents.toValue(anchors)
  }
}

export declare namespace YamlDocument {
  /**
   * `YamlDocument` as it is encoded.
   *
   * @see {@link YamlDocument} for the schema that checks fields such as `contents` and `errors`
   * @category models
   */
  export interface Encoded {
    readonly contents: null | YamlNode.Encoded
    readonly errors: ReadonlyArray<YamlDiagnostic.Encoded>
    readonly warnings: ReadonlyArray<YamlDiagnostic.Encoded>
    readonly directives: ReadonlyArray<YamlDirective.Encoded>
    readonly commentBefore?: string
    readonly comment?: string
    readonly hasDocumentStart?: boolean
    readonly hasDocumentEnd?: boolean
    readonly hasDocumentStartTab?: boolean
  }
}

/**
 * Materialize a raw engine document into the public class — including
 * documents whose diagnostics are fatal, which `YamlDocument.parse` refuses.
 * The lint layer builds its context through this so linting runs on
 * malformed input; it is NOT a second public parse entry point (not
 * re-exported from the package index).
 *
 * **Example** (Materialize a raw empty document)
 *
 * ```ts
 * import { documentFromRaw } from "@beep/yaml/YamlDocument"
 * import { RawYamlDocument } from "@beep/yaml/YamlRawDocument"
 *
 * const document = documentFromRaw(RawYamlDocument.make({
 *   contents: null, errors: [], warnings: [], directives: [],
 *   hasDocumentStart: false, hasDocumentEnd: false, hasDocumentStartTab: false
 * }), "")
 * document.contents // => null
 * ```
 *
 * @category constructors
 */
export const documentFromRaw: {
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Build an empty document)
   *
   * ```ts
   * import { documentFromRaw } from "@beep/yaml/YamlDocument"
   * import { RawYamlDocument } from "@beep/yaml/YamlRawDocument"
   *
   * const raw = RawYamlDocument.make({
   *   contents: null, errors: [], warnings: [], directives: [],
   *   hasDocumentStart: false, hasDocumentEnd: false, hasDocumentStartTab: false
   * })
   * documentFromRaw(raw, "").contents // => null
   * ```
   */
  (raw: RawYamlDocument, text: string): YamlDocument
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Build an empty document in a pipe)
   *
   * ```ts
   * import { documentFromRaw } from "@beep/yaml/YamlDocument"
   * import { RawYamlDocument } from "@beep/yaml/YamlRawDocument"
   * import { pipe } from "effect/Function"
   *
   * const raw = RawYamlDocument.make({
   *   contents: null, errors: [], warnings: [], directives: [],
   *   hasDocumentStart: false, hasDocumentEnd: false, hasDocumentStartTab: false
   * })
   * pipe(raw, documentFromRaw("")).contents // => null
   * ```
   */
  (text: string): (raw: RawYamlDocument) => YamlDocument
} = dual(2, (raw: RawYamlDocument, text: string): YamlDocument =>
  fromRawDocument(raw, text, YamlDiagnostic.positionIndex(text))
)

const fromRawDocument: {
  (text: string, index: ReturnType<typeof YamlDiagnostic.positionIndex>): (raw: RawYamlDocument) => YamlDocument
  (raw: RawYamlDocument, text: string, index: ReturnType<typeof YamlDiagnostic.positionIndex>): YamlDocument
} = dual(
  3,
  (raw: RawYamlDocument, text: string, index: ReturnType<typeof YamlDiagnostic.positionIndex>): YamlDocument =>
    YamlDocument.make({
      contents: raw.contents,
      errors: YamlDiagnostic.fromRawBatch(raw.errors, text, index),
      warnings: YamlDiagnostic.fromRawBatch(raw.warnings, text, index),
      directives: A.map(raw.directives, (d) => YamlDirective.make({ name: d.name, parameters: d.parameters })),
      ...O.getSomesStruct({ commentBefore: O.fromUndefinedOr(raw.commentBefore) }),
      ...O.getSomesStruct({ comment: O.fromUndefinedOr(raw.comment) }),
      hasDocumentStart: raw.hasDocumentStart,
      hasDocumentEnd: raw.hasDocumentEnd,
      hasDocumentStartTab: raw.hasDocumentStartTab
    })
)

function toRawDocument(doc: YamlDocument): RawYamlDocument {
  return RawYamlDocument.make({
    contents: doc.contents,
    errors: [],
    warnings: [],
    directives: A.map(doc.directives, (d) => RawDirective.make({ name: d.name, parameters: d.parameters })),
    ...O.getSomesStruct({ commentBefore: O.fromUndefinedOr(doc.commentBefore) }),
    ...O.getSomesStruct({ comment: O.fromUndefinedOr(doc.comment) }),
    hasDocumentStart: doc.hasDocumentStart === true,
    hasDocumentEnd: doc.hasDocumentEnd === true,
    hasDocumentStartTab: doc.hasDocumentStartTab === true
  })
}
