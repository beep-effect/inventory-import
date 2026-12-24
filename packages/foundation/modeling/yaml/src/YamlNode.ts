/**
 * The mutually-recursive YAML AST: YamlScalar, YamlMap, YamlSeq, YamlPair,
 * YamlAlias and the YamlNode union, co-located in one module to break the
 * import cycle inherent in the recursive node types.
 *
 * **Details**
 *
 * Nodes deliberately carry no parent pointers (circular references would
 * break structural equality, serialization and Schema encode/decode). Child
 * relationships are expressed via `items`/`key`/`value`, and the recursive
 * types are handled with `Schema.suspend`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type { Mutable } from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { defect } from "@beep/utils/Defect"

import type { YamlPath } from "./YamlEdit.schema.ts"
import { $I } from "./internal/identity.ts"
import { scalarText } from "./internal/text.ts"

/**
 * YAML scalar presentation styles.
 *
 * **Example** (Decode ScalarStyle vocabulary)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ScalarStyle } from "@beep/yaml/YamlNode"
 * import * as S from "effect/Schema"
 *
 * await S.decodeEffect(ScalarStyle)("block-literal").pipe(Effect.runPromise) // => "block-literal"
 * ```
 *
 * @see {@link ScalarStyle.Encoded} for the input alternatives including `"plain"` and `"single-quoted"`
 * @category models
 */
// literal-case: the YAML 1.2 specification's names for the scalar styles
export const ScalarStyle = LiteralKit([
  "plain",
  "single-quoted",
  "double-quoted",
  "block-literal",
  "block-folded"
]).pipe($I.annotate("ScalarStyle", { description: "YAML scalar presentation styles." }))

export type ScalarStyle = typeof ScalarStyle.Type

export declare namespace ScalarStyle {
  /**
   * `ScalarStyle` as it is encoded.
   *
   * @see {@link ScalarStyle} for the schema that distinguishes the cases including `"plain"` and `"single-quoted"`
   * @category models
   */
  export type Encoded = "plain" | "single-quoted" | "double-quoted" | "block-literal" | "block-folded"
}

/**
 * YAML collection presentation styles.
 *
 * **Example** (Decode CollectionStyle vocabulary)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { CollectionStyle } from "@beep/yaml/YamlNode"
 * import * as S from "effect/Schema"
 *
 * await S.decodeEffect(CollectionStyle)("flow").pipe(Effect.runPromise) // => "flow"
 * ```
 *
 * @see {@link CollectionStyle.Encoded} for the input alternatives `"block"` and `"flow"`
 * @category models
 */
// literal-case: the YAML 1.2 specification's names for the collection styles
export const CollectionStyle = LiteralKit(["block", "flow"]).pipe(
  $I.annotate("CollectionStyle", { description: "YAML collection presentation styles." })
)

export type CollectionStyle = typeof CollectionStyle.Type

export declare namespace CollectionStyle {
  /**
   * `CollectionStyle` as it is encoded.
   *
   * @see {@link CollectionStyle} for the schema that distinguishes the cases `"block"` and `"flow"`
   * @category models
   */
  export type Encoded = "block" | "flow"
}

/**
 * Quote characters available to the stringifier's plain-scalar fallback: the style a `plain`-styled scalar is
 * rendered in when it turns out to require quoting. `Auto` picks per value like the `yaml` npm package's default
 * (single quotes for a value holding a double quote and no single quote, double quotes otherwise) and leaves an
 * interior tab plain. Referenced by the `quoteStyle` field of `YamlStringifyOptions`; unlike `ScalarStyle` it is
 * a stringify-option vocabulary, never a property of a composed node.
 *
 * **Details**
 *
 * `"Single"` and `"Double"` name one quote character for every scalar.
 * `"Auto"` picks per value the way the `yaml` npm package does by default:
 * single quotes for a value holding `"` and no `'`, double quotes otherwise,
 * and it leaves an interior tab plain where a plain scalar keeps it. A
 * value that starts with a document marker (`---`, `...`) stays quoted, where
 * that package leaves it plain inside a collection.
 *
 * **Example** (Decode QuoteStyle vocabulary)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { QuoteStyle } from "@beep/yaml/YamlNode"
 * import * as S from "effect/Schema"
 *
 * await S.decodeEffect(QuoteStyle)("Double").pipe(Effect.runPromise) // => "Double"
 * await S.decodeEffect(QuoteStyle)("Auto").pipe(Effect.runPromise) // => "Auto"
 * ```
 *
 * @see {@link QuoteStyle.Encoded} for the input alternatives including `"Single"` and `"Double"`
 * @see {@link ScalarStyle} for the styles recorded on parsed scalars
 * @category models
 */
export const QuoteStyle = LiteralKit(["Single", "Double", "Auto"]).pipe(
  $I.annotate("QuoteStyle", {
    description:
      "Quote characters available to the stringifier's plain-scalar fallback: the style a `plain`-styled scalar is rendered in when it turns out to require quoting. `Auto` picks per value like the `yaml` npm package's default (single quotes for a value holding a double quote and no single quote, double quotes otherwise) and leaves an interior tab plain. Referenced by the `quoteStyle` field of `YamlStringifyOptions`; unlike `ScalarStyle` it is a stringify-option vocabulary, never a property of a composed node."
  })
)

export type QuoteStyle = typeof QuoteStyle.Type

export declare namespace QuoteStyle {
  /**
   * `QuoteStyle` as it is encoded.
   *
   * @see {@link QuoteStyle} for the schema that distinguishes the cases including `"Single"` and `"Double"`
   * @category models
   */
  export type Encoded = "Single" | "Double" | "Auto"
}

/**
 * Foreign resolution dialects the stringifier's plain-scalar fallback can defend against: setting the
 * `quoteCompat` field of `YamlStringifyOptions` to `"yaml-1.1"` additionally quotes every plain scalar a YAML
 * 1.1 parser (js-yaml, PyYAML, libyaml, and the `yaml` npm package's YAML 1.1 schema, whose lenient resolvers
 * set the outer bound) would implicitly resolve to a non-string — `yes`/`no`/`on`/`off` booleans, ISO 8601 and
 * space-separated timestamps, sexagesimal `1:30`, underscored `1_000` and base-2/8/16 numbers. Like `QuoteStyle`
 * it is a stringify-option vocabulary, never a property of a composed node.
 *
 * **Example** (Decode QuoteCompat vocabulary)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { QuoteCompat } from "@beep/yaml/YamlNode"
 * import * as S from "effect/Schema"
 *
 * await S.decodeEffect(QuoteCompat)("yaml-1.1").pipe(Effect.runPromise) // => "yaml-1.1"
 * ```
 *
 * @see {@link QuoteCompat.Encoded} for the `"yaml-1.1"` input
 * @see {@link QuoteStyle} for the related choice of quoting style
 * @category models
 */
