/**
 * The lossless document concept: TomlDocument pairs the source text with the
 * parser's linear expression CST and any semantic violations as diagnostics
 * data. Syntax errors fail `parse` typed; a syntactically valid but
 * semantically illegal document still parses, stays editable, and refuses
 * only at `toValue`.
 *
 * **Details**
 *
 * The engine throws raw carriers (`RawTomlError`, `GuardExceeded`); this
 * module materializes `TomlDiagnostic` instances and the tagged
 * `TomlParseError`, so the dependency edge runs facade to engine only.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { TomlParseError } from "./Toml.ts"
import { TomlDiagnostic } from "./TomlDiagnostic.schema.ts"
import { TomlExpression } from "./TomlNode.schema.ts"
import { RawTomlError, rethrowForeign } from "./internal/diagnostics.ts"
import { $I } from "./internal/identity.ts"
import { parseExpressions } from "./internal/parser.ts"
import { analyze, buildValue } from "./internal/semantic.ts"

const analyzeToDiagnostics: {
  (text: string): (expressions: ReadonlyArray<TomlExpression>) => Effect.Effect<ReadonlyArray<TomlDiagnostic>>
  (expressions: ReadonlyArray<TomlExpression>, text: string): Effect.Effect<ReadonlyArray<TomlDiagnostic>>
} = dual(2, (expressions: ReadonlyArray<TomlExpression>, text: string): Effect.Effect<ReadonlyArray<TomlDiagnostic>> =>
  Effect.try({
    try: () => analyze(expressions),
    catch: (defect) =>
      RawTomlError.is(defect) ? TomlDiagnostic.fromRaw(text, defect.diagnostic) : rethrowForeign(defect)
  }).pipe(
    Effect.as(A.empty<TomlDiagnostic>()),
    Effect.catch((diagnostic) => Effect.succeed(A.of(diagnostic)))
  )
)

/**
 * A parsed TOML document that never loses a byte: the `source` text, the
 * linear (TomlExpression:type) CST whose spans tile the source exactly, and
 * any semantic violations as TomlDiagnostic data.
 *
 * **Details**
 *
 * `parse` fails typed only on lex/parse errors; a syntactically valid but
 * semantically illegal document (say, a duplicate key) still parses with the
 * violation recorded in `diagnostics`, so the text stays inspectable and
 * editable. `stringify` reconstructs the source by concatenating expression
 * spans — that the result equals `source` is the span-bookkeeping proof, held
 * byte-exact across the full toml-test corpus. `toValue` refuses on a
 * non-empty `diagnostics`.
 *
 * Construct via {@link TomlDocument.parse}; `TomlDocument.make` is for
 * synthetic documents.
 *
 * **Example** (Preserve TOML source and decode its value)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { TomlDocument } from "@beep/toml/TomlDocument"
 *
 * const doc = Effect.runSync(TomlDocument.parse('name = "Alice"\n'))
 * doc.stringify() // => 'name = "Alice"\n'
 * Effect.runSync(doc.toValue()) // => { name: "Alice" }
 * ```
 *
 * @see {@link TomlDocument.Encoded} for fields such as `source` and `expressions`
 * @see {@link TomlDiagnostic} for the problems reported while parsing
 * @see {@link TomlExpression} for the expressions in source order
 * @category models
 */
