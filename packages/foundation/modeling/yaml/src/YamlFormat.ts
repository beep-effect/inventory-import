/**
 * The formatting/modification concept: computing non-mutating edits that
 * reformat a document or change a value at a path, via the library's
 * parse → transform AST → stringify → diff pipeline.
 *
 * **Details**
 *
 * Cycle firewall: this module drives the internal engine directly
 * (`composeFirstDocumentCounted`, `stringifyDocument`) exactly as `Yaml.ts`
 * does; nothing imports `YamlFormat.ts` back.
 *
 * `format` builds its output AST from composer-bounded parsed nodes.
 * `modify`'s `jsValueToNode` rejects circular references and excessive
 * replacement depth while lowering the caller's value. The document and
 * replacement can still exceed the depth cap together, so `modify` also
 * translates `StringifyDepthExceeded` from its final stringify into a typed
 * `NestingDepthExceeded` diagnostic. Unexpected stringifier failures,
 * including `StringifyFailure`, remain defects.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual, identity, pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { defect } from "@beep/utils/Defect"
import * as O from "@beep/utils/Option"

import { YamlStringifyOptions } from "./Yaml.ts"
import { YamlDiagnostic } from "./YamlDiagnostic.schema.ts"
import type { YamlPath } from "./YamlEdit.schema.ts"
import { YamlEdit, YamlRange } from "./YamlEdit.schema.ts"
import type { QuoteStyle } from "./YamlNode.ts"
import { QuoteCompat, YamlMap, YamlNode, YamlPair, YamlScalar, YamlSeq } from "./YamlNode.ts"
import type { RawDiagnostic, RawDirective } from "./YamlRawDocument.schema.ts"
import { RawYamlDocument } from "./YamlRawDocument.schema.ts"
import { composeAllDocuments, composeFirstDocumentCounted } from "./internal/composer/document.ts"
import { MAX_NESTING_DEPTH } from "./internal/composer/state.ts"
import { hasWidth } from "./internal/cst.ts"
import { isFatalCode } from "./internal/diagnostics.ts"
import { computeEdits } from "./internal/diff.ts"
import { $I } from "./internal/identity.ts"
import { ParseOptionsInput, StringifyOptionsInput } from "./internal/options.ts"
import { requoteScalarText } from "./internal/requote.ts"
import {
  fallbackQuoteStyle,
  renderDoubleQuoted,
  renderSingleQuoted,
  stringifyDocument,
  stringifyDocumentResult,
  stringifyValue,
  stripNodeComments,
  wouldBeResolved11
} from "./internal/stringifier.ts"

const isYamlScalar = S.is(YamlScalar)
const isYamlMap = S.is(YamlMap)
const isYamlSeq = S.is(YamlSeq)
const isFiniteIndex = S.is(S.Finite)

class YamlFormatInvariantFailure extends S.TaggedError<YamlFormatInvariantFailure, { readonly brand: unique symbol }>(
  $I.id("YamlFormatInvariantFailure")
)(
  "YamlFormatInvariantFailure",
  {
    message: S.String.pipe(
      S.annotateKey({
        description: "The failed invariant encountered while navigating the YAML tree."
      })
    )
  },
  {
    description: "A defect raised when YAML modification encounters an inconsistent internal tree."
  }
) {}

/**
 * A range accepted at the `format`/`formatToString`/etc. call sites: either a
 * {@link YamlRange} instance or a plain `{ offset, length }` literal (the two
 * are structurally interchangeable — only `offset`/`length` are read).
 *
 * @category models
 */
export type YamlRangeLike = YamlRange | { readonly offset: number; readonly length: number }

/**
 * Options controlling formatting behavior: every YamlStringifyOptions field (derived, not hand-duplicated —
 * including `indentSequences`, `quoteStyle` and `quoteCompat`) plus `preserveComments` (default `true`), `range`
 * (restrict edits to a region; the positional `range` argument of YamlFormat.format takes precedence over this
 * field) and `requoteScalars` (default `false`).
 *
 * **Details**
 *
 * `requoteScalars` makes `quoteStyle` apply to scalars **already quoted in
 * the source** on the format path — by default formatting preserves an
 * existing scalar's own quote style, and `quoteStyle` governs only quotes the
 * stringifier introduces. When enabled, a re-quote happens only when it
 * provably preserves the parsed value: single→double applies proper
 * double-quote escaping, double→single is skipped whenever the value carries
 * characters single quotes cannot express (newlines, tabs, control and other
 * non-printable characters — single-quoted style can escape nothing but
 * `'`). Under `quoteStyle` `"Auto"` the target quote is chosen per scalar
 * from its value, the same way the stringifier chooses it. Plain scalars
 * stay plain, block scalars stay block, and scalars
 * carrying a tag or anchor — or spanning multiple source lines — are left
 * untouched. The option exists only where a source quote exists to re-quote:
 * it is read by {@link YamlFormat.format} / {@link YamlFormat.formatToString}
 * and is deliberately absent from `Yaml.stringify` (which serializes plain
 * values) and {@link YamlFormat.modify} (which takes a bare
 * {@link YamlStringifyOptions}).
 *
 * Construct with the validated `YamlFormattingOptions.make({ ... })` static —
 * the kit convention (never `new`). Call sites that take a
 * `YamlFormattingOptions` also accept a structurally-matching plain literal.
 *
 * **Example** (Format a mapping with indented sequence items)
 *
 * ```ts
 * import { YamlFormat, YamlFormattingOptions } from "@beep/yaml/YamlFormat";
 *
 * const options = YamlFormattingOptions.make({ indentSequences: true });
 * const formatted = YamlFormat.formatToString("key:\n- a\n- b\n", undefined, options);
 * formatted // => "key:\n  - a\n  - b\n"
 * ```
 *
 * @see {@link YamlFormattingOptions.Encoded} for fields such as `preserveComments` and `range`
 * @category models
 */
export class YamlFormattingOptions extends S.Opaque<YamlFormattingOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    ...YamlStringifyOptions.fields,
    preserveComments: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether formatting retains node and document comments; defaults to true"
      })
    ),
    range: S.optionalKey(YamlRange).pipe(
      S.annotateKey({
        description:
          "Source region in UTF-16 code units containing permitted formatting edits; a positional range takes precedence"
      })
    ),
    requoteScalars: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description:
          "Whether formatting applies `quoteStyle` to eligible already-quoted scalars when their parsed values remain unchanged; defaults to false"
      })
    )
  }).pipe(
    $I.annotate("YamlFormattingOptions", {
      description:
        "Options controlling formatting behavior: every YamlStringifyOptions field (derived, not hand-duplicated — including `indentSequences`, `quoteStyle` and `quoteCompat`) plus `preserveComments` (default `true`), `range` (restrict edits to a region; the positional `range` argument of YamlFormat.format takes precedence over this field) and `requoteScalars` (default `false`)."
    })
  )
) {}

export declare namespace YamlFormattingOptions {
  /**
   * `YamlFormattingOptions` as it is encoded.
   *
   * @see {@link YamlFormattingOptions} for the schema that checks fields such as `preserveComments` and `range`
   * @category models
   */
  export interface Encoded extends YamlStringifyOptions.Encoded {
    readonly preserveComments?: boolean
    readonly range?: YamlRange.Encoded
    readonly requoteScalars?: boolean
  }
}

/** The format-only options, resolved: a field the caller leaves out takes its starting value. */
class FormatSettings extends S.Opaque<FormatSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    preserveComments: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(true)),
      S.annotateKey({ description: "Whether formatting retains comments; starts `true`." })
    ),
    requoteScalars: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({ description: "Whether formatting requotes already-quoted scalars; starts `false`." })
    )
  }).pipe(
    $I.annotate("FormatSettings", {
      description: "The resolved format-only options: preserveComments and requoteScalars with their starting values."
    })
  )
) {
  /** The settings a caller's formatting options give, each field left out taking its starting value. */
  static fromOptions(options: YamlFormattingOptions | undefined): FormatSettings {
    return FormatSettings.make(
      P.isUndefined(options)
        ? {}
        : O.getSomesStruct({
            preserveComments: O.fromUndefinedOr(options.preserveComments),
            requoteScalars: O.fromUndefinedOr(options.requoteScalars)
          })
    )
  }
}

const NonFiniteIndexKind = LiteralKit(["NaN", "PositiveInfinity", "NegativeInfinity"]).pipe(
  $I.annotate("NonFiniteIndexKind", {
    description: "Distinguishes non-finite numeric indices without admitting non-finite schema numbers."
  })
)

/**
 * Tagged representation of NaN or signed infinity in a failed modification's echoed path; only the error payload
 * is normalized, navigation still receives the original number.
 *
 * **When to use**
 *
 * Use to tell a non-finite index apart from a key or a finite index when reading the `path` of a {@link YamlModificationError}.
 *
 * **Details**
 *
 * NaN or a signed infinity, as a failed modification's echoed `path` holds it in place of the number.
 *
 * Only the error's payload carries this form; navigation still receives the original number. Its `toString` is the
 * number's own spelling (`NaN`, `Infinity`, `-Infinity`).
 *
 * **Example** (Read a non-finite index)
 *
 * ```ts
 * import { NonFiniteIndex } from "@beep/yaml/YamlFormat"
 *
 * const index = NonFiniteIndex.make({ kind: "NaN" })
 * NonFiniteIndex.is(index) // => true
 * String(index) // => "NaN"
 * ```
 *
 * @see {@link NonFiniteIndex.Encoded} for the `_tag` and `kind` fields
 * @category models
 */
export class NonFiniteIndex extends S.TaggedClass<NonFiniteIndex, { readonly brand: unique symbol }>(
  $I.id("NonFiniteIndex")
)(
  "NonFiniteIndex",
  {
    kind: NonFiniteIndexKind.pipe(S.annotateKey({ description: "The original non-finite numeric index's IEEE kind" }))
  },
  {
    description:
      "Tagged representation of NaN or signed infinity in a failed modification's echoed path; only the error payload is normalized, navigation still receives the original number."
  }
) {
  static readonly is = S.is(this)

  override toString(): string {
    return NonFiniteIndexKind.match(this.kind, {
      NaN: () => "NaN",
      PositiveInfinity: () => "Infinity",
      NegativeInfinity: () => "-Infinity"
    })
  }
}