// literal-case: the YAML version a document declares, as its %YAML directive spells it
export const QuoteCompat = LiteralKit(["yaml-1.1"]).pipe(
  $I.annotate("QuoteCompat", {
    description:
      "Foreign resolution dialects the stringifier's plain-scalar fallback can defend against: setting the `quoteCompat` field of `YamlStringifyOptions` to `\"yaml-1.1\"` additionally quotes every plain scalar a YAML 1.1 parser (js-yaml, PyYAML, libyaml, and the `yaml` npm package's YAML 1.1 schema, whose lenient resolvers set the outer bound) would implicitly resolve to a non-string — `yes`/`no`/`on`/`off` booleans, ISO 8601 and space-separated timestamps, sexagesimal `1:30`, underscored `1_000` and base-2/8/16 numbers. Like `QuoteStyle` it is a stringify-option vocabulary, never a property of a composed node."
  })
)

export type QuoteCompat = typeof QuoteCompat.Type

export declare namespace QuoteCompat {
  /**
   * `QuoteCompat` as it is encoded.
   *
   * @see {@link QuoteCompat} for the schema that checks the `"yaml-1.1"` input
   * @category models
   */
  export type Encoded = "yaml-1.1"
}

/**
 * Block-scalar chomping indicators (`-` strip, default clip, `+` keep). Referenced by the YamlScalar `chomp`
 * field schema.
 *
 * **Example** (Decode ScalarChomp vocabulary)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ScalarChomp } from "@beep/yaml/YamlNode"
 * import * as S from "effect/Schema"
 *
 * await S.decodeEffect(ScalarChomp)("strip").pipe(Effect.runPromise) // => "strip"
 * ```
 *
 * @see {@link ScalarChomp.Encoded} for the input alternatives including `"strip"` and `"clip"`
 * @see {@link YamlScalar} for the node that carries the `chomp` field
 * @category models
 */
// literal-case: the YAML 1.2 specification's names for the chomping indicators
export const ScalarChomp = LiteralKit(["strip", "clip", "keep"]).pipe(
  $I.annotate("ScalarChomp", {
    description:
      "Block-scalar chomping indicators (`-` strip, default clip, `+` keep). Referenced by the YamlScalar `chomp` field schema."
  })
)

export type ScalarChomp = typeof ScalarChomp.Type

export declare namespace ScalarChomp {
  /**
   * `ScalarChomp` as it is encoded.
   *
   * @see {@link ScalarChomp} for the schema that distinguishes the cases including `"strip"` and `"clip"`
   * @category models
   */
  export type Encoded = "strip" | "clip" | "keep"
}

/**
 * Shared navigation and value-extraction surface of the four YAML AST value node classes.
 *
 * **Details**
 *
 * The navigation and extraction surface every YAML AST value node shares —
 * {@link YamlScalar}, {@link YamlAlias}, {@link YamlMap} and
 * {@link YamlSeq} all extend it.
 *
 * **Example** (Navigate from any node)
 *
 * ```ts
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 * import * as O from "effect/Option"
 *
 * const node = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
 * O.isSome(node.find([])) // => true
 * node.toValue() // => "hello"
 * ```
 *
 * @see {@link YamlNodeBase.Encoded} for the base node shape with no required fields
 * @category models
 */
export class YamlNodeBase extends S.Class<YamlNodeBase, { readonly yamlNode: unique symbol }>($I.id("YamlNodeBase"))(
  {},
  {
    description: "Shared navigation and value-extraction surface of the four YAML AST value node classes."
  }
) {
  /**
   * Navigate to a descendant by path (string segments for mapping keys,
   * numbers for sequence indices). `Option.none()` when any segment cannot
   * be resolved. Pure.
   *
   * **Example** (Resolve the empty path)
   *
   * ```ts
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import * as O from "effect/Option"
   *
   * const node = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
   * O.isSome(node.find([])) // => true
   * ```
   * @category getters
   */
  find(this: YamlNode, path: YamlPath): O.Option<YamlNode> {
    return findByPath(this, path)
  }

  /**
   * Find the deepest node whose span contains `offset` (half-open interval),
   * or `Option.none()` when the offset falls outside this subtree. Pure.
   *
   * **Example** (Exclude the end of the source span)
   *
   * ```ts
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import * as O from "effect/Option"
   *
   * const node = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
   * O.isNone(node.findAtOffset(node.offset + node.length)) // => true
   * ```
   * @category getters
   */
  findAtOffset(this: YamlNode, offset: number): O.Option<YamlNode> {
    return findDeepestAtOffset(this, offset)
  }

  /**
   * Return the path from this node to the given descendant node (matched by
   * reference identity), or `Option.none()` when it is not in this subtree.
   *
   * **Details**
   *
   * The inverse of {@link YamlNodeBase.find}. Pure.
   *
   * **Example** (Locate the root by identity)
   *
   * ```ts
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import * as O from "effect/Option"
   *
   * const node = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
   * O.getOrNull(node.pathOf(node)) // => []
   * ```
   * @category getters
   */
  pathOf(this: YamlNode, node: YamlNode): O.Option<YamlPath> {
    return pathToNode(this, node)
  }

  /**
   * Reconstruct the plain JavaScript value of this subtree.
   *
   * **Details**
   *
   * Aliases resolve
   * through `anchors` (anchors encountered during the walk register
   * incrementally, so an alias sees the most recent definition at its point
   * of use); unresolvable aliases yield `null`. Pure and total.
   *
   * **Gotchas**
   *
   * Providing an anchor map registers encountered anchors in that map. Alias
   * expansion can throw {@link AliasExpansionBudgetExceeded} when the default
   * output-node budget is exceeded.
   *
   * **Example** (Extract the node value)
   *
   * ```ts
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   *
   * const node = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
   * node.toValue() // => "hello"
   * ```
   * @category decoding
   */
  toValue(this: YamlNode, anchors?: MutableHashMap.MutableHashMap<string, YamlNode>): unknown {
    return Result.match(nodeToValue(this, { anchors, budget: defaultBudget(), counting: false, ancestors: [] }), {
      onFailure: defect,
      onSuccess: identity
    })
  }
}

export declare namespace YamlNodeBase {
  /**
   * `YamlNodeBase` as it is encoded.
   *
   * @see {@link YamlNodeBase} for the schema that checks the base node shape with no required fields
   * @category models
   */
  export interface Encoded {}
}