export class TomlDocument extends S.Class<TomlDocument, { readonly brand: unique symbol }>($I.id("TomlDocument"))(
  {
    source: S.String.pipe(
      S.annotateKey({
        description: "Original TOML text preserved exactly, including comments, whitespace and line endings"
      })
    ),
    expressions: S.Array(TomlExpression).pipe(
      S.annotateKey({
        description: "Top-level constructs and trivia in document order, with spans covering the original text exactly"
      })
    ),
    diagnostics: S.Array(TomlDiagnostic).pipe(
      S.annotateKey({
        description: "Semantic violations recorded during parsing that prevent conversion to a plain value"
      })
    )
  },
  {
    description:
      "A parsed TOML document that never loses a byte: the `source` text, the linear (TomlExpression:type) CST whose spans tile the source exactly, and any semantic violations as TomlDiagnostic data."
  }
) {
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Parse TOML text into a lossless document. Fails with
   * {@link TomlParseError} only on lex/parse errors — including a
   * nesting-depth bomb, which surfaces as a `NestingDepthExceeded`
   * diagnostic, never an unhandled defect. Semantic violations do not fail:
   * they land in `diagnostics` as data (first violation wins, so there is at
   * most one today; the array shape is the contract).
   *
   * **Example** (Keep a duplicate key inspectable)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { TomlDocument } from "@beep/toml/TomlDocument"
   *
   * const doc = Effect.runSync(TomlDocument.parse("name = 1\nname = 2\n"))
   * doc.diagnostics.length // => 1
   * ```
   *
   * @category converting
   */
  static readonly parse = Effect.fn("TomlDocument.parse")(function* (
    text: string
  ): Effect.fn.Return<TomlDocument, TomlParseError> {
    const expressions = yield* Effect.try({
      try: () => parseExpressions(text),
      catch: (defect) => TomlParseError.fromDefect(text, defect)
    })
    const diagnostics = yield* analyzeToDiagnostics(expressions, text)
    return TomlDocument.make({ source: text, expressions, diagnostics })
  })

  /**
   * A `Schema<TomlDocument, string>` decoding TOML text into a full document
   * (source, expressions, diagnostics) and encoding a document back to its
   * byte-exact text.
   *
   * **Details**
   *
   * Schema-producing: each call returns a fresh schema whose derivation
   * caches are not shared across calls; bind the result to a `const` on hot
   * paths.
   *
   * **Example** (Decode and encode a lossless document)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { TomlDocument } from "@beep/toml/TomlDocument"
   *
   * const codec = TomlDocument.schema()
   * const doc = Effect.runSync(S.decodeEffect(codec)("name = 1\n"))
   * Effect.runSync(S.encodeEffect(codec)(doc)) // => "name = 1\n"
   * ```
   *
   * @category converting
   */
  static schema(): S.Codec<TomlDocument, string> {
    return S.String.pipe(
      S.decodeTo(
        S.instanceOf(TomlDocument),
        SchemaTransformation.transformEffect({
          decode: (input: string) =>
            TomlDocument.parse(input).pipe(
              Effect.mapError((error) => new SchemaIssue.InvalidValue({ message: error.message }, input))
            ),
          encode: (doc: TomlDocument) => Effect.succeed(doc.stringify())
        })
      )
    )
  }

  /**
   * Materialize the document's plain JavaScript value. Fails with
   * {@link TomlParseError} carrying the stored `diagnostics` when the parse
   * recorded semantic violations; otherwise builds the value from the
   * expression list (already validated, so the defensive materialization
   * wrapper is belt-and-suspenders).
   *
   * **Example** (Build the semantic value)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { TomlDocument } from "@beep/toml/TomlDocument"
   *
   * const doc = Effect.runSync(TomlDocument.parse("count = 2\n"))
   * Effect.runSync(doc.toValue()) // => { count: 2 }
   * ```
   *
   * @category converting
   */
  toValue(): Effect.Effect<unknown, TomlParseError> {
    return A.isReadonlyArrayNonEmpty(this.diagnostics)
      ? Effect.fail(TomlParseError.make({ diagnostics: this.diagnostics }))
      : Effect.try({
          try: () => buildValue(this.expressions),
          catch: (defect) => TomlParseError.fromDefect(this.source, defect)
        })
  }

  /**
   * Reconstruct the document text by concatenating each expression's source
   * span in order. The expression spans tile the source exactly, so the
   * result equals `source` byte-for-byte — the round-trip contract this
   * class exists to prove. Pure and total.
   *
   * **Example** (Retain comments and spacing)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { TomlDocument } from "@beep/toml/TomlDocument"
   *
   * const doc = Effect.runSync(TomlDocument.parse("# comment\ncount = 2\n"))
   * doc.stringify() // => "# comment\ncount = 2\n"
   * ```
   *
   * @category converting
   */
  stringify(): string {
    return A.join(
      A.map(this.expressions, (expression) =>
        Str.slice(expression.offset, expression.offset + expression.length)(this.source)
      ),
      ""
    )
  }
}
export declare namespace TomlDocument {
  /**
   * `TomlDocument` as it is encoded.
   *
   * @see {@link TomlDocument} for the schema that checks fields such as `source` and `expressions`
   * @category models
   */
  export interface Encoded {
    readonly source: string
    readonly expressions: ReadonlyArray<TomlExpression.Encoded>
    readonly diagnostics: ReadonlyArray<TomlDiagnostic.Encoded>
  }
}