export declare namespace NonFiniteIndex {
  /**
   * `NonFiniteIndex` as it is encoded.
   *
   * @see {@link NonFiniteIndex} for the schema that checks the `_tag` and `kind` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NonFiniteIndex"
    readonly kind: "NaN" | "PositiveInfinity" | "NegativeInfinity"
  }
}

const nonFiniteIndexKind = Match.type<number>().pipe(
  Match.when(Number.POSITIVE_INFINITY, () => NonFiniteIndexKind.Enum.PositiveInfinity),
  Match.when(Number.NEGATIVE_INFINITY, () => NonFiniteIndexKind.Enum.NegativeInfinity),
  Match.orElse(() => NonFiniteIndexKind.Enum.NaN)
)

/**
 * A mapping key in a failed modification's echoed path.
 *
 * **When to use**
 *
 * Use to tell a key apart from an index when reading the `path` of a {@link YamlModificationError}.
 *
 * **Details**
 *
 * A mapping key, as a failed modification's echoed `path` holds it.
 *
 * Its `toString` is the key itself, so the error's message reads the path as the caller wrote it.
 *
 * **Example** (Read a key segment)
 *
 * ```ts
 * import { PathKey } from "@beep/yaml/YamlFormat"
 *
 * const key = PathKey.make({ key: "port" })
 * PathKey.is(key) // => true
 * String(key) // => "port"
 * ```
 *
 * @see {@link PathKey.Encoded} for the `_tag` and `key` fields
 * @category models
 */
export class PathKey extends S.TaggedClass<PathKey, { readonly brand: unique symbol }>($I.id("PathKey"))(
  "PathKey",
  {
    key: S.String.pipe(S.annotateKey({ description: "The mapping key the modification asked for" }))
  },
  {
    description: "A mapping key in a failed modification's echoed path."
  }
) {
  static readonly is = S.is(this)

  override toString(): string {
    return this.key
  }
}

export declare namespace PathKey {
  /**
   * `PathKey` as it is encoded.
   *
   * @see {@link PathKey} for the schema that checks the `_tag` and `key` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PathKey"
    readonly key: string
  }
}

/**
 * A finite sequence index in a failed modification's echoed path.
 *
 * **When to use**
 *
 * Use to tell an index apart from a key when reading the `path` of a {@link YamlModificationError}.
 *
 * **Details**
 *
 * A finite sequence index, as a failed modification's echoed `path` holds it.
 *
 * Its `toString` is the number's own spelling. NaN and the infinities are a {@link NonFiniteIndex} instead.
 *
 * **Example** (Read an index segment)
 *
 * ```ts
 * import { FiniteIndex } from "@beep/yaml/YamlFormat"
 *
 * const index = FiniteIndex.make({ index: 2 })
 * FiniteIndex.is(index) // => true
 * String(index) // => "2"
 * ```
 *
 * @see {@link FiniteIndex.Encoded} for the `_tag` and `index` fields
 * @category models
 */
export class FiniteIndex extends S.TaggedClass<FiniteIndex, { readonly brand: unique symbol }>($I.id("FiniteIndex"))(
  "FiniteIndex",
  {
    index: S.Finite.pipe(S.annotateKey({ description: "The finite sequence index the modification asked for" }))
  },
  {
    description: "A finite sequence index in a failed modification's echoed path."
  }
) {
  static readonly is = S.is(this)

  override toString(): string {
    return String(this.index)
  }
}

export declare namespace FiniteIndex {
  /**
   * `FiniteIndex` as it is encoded.
   *
   * @see {@link FiniteIndex} for the schema that checks the `_tag` and `index` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FiniteIndex"
    readonly index: number
  }
}

/**
 * A key, a finite index or a non-finite index in a failed modification's echoed path.
 *
 * **When to use**
 *
 * Use to read the `path` of a {@link YamlModificationError} one segment at a time, with `.match` or `.guards`.
 *
 * **Details**
 *
 * One segment of a failed modification's echoed path: a tagged {@link PathKey}, {@link FiniteIndex} or {@link NonFiniteIndex}.
 *
 * **Example** (Spell an echoed segment)
 *
 * ```ts
 * import { EchoedPathSegment, PathKey } from "@beep/yaml/YamlFormat"
 *
 * const spelled = EchoedPathSegment.match(PathKey.make({ key: "port" }), {
 *   PathKey: (segment) => segment.key,
 *   FiniteIndex: (segment) => String(segment.index),
 *   NonFiniteIndex: (segment) => segment.kind
 * })
 * spelled // => "port"
 * ```
 *
 * @see {@link EchoedPathSegment.Encoded} for the input alternatives including `PathKey.Encoded` and `FiniteIndex.Encoded`
 * @category models
 */
export const EchoedPathSegment = S.Union([PathKey, FiniteIndex, NonFiniteIndex]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("EchoedPathSegment", {
    description: "A key, a finite index or a non-finite index in a failed modification's echoed path."
  })
)

export type EchoedPathSegment = typeof EchoedPathSegment.Type

export declare namespace EchoedPathSegment {
  /**
   * `EchoedPathSegment` as it is encoded.
   *
   * @see {@link EchoedPathSegment} for the schema that distinguishes the cases including `PathKey.Encoded` and `FiniteIndex.Encoded`
   * @category models
   */
  export type Encoded = PathKey.Encoded | FiniteIndex.Encoded | NonFiniteIndex.Encoded
}

const echoSegment = (segment: string | number): EchoedPathSegment =>
  P.isString(segment)
    ? PathKey.make({ key: segment })
    : isFiniteIndex(segment)
      ? FiniteIndex.make({ index: segment })
      : NonFiniteIndex.make({ kind: nonFiniteIndexKind(segment) })

const echoErrorPath = (path: YamlPath): ReadonlyArray<EchoedPathSegment> => A.map(path, echoSegment)

/**
 * Raised when `YamlFormat.modify` cannot navigate the requested path against the composed AST (a structural
 * mismatch), the source fails to parse, the source is a multi-document stream (`MultiDocumentStream` — a path
 * names no particular document of a stream, so modify refuses rather than guessing), or the document's
 * directives end in a `---` line that carries content (`DirectiveCarryingDocument` — modify keeps the
 * `%YAML`/`%TAG` prologue verbatim only up to a bare or commented `---` marker, and dropping a `%TAG` would
 * orphan the shorthand tags that depend on it). Carries structured YamlDiagnostic entries — never a collapsed
 * `reason` string (the structure-preserving-errors house rule). The error itself has no `code` field: read the
 * code from the diagnostics — `error.diagnostics[0].code` is the primary failure.
 *
 * **Details**
 *
 * Carries structured {@link YamlDiagnostic} entries — never a collapsed
 * `reason` string (the structure-preserving-errors house rule). The error
 * itself has no `code` field: read the code from the diagnostics —
 * `error.diagnostics[0].code` is the primary failure.
 *
 * **Example** (Inspect a structured modification failure)
 *
 * ```ts
 * import { PathKey, YamlModificationError } from "@beep/yaml/YamlFormat";
 * import { YamlDiagnostic } from "@beep/yaml/YamlDiagnostic";
 *
 * const error = YamlModificationError.make({
 *   path: [PathKey.make({ key: "port" })],
 *   diagnostics: [YamlDiagnostic.fromRaw({
 *     code: "PathNotFound", message: "Missing port", offset: 0, length: 0,
 *   }, "")],
 * });
 * error.message // => "Modification failed at path [port]: Missing port"
 * ```
 *
 * @see {@link YamlModificationError.Encoded} for fields such as `_tag` and `path`
 * @see {@link EchoedPathSegment} for the tagged segments of the reported path
 * @see {@link YamlFormat.modify} for the operation that reports failures while editing a document
 * @category errors
 */
export class YamlModificationError extends S.TaggedError<YamlModificationError, { readonly brand: unique symbol }>(
  $I.id("YamlModificationError")
)(
  "YamlModificationError",
  {
    path: S.Array(EchoedPathSegment).pipe(
      S.annotateKey({
        description:
          "Requested modification location, each segment a tagged mapping key, finite sequence index or non-finite index"
      })
    ),
    diagnostics: S.Array(YamlDiagnostic).pipe(
      S.annotateKey({
        description:
          "Structured failure details explaining why modification failed; the first diagnostic identifies the primary failure"
      })
    )
  },
  {
    description:
      "Raised when `YamlFormat.modify` cannot navigate the requested path against the composed AST (a structural mismatch), the source fails to parse, the source is a multi-document stream (`MultiDocumentStream` — a path names no particular document of a stream, so modify refuses rather than guessing), or the document's directives end in a `---` line that carries content (`DirectiveCarryingDocument` — modify keeps the `%YAML`/`%TAG` prologue verbatim only up to a bare or commented `---` marker, and dropping a `%TAG` would orphan the shorthand tags that depend on it). Carries structured YamlDiagnostic entries — never a collapsed `reason` string (the structure-preserving-errors house rule). The error itself has no `code` field: read the code from the diagnostics — `error.diagnostics[0].code` is the primary failure."
  }
) {
  static readonly is = S.is(this)
  /**
   * Summarizes the requested path and all diagnostic messages for display.
   *
   * **Example** (Read the display summary)
   *
   * ```ts
   * import { PathKey, YamlModificationError } from "@beep/yaml/YamlFormat";
   *
   * const error = YamlModificationError.make({ path: [PathKey.make({ key: "port" })], diagnostics: [] });
   * error.message // => "Modification failed at path [port]: "
   * ```
   *
   * @category getters
   */
  override get message(): string {
    const summary = pipe(
      this.diagnostics,
      A.map((d) => d.message),
      A.join("; ")
    )
    return `Modification failed at path [${pipe(this.path, A.map(String), A.join(", "))}]: ${summary}`
  }
}

export declare namespace YamlModificationError {
  /**
   * `YamlModificationError` as it is encoded.
   *
   * @see {@link YamlModificationError} for the schema that checks fields such as `_tag` and `path`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "YamlModificationError"
    readonly path: ReadonlyArray<EchoedPathSegment.Encoded>
    readonly diagnostics: ReadonlyArray<YamlDiagnostic.Encoded>
  }
}

const ModifyFailureCode = LiteralKit([
  "EmptyDocument",
  "PathNotFound",
  "InvalidIndex",
  "NotNavigable",
  "CircularReference",
  "NestingDepthExceeded"
]).pipe(
  $I.annotate("ModifyFailureCode", {
    description: "Failures raised while navigating the YAML AST or converting a replacement value."
  })
)

class ModifyFailure extends S.TaggedError<ModifyFailure, { readonly brand: unique symbol }>($I.id("ModifyFailure"))(
  "ModifyFailure",
  {
    code: ModifyFailureCode.pipe(
      S.annotateKey({ description: "The structural or replacement-value failure category" })
    ),
    message: S.String.pipe(
      S.annotateKey({
        description: "The original navigation or replacement-value failure explanation"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based UTF-16 offset of the affected node, or zero for replacement values"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "UTF-16 extent of the affected node, or zero for replacement values"
      })
    )
  },
  {
    description:
      "Internal typed navigation failure converted into a public YamlModificationError with source diagnostics."
  }
) {}

const resolveRange: {
  (positional: YamlRangeLike | undefined, fromOptions: YamlRange | undefined): O.Option<YamlRangeLike>
  (fromOptions: YamlRange | undefined): (positional: YamlRangeLike | undefined) => O.Option<YamlRangeLike>
} = dual(2, (positional: YamlRangeLike | undefined, fromOptions: YamlRange | undefined): O.Option<YamlRangeLike> =>
  pipe(
    O.fromUndefinedOr(positional),
    O.orElse(() => O.fromUndefinedOr(fromOptions))
  )
)

function omitUndefinedForOptionalKeys<T extends Record<string, unknown>>(freshLiteral: T): Partial<T> {
  const out: Partial<T> = {}
  for (const key in freshLiteral) {
    if (P.isNotUndefined(freshLiteral[key])) out[key] = freshLiteral[key]
  }
  return out
}

const requoteTarget: {
  (
    scalar: YamlScalar,
    quoteStyle: QuoteStyle
  ): { readonly quote: '"' | "'"; readonly style: "double-quoted" | "single-quoted" }
  (
    quoteStyle: QuoteStyle
  ): (scalar: YamlScalar) => { readonly quote: '"' | "'"; readonly style: "double-quoted" | "single-quoted" }
} = dual(
  2,
  (
    scalar: YamlScalar,
    quoteStyle: QuoteStyle
  ): { readonly quote: '"' | "'"; readonly style: "double-quoted" | "single-quoted" } =>
    fallbackQuoteStyle(P.isString(scalar.value) ? scalar.value : "", quoteStyle) === "double"
      ? { quote: '"', style: "double-quoted" }
      : { quote: "'", style: "single-quoted" }
)

const requoteNode: {
  (node: YamlNode, text: string, quoteStyle: QuoteStyle): YamlNode
  (text: string, quoteStyle: QuoteStyle): (node: YamlNode) => YamlNode
} = dual(3, (node: YamlNode, text: string, quoteStyle: QuoteStyle): YamlNode => {
  if (isYamlScalar(node)) {
    const target = requoteTarget(node, quoteStyle)
    if (O.isNone(requoteScalarText(text, node, target.quote, "Escaping"))) return node
    return YamlScalar.make({
      value: node.value,
      style: target.style,
      ...omitUndefinedForOptionalKeys({
        commentBefore: node.commentBefore,
        comment: node.comment,
        spaceBefore: node.spaceBefore,
        raw: node.raw,
        sourceMultiline: node.sourceMultiline
      }),
      offset: node.offset,
      length: node.length
    })
  }
  if (isYamlMap(node)) {
    return rebuildMap(
      node,
      A.map(node.items, (pair) =>
        YamlPair.make({
          key: requoteNode(pair.key, text, quoteStyle),
          value: P.isNull(pair.value) ? null : requoteNode(pair.value, text, quoteStyle)
        })
      )
    )
  }
  if (isYamlSeq(node)) {
    return rebuildSeq(node, A.map(node.items, requoteNode(text, quoteStyle)))
  }
  return node
})

const requoteDocument: {
  (doc: RawYamlDocument, text: string, options: YamlFormattingOptions | undefined): RawYamlDocument
  (text: string, options: YamlFormattingOptions | undefined): (doc: RawYamlDocument) => RawYamlDocument
} = dual(3, (doc: RawYamlDocument, text: string, options: YamlFormattingOptions | undefined): RawYamlDocument => {
  if (!FormatSettings.fromOptions(options).requoteScalars || P.isNull(doc.contents)) return doc
  return RawYamlDocument.make(
    Struct.assign(doc, {
      contents: requoteNode(doc.contents, text, StringifyOptionsInput.fromOptions(options).quoteStyle)
    })
  )
})

const toOutputDocument: {
  (doc: RawYamlDocument, preserveComments: boolean): RawYamlDocument
  (preserveComments: boolean): (doc: RawYamlDocument) => RawYamlDocument
} = dual(2, (doc: RawYamlDocument, preserveComments: boolean): RawYamlDocument => {
  const contents = !preserveComments && P.isNotNull(doc.contents) ? stripNodeComments(doc.contents, 0) : doc.contents
  return RawYamlDocument.make({
    contents,
    errors: doc.errors,
    warnings: doc.warnings,
    directives: doc.directives,
    ...(preserveComments
      ? omitUndefinedForOptionalKeys({ commentBefore: doc.commentBefore, comment: doc.comment })
      : {}),
    hasDocumentStart: doc.hasDocumentStart,
    hasDocumentEnd: doc.hasDocumentEnd,
    hasDocumentStartTab: doc.hasDocumentStartTab
  })
})

const withSourceBom: {
  (text: string, formatted: string): string
  (formatted: string): (text: string) => string
} = dual(2, (text: string, formatted: string): string =>
  Str.startsWith("\uFEFF")(text) ? `\uFEFF${formatted}` : formatted
)

const formatDocument: {
  (text: string, options: YamlFormattingOptions | undefined): string | undefined
  (options: YamlFormattingOptions | undefined): (text: string) => string | undefined
} = dual(2, (text: string, options: YamlFormattingOptions | undefined): string | undefined => {
  const { documents, streamErrors: crossDocumentErrors } = composeAllDocuments(text, ParseOptionsInput.make({}))
  if (documents.length > 1) return formatStream(text, documents, crossDocumentErrors, options)
  const documentEvenForEmptyInput = A.getUnsafe(documents, 0)
  if (A.some(documentEvenForEmptyInput.errors, (e) => isFatalCode(e.code))) return undefined
  if (A.isReadonlyArrayNonEmpty(documentEvenForEmptyInput.directives)) return undefined

  return stringifyDocument(
    toOutputDocument(
      requoteDocument(documentEvenForEmptyInput, text, options),
      FormatSettings.fromOptions(options).preserveComments
    ),
    StringifyOptionsInput.fromOptions(options)
  )
})

const formatStream: {
  (
    text: string,
    documents: ReadonlyArray<RawYamlDocument>,
    streamErrors: ReadonlyArray<RawDiagnostic>,
    options: YamlFormattingOptions | undefined
  ): string | undefined
  (
    documents: ReadonlyArray<RawYamlDocument>,
    streamErrors: ReadonlyArray<RawDiagnostic>,
    options: YamlFormattingOptions | undefined
  ): (text: string) => string | undefined
} = dual(
  4,
  (
    text: string,
    documents: ReadonlyArray<RawYamlDocument>,
    streamErrors: ReadonlyArray<RawDiagnostic>,
    options: YamlFormattingOptions | undefined
  ): string | undefined => {
    if (A.some(streamErrors, (e) => isFatalCode(e.code))) return undefined
    if (A.some(documents, (d) => A.some(d.errors, (e) => isFatalCode(e.code)))) return undefined
    if (A.some(documents, (d) => A.isReadonlyArrayNonEmpty(d.directives))) return undefined

    const { preserveComments } = FormatSettings.fromOptions(options)
    const base = StringifyOptionsInput.fromOptions(options)
    const selfFramedDocuments: Array<string> = []
    for (const [i, doc] of documents.entries()) {
      const newlineBeforeNextFramingOptions =
        i < documents.length - 1 ? StringifyOptionsInput.make(Struct.assign(base, { finalNewline: true })) : base
      selfFramedDocuments.push(
        stringifyDocument(
          toOutputDocument(requoteDocument(doc, text, options), preserveComments),
          newlineBeforeNextFramingOptions
        )
      )
    }
    return A.join(selfFramedDocuments, "")
  }
)

type Modified<A> = Result.Result<A, ModifyFailure>

const jsValueToNode: {
  (value: unknown, ancestors: Array<object>, depth: number): Modified<LoweredNode>
  (ancestors: Array<object>, depth: number): (value: unknown) => Modified<LoweredNode>
} = dual(3, (value: unknown, ancestors: Array<object>, depth: number): Modified<LoweredNode> =>
  Result.gen(function* () {
    if (depth > MAX_NESTING_DEPTH) {
      return yield* Result.fail(
        ModifyFailure.make({
          code: "NestingDepthExceeded",
          message: `Replacement value nests deeper than the maximum of ${MAX_NESTING_DEPTH}`,
          offset: 0,
          length: 0
        })
      )
    }
    if (!A.isArray(value) && !P.isObject(value)) {
      return YamlScalar.make({ value, style: "plain", offset: 0, length: 0 })
    }
    if (A.some(ancestors, (ancestor) => ancestor === value)) {
      return yield* Result.fail(
        ModifyFailure.make({
          code: "CircularReference",
          message: "Replacement value contains a circular reference",
          offset: 0,
          length: 0
        })
      )
    }
    ancestors.push(value)
    const lowered = A.isArray(value)
      ? yield* lowerSeq(value, ancestors, depth)
      : yield* lowerMap(value, ancestors, depth)
    ancestors.pop()
    return lowered
  })
)

const lowerSeq: {
  (value: ReadonlyArray<unknown>, ancestors: Array<object>, depth: number): Modified<LoweredNode>
  (ancestors: Array<object>, depth: number): (value: ReadonlyArray<unknown>) => Modified<LoweredNode>
} = dual(3, (value: ReadonlyArray<unknown>, ancestors: Array<object>, depth: number): Modified<LoweredNode> =>
  Result.gen(function* () {
    const items: Array<YamlNode> = []
    for (const item of value) items.push(yield* jsValueToNode(item, ancestors, depth + 1))
    return YamlSeq.make({ items, style: "block", offset: 0, length: 0 })
  })
)

const lowerMap: {
  (value: R.ReadonlyRecord<string, unknown>, ancestors: Array<object>, depth: number): Modified<LoweredNode>
  (ancestors: Array<object>, depth: number): (value: R.ReadonlyRecord<string, unknown>) => Modified<LoweredNode>
} = dual(
  3,
  (value: R.ReadonlyRecord<string, unknown>, ancestors: Array<object>, depth: number): Modified<LoweredNode> =>
    Result.gen(function* () {
      const pairs: Array<YamlPair> = []
      for (const [key, entry] of R.toEntries(value)) {
        pairs.push(
          YamlPair.make({
            key: YamlScalar.make({ value: key, style: "plain", offset: 0, length: 0 }),
            value: yield* jsValueToNode(entry, ancestors, depth + 1)
          })
        )
      }
      return YamlMap.make({ items: pairs, style: "block", offset: 0, length: 0 })
    })
)

type LoweredNode = YamlScalar | YamlSeq | YamlMap

function lowerValue(value: unknown): Modified<LoweredNode> {
  return jsValueToNode(value, [], 0)
}

const lowerReplacementKeepingAnchor: {
  (previous: YamlNode | null, value: unknown): Modified<YamlNode>
  (value: unknown): (previous: YamlNode | null) => Modified<YamlNode>
} = dual(2, (previous: YamlNode | null, value: unknown): Modified<YamlNode> => {
  const anchor = P.isNull(previous) || YamlNode.guards.YamlAlias(previous) ? undefined : previous.anchor
  return Result.map(lowerValue(value), (lowered) =>
    P.isUndefined(anchor)
      ? lowered
      : Match.valueTags(lowered, {
          YamlScalar: (node) =>
            YamlScalar.make({ value: node.value, style: node.style, anchor, offset: node.offset, length: node.length }),
          YamlSeq: (node) =>
            YamlSeq.make({ items: node.items, style: node.style, anchor, offset: node.offset, length: node.length }),
          YamlMap: (node) =>
            YamlMap.make({ items: node.items, style: node.style, anchor, offset: node.offset, length: node.length })
        })
  )
})

const modifyDocument: {
  (doc: RawYamlDocument, path: YamlPath, value: unknown): Modified<YamlNode | null>
  (path: YamlPath, value: unknown): (doc: RawYamlDocument) => Modified<YamlNode | null>
} = dual(3, (doc: RawYamlDocument, path: YamlPath, value: unknown): Modified<YamlNode | null> => {
  if (A.isReadonlyArrayEmpty(path)) {
    return P.isUndefined(value) ? Result.succeed(null) : lowerValue(value)
  }
  if (P.isNull(doc.contents)) {
    return Result.fail(
      ModifyFailure.make({
        code: "EmptyDocument",
        message: "Cannot navigate path in empty document",
        offset: 0,
        length: 0
      })
    )
  }
  return modifyNode(doc.contents, path, 0, value)
})

const modifyNode: {
  (node: YamlNode, path: YamlPath, depth: number, value: unknown): Modified<YamlNode>
  (path: YamlPath, depth: number, value: unknown): (node: YamlNode) => Modified<YamlNode>
} = dual(4, (node: YamlNode, path: YamlPath, depth: number, value: unknown): Modified<YamlNode> => {
  if (isYamlMap(node)) return modifyMapNode(node, path, depth, value)
  if (isYamlSeq(node)) return modifySeqNode(node, path, depth, value)
  return Result.fail(
    ModifyFailure.make({
      code: "NotNavigable",
      message: `Cannot navigate through ${node._tag} at segment "${String(path[depth])}"`,
      offset: node.offset,
      length: node.length
    })
  )
})

const replaceAt: {
  <T>(index: number, item: T): (items: ReadonlyArray<T>) => Array<T>
  <T>(items: ReadonlyArray<T>, index: number, item: T): Array<T>
} = dual(3, <T>(items: ReadonlyArray<T>, index: number, item: T): Array<T> => {
  const next = [...items]
  next[index] = item
  return next
})

const removeAt: {
  <T>(index: number): (items: ReadonlyArray<T>) => Array<T>
  <T>(items: ReadonlyArray<T>, index: number): Array<T>
} = dual(2, <T>(items: ReadonlyArray<T>, index: number): Array<T> => {
  const next = [...items]
  next.splice(index, 1)
  return next
})

const modifyMapNode: {
  (node: YamlMap, path: YamlPath, depth: number, value: unknown): Modified<YamlMap>
  (path: YamlPath, depth: number, value: unknown): (node: YamlMap) => Modified<YamlMap>
} = dual(4, (node: YamlMap, path: YamlPath, depth: number, value: unknown): Modified<YamlMap> => {
  const segment = path[depth]
  const pairIndex = A.findFirstIndex(node.items, (pair) => isYamlScalar(pair.key) && pair.key.value === segment)
  return depth === path.length - 1
    ? setMapEntry(node, segment, pairIndex, value)
    : descendMapEntry(node, pairIndex, path, depth, value)
})

const setMapEntry: {
  (node: YamlMap, segment: YamlPath[number] | undefined, pairIndex: O.Option<number>, value: unknown): Modified<YamlMap>
  (
    segment: YamlPath[number] | undefined,
    pairIndex: O.Option<number>,
    value: unknown
  ): (node: YamlMap) => Modified<YamlMap>
} = dual(
  4,
  (
    node: YamlMap,
    segment: YamlPath[number] | undefined,
    pairIndex: O.Option<number>,
    value: unknown
  ): Modified<YamlMap> => {
    if (P.isUndefined(value)) {
      return Result.succeed(O.isNone(pairIndex) ? node : rebuildMap(node, removeAt(node.items, pairIndex.value)))
    }
    if (O.isSome(pairIndex)) {
      const oldPair = A.getUnsafe(node.items, pairIndex.value)
      return Result.map(lowerReplacementKeepingAnchor(oldPair.value, value), (replacement) =>
        rebuildMap(
          node,
          replaceAt(node.items, pairIndex.value, YamlPair.make({ key: oldPair.key, value: replacement }))
        )
      )
    }
    const keyNode = YamlScalar.make({ value: String(segment), style: "plain", offset: 0, length: 0 })
    return Result.map(lowerValue(value), (lowered) =>
      rebuildMap(node, [...node.items, YamlPair.make({ key: keyNode, value: lowered })])
    )
  }
)

const descendMapEntry: {
  (node: YamlMap, pairIndex: O.Option<number>, path: YamlPath, depth: number, value: unknown): Modified<YamlMap>
  (pairIndex: O.Option<number>, path: YamlPath, depth: number, value: unknown): (node: YamlMap) => Modified<YamlMap>
} = dual(
  5,
  (node: YamlMap, pairIndex: O.Option<number>, path: YamlPath, depth: number, value: unknown): Modified<YamlMap> => {
    const segment = path[depth]
    if (O.isNone(pairIndex)) {
      return Result.fail(
        ModifyFailure.make({
          code: "PathNotFound",
          message: `Key "${String(segment)}" not found in mapping`,
          offset: node.offset,
          length: node.length
        })
      )
    }
    const pair = A.getUnsafe(node.items, pairIndex.value)
    if (P.isNull(pair.value)) {
      return Result.fail(
        ModifyFailure.make({
          code: "PathNotFound",
          message: `Value at key "${String(segment)}" is null`,
          offset: node.offset,
          length: node.length
        })
      )
    }
    return Result.map(modifyNode(pair.value, path, depth + 1, value), (newValue) =>
      rebuildMap(node, replaceAt(node.items, pairIndex.value, YamlPair.make({ key: pair.key, value: newValue })))
    )
  }
)

const modifySeqNode: {
  (node: YamlSeq, path: YamlPath, depth: number, value: unknown): Modified<YamlSeq>
  (path: YamlPath, depth: number, value: unknown): (node: YamlSeq) => Modified<YamlSeq>
} = dual(4, (node: YamlSeq, path: YamlPath, depth: number, value: unknown): Modified<YamlSeq> => {
  const segment = path[depth]
  const idx = P.isNumber(segment) ? segment : Number(segment)
  if (Number.isNaN(idx) || idx < 0) {
    return Result.fail(
      ModifyFailure.make({
        code: "InvalidIndex",
        message: `Invalid sequence index: ${String(segment)}`,
        offset: node.offset,
        length: node.length
      })
    )
  }
  return depth === path.length - 1 ? setSeqItem(node, idx, value) : descendSeqItem(node, idx, path, depth, value)
})

const setSeqItem: {
  (node: YamlSeq, idx: number, value: unknown): Modified<YamlSeq>
  (idx: number, value: unknown): (node: YamlSeq) => Modified<YamlSeq>
} = dual(3, (node: YamlSeq, idx: number, value: unknown): Modified<YamlSeq> => {
  if (P.isUndefined(value)) {
    return Result.succeed(rebuildSeq(node, idx >= node.items.length ? [...node.items] : removeAt(node.items, idx)))
  }
  if (idx >= node.items.length) {
    return Result.map(lowerValue(value), (lowered) => rebuildSeq(node, [...node.items, lowered]))
  }
  return Result.map(lowerReplacementKeepingAnchor(A.getUnsafe(node.items, idx), value), (replacement) =>
    rebuildSeq(node, replaceAt(node.items, idx, replacement))
  )
})

const descendSeqItem: {
  (node: YamlSeq, idx: number, path: YamlPath, depth: number, value: unknown): Modified<YamlSeq>
  (idx: number, path: YamlPath, depth: number, value: unknown): (node: YamlSeq) => Modified<YamlSeq>
} = dual(5, (node: YamlSeq, idx: number, path: YamlPath, depth: number, value: unknown): Modified<YamlSeq> => {
  if (idx >= node.items.length) {
    return Result.fail(
      ModifyFailure.make({
        code: "InvalidIndex",
        message: `Index ${idx} out of bounds`,
        offset: node.offset,
        length: node.length
      })
    )
  }
  const child = node.items[idx]
  if (P.isUndefined(child)) {
    return defect(YamlFormatInvariantFailure.make({ message: "Cannot read properties of undefined (reading '_tag')" }))
  }
  return Result.map(modifyNode(child, path, depth + 1, value), (modified) =>
    rebuildSeq(node, replaceAt(node.items, idx, modified))
  )
})

const collectionShell = (node: YamlMap | YamlSeq) => ({
  style: node.style,
  ...omitUndefinedForOptionalKeys({
    tag: node.tag,
    anchor: node.anchor,
    commentBefore: node.commentBefore,
    comment: node.comment,
    spaceBefore: node.spaceBefore,
    sourceMultiline: node.sourceMultiline
  }),
  offset: node.offset,
  length: node.length
})

const rebuildMap: {
  (node: YamlMap, items: ReadonlyArray<YamlPair>): YamlMap
  (items: ReadonlyArray<YamlPair>): (node: YamlMap) => YamlMap
} = dual(2, (node: YamlMap, items: ReadonlyArray<YamlPair>): YamlMap =>
  YamlMap.make({
    items,
    ...collectionShell(node)
  })
)

const rebuildSeq: {
  (node: YamlSeq, items: ReadonlyArray<YamlNode>): YamlSeq
  (items: ReadonlyArray<YamlNode>): (node: YamlSeq) => YamlSeq
} = dual(2, (node: YamlSeq, items: ReadonlyArray<YamlNode>): YamlSeq =>
  YamlSeq.make({
    items,
    ...collectionShell(node)
  })
)

function isSingleQuoteUnsafe(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const ch = Str.slice(i, i + 1)(s)
    if (ch <= "\x1f" || (ch >= "\x7f" && ch <= "\x9f")) return true
  }
  return false
}

const findExistingTarget: {
  (contents: YamlNode | null, path: YamlPath): RegionalTarget | undefined
  (path: YamlPath): (contents: YamlNode | null) => RegionalTarget | undefined
} = dual(2, (contents: YamlNode | null, path: YamlPath): RegionalTarget | undefined => {
  if (P.isNull(contents) || A.isReadonlyArrayEmpty(path)) return undefined
  return locatePath(contents, path, 0)
})

const locatePath: {
  (current: YamlNode, path: YamlPath, depth: number): RegionalTarget | undefined
  (path: YamlPath, depth: number): (current: YamlNode) => RegionalTarget | undefined
} = dual(3, (current: YamlNode, path: YamlPath, depth: number): RegionalTarget | undefined => {
  const step = locateChild(current, path[depth])
  if (P.isUndefined(step) || depth === path.length - 1) return step
  return P.isNull(step.node) ? undefined : locatePath(step.node, path, depth + 1)
})

type RegionalTarget = { readonly node: YamlNode | null; readonly inFlow: boolean }

const locateChild: {
  (current: YamlNode, segment: YamlPath[number] | undefined): RegionalTarget | undefined
  (segment: YamlPath[number] | undefined): (current: YamlNode) => RegionalTarget | undefined
} = dual(2, (current: YamlNode, segment: YamlPath[number] | undefined): RegionalTarget | undefined => {
  if (isYamlMap(current)) {
    const found = A.findFirst(current.items, (p) => isYamlScalar(p.key) && p.key.value === segment)
    return O.isNone(found) ? undefined : { node: found.value.value, inFlow: current.style === "flow" }
  }
  return isYamlSeq(current) ? locateSeqChild(current, segment) : undefined
})

const locateSeqChild: {
  (current: YamlSeq, segment: YamlPath[number] | undefined): RegionalTarget | undefined
  (segment: YamlPath[number] | undefined): (current: YamlSeq) => RegionalTarget | undefined
} = dual(2, (current: YamlSeq, segment: YamlPath[number] | undefined): RegionalTarget | undefined => {
  const idx = P.isNumber(segment) ? segment : Number(segment)
  if (Number.isNaN(idx) || idx < 0 || idx >= current.items.length) return undefined
  const child = current.items[idx]
  return P.isUndefined(child) ? undefined : { node: child, inFlow: current.style === "flow" }
})

const renderRegionalScalarText: {
  (
    value: string | number | boolean,
    inFlow: boolean,
    options?: YamlStringifyOptions
  ): (target: YamlScalar) => string | undefined
  (
    target: YamlScalar,
    value: string | number | boolean,
    inFlow: boolean,
    options?: YamlStringifyOptions
  ): string | undefined
} = dual(
  (args) => isYamlScalar(args[0]),
  (
    target: YamlScalar,
    value: string | number | boolean,
    inFlow: boolean,
    options?: YamlStringifyOptions
  ): string | undefined => {
    let rendered: string
    if (P.isString(value) && target.style === "single-quoted") {
      if (isSingleQuoteUnsafe(value)) return undefined
      rendered = renderSingleQuoted(value)
    } else if (P.isString(value) && target.style === "double-quoted") {
      rendered = renderDoubleQuoted(value, false)
    } else {
      const scalarNeverDocumentOptions = StringifyOptionsInput.make(
        Struct.assign(StringifyOptionsInput.fromOptions(options), { finalNewline: false, inFlow })
      )
      rendered = stringifyValue(value, scalarNeverDocumentOptions)
    }
    if (/[\n\r]/.test(rendered)) return undefined
    return rendered
  }
)

const regionalRenderPreservesValue: {
  (rendered: string, value: string | number | boolean, inFlow: boolean): boolean
  (value: string | number | boolean, inFlow: boolean): (rendered: string) => boolean
} = dual(3, (rendered: string, value: string | number | boolean, inFlow: boolean): boolean => {
  const probeText = inFlow ? `k: [${rendered}]\n` : `k: ${rendered}\n`
  const { document: probeDoc } = composeFirstDocumentCounted(probeText, ParseOptionsInput.make({}))
  return pipe(
    S.decodeUnknownOption(YamlMap)(probeDoc.contents),
    O.flatMap((contents) => A.head(contents.items)),
    O.flatMap((pair) =>
      inFlow
        ? pipe(
            S.decodeUnknownOption(YamlSeq)(pair.value),
            O.flatMap((seq) => A.head(seq.items))
          )
        : O.some(pair.value)
    ),
    O.flatMap((valueNode) => S.decodeUnknownOption(YamlScalar)(valueNode)),
    O.exists(
      (node) => Eq.equals(node.value, value) && (node.value !== 0 || value !== 0 || 1 / node.value === 1 / value)
    )
  )
})

const isRegionalValue = (value: unknown): value is string | number | boolean =>
  P.isString(value) || P.isNumber(value) || P.isBoolean(value)

const hasDocumentShapingOptions = (options: YamlStringifyOptions | undefined): boolean =>
  P.isNotUndefined(options) &&
  (P.isNotUndefined(options.defaultScalarStyle) ||
    options.forceDefaultStyles === true ||
    options.sortKeys === true ||
    P.isNotUndefined(options.indent) ||
    P.isNotUndefined(options.indentSequences) ||
    P.isNotUndefined(options.finalNewline))

const isRegionalStyle = (style: YamlScalar["style"]): boolean =>
  style === "plain" || style === "single-quoted" || style === "double-quoted"

const isSpliceableScalar = (target: YamlNode | null): target is YamlScalar =>
  isYamlScalar(target) &&
  hasWidth(target) &&
  P.isUndefined(target.tag) &&
  isRegionalStyle(target.style) &&
  target.sourceMultiline !== true

const isUnsupportedModifyVersion = (version: string): boolean => version !== "1.1" && version !== "1.2"

const regionalEditOptions: {
  (options: YamlStringifyOptions | undefined, yaml11: boolean): YamlStringifyOptions | undefined
  (yaml11: boolean): (options: YamlStringifyOptions | undefined) => YamlStringifyOptions | undefined
} = dual(2, (options: YamlStringifyOptions | undefined, yaml11: boolean): YamlStringifyOptions | undefined => {
  if (!yaml11) return options
  return YamlStringifyOptions.make(
    P.isUndefined(options)
      ? { quoteCompat: QuoteCompat.Enum["yaml-1.1"] }
      : Struct.assign(options, { quoteCompat: QuoteCompat.Enum["yaml-1.1"] })
  )
})

const tryRegionalScalarEdit: {
  (
    doc: RawYamlDocument,
    path: YamlPath,
    value: unknown,
    options?: YamlStringifyOptions
  ): (
    text: string
  ) => ReadonlyArray<{ readonly offset: number; readonly length: number; readonly content: string }> | undefined
  (
    text: string,
    doc: RawYamlDocument,
    path: YamlPath,
    value: unknown,
    options?: YamlStringifyOptions
  ): ReadonlyArray<{ readonly offset: number; readonly length: number; readonly content: string }> | undefined
} = dual(
  (args) => P.isString(args[0]),
  (
    text: string,
    doc: RawYamlDocument,
    path: YamlPath,
    value: unknown,
    options?: YamlStringifyOptions
  ): ReadonlyArray<{ readonly offset: number; readonly length: number; readonly content: string }> | undefined => {
    if (!isRegionalValue(value) || hasDocumentShapingOptions(options)) return undefined
    const found = findExistingTarget(doc.contents, path)
    if (P.isUndefined(found)) return undefined
    const { node: target, inFlow } = found
    if (!isSpliceableScalar(target)) return undefined
    return regionalScalarSplice({ text, target, value, inFlow, options })
  }
)

type RegionalSplice = {
  readonly text: string
  readonly target: YamlScalar
  readonly value: string | number | boolean
  readonly inFlow: boolean
  readonly options: YamlStringifyOptions | undefined
}

const regionalScalarSplice = (
  splice: RegionalSplice
): ReadonlyArray<{ readonly offset: number; readonly length: number; readonly content: string }> | undefined => {
  const { text, target, value, inFlow, options } = splice
  const span = Str.slice(target.offset, target.offset + target.length)(text)
  const rendered = renderRegionalScalarText(target, value, inFlow, options)
  if (P.isUndefined(rendered)) return undefined
  if (rendered === span) return []
  if (!regionalRenderPreservesValue(rendered, value, inFlow)) return undefined
  return [{ offset: target.offset, length: target.length, content: rendered }]
}

const PROLOGUE_HEAD = "^(?:(?:%[^\\n]*|[ \\t]*(?:#[^\\n]*|\\r)?)\\n)*---"

const BARE_DIRECTIVE_PROLOGUE = new RegExp(`${PROLOGUE_HEAD}[ \\t]*\\r?\\n`, "u")

const SPLIT_DIRECTIVE_PROLOGUE = new RegExp(`${PROLOGUE_HEAD}(?=[ \\t]*$|[ \\t]+#[^\\n]*(?:\\r?\\n|$))`, "u")

const directivePrologue = (text: string): O.Option<string> => {
  const source = Str.replace(/^\uFEFF/u, "")(text)
  return pipe(
    O.fromNullishOr(BARE_DIRECTIVE_PROLOGUE.exec(source)),
    O.map((match) => match[0]),
    O.orElse(() => O.map(O.fromNullishOr(SPLIT_DIRECTIVE_PROLOGUE.exec(source)), (match) => `${match[0]}\n`))
  )
}

const bodyAfterPrologue: {
  (doc: RawYamlDocument, contents: YamlNode | null): RawYamlDocument
  (contents: YamlNode | null): (doc: RawYamlDocument) => RawYamlDocument
} = dual(2, (doc: RawYamlDocument, contents: YamlNode | null): RawYamlDocument => {
  const { commentBefore: _commentBefore, ...framing } = doc
  return { ...framing, contents, hasDocumentStart: false, hasDocumentStartTab: false }
})

const declaredYamlVersion = (directives: ReadonlyArray<RawDirective>): O.Option<string> =>
  pipe(
    A.findFirst(directives, (directive) => directive.name === "YAML"),
    O.flatMap((directive) => A.head(directive.parameters))
  )

const isCoercedFreshScalar11 = (scalar: YamlScalar): boolean =>
  !hasWidth(scalar) &&
  P.isUndefined(scalar.tag) &&
  scalar.style === "plain" &&
  P.isString(scalar.value) &&
  (scalar.value === "<<" || wouldBeResolved11(scalar.value))

const quoteFreshScalar11: {
  (scalar: YamlScalar, quoteStyle: QuoteStyle): YamlScalar
  (quoteStyle: QuoteStyle): (scalar: YamlScalar) => YamlScalar
} = dual(2, (scalar: YamlScalar, quoteStyle: QuoteStyle): YamlScalar =>
  isCoercedFreshScalar11(scalar)
    ? YamlScalar.make({
        value: scalar.value,
        style: fallbackQuoteStyle(`${scalar.value}`, quoteStyle) === "double" ? "double-quoted" : "single-quoted",
        ...omitUndefinedForOptionalKeys({ anchor: scalar.anchor }),
        offset: scalar.offset,
        length: scalar.length
      })
    : scalar
)

const quoteFreshYaml11: {
  (node: YamlNode, quoteStyle: QuoteStyle): YamlNode
  (quoteStyle: QuoteStyle): (node: YamlNode) => YamlNode
} = dual(2, (node: YamlNode, quoteStyle: QuoteStyle): YamlNode =>
  Match.valueTags(node, {
    YamlScalar: (scalar) => quoteFreshScalar11(scalar, quoteStyle),
    YamlSeq: (seq) =>
      rebuildSeq(
        seq,
        A.map(seq.items, (item) => quoteFreshYaml11(item, quoteStyle))
      ),
    YamlMap: (map) =>
      rebuildMap(
        map,
        A.map(map.items, (pair) =>
          YamlPair.make({
            key: quoteFreshYaml11(pair.key, quoteStyle),
            value: P.isNull(pair.value) ? null : quoteFreshYaml11(pair.value, quoteStyle)
          })
        )
      ),
    YamlAlias: identity
  })
)

const modifyRefusal: {
  (
    text: string,
    index: ReturnType<typeof YamlDiagnostic.positionIndex>,
    path: YamlPath,
    code: "UnsupportedYamlVersion" | "DirectiveCarryingDocument",
    message: string
  ): YamlModificationError
  (
    index: ReturnType<typeof YamlDiagnostic.positionIndex>,
    path: YamlPath,
    code: "UnsupportedYamlVersion" | "DirectiveCarryingDocument",
    message: string
  ): (text: string) => YamlModificationError
} = dual(
  5,
  (
    text: string,
    index: ReturnType<typeof YamlDiagnostic.positionIndex>,
    path: YamlPath,
    code: "UnsupportedYamlVersion" | "DirectiveCarryingDocument",
    message: string
  ): YamlModificationError =>
    YamlModificationError.make({
      path: echoErrorPath(path),
      diagnostics: [YamlDiagnostic.fromRaw({ code, message, offset: 0, length: 0 }, text, index)]
    })
)

type WholeDocumentEdit = {
  readonly text: string
  readonly index: ReturnType<typeof YamlDiagnostic.positionIndex>
  readonly doc: RawYamlDocument
  readonly path: YamlPath
  readonly value: unknown
  readonly options: YamlStringifyOptions | undefined
  readonly yaml11: boolean
}

const rewriteWholeDocument = Effect.fnUntraced(function* ({
  text,
  index,
  doc,
  path,
  value,
  options,
  yaml11
}: WholeDocumentEdit): Effect.fn.Return<ReadonlyArray<YamlEdit>, YamlModificationError> {
  const foundPrologue = A.isReadonlyArrayEmpty(doc.directives) ? O.some("") : directivePrologue(text)
  if (O.isNone(foundPrologue)) {
    return yield* modifyRefusal(
      text,
      index,
      path,
      "DirectiveCarryingDocument",
      "Cannot modify a document whose directive-ending --- line carries content: modify keeps the %YAML/%TAG prologue verbatim only up to a bare --- marker, and dropping a %TAG orphans the shorthand tags that depend on it"
    )
  }
  const prologue = foundPrologue.value

  const newContents = yield* modifyDocument(doc, path, value).pipe(
    Result.mapError((failure) =>
      YamlModificationError.make({
        path: echoErrorPath(path),
        diagnostics: [
          YamlDiagnostic.fromRaw(
            { code: failure.code, message: failure.message, offset: failure.offset, length: failure.length },
            text,
            index
          )
        ]
      })
    ),
    Effect.fromResult
  )

  const stringifyOptions = StringifyOptionsInput.fromOptions(options)
  const contents =
    yaml11 && P.isNotNull(newContents) ? quoteFreshYaml11(newContents, stringifyOptions.quoteStyle) : newContents
  const outputDoc = Str.isEmpty(prologue)
    ? RawYamlDocument.make(Struct.assign(doc, { contents }))
    : bodyAfterPrologue(doc, contents)
  const body = yield* stringifyDocumentResult(outputDoc, stringifyOptions).pipe(
    Result.mapError((error) =>
      YamlModificationError.make({
        path: echoErrorPath(path),
        diagnostics: [
          YamlDiagnostic.fromRaw(
            { code: "NestingDepthExceeded", message: error.message, offset: 0, length: 0 },
            text,
            index
          )
        ]
      })
    ),
    Effect.fromResult
  )
  const formatted = `${prologue}${body}`
  return A.map(computeEdits(text, withSourceBom(text, formatted)), (e) => YamlEdit.make(e))
})

/**
 * Formats YAML text and modifies values at a path as byte-minimal edits that
 * preserve comments and layout elsewhere. Not instantiable.
 *
 * **Gotchas**
 *
 * `format`/`formatToString` are pure and total (edit computation never fails
 * — malformed input yields no edits rather than corrupting the document).
 * `modify`/`modifyToString` carry a real error channel: navigation failures
 * against the composed AST raise {@link YamlModificationError}, which — per
 * the structure-preserving-errors house rule — carries
 * `diagnostics: ReadonlyArray<YamlDiagnostic>`, never a collapsed `reason`
 * string.
 *
 * `format`/`formatToString` handle multi-document streams whole — every
 * document is re-emitted in order with its own framing, never a silently
 * truncated stream. `modify`/`modifyToString` are **single-document**: a
 * {@link YamlPath} carries no document index, so which document of a stream
 * a path names is a rule the format does not define, and a multi-document
 * stream fails typed with a `MultiDocumentStream` diagnostic rather than
 * guessing. Parse a stream with `Yaml.parseAll` /
 * `Yaml.parseAllResult`.
 *
 * The stringifier does not
 * re-emit `%YAML`/`%TAG` directive lines, and re-emitting a document without
 * its `%TAG` while keeping the shorthand tags that depend on it (`!e!foo`)
 * turns a valid file into one no parser can read. So `format`/`formatToString`
 * leave such input byte-identical (no edits), and `modify`/`modifyToString`
 * keep the directive prologue — every line up to the `---` that ends it —
 * byte for byte, editing only the body after it. A document whose `---` line
 * carries content (`--- !!map`, `--- [1]`) cannot be split there and fails
 * typed with a `DirectiveCarryingDocument` diagnostic.
 *
 * **Example** (Format YAML and update a value while preserving comments)
 *
 * ```ts
 * import { YamlFormat } from "@beep/yaml/YamlFormat";
 * import * as Effect from "effect/Effect";
 *
 * const formatted = YamlFormat.formatToString("a:   1\nb:\n    - x\n    - y # c\n");
 * formatted // => "a: 1\nb:\n- x\n- y # c\n"
 *
 * const program = YamlFormat.modifyToString("port: 3000 # dev\n", ["port"], 8080);
 * Effect.runSync(program) // => "port: 8080 # dev\n"
 * ```
 *
 * @category formatting
 */
export class YamlFormat {
  private constructor() {}