/**
 * A YAML scalar AST node, representing a leaf value such as a string, number, boolean, or null.
 *
 * **Details**
 *
 * - `value` — the resolved JavaScript value (null, boolean, number, bigint or
 *   string).
 * - `style` — the scalar presentation style in the source document.
 * - `tag` — optional explicit YAML tag (e.g. `!!str`, `!!int`).
 * - `anchor` — optional anchor name for aliasing.
 * - `commentBefore` — own-line comment text directly above the node
 *   (multiple consecutive comment lines join with `\n`).
 * - `comment` — trailing comment text on the node's line (strictly trailing;
 *   own-line comments live on `commentBefore`).
 * - `spaceBefore` — `true` when a blank line precedes the node (and its
 *   `commentBefore` block, when present) in the source.
 * - `chomp` — block-scalar chomping indicator, when the scalar is a block
 *   scalar.
 * - `blockIndent` — the EXPLICIT indentation-indicator digit from a block
 *   scalar's header (`|2`, `>1+`), when the source spelled one; absent when
 *   the header let the reader auto-detect the indent.
 * - `raw` — the raw source text, preserved when it differs from the resolved
 *   value in a way stringification needs to know about.
 * - `sourceMultiline` — `true` when the source span covers two or more lines;
 *   absent on synthetic nodes.
 * - `offset` / `length` — the node's span in the source.
 *
 * **Example** (Extract a scalar value)
 *
 * ```ts
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const scalar = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
 * scalar.toValue() // => "hello"
 * ```
 *
 * @see {@link YamlScalar.Encoded} for fields such as `_tag` and `value`
 * @see {@link ScalarChomp} for how block scalars handle trailing line breaks
 * @see {@link ScalarStyle} for the available presentations of a scalar
 * @category models
 */
export class YamlScalar extends YamlNodeBase.extend<YamlScalar, {}, { readonly brand: unique symbol }>(
  $I.id("YamlScalar")
)(
  S.TaggedStruct("YamlScalar", {
    value: S.Unknown.pipe(
      S.annotateKey({
        description: "Resolved scalar content used when reconstructing the document's plain JavaScript value"
      })
    ),
    tag: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Explicit YAML tag attached to the scalar, such as `!!str` or `!!int`"
      })
    ),
    style: ScalarStyle.pipe(
      S.annotateKey({
        description: "Scalar presentation in YAML: plain, single-quoted, double-quoted, literal block, or folded block"
      })
    ),
    anchor: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Anchor identifier used by aliases to reference this scalar, without the leading `&`"
      })
    ),
    commentBefore: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description:
          "Own-line comment text directly above the scalar, with consecutive comment lines joined by newlines"
      })
    ),
    comment: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Trailing comment text on the scalar's line, including header-line comments for block scalars"
      })
    ),
    spaceBefore: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether a blank line precedes the scalar and any leading comment block in the source"
      })
    ),
    chomp: S.optionalKey(ScalarChomp).pipe(
      S.annotateKey({
        description:
          "Block-scalar trailing newline handling: `strip` removes them, `clip` retains one, and `keep` retains all"
      })
    ),
    blockIndent: S.optionalKey(S.Finite).pipe(
      S.annotateKey({
        description:
          "Explicit indentation-indicator digit from the block-scalar header, absent when indentation is automatically detected"
      })
    ),
    raw: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description:
          "Original scalar spelling retained when resolution changes its representation, preserving numeric forms such as hexadecimal or trailing zeros"
      })
    ),
    sourceMultiline: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether the scalar's source span contains a line break; absent on synthetic nodes"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based start of the scalar's source span, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "Extent of the scalar's source span, measured in UTF-16 code units"
      })
    )
  }).fields,
  {
    description: "A YAML scalar AST node, representing a leaf value such as a string, number, boolean, or null."
  }
) {}

/**
 * A YAML alias AST node, referencing a previously defined anchor by name (without the leading `*`).
 *
 * **Details**
 *
 * Carries the same comment triple as every other node class — see
 * {@link YamlScalar} for the field semantics. An alias is a node like any
 * other and a comment can legally sit above or after one.
 *
 * **Example** (Resolve an anchored scalar)
 *
 * ```ts
 * import { YamlAlias, YamlScalar, YamlNode } from "@beep/yaml/YamlNode"
 * import * as MutableHashMap from "effect/MutableHashMap"
 *
 * const anchors = MutableHashMap.empty<string, YamlNode>()
 * MutableHashMap.set(anchors, "greeting", YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 }))
 * const alias = YamlAlias.make({ name: "greeting", offset: 0, length: 9 })
 * alias.toValue(anchors) // => "hello"
 * ```
 *
 * @see {@link YamlAlias.Encoded} for fields such as `_tag` and `name`
 * @category models
 */
export class YamlAlias extends YamlNodeBase.extend<YamlAlias, {}, { readonly brand: unique symbol }>(
  $I.id("YamlAlias")
)(
  S.TaggedStruct("YamlAlias", {
    name: S.String.pipe(
      S.annotateKey({
        description: "Identifier of the previously defined anchor referenced by this alias, without the leading `*`"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based start of the alias's source span, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "Extent of the alias's source span, measured in UTF-16 code units"
      })
    ),
    commentBefore: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Own-line comment text directly above the alias, with consecutive comment lines joined by newlines"
      })
    ),
    comment: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Trailing comment text on the alias's line" })),
    spaceBefore: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether a blank line precedes the alias and any leading comment block in the source"
      })
    )
  }).fields,
  {
    description: "A YAML alias AST node, referencing a previously defined anchor by name (without the leading `*`)."
  }
) {
  /**
   * Retain the alias target for one extraction scope so later anchor updates
   * cannot change a reference already resolved in source order.
   *
   * **Example** (Extract an unresolved alias)
   *
   * ```ts
   * import { YamlAlias } from "@beep/yaml/YamlNode"
   * const alias = YamlAlias.make({ name: "missing", offset: 0, length: 8 })
   * alias.toValue() // => null
   * ```
   *
   * @category decoding
   */
  readonly #extractionBinding = MutableRef.make<
    O.Option<{ readonly scope: CountedBudget; readonly target: O.Option<YamlNode> }>
  >(O.none())

  /**
   * Resolve once within an extraction, retaining the source-order target.
   *
   * **Example** (Extract with a fresh binding scope)
   *
   * ```ts
   * import { YamlAlias } from "@beep/yaml/YamlNode"
   * YamlAlias.make({ name: "missing", offset: 0, length: 8 }).toValue() // => null
   * ```
   *
   * @category decoding
   */
  resolveTarget({
    anchors,
    budget: scope
  }: {
    readonly anchors: MutableHashMap.MutableHashMap<string, YamlNode> | undefined
    readonly budget: CountedBudget
  }): O.Option<YamlNode> {
    return this.#extractionBinding.pipe(
      MutableRef.get,
      O.filter((bound) => bound.scope === scope),
      O.match({
        onSome: (bound) => bound.target,
        onNone: () => {
          const target = P.isUndefined(anchors) ? O.none<YamlNode>() : MutableHashMap.get(anchors, this.name)
          MutableRef.set(this.#extractionBinding, O.some({ scope, target }))
          return target
        }
      })
    )
  }
}