  /**
   * Compute formatting edits for a YAML document. Non-mutating — apply the
   * result with `YamlEdit.applyAll` (or use {@link YamlFormat.formatToString}).
   * Pure and total: malformed input (a fatal parse error) yields `[]` rather
   * than corrupting the document.
   *
   * **Details**
   *
   * - `text`: The YAML source to format.
   * - `range`: Optional sub-range; only edits fully within it are returned.
   * - `options`: Optional {@link YamlFormattingOptions}.
   *
   * Returns the edits that bring `text` to canonical shape; apply them with `YamlEdit.applyAll`. Empty when the input cannot be formatted faithfully.
   *
   * Input containing more than one
   * document (a `---`-separated stream — a Kubernetes manifest, a pnpm 11
   * `pnpm-lock.yaml` with a config-dependency preamble) formats every
   * document in order, re-emitting each document's own framing (`---`,
   * `...`, comment blocks); no document is ever dropped. Document detection
   * is CST-level, so a `---` inside a block scalar or quoted string is
   * content, not a document boundary. Two multi-document shapes yield `[]`
   * (untouched) because they cannot be re-emitted faithfully: a stream with
   * a fatal diagnostic in any document (the same posture as single-document
   * input) and a stream carrying `%YAML`/`%TAG` directives.
   *
   * Single documents with directives also yield `[]`. Dropping a `%TAG` while
   * keeping the shorthand tags that depend on it would turn a valid document
   * into an unparseable one — so a document carrying `%YAML`/`%TAG`
   * directives is left untouched. Detection is directive-token-level: a
   * literal `%TAG` inside a scalar is content and formats normally.
   *
   * The positional `range` argument takes precedence over
   * `options?.range` when both are given; either accepts a plain
   * `{ offset, length }` object as well as a {@link YamlRange} instance, so
   * callers do not need `YamlRange.make(...)` for the common case.
   *
   * Formatting preserves an existing scalar's own quote style by default —
   * `quoteStyle` governs only quotes the stringifier introduces. The opt-in
   * `options.requoteScalars` makes `quoteStyle` apply to already-quoted
   * source scalars too, re-quoting only where the parsed value is provably
   * preserved; see {@link YamlFormattingOptions} for the exact skip rules.
   *
   * A plain `<<` mapping key is preserved unquoted, keeping its merge-key
   * meaning (`tag:yaml.org,2002:merge`) — quoting it to `'<<'` would produce
   * an ordinary string key that merges nothing, changing what the document
   * means with no error raised. A key the author quoted explicitly keeps its
   * quotes, since that is a literal string key they wrote deliberately. Note
   * that `Yaml.stringify` is deliberately the other way round for a
   * `"<<"` key on a plain JavaScript object.
   *
   * **Example** (Apply computed formatting edits)
   *
   * ```ts
   * import { YamlFormat } from "@beep/yaml/YamlFormat";
   * import { YamlEdit } from "@beep/yaml/YamlEdit";
   *
   * const source = "a:   1\n";
   * const edits = YamlFormat.format(source);
   * YamlEdit.applyAll(source, edits) // => "a: 1\n"
   * ```
   *
   * @category formatting
   */
  static readonly format: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Format in a pipe)
     *
     * ```ts
     * import { YamlEdit } from "@beep/yaml/YamlEdit"
     * import { YamlFormat, YamlFormattingOptions } from "@beep/yaml/YamlFormat"
     * import { pipe } from "effect/Function"
     *
     * const source = "a:   1\n"
     * const edits = pipe(source, YamlFormat.format({ offset: 0, length: source.length }, YamlFormattingOptions.make({})))
     * YamlEdit.applyAll(source, edits) // => "a: 1\n"
     * ```
     */
    (range?: YamlRangeLike, options?: YamlFormattingOptions): (text: string) => ReadonlyArray<YamlEdit>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Format a range with options)
     *
     * ```ts
     * import { YamlEdit } from "@beep/yaml/YamlEdit"
     * import { YamlFormat, YamlFormattingOptions } from "@beep/yaml/YamlFormat"
     *
     * const source = "a:   1\n"
     * const edits = YamlFormat.format(source, { offset: 0, length: source.length }, YamlFormattingOptions.make({}))
     * YamlEdit.applyAll(source, edits) // => "a: 1\n"
     * ```
     */
    (text: string, range?: YamlRangeLike, options?: YamlFormattingOptions): ReadonlyArray<YamlEdit>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, range?: YamlRangeLike, options?: YamlFormattingOptions): ReadonlyArray<YamlEdit> => {
      const formatted = formatDocument(text, options)
      if (P.isUndefined(formatted)) return []

      const edits = computeEdits(text, withSourceBom(text, formatted))
      const editsInRange = O.match(resolveRange(range, options?.range), {
        onNone: () => edits,
        onSome: (effectiveRange) =>
          A.filter(
            edits,
            (e) =>
              e.offset >= effectiveRange.offset && e.offset + e.length <= effectiveRange.offset + effectiveRange.length
          )
      })

      return A.map(editsInRange, (e) => YamlEdit.make(e))
    }
  )

  /**
   * Format `text` and apply the resulting edits in one step
   * (`YamlEdit.applyAll ∘ format`). Pure and total.
   *
   * **Details**
   *
   * Inherits the {@link YamlFormat.format} contract: a multi-document stream
   * is formatted whole — every document re-emitted in order — and input
   * that cannot be formatted faithfully (a fatal parse error, or any
   * document — single or in a stream — carrying `%YAML`/`%TAG` directives)
   * is returned byte-identical — never a truncated first document, never a
   * document re-emitted without the directive its tags depend on.
   *
   * - `text`: The YAML source to format.
   * - `range`: Optional sub-range; only edits fully within it are applied.
   * - `options`: Optional {@link YamlFormattingOptions}.
   *
   * Returns the formatted text, or `text` unchanged when it cannot be formatted faithfully.
   *
   * **Example** (Format a mapping in one step)
   *
   * ```ts
   * import { YamlFormat } from "@beep/yaml/YamlFormat";
   *
   * YamlFormat.formatToString("a:   1\n") // => "a: 1\n"
   * ```
   *
   * @category formatting
   */
  static readonly formatToString: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Format to a string in a pipe)
     *
     * ```ts
     * import { YamlFormat, YamlFormattingOptions } from "@beep/yaml/YamlFormat"
     * import { pipe } from "effect/Function"
     *
     * const source = "a:   1\n"
     * pipe(source, YamlFormat.formatToString({ offset: 0, length: source.length }, YamlFormattingOptions.make({}))) // => "a: 1\n"
     * ```
     */
    (range?: YamlRangeLike, options?: YamlFormattingOptions): (text: string) => string
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Format a range to a string)
     *
     * ```ts
     * import { YamlFormat, YamlFormattingOptions } from "@beep/yaml/YamlFormat"
     *
     * const source = "a:   1\n"
     * YamlFormat.formatToString(source, { offset: 0, length: source.length }, YamlFormattingOptions.make({})) // => "a: 1\n"
     * ```
     */
    (text: string, range?: YamlRangeLike, options?: YamlFormattingOptions): string
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, range?: YamlRangeLike, options?: YamlFormattingOptions): string =>
      YamlEdit.applyAll(text, YamlFormat.format(text, range, options))
  )

  /**
   * Compute the edits that insert, replace, or remove a value at `path`.
   * Passing `value === undefined` removes the target key/element; a missing
   * insertion target appends after the last pair/element. Fails with
   * {@link YamlModificationError} on a fatal parse error or a structural
   * navigation mismatch.
   *
   * **Details**
   *
   * The replacement may be a whole object graph. An array is written as a block
   * sequence and any other non-null object as a block mapping over its own
   * enumerable string keys, recursively — the same lowering
   * `Yaml.stringify` applies to the same value, so `modify` and
   * `stringify` agree on what a given JavaScript value means. For a synthesized
   * subtree (an object/array value) only the surrounding document is
   * preserved byte-for-byte; the subtree carries no comments and takes the
   * stringifier's styles.
   *
   * - `text`: The YAML source to modify.
   * - `path`: The location to insert, replace or remove.
   * - `value`: The JavaScript value to write; `undefined` removes the target instead.
   * - `options`: Optional {@link YamlStringifyOptions} for the re-stringify step.
   *
   * Returns an `Effect` that succeeds with the edits to apply (via `YamlEdit.applyAll`), or fails with {@link YamlModificationError}.
   *
   * When the path resolves to an existing single-line `plain`,
   * `single-quoted`, or `double-quoted` scalar with no tag, and
   * the replacement is a string, number, or boolean, `modify` splices
   * ONLY the target scalar's source span and emits a single edit: a string
   * into a quoted scalar keeps the original quote character, a non-string
   * renders plain (quoting it would change the resolved type), and every
   * byte outside the span — line endings included, so a CRLF document keeps
   * its CRLFs and a same-line trailing comment survives — is untouched. The
   * splice is taken only when the rendered text re-parses to exactly the
   * caller's value and renders as a single line; a no-op replacement yields
   * no edits. Anything else — removals (`value === undefined`), nulls,
   * insertions, object/array values, block or multi-line scalars, tagged
   * targets, aliases, or any document-shaping / explicit-style option
   * (`defaultScalarStyle`, `forceDefaultStyles`, `sortKeys`, `indent`,
   * `indentSequences`, `finalNewline`) — falls back to re-serialising the
   * whole document, which normalises line endings to LF, applies those
   * options, and renders the replacement in the stringifier's styles.
   * A replaced node's anchor (never its tag or comments, which describe the
   * replaced value rather than the slot) is carried onto the replacement, so
   * an alias that names it resolves to the new value instead of dangling.
   *
   * Two replacement values have no finite rendering and fail typed rather
   * than hanging or overflowing the stack: one containing a circular
   * reference (`CircularReference`) and one nesting deeper than 256 levels
   * (`NestingDepthExceeded`).
   *
   * A `path` carries no document index, so on
   * a multi-document stream there is no rule for which document it names —
   * `modify` fails with {@link YamlModificationError} carrying a
   * `MultiDocumentStream` diagnostic rather than guessing document 1 (and
   * unlike {@link YamlFormat.format}, which formats a stream whole because
   * formatting needs no target). Detection is CST-level: a `---` inside a
   * block scalar or quoted string is content, not a document boundary.
   *
   * A document carrying
   * `%YAML`/`%TAG` directives keeps its prologue — the directive, comment
   * and blank lines through the `---` marker that ends them — byte for byte:
   * a splice touches only its target span, and the whole-document pipeline
   * renders only the body and re-prepends the source prologue, so no `%TAG`
   * is lost from under the shorthand tags that depend on it. A comment on the
   * marker line belongs to the body, which renders it on its own line below
   * the marker, as it does for a directive-less `--- # comment`. When that
   * `---` line carries content (`--- !!map`, `--- [1]`), the body cannot be
   * split from the prologue and the pipeline fails with
   * {@link YamlModificationError} carrying a `DirectiveCarryingDocument`
   * diagnostic. A literal `%TAG` inside a scalar is content, not a directive.
   *
   * The declared YAML version governs fresh quoting. `modify` writes YAML
   * 1.2. Under a `%YAML 1.1` directive it also quotes every string it writes
   * that a YAML 1.1 reader would resolve to a non-string (`on`, `yes`,
   * `0777`, `1:30`, a date), on the splice and the whole-document path alike
   * and for inserted keys too, while source scalars keep their bytes. Any
   * other declared version fails with an `UnsupportedYamlVersion` diagnostic
   * rather than guessing its resolution rules.
   *
   * `options` is a bare {@link YamlStringifyOptions} — it controls only the
   * internal re-stringify step, not a range (there is no range to restrict
   * for a path-targeted modification).
   *
   * **Example** (Compute a scalar replacement edit)
   *
   * ```ts
   * import { YamlFormat } from "@beep/yaml/YamlFormat";
   * import { YamlEdit } from "@beep/yaml/YamlEdit";
   * import * as Effect from "effect/Effect";
   *
   * const source = "port: 3000 # dev\n";
   * const edits = Effect.runSync(YamlFormat.modify(source, ["port"], 8080));
   * YamlEdit.applyAll(source, edits) // => "port: 8080 # dev\n"
   * ```
   *
   * @category utilities
   */
  static readonly modify: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Set a value in a pipe)
     *
     * ```ts
     * import { YamlStringifyOptions } from "@beep/yaml/Yaml"
     * import { YamlEdit } from "@beep/yaml/YamlEdit"
     * import { YamlFormat } from "@beep/yaml/YamlFormat"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * const source = "port: 3000 # dev\n"
     * const edits = Effect.runSync(pipe(source, YamlFormat.modify(["port"], 8080, YamlStringifyOptions.make({}))))
     * YamlEdit.applyAll(source, edits) // => "port: 8080 # dev\n"
     * ```
     */
    (
      path: YamlPath,
      value: unknown,
      options?: YamlStringifyOptions
    ): (text: string) => Effect.Effect<ReadonlyArray<YamlEdit>, YamlModificationError>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Set a value with options)
     *
     * ```ts
     * import { YamlStringifyOptions } from "@beep/yaml/Yaml"
     * import { YamlEdit } from "@beep/yaml/YamlEdit"
     * import { YamlFormat } from "@beep/yaml/YamlFormat"
     * import * as Effect from "effect/Effect"
     *
     * const source = "port: 3000 # dev\n"
     * const edits = Effect.runSync(YamlFormat.modify(source, ["port"], 8080, YamlStringifyOptions.make({})))
     * YamlEdit.applyAll(source, edits) // => "port: 8080 # dev\n"
     * ```
     */
    (
      text: string,
      path: YamlPath,
      value: unknown,
      options?: YamlStringifyOptions
    ): Effect.Effect<ReadonlyArray<YamlEdit>, YamlModificationError>
  } = dual(
    (args) => P.isString(args[0]),
    (
      text: string,
      path: YamlPath,
      value: unknown,
      options?: YamlStringifyOptions
    ): Effect.Effect<ReadonlyArray<YamlEdit>, YamlModificationError> =>
      Effect.suspend(() => {
        const index = YamlDiagnostic.positionIndex(text)
        const { document: doc, documentCount } = composeFirstDocumentCounted(text, ParseOptionsInput.make({}))
        if (documentCount > 1) {
          return Effect.fail(
            YamlModificationError.make({
              path: echoErrorPath(path),
              diagnostics: [
                YamlDiagnostic.fromRaw(
                  {
                    code: "MultiDocumentStream",
                    message: `Cannot modify a multi-document stream (${documentCount} documents): modify re-emits exactly one document`,
                    offset: 0,
                    length: 0
                  },
                  text,
                  index
                )
              ]
            })
          )
        }
        const fatal = A.filter(doc.errors, (e) => isFatalCode(e.code))
        if (A.isReadonlyArrayNonEmpty(fatal)) {
          return Effect.fail(
            YamlModificationError.make({
              path: echoErrorPath(path),
              diagnostics: YamlDiagnostic.fromRawBatch(fatal, text, index)
            })
          )
        }
        const version = declaredYamlVersion(doc.directives)
        const unsupportedVersion = O.filter(version, isUnsupportedModifyVersion)
        if (O.isSome(unsupportedVersion)) {
          return Effect.fail(
            modifyRefusal(
              text,
              index,
              path,
              "UnsupportedYamlVersion",
              `Cannot modify a %YAML ${unsupportedVersion.value} document: modify writes YAML 1.2, and YAML 1.1 under a %YAML 1.1 directive`
            )
          )
        }
        const yaml11 = O.contains(version, "1.1")

        const regional = tryRegionalScalarEdit(text, doc, path, value, regionalEditOptions(options, yaml11))
        if (P.isNotUndefined(regional)) {
          return Effect.succeed(A.map(regional, (e) => YamlEdit.make(e)))
        }
        return rewriteWholeDocument({ text, index, doc, path, value, options, yaml11 })
      }).pipe(Effect.withSpan("YamlFormat.modify"))
  )

  /**
   * Modify `text` and apply the resulting edits in one step
   * (`YamlEdit.applyAll ∘ modify`). Inherits the {@link YamlFormat.modify}
   * error channel, including the single-document contract's
   * `MultiDocumentStream` refusal and the `DirectiveCarryingDocument`
   * refusal of a directive prologue whose `---` line carries content.
   *
   * **Details**
   *
   * - `text`: The YAML source to modify.
   * - `path`: The location to insert, replace or remove.
   * - `value`: The JavaScript value to write; `undefined` removes the target instead.
   * - `options`: Optional {@link YamlStringifyOptions} for the re-stringify step.
   *
   * Returns an `Effect` that succeeds with the modified text, or fails with {@link YamlModificationError}.
   *
   * **Example** (Update a value and keep its comment)
   *
   * ```ts
   * import { YamlFormat } from "@beep/yaml/YamlFormat";
   * import * as Effect from "effect/Effect";
   *
   * const result = Effect.runSync(YamlFormat.modifyToString("port: 3000 # dev\n", ["port"], 8080));
   * result // => "port: 8080 # dev\n"
   * ```
   *
   * @category utilities
   */
  static readonly modifyToString: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Set a value to a string in a pipe)
     *
     * ```ts
     * import { YamlStringifyOptions } from "@beep/yaml/Yaml"
     * import { YamlFormat } from "@beep/yaml/YamlFormat"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     *
     * const result = Effect.runSync(pipe("port: 3000 # dev\n", YamlFormat.modifyToString(["port"], 8080, YamlStringifyOptions.make({}))))
     * result // => "port: 8080 # dev\n"
     * ```
     */
    (
      path: YamlPath,
      value: unknown,
      options?: YamlStringifyOptions
    ): (text: string) => Effect.Effect<string, YamlModificationError>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Set a value to a string with options)
     *
     * ```ts
     * import { YamlStringifyOptions } from "@beep/yaml/Yaml"
     * import { YamlFormat } from "@beep/yaml/YamlFormat"
     * import * as Effect from "effect/Effect"
     *
     * const result = Effect.runSync(YamlFormat.modifyToString("port: 3000 # dev\n", ["port"], 8080, YamlStringifyOptions.make({})))
     * result // => "port: 8080 # dev\n"
     * ```
     */
    (
      text: string,
      path: YamlPath,
      value: unknown,
      options?: YamlStringifyOptions
    ): Effect.Effect<string, YamlModificationError>
  } = dual(
    (args) => P.isString(args[0]),
    (
      text: string,
      path: YamlPath,
      value: unknown,
      options?: YamlStringifyOptions
    ): Effect.Effect<string, YamlModificationError> =>
      YamlFormat.modify(text, path, value, options).pipe(
        Effect.map((edits) => YamlEdit.applyAll(text, edits)),
        Effect.withSpan("YamlFormat.modifyToString")
      )
  )
}