export declare namespace YamlScalar {
  /**
   * `YamlScalar` as it is encoded, written out because the recursive `YamlNode` union states its encoded side with it.
   *
   * @see {@link YamlScalar} for the schema that checks fields such as `_tag` and `value`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "YamlScalar"
    readonly value: unknown
    readonly tag?: string
    readonly style: ScalarStyle
    readonly anchor?: string
    readonly commentBefore?: string
    readonly comment?: string
    readonly spaceBefore?: boolean
    readonly chomp?: ScalarChomp
    readonly blockIndent?: number
    readonly raw?: string
    readonly sourceMultiline?: boolean
    readonly offset: number
    readonly length: number
  }
}

export declare namespace YamlAlias {
  /**
   * `YamlAlias` as it is encoded, written out because the recursive `YamlNode` union states its encoded side with it.
   *
   * @see {@link YamlAlias} for the schema that checks fields such as `_tag` and `name`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "YamlAlias"
    readonly name: string
    readonly offset: number
    readonly length: number
    readonly commentBefore?: string
    readonly comment?: string
    readonly spaceBefore?: boolean
  }
}

/** The four node classes, named for the recursive fields so their types do not wait on `YamlNode`. */
type YamlValueNode = YamlScalar | YamlMap | YamlSeq | YamlAlias

/**
 * A YAML key-value pair AST node, representing one entry within a mapping. `value` is `null` when absent (e.g.
 * `key:` with no value).
 *
 * **Details**
 *
 * A pair carries **no comment fields**. Comments belong to the pair's `key`
 * and `value` nodes, which have one comment slot each: an own-line comment
 * above the entry leads the `key`, and a trailing comment on the entry's line
 * follows the `value`. Two slots rather than one is what lets `a: # kc` keep
 * its comment where the author wrote it instead of relocating it onto the
 * value's line.
 *
 * **Example** (Represent an entry without a value)
 *
 * ```ts
 * import { YamlPair, YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const pair = YamlPair.make({ key: YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 }), value: null })
 * pair.value // => null
 * ```
 *
 * @see {@link YamlPair.Encoded} for fields such as `_tag` and `key`
 * @see {@link YamlNode} for the possible key and value nodes
 * @see {@link YamlMap} for the mapping that holds these entries
 * @category models
 */
export class YamlPair extends S.Opaque<YamlPair, { readonly brand: unique symbol }>()(
  S.TaggedStruct("YamlPair", {
    key: S.suspend((): S.Codec<YamlValueNode, YamlNode.Encoded> => YamlNode).pipe(
      S.annotateKey({
        description: "Node identifying the mapping entry, carrying any own-line comments above that entry"
      })
    ),
    value: S.suspend((): S.Codec<YamlValueNode | null, YamlNode.Encoded | null> => S.NullOr(YamlNode)).pipe(
      S.annotateKey({
        description: "Node containing the mapping entry's content, or `null` when no value follows the key"
      })
    )
  }).pipe(
    $I.annotate("YamlPair", {
      description:
        "A YAML key-value pair AST node, representing one entry within a mapping. `value` is `null` when absent (e.g. `key:` with no value)."
    })
  )
) {}

export declare namespace YamlPair {
  /**
   * `YamlPair` as it is encoded, written out because the recursive `YamlNode` union states its encoded side with it.
   *
   * @see {@link YamlPair} for the schema that checks fields such as `_tag` and `key`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "YamlPair"
    readonly key: YamlNode.Encoded
    readonly value: YamlNode.Encoded | null
  }
}

/**
 * A YAML mapping AST node, representing a collection of YamlPair entries.
 *
 * **Details**
 *
 * - `style` — the presentation style: `"block"` or `"flow"`.
 * - `commentBefore` — own-line comment text directly above the mapping.
 * - `comment` — trailing comment text: own-line comment lines after the
 *   mapping's last entry (still at the mapping's item indent), or a same-line
 *   trailing comment for a flow mapping.
 * - `spaceBefore` — `true` when a blank line precedes the mapping.
 * - `sourceMultiline` — `true` when the source span covers two or more lines;
 *   used by the canonical stringifier. Absent on synthetic nodes.
 *
 * **Example** (Extract an empty mapping)
 *
 * ```ts
 * import { YamlMap } from "@beep/yaml/YamlNode"
 *
 * const mapping = YamlMap.make({ items: [], style: "block", offset: 0, length: 2 })
 * mapping.toValue() // => {}
 * ```
 *
 * @see {@link YamlMap.Encoded} for fields such as `_tag` and `items`
 * @see {@link CollectionStyle} for the available presentations of a mapping
 * @see {@link YamlPair} for the structure of each entry
 * @category models
 */
export class YamlMap extends YamlNodeBase.extend<YamlMap, {}, { readonly brand: unique symbol }>($I.id("YamlMap"))(
  S.TaggedStruct("YamlMap", {
    items: S.Array(S.suspend((): typeof YamlPair => YamlPair)).pipe(
      S.annotateKey({ description: "Key-value entries in their stored order within the YAML mapping" })
    ),
    tag: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Explicit YAML tag attached to the mapping and retained when emitting it"
      })
    ),
    anchor: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Anchor identifier used by aliases to reference this mapping, without the leading `&`"
      })
    ),
    style: CollectionStyle.pipe(
      S.annotateKey({
        description: "Mapping presentation as indented block entries or a flow collection enclosed in braces"
      })
    ),
    commentBefore: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description:
          "Own-line comment text directly above the mapping, with consecutive comment lines joined by newlines"
      })
    ),
    comment: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description:
          "Comment text after the last block entry at item indentation, or a same-line trailing comment for a flow mapping"
      })
    ),
    spaceBefore: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether a blank line precedes the mapping and any leading comment block in the source"
      })
    ),
    sourceMultiline: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description:
          "Whether the mapping's source span contains a line break; used by the canonical stringifier and absent on synthetic nodes"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based start of the mapping's source span, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "Extent of the mapping's source span, measured in UTF-16 code units"
      })
    )
  }).fields,
  { description: "A YAML mapping AST node, representing a collection of YamlPair entries." }
) {}

/**
 * A YAML sequence AST node, representing an ordered list of (YamlNode:type) values.
 *
 * **Details**
 *
 * - `commentBefore` — own-line comment text directly above the sequence.
 * - `comment` — trailing comment text: own-line comment lines after the
 *   sequence's last item (still at the sequence's item indent), or a
 *   same-line trailing comment for a flow sequence.
 * - `spaceBefore` — `true` when a blank line precedes the sequence.
 *
 * **Example** (Extract sequence items in order)
 *
 * ```ts
 * import { YamlSeq, YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const sequence = YamlSeq.make({ items: [YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })], style: "flow", offset: 0, length: 7 })
 * sequence.toValue() // => ["hello"]
 * ```
 *
 * @see {@link YamlSeq.Encoded} for fields such as `_tag` and `items`
 * @see {@link CollectionStyle} for the available presentations of a sequence
 * @see {@link YamlNode} for the node types allowed in the sequence
 * @category models
 */
export class YamlSeq extends YamlNodeBase.extend<YamlSeq, {}, { readonly brand: unique symbol }>($I.id("YamlSeq"))(
  S.TaggedStruct("YamlSeq", {
    items: S.Array(S.suspend((): S.Codec<YamlValueNode, YamlNode.Encoded> => YamlNode)).pipe(
      S.annotateKey({
        description: "Child nodes in YAML sequence order, addressed by their zero-based positions"
      })
    ),
    tag: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Explicit YAML tag attached to the sequence and retained when emitting it"
      })
    ),
    anchor: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Anchor identifier used by aliases to reference this sequence, without the leading `&`"
      })
    ),
    style: CollectionStyle.pipe(
      S.annotateKey({
        description: "Sequence presentation as dash-prefixed block items or a flow collection enclosed in brackets"
      })
    ),
    commentBefore: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description:
          "Own-line comment text directly above the sequence, with consecutive comment lines joined by newlines"
      })
    ),
    comment: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description:
          "Comment text after the last block item at item indentation, or a same-line trailing comment for a flow sequence"
      })
    ),
    spaceBefore: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether a blank line precedes the sequence and any leading comment block in the source"
      })
    ),
    sourceMultiline: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description:
          "Whether the sequence's source span contains a line break; used by the canonical stringifier and absent on synthetic nodes"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based start of the sequence's source span, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "Extent of the sequence's source span, measured in UTF-16 code units"
      })
    )
  }).fields,
  {
    description: "A YAML sequence AST node, representing an ordered list of (YamlNode:type) values."
  }
) {}

export declare namespace YamlMap {
  /**
   * `YamlMap` as it is encoded, written out because the recursive `YamlNode` union states its encoded side with it.
   *
   * @see {@link YamlMap} for the schema that checks fields such as `_tag` and `items`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "YamlMap"
    readonly items: ReadonlyArray<YamlPair.Encoded>
    readonly tag?: string
    readonly anchor?: string
    readonly style: CollectionStyle
    readonly commentBefore?: string
    readonly comment?: string
    readonly spaceBefore?: boolean
    readonly sourceMultiline?: boolean
    readonly offset: number
    readonly length: number
  }
}

export declare namespace YamlSeq {
  /**
   * `YamlSeq` as it is encoded, written out because the recursive `YamlNode` union states its encoded side with it.
   *
   * @see {@link YamlSeq} for the schema that checks fields such as `_tag` and `items`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "YamlSeq"
    readonly items: ReadonlyArray<YamlNode.Encoded>
    readonly tag?: string
    readonly anchor?: string
    readonly style: CollectionStyle
    readonly commentBefore?: string
    readonly comment?: string
    readonly spaceBefore?: boolean
    readonly sourceMultiline?: boolean
    readonly offset: number
    readonly length: number
  }
}

/**
 * Recursive union of YAML scalar, mapping, sequence and alias value nodes.
 *
 * **Details**
 *
 * A discriminated-union schema covering all four YAML AST value node types:
 * {@link YamlScalar}, {@link YamlMap}, {@link YamlSeq} and {@link YamlAlias}.
 *
 * Defined lazily via `Schema.suspend` to break the recursive reference chain
 * `YamlNode → YamlMap → YamlPair → YamlNode`.
 * **Gotchas**
 *
 * Construct member nodes via their `.make(...)` static (e.g.
 * `YamlScalar.make(...)`), never `new YamlScalar(...)` — the internal
 * composer's hot-path `new` construction is the one recorded exception, kept
 * internal to the engine for its allocation-sensitive walk.
 * **Example** (Recognize a scalar union member)
 *
 * ```ts
 * import { YamlNode, YamlScalar } from "@beep/yaml/YamlNode"
 * import * as S from "effect/Schema"
 *
 * const scalar = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
 * S.is(YamlNode)(scalar) // => true
 * ```
 * @see {@link YamlNode.Encoded} for the input alternatives including `YamlScalar.Encoded` and `YamlMap.Encoded`
 * @category models
 */
export const YamlNode = S.Union([YamlScalar, YamlMap, YamlSeq, YamlAlias]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("YamlNode", {
    description: "Recursive union of YAML scalar, mapping, sequence and alias value nodes."
  })
)

export type YamlNode = typeof YamlNode.Type

export declare namespace YamlNode {
  /**
   * `YamlNode` as it is encoded, written out because mappings and sequences recurse through it.
   *
   * @see {@link YamlNode} for the schema that distinguishes the cases including `YamlScalar.Encoded` and `YamlMap.Encoded`
   * @category models
   */
  export type Encoded = YamlScalar.Encoded | YamlMap.Encoded | YamlSeq.Encoded | YamlAlias.Encoded
}

const isScalar = S.is(YamlScalar)
const isMap = S.is(YamlMap)
const isSeq = S.is(YamlSeq)

const findByPath: {
  (root: YamlNode, path: YamlPath): O.Option<YamlNode>
  (path: YamlPath): (root: YamlNode) => O.Option<YamlNode>
} = dual(2, (root: YamlNode, path: YamlPath): O.Option<YamlNode> => {
  let current: YamlNode = root
  for (const segment of path) {
    const next = P.isString(segment) ? childByKey(current, segment) : childByIndex(current, segment)
    if (P.isUndefined(next)) return O.none()
    current = next
  }
  return O.some(current)
})

const childByKey: {
  (current: YamlNode, segment: string): YamlNode | undefined
  (segment: string): (current: YamlNode) => YamlNode | undefined
} = dual(2, (current: YamlNode, segment: string): YamlNode | undefined => {
  if (!isMap(current)) return undefined
  const pair: O.Option<YamlPair> = A.findFirst(
    current.items,
    (p: YamlPair) => isScalar(p.key) && P.isString(p.key.value) && p.key.value === segment
  )
  return O.isNone(pair) || P.isNull(pair.value.value) ? undefined : pair.value.value
})

const childByIndex: {
  (current: YamlNode, segment: number): YamlNode | undefined
  (segment: number): (current: YamlNode) => YamlNode | undefined
} = dual(2, (current: YamlNode, segment: number): YamlNode | undefined =>
  isSeq(current) ? current.items[segment] : undefined
)

const containsOffset: {
  (node: YamlNode, offset: number): boolean
  (offset: number): (node: YamlNode) => boolean
} = dual(2, (node: YamlNode, offset: number): boolean => offset >= node.offset && offset < node.offset + node.length)

const findDeepestAtOffset: {
  (node: YamlNode, offset: number): O.Option<YamlNode>
  (offset: number): (node: YamlNode) => O.Option<YamlNode>
} = dual(2, (node: YamlNode, offset: number): O.Option<YamlNode> => {
  if (!containsOffset(node, offset)) {
    return O.none()
  }
  const child = deepestInChildren(node, offset)
  return O.isSome(child) ? child : O.some(node)
})

const deepestInPair: {
  (pair: YamlPair, offset: number): O.Option<YamlNode>
  (offset: number): (pair: YamlPair) => O.Option<YamlNode>
} = dual(2, (pair: YamlPair, offset: number): O.Option<YamlNode> => {
  const keyResult = findDeepestAtOffset(pair.key, offset)
  if (O.isSome(keyResult) || P.isNull(pair.value)) return keyResult
  return findDeepestAtOffset(pair.value, offset)
})

const deepestInChildren: {
  (node: YamlNode, offset: number): O.Option<YamlNode>
  (offset: number): (node: YamlNode) => O.Option<YamlNode>
} = dual(2, (node: YamlNode, offset: number): O.Option<YamlNode> => {
  if (isMap(node)) return firstDeepest(node.items, (pair) => deepestInPair(pair, offset))
  if (isSeq(node)) return firstDeepest(node.items, (item) => findDeepestAtOffset(item, offset))
  return O.none<YamlNode>()
})

const firstDeepest: {
  <C>(search: (child: C) => O.Option<YamlNode>): (children: ReadonlyArray<C>) => O.Option<YamlNode>
  <C>(children: ReadonlyArray<C>, search: (child: C) => O.Option<YamlNode>): O.Option<YamlNode>
} = dual(2, <C>(children: ReadonlyArray<C>, search: (child: C) => O.Option<YamlNode>): O.Option<YamlNode> => {
  for (const child of children) {
    const result = search(child)
    if (O.isSome(result)) return result
  }
  return O.none<YamlNode>()
})

const pathToNode: {
  (root: YamlNode, target: YamlNode): O.Option<YamlPath>
  (target: YamlNode): (root: YamlNode) => O.Option<YamlPath>
} = dual(2, (root: YamlNode, target: YamlNode): O.Option<YamlPath> => {
  const path: Array<string | number> = []
  return descendToNode(root, target, path) ? O.some(path) : O.none()
})

const descendToNode: {
  (node: YamlNode, target: YamlNode, path: Array<string | number>): boolean
  (target: YamlNode, path: Array<string | number>): (node: YamlNode) => boolean
} = dual(3, (node: YamlNode, target: YamlNode, path: Array<string | number>): boolean => {
  if (node === target) {
    return true
  }
  if (isMap(node)) return descendThroughPairs(node.items, target, path)
  return isSeq(node) && descendThroughItems(node.items, target, path)
})

const descendThroughPairs: {
  (pairs: ReadonlyArray<YamlPair>, target: YamlNode, path: Array<string | number>): boolean
  (target: YamlNode, path: Array<string | number>): (pairs: ReadonlyArray<YamlPair>) => boolean
} = dual(3, (pairs: ReadonlyArray<YamlPair>, target: YamlNode, path: Array<string | number>): boolean => {
  for (const pair of pairs) {
    if (descendThroughPair(pair, target, path)) return true
  }
  return false
})

const descendThroughItems: {
  (items: ReadonlyArray<YamlNode>, target: YamlNode, path: Array<string | number>): boolean
  (target: YamlNode, path: Array<string | number>): (items: ReadonlyArray<YamlNode>) => boolean
} = dual(3, (items: ReadonlyArray<YamlNode>, target: YamlNode, path: Array<string | number>): boolean => {
  for (const [i, item] of items.entries()) {
    if (descendWithSegment(item, target, path, i)) return true
  }
  return false
})

const descendWithSegment: {
  (node: YamlNode, target: YamlNode, path: Array<string | number>, segment: string | number): boolean
  (target: YamlNode, path: Array<string | number>, segment: string | number): (node: YamlNode) => boolean
} = dual(4, (node: YamlNode, target: YamlNode, path: Array<string | number>, segment: string | number): boolean => {
  path.push(segment)
  if (descendToNode(node, target, path)) {
    return true
  }
  path.pop()
  return false
})

const descendThroughPair: {
  (pair: YamlPair, target: YamlNode, path: Array<string | number>): boolean
  (target: YamlNode, path: Array<string | number>): (pair: YamlPair) => boolean
} = dual(3, (pair: YamlPair, target: YamlNode, path: Array<string | number>): boolean => {
  if (!isScalar(pair.key) || !P.isString(pair.key.value)) return false
  if (pair.key === target) {
    path.push(pair.key.value)
    return true
  }
  return P.isNotNull(pair.value) && descendWithSegment(pair.value, target, path, pair.key.value)
})

/**
 * Value extraction exceeded its alias-expanded output-node budget.
 *
 * **Details**
 *
 * Thrown by the value-extraction walk when alias expansion materializes more
 * output nodes than the budget allows — the YAML "billion laughs" guard. A
 * chain of aliases each referencing the previous (`a2: [*a1×10]`,
 * `a3: [*a2×10]`, …) multiplies output size exponentially while the alias-*token*
 * count stays small, so the composer's per-token `maxAliasCount` limit does
 * not catch it; only bounding the expanded node count does.
 *
 * Not re-exported from the package entry point (`index.ts`) — the facade
 * catches it and materializes a fatal `AliasCountExceeded` `YamlParseError`
 * (or, for `Yaml.equals`, treats the input as malformed).
 *
 * **Example** (Inspect an expansion budget failure)
 *
 * ```ts
 * import { AliasExpansionBudgetExceeded } from "@beep/yaml/YamlNode"
 *
 * const error = AliasExpansionBudgetExceeded.make({ message: "Alias expansion exceeded budget of 10000 nodes" })
 * error.message // => "Alias expansion exceeded budget of 10000 nodes"
 * ```
 * @see {@link AliasExpansionBudgetExceeded.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class AliasExpansionBudgetExceeded extends S.TaggedError<
  AliasExpansionBudgetExceeded,
  { readonly brand: unique symbol }
>($I.id("AliasExpansionBudgetExceeded"))(
  "AliasExpansionBudgetExceeded",
  {
    message: S.String.pipe(
      S.annotateKey({
        description: "Alias expansion budget failure message, including the output-node limit."
      })
    )
  },
  {
    description: "Value extraction exceeded its alias-expanded output-node budget."
  }
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  /**
   * Identifies an alias-expansion budget failure in error reports.
   *
   * **Example** (Read the expansion error name)
   *
   * ```ts
   * import { AliasExpansionBudgetExceeded } from "@beep/yaml/YamlNode"
   *
   * const error = AliasExpansionBudgetExceeded.make({ message: "Expansion budget exceeded" })
   * error.name // => "AliasExpansionBudgetExceeded"
   * ```
   *
   * @category errors
   */
  override readonly name = "AliasExpansionBudgetExceeded"
}

export declare namespace AliasExpansionBudgetExceeded {
  /**
   * `AliasExpansionBudgetExceeded` as it is encoded.
   *
   * @see {@link AliasExpansionBudgetExceeded} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AliasExpansionBudgetExceeded"
    readonly message: string
  }
}

const ALIAS_EXPANSION_FACTOR = 10_000

/**
 * The output-node cap for a given `maxAliasCount`.
 *
 * **Example** (Calculate the output node budget)
 *
 * ```ts
 * import { aliasExpansionLimit } from "@beep/yaml/YamlNode"
 *
 * aliasExpansionLimit(100) // => 1010000
 * ```
 * @category getters
 */
export function aliasExpansionLimit(maxAliasCount: number): number {
  return (maxAliasCount + 1) * ALIAS_EXPANSION_FACTOR
}

const DEFAULT_ALIAS_EXPANSION_LIMIT = aliasExpansionLimit(100)

class ExpansionBudget extends S.Opaque<ExpansionBudget, { readonly brand: unique symbol }>()(
  S.Struct({
    count: S.Finite.pipe(
      S.annotateKey({
        description: "Number of output nodes materialized through alias expansion during this walk."
      })
    ),
    limit: S.declare(P.isNumber).pipe(
      S.annotateKey({
        description:
          "Calculated output-node cap; retains the full numeric domain of the existing budget calculation, including overflow."
      })
    )
  }).pipe(
    $I.annotate("ExpansionBudget", {
      description: "Shared output-node budget for one recursive value-extraction walk."
    })
  )
) {}
type CountedBudget = Omit<ExpansionBudget, "count"> & Mutable<Pick<ExpansionBudget, "count">>

function defaultBudget(): CountedBudget {
  return ExpansionBudget.make({ count: 0, limit: DEFAULT_ALIAS_EXPANSION_LIMIT })
}

/**
 * Value extraction with an explicit alias-expansion budget derived from
 * `maxAliasCount`. The facade drives this so a `maxAliasCount` from parse
 * options bounds the "billion laughs" expansion; throws
 * {@link AliasExpansionBudgetExceeded} when the cap is exceeded. Not
 * re-exported from the package entry point.
 *
 * **Example** (Extract a scalar with an explicit budget)
 *
 * ```ts
 * import { nodeToJsValue, YamlScalar, YamlNode } from "@beep/yaml/YamlNode"
 * import * as MutableHashMap from "effect/MutableHashMap"
 *
 * const anchors = MutableHashMap.empty<string, YamlNode>()
 * const scalar = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
 * nodeToJsValue(scalar, anchors, 100) // => "hello"
 * ```
 * @category converting
 */
export const nodeToJsValue: {
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Extract a scalar with a budget)
   *
   * ```ts
   * import { nodeToJsValue, YamlNode, YamlScalar } from "@beep/yaml/YamlNode"
   * import * as MutableHashMap from "effect/MutableHashMap"
   *
   * const scalar = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
   * nodeToJsValue(scalar, MutableHashMap.empty<string, YamlNode>(), 100) // => "hello"
   * ```
   */
  (node: YamlNode | null, anchors: MutableHashMap.MutableHashMap<string, YamlNode>, maxAliasCount: number): unknown
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Extract a scalar with a budget in a pipe)
   *
   * ```ts
   * import { nodeToJsValue, YamlNode, YamlScalar } from "@beep/yaml/YamlNode"
   * import { pipe } from "effect/Function"
   * import * as MutableHashMap from "effect/MutableHashMap"
   *
   * const scalar = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
   * pipe(scalar, nodeToJsValue(MutableHashMap.empty<string, YamlNode>(), 100)) // => "hello"
   * ```
   */
  (anchors: MutableHashMap.MutableHashMap<string, YamlNode>, maxAliasCount: number): (node: YamlNode | null) => unknown
} = dual(
  3,
  (node: YamlNode | null, anchors: MutableHashMap.MutableHashMap<string, YamlNode>, maxAliasCount: number): unknown =>
    Result.match(nodeToJsValueResult(node, anchors, maxAliasCount), { onFailure: defect, onSuccess: identity })
)

/**
 * Value extraction with an explicit alias-expansion budget, returning {@link AliasExpansionBudgetExceeded} as a
 * failure instead of throwing it.
 *
 * **Example** (Extract a scalar as a Result)
 *
 * ```ts
 * import * as MutableHashMap from "effect/MutableHashMap"
 * import * as Result from "effect/Result"
 * import { nodeToJsValueResult, YamlNode, YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const scalar = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
 * Result.getOrThrow(nodeToJsValueResult(scalar, MutableHashMap.empty<string, YamlNode>(), 100)) // => "hello"
 * ```
 *
 * @category converting
 */
export const nodeToJsValueResult: {
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Extract a scalar as a Result)
   *
   * ```ts
   * import { nodeToJsValueResult, YamlNode, YamlScalar } from "@beep/yaml/YamlNode"
   * import * as MutableHashMap from "effect/MutableHashMap"
   * import * as Result from "effect/Result"
   *
   * const scalar = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
   * Result.getOrThrow(nodeToJsValueResult(scalar, MutableHashMap.empty<string, YamlNode>(), 100)) // => "hello"
   * ```
   */
  (
    node: YamlNode | null,
    anchors: MutableHashMap.MutableHashMap<string, YamlNode>,
    maxAliasCount: number
  ): Result.Result<unknown, AliasExpansionBudgetExceeded>
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Extract a scalar as a Result in a pipe)
   *
   * ```ts
   * import { nodeToJsValueResult, YamlNode, YamlScalar } from "@beep/yaml/YamlNode"
   * import { pipe } from "effect/Function"
   * import * as MutableHashMap from "effect/MutableHashMap"
   * import * as Result from "effect/Result"
   *
   * const scalar = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
   * Result.getOrThrow(pipe(scalar, nodeToJsValueResult(MutableHashMap.empty<string, YamlNode>(), 100))) // => "hello"
   * ```
   */
  (
    anchors: MutableHashMap.MutableHashMap<string, YamlNode>,
    maxAliasCount: number
  ): (node: YamlNode | null) => Result.Result<unknown, AliasExpansionBudgetExceeded>
} = dual(
  3,
  (
    node: YamlNode | null,
    anchors: MutableHashMap.MutableHashMap<string, YamlNode>,
    maxAliasCount: number
  ): Result.Result<unknown, AliasExpansionBudgetExceeded> =>
    nodeToValue(node, {
      anchors,
      budget: ExpansionBudget.make({ count: 0, limit: aliasExpansionLimit(maxAliasCount) }),
      counting: false,
      ancestors: []
    })
)

type Walked = Result.Result<unknown, AliasExpansionBudgetExceeded>

const nodeToValue: {
  (walk: ValueWalk): (node: YamlNode | null) => Walked
  (node: YamlNode | null, walk: ValueWalk): Walked
} = dual(2, (node: YamlNode | null, walk: ValueWalk): Walked =>
  P.isNull(node) ? Result.succeed(null) : walkTypedNode(node, walk)
)

type ValueWalk = {
  readonly anchors: MutableHashMap.MutableHashMap<string, YamlNode> | undefined
  readonly budget: CountedBudget
  readonly counting: boolean
  readonly ancestors: ReadonlyArray<YamlNode>
}

const tickBudget = (budget: CountedBudget): Result.Result<void, AliasExpansionBudgetExceeded> => {
  budget.count++
  return budget.count > budget.limit
    ? Result.fail(
        AliasExpansionBudgetExceeded.make({
          message: `Alias expansion exceeded budget of ${budget.limit} nodes`
        })
      )
    : Result.void
}

const registerLiveAnchor: {
  (walk: ValueWalk, node: YamlNode): void
  (node: YamlNode): (walk: ValueWalk) => void
} = dual(2, (walk: ValueWalk, node: YamlNode): void => {
  if (walk.counting || P.isUndefined(walk.anchors) || YamlNode.guards.YamlAlias(node) || P.isUndefined(node.anchor))
    return
  MutableHashMap.set(walk.anchors, node.anchor, node)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-value-walk-dispatches-on-node-tag.md
const walkTypedNode: {
  (node: YamlNode, walk: ValueWalk): Walked
  (walk: ValueWalk): (node: YamlNode) => Walked
} = dual(2, (node: YamlNode, walk: ValueWalk): Walked =>
  Result.gen(function* () {
    if (walk.counting) yield* tickBudget(walk.budget)
    registerLiveAnchor(walk, node)
    if (YamlNode.guards.YamlScalar(node)) return node.value
    if (YamlNode.guards.YamlMap(node)) return yield* mapToValue(node, walk)
    if (YamlNode.guards.YamlSeq(node)) {
      const items: Array<unknown> = []
      for (const item of node.items) {
        items.push(yield* nodeToValue(item, walk))
      }
      return items
    }
    return yield* aliasToValue(node, walk)
  })
)

const pairKeyRegisteringAnchor: {
  (key: YamlNode, walk: ValueWalk): Result.Result<string, AliasExpansionBudgetExceeded>
  (walk: ValueWalk): (key: YamlNode) => Result.Result<string, AliasExpansionBudgetExceeded>
} = dual(2, (key: YamlNode, walk: ValueWalk): Result.Result<string, AliasExpansionBudgetExceeded> => {
  if (YamlNode.guards.YamlScalar(key)) {
    if (!walk.counting && P.isNotUndefined(walk.anchors) && P.isNotUndefined(key.anchor)) {
      MutableHashMap.set(walk.anchors, key.anchor, key)
    }
    return Result.succeed(P.isNullish(key.value) ? "" : scalarText(key.value))
  }
  if (YamlNode.guards.YamlAlias(key)) {
    return Result.map(nodeToValue(key, { ...walk, counting: false }), (value) =>
      P.isNullish(value) ? "" : scalarText(value)
    )
  }
  return Result.succeed("")
})

const mapToValue: {
  (node: YamlMap, walk: ValueWalk): Result.Result<Record<string, unknown>, AliasExpansionBudgetExceeded>
  (walk: ValueWalk): (node: YamlMap) => Result.Result<Record<string, unknown>, AliasExpansionBudgetExceeded>
} = dual(2, (node: YamlMap, walk: ValueWalk): Result.Result<Record<string, unknown>, AliasExpansionBudgetExceeded> =>
  Result.gen(function* () {
    const result: Record<string, unknown> = R.empty<string, unknown>()
    for (const pair of node.items) {
      const key = yield* pairKeyRegisteringAnchor(pair.key, walk)
      R.assignProperty(result, key, yield* nodeToValue(pair.value, walk))
    }
    return result
  })
)

const aliasToValue: {
  (node: YamlAlias, walk: ValueWalk): Walked
  (walk: ValueWalk): (node: YamlAlias) => Walked
} = dual(2, (node: YamlAlias, walk: ValueWalk): Walked => {
  const target = node.resolveTarget(walk)
  if (O.isNone(target)) return Result.succeed(null)
  const resolved = target.value
  const isIdentityCycle = A.some(walk.ancestors, (ancestor) => ancestor === resolved)
  if (isIdentityCycle) {
    return Result.fail(
      AliasExpansionBudgetExceeded.make({
        message: `Alias expansion exceeded budget of ${walk.budget.limit} nodes (cyclic alias)`
      })
    )
  }
  return nodeToValue(resolved, { ...walk, counting: true, ancestors: A.append(walk.ancestors, resolved) })
})

/**
 * Spaces per indentation level: a non-negative integer.
 *
 * **Details**
 *
 * Validates the spaces-per-level `indent` stringify option.
 *
 * A non-negative integer: `0` stays valid (a multiline plain scalar then falls
 * back to quotes), while negatives and fractions are rejected when options are
 * decoded instead of reaching the indentation renderer.
 *
 * **Example** (Validate an indent width)
 *
 * ```ts
 * import { IndentWidth } from "@beep/yaml/YamlNode"
 * import * as S from "effect/Schema"
 *
 * S.is(IndentWidth)(4) // => true
 * S.is(IndentWidth)(-2) // => false
 * ```
 *
 * @see {@link IndentWidth.Encoded} for the indent width supplied as a number
 * @category models
 */
export const IndentWidth = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("IndentWidth", { description: "Spaces per indentation level: a non-negative integer." })
)

export type IndentWidth = typeof IndentWidth.Type
export declare namespace IndentWidth {
  /**
   * `IndentWidth` as it is encoded.
   *
   * @see {@link IndentWidth} for the schema that checks the indent width supplied as a number
   * @category models
   */
  export type Encoded = number
}
