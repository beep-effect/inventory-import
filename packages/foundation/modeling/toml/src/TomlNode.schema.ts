/**
 * The lossless linear CST: a TOML document is a flat list of expressions
 * (key-values, table headers, array-of-table headers and trivia runs) whose
 * source spans tile the document exactly — concatenating every expression's
 * source slice in order reproduces the input byte-for-byte. Value nodes
 * recurse only through arrays and inline tables, handled with the
 * `Schema.suspend` idiom, as the YAML node model does.
 *
 * **Details**
 *
 * Leaf module: imports only `effect` and the date-time schemas.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { IeeeNumber } from "@beep/schema/IeeeNumber"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { TomlLocalDate, TomlLocalDateTime, TomlLocalTime, TomlOffsetDateTime } from "./TomlDateTime.schema.ts"
import { $I } from "./internal/identity.ts"

type ValueNodeCase =
  | TomlString
  | TomlInteger
  | TomlFloat
  | TomlBoolean
  | TomlDateTimeLiteral
  | TomlArray
  | TomlInlineTable

/**
 * The three simple-key spellings: `bare`, `basic` (`"..."`) and `literal` (`'...'`).
 *
 * **Example** (Validate a quoted key kind)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { TomlKeyKind } from "@beep/toml/TomlNode"
 *
 * S.is(TomlKeyKind)("basic") // => true
 * ```
 *
 * @see {@link TomlKeyKind.Encoded} for the input alternatives including `"bare"` and `"basic"`
 * @category models
 */
// literal-case: TOML's own names for the three key spellings, the values TomlKey encodes
export const TomlKeyKind = LiteralKit(["bare", "basic", "literal"]).pipe(
  $I.annotate("TomlKeyKind", {
    description: "The three simple-key spellings: `bare`, `basic` (`\"...\"`) and `literal` (`'...'`)."
  })
)

export type TomlKeyKind = typeof TomlKeyKind.Type
export declare namespace TomlKeyKind {
  /**
   * `TomlKeyKind` as it is encoded.
   *
   * @see {@link TomlKeyKind} for the schema that distinguishes the cases including `"bare"` and `"basic"`
   * @category models
   */
  export type Encoded = "bare" | "basic" | "literal"
}

/**
 * One simple key within a (possibly dotted) key path.
 *
 * **Details**
 *
 * - `value` — the decoded key text (escapes resolved, quotes stripped).
 * - `kind` — how the key was spelled in the source.
 * - `offset` / `length` — the key's span in the source, quotes included.
 *
 * **Example** (Preserve a quoted key span)
 *
 * ```ts
 * import { TomlKey } from "@beep/toml/TomlNode"
 *
 * const key = TomlKey.make({ value: "name", kind: "basic", offset: 0, length: 6 })
 * key.value // => "name"
 * key.length // => 6
 * ```
 *
 * @see {@link TomlKey.Encoded} for fields such as `_tag` and `value`
 * @category models
 */
export class TomlKey extends S.Opaque<TomlKey, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlKey", {
    value: S.String.pipe(
      S.annotateKey({
        description: "Decoded key text with escapes resolved and surrounding quotes removed"
      })
    ),
    kind: TomlKeyKind.pipe(
      S.annotateKey({
        description: "Source spelling of the key: `bare`, `basic` for double quotes, or `literal` for single quotes"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description:
          "Zero-based start of the key in the source, measured in UTF-16 code units and including any opening quote"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "Source span of the key in UTF-16 code units, including any surrounding quotes"
      })
    )
  }).pipe($I.annotate("TomlKey", { description: "One simple key within a (possibly dotted) key path." }))
) {
  static readonly is = S.is(this)
}
export declare namespace TomlKey {
  /**
   * `TomlKey` as it is encoded.
   *
   * @see {@link TomlKey} for the schema that checks fields such as `_tag` and `value`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlKey"
    readonly value: string
    readonly kind: "bare" | "basic" | "literal"
    readonly offset: number
    readonly length: number
  }
}

/**
 * The four TOML string forms.
 *
 * **Example** (Validate a multiline string style)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { TomlStringStyle } from "@beep/toml/TomlNode"
 *
 * S.is(TomlStringStyle)("multiline-literal") // => true
 * ```
 *
 * @see {@link TomlStringStyle.Encoded} for the input alternatives including `"basic"` and `"literal"`
 * @category models
 */
// literal-case: TOML's own names for its four string forms, the values TomlString encodes
export const TomlStringStyle = LiteralKit(["basic", "literal", "multiline-basic", "multiline-literal"]).pipe(
  $I.annotate("TomlStringStyle", { description: "The four TOML string forms." })
)

export type TomlStringStyle = typeof TomlStringStyle.Type
export declare namespace TomlStringStyle {
  /**
   * `TomlStringStyle` as it is encoded.
   *
   * @see {@link TomlStringStyle} for the schema that distinguishes the cases including `"basic"` and `"literal"`
   * @category models
   */
  export type Encoded = "basic" | "literal" | "multiline-basic" | "multiline-literal"
}

/**
 * A string value node. `value` is the decoded text; the raw spelling lives in the source span.
 *
 * **Example** (Read decoded string text)
 *
 * ```ts
 * import { TomlString } from "@beep/toml/TomlNode"
 *
 * const node = TomlString.make({ value: "hello", style: "basic", offset: 0, length: 7 })
 * node.value // => "hello"
 * ```
 *
 * @see {@link TomlString.Encoded} for fields such as `_tag` and `value`
 * @category models
 */
export class TomlString extends S.Opaque<TomlString, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlString", {
    value: S.String.pipe(
      S.annotateKey({
        description: "Decoded string text after applying the source form's escape, newline, and whitespace rules"
      })
    ),
    style: TomlStringStyle.pipe(
      S.annotateKey({
        description: "Source string form: basic or literal, each with a single-line or multiline spelling"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based start of the opening string delimiter in the source, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description: "Source span of the string in UTF-16 code units, including opening and closing delimiters"
      })
    )
  }).pipe(
    $I.annotate("TomlString", {
      description: "A string value node. `value` is the decoded text; the raw spelling lives in the source span."
    })
  )
) {}
export declare namespace TomlString {
  /**
   * `TomlString` as it is encoded.
   *
   * @see {@link TomlString} for the schema that checks fields such as `_tag` and `value`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlString"
    readonly value: string
    readonly style: "basic" | "literal" | "multiline-basic" | "multiline-literal"
    readonly offset: number
    readonly length: number
  }
}

/**
 * An integer value node. Decodes to `number` when the magnitude fits in 2^53 - 1, else `bigint` (TOML integers span the full signed 64-bit range).
 *
 * **Example** (Preserve an integer beyond safe precision)
 *
 * ```ts
 * import { TomlInteger } from "@beep/toml/TomlNode"
 *
 * const node = TomlInteger.make({ value: 9007199254740993n, offset: 0, length: 16 })
 * node.value // => 9007199254740993n
 * ```
 *
 * @see {@link TomlInteger.Encoded} for fields such as `_tag` and `value`
 * @category models
 */
export class TomlInteger extends S.Opaque<TomlInteger, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlInteger", {
    value: S.Union([S.Finite, S.BigInt]).pipe(
      S.annotateKey({
        description:
          "Decoded integer within TOML's signed 64-bit range, preserving exact precision beyond the safe integer range"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based start of the integer token in the source, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description:
          "Source span of the integer token in UTF-16 code units, including any sign, base prefix, and underscores"
      })
    )
  }).pipe(
    $I.annotate("TomlInteger", {
      description:
        "An integer value node. Decodes to `number` when the magnitude fits in 2^53 - 1, else `bigint` (TOML integers span the full signed 64-bit range)."
    })
  )
) {}
export declare namespace TomlInteger {
  /**
   * `TomlInteger` as it is encoded.
   *
   * @see {@link TomlInteger} for the schema that checks fields such as `_tag` and `value`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlInteger"
    readonly value: number | bigint
    readonly offset: number
    readonly length: number
  }
}

/**
 * A float value node, including the special spellings (`inf`, `nan`).
 *
 * **Example** (Represent positive infinity)
 *
 * ```ts
 * import { TomlFloat } from "@beep/toml/TomlNode"
 *
 * const node = TomlFloat.make({ value: Infinity, offset: 0, length: 3 })
 * node.value // => Infinity
 * ```
 *
 * @see {@link TomlFloat.Encoded} for fields such as `_tag` and `value`
 * @category models
 */
export class TomlFloat extends S.Opaque<TomlFloat, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlFloat", {
    value: IeeeNumber.pipe(
      S.annotateKey({
        description: "Decoded floating-point value, including positive or negative infinity and NaN"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based start of the float token in the source, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description:
          "Source span of the float token in UTF-16 code units, including any sign, exponent, and underscores"
      })
    )
  }).pipe(
    $I.annotate("TomlFloat", { description: "A float value node, including the special spellings (`inf`, `nan`)." })
  )
) {}
export declare namespace TomlFloat {
  /**
   * `TomlFloat` as it is encoded.
   *
   * @see {@link TomlFloat} for the schema that checks fields such as `_tag` and `value`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlFloat"
    readonly value: number
    readonly offset: number
    readonly length: number
  }
}

/**
 * A boolean value node.
 *
 * **Example** (Read a boolean literal)
 *
 * ```ts
 * import { TomlBoolean } from "@beep/toml/TomlNode"
 *
 * const node = TomlBoolean.make({ value: true, offset: 0, length: 4 })
 * node.value // => true
 * ```
 *
 * @see {@link TomlBoolean.Encoded} for fields such as `_tag` and `value`
 * @category models
 */
export class TomlBoolean extends S.Opaque<TomlBoolean, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlBoolean", {
    value: S.Boolean.pipe(
      S.annotateKey({ description: "Decoded truth value of the source literal `true` or `false`" })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based start of the boolean token in the source, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(S.annotateKey({ description: "Source span of the boolean token in UTF-16 code units" }))
  }).pipe($I.annotate("TomlBoolean", { description: "A boolean value node." }))
) {}
export declare namespace TomlBoolean {
  /**
   * `TomlBoolean` as it is encoded.
   *
   * @see {@link TomlBoolean} for the schema that checks fields such as `_tag` and `value`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlBoolean"
    readonly value: boolean
    readonly offset: number
    readonly length: number
  }
}

/**
 * A date-time value node wrapping one of the four TOML date-time classes.
 *
 * **Example** (Wrap a local calendar date)
 *
 * ```ts
 * import { TomlDateTimeLiteral } from "@beep/toml/TomlNode"
 * import { TomlLocalDate } from "@beep/toml/TomlDateTime"
 *
 * const node = TomlDateTimeLiteral.make({
 *   value: TomlLocalDate.make({ year: 2026, month: 10, day: 9 }),
 *   offset: 0,
 *   length: 10
 * })
 * node.value.toString() // => "2026-10-09"
 * ```
 *
 * @see {@link TomlDateTimeLiteral.Encoded} for fields such as `_tag` and `value`
 * @category models
 */
export class TomlDateTimeLiteral extends S.Opaque<TomlDateTimeLiteral, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlDateTimeLiteral", {
    value: S.Union([TomlOffsetDateTime, TomlLocalDateTime, TomlLocalDate, TomlLocalTime]).pipe(
      S.annotateKey({
        description:
          "Decoded calendar value preserving whether the literal represents an offset date-time, local date-time, local date, or local time"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based start of the date-time token in the source, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description:
          "Source span of the date-time token in UTF-16 code units, including any fractional seconds and UTC offset"
      })
    )
  }).pipe(
    $I.annotate("TomlDateTimeLiteral", {
      description: "A date-time value node wrapping one of the four TOML date-time classes."
    })
  )
) {}
export declare namespace TomlDateTimeLiteral {
  /**
   * `TomlDateTimeLiteral` as it is encoded.
   *
   * @see {@link TomlDateTimeLiteral} for the schema that checks fields such as `_tag` and `value`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlDateTimeLiteral"
    readonly value:
      | TomlOffsetDateTime.Encoded
      | TomlLocalDateTime.Encoded
      | TomlLocalDate.Encoded
      | TomlLocalTime.Encoded
    readonly offset: number
    readonly length: number
  }
}

/**
 * An array value node. Heterogeneous per TOML; may span multiple lines (the span covers brackets, inner newlines and inner comments).
 *
 * **Example** (Keep mixed array values in source order)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as S from "effect/Schema"
 * import { TomlArray, TomlBoolean, TomlInteger } from "@beep/toml/TomlNode"
 *
 * const node = TomlArray.make({
 *   items: [
 *     TomlInteger.make({ value: 1, offset: 1, length: 1 }),
 *     TomlBoolean.make({ value: true, offset: 4, length: 4 })
 *   ],
 *   offset: 0,
 *   length: 9
 * })
 * A.map(node.items, (item) => S.is(TomlInteger)(item)) // => [true, false]
 * ```
 *
 * @see {@link TomlArray.Encoded} for fields such as `_tag` and `items`
 * @category models
 */
export class TomlArray extends S.Opaque<TomlArray, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlArray", {
    items: S.suspend((): S.Codec<ValueNodeCase, TomlValueNode.Encoded> => TomlValueNode).pipe(
      S.Array,
      S.annotateKey({
        description: "Parsed array values in source order, allowing mixed TOML value kinds"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based position of the opening array bracket in the source, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description:
          "Source span of the array in UTF-16 code units, including brackets, inner whitespace, newlines, and comments"
      })
    )
  }).pipe(
    $I.annotate("TomlArray", {
      description:
        "An array value node. Heterogeneous per TOML; may span multiple lines (the span covers brackets, inner newlines and inner comments)."
    })
  )
) {}

export declare namespace TomlArray {
  /**
   * `TomlArray` as it is encoded, written out because the node is recursive.
   *
   * @see {@link TomlArray} for the schema that checks fields such as `_tag` and `items`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlArray"
    readonly items: ReadonlyArray<TomlValueNode.Encoded>
    readonly length: number
    readonly offset: number
  }
}

/**
 * One `key = value` entry inside an inline table. `keyPath` has more than one element for dotted keys (`{a.b = 1}`).
 *
 * **Example** (Represent a dotted inline key)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { TomlInlineEntry, TomlInteger, TomlKey } from "@beep/toml/TomlNode"
 *
 * const entry = TomlInlineEntry.make({
 *   keyPath: [
 *     TomlKey.make({ value: "a", kind: "bare", offset: 1, length: 1 }),
 *     TomlKey.make({ value: "b", kind: "bare", offset: 3, length: 1 })
 *   ],
 *   value: TomlInteger.make({ value: 1, offset: 7, length: 1 }),
 *   offset: 1,
 *   length: 7
 * })
 * A.join(A.map(entry.keyPath, (key) => key.value), ".") // => "a.b"
 * ```
 *
 * @see {@link TomlInlineEntry.Encoded} for fields such as `_tag` and `keyPath`
 * @category models
 */
export class TomlInlineEntry extends S.Opaque<TomlInlineEntry, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlInlineEntry", {
    keyPath: S.Array(TomlKey).pipe(
      S.annotateKey({
        description:
          "Ordered key segments locating the entry within its inline table, with multiple segments for dotted keys"
      })
    ),
    value: S.suspend((): S.Codec<ValueNodeCase, TomlValueNode.Encoded> => TomlValueNode).pipe(
      S.annotateKey({
        description: "Parsed TOML value assigned to the entry's key path inside the inline table"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based start of the entry's first key in the source, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description:
          "Source span from the first key through the value in UTF-16 code units, excluding trailing separators and comments"
      })
    )
  }).pipe(
    $I.annotate("TomlInlineEntry", {
      description:
        "One `key = value` entry inside an inline table. `keyPath` has more than one element for dotted keys (`{a.b = 1}`)."
    })
  )
) {}

export declare namespace TomlInlineEntry {
  /**
   * `TomlInlineEntry` as it is encoded, written out because the node is recursive.
   *
   * @see {@link TomlInlineEntry} for the schema that checks fields such as `_tag` and `keyPath`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlInlineEntry"
    readonly keyPath: ReadonlyArray<TomlKey.Encoded>
    readonly length: number
    readonly offset: number
    readonly value: TomlValueNode.Encoded
  }
}

/**
 * An inline table value node (`{ k = v, ... }`). May span multiple lines since TOML 1.1 (the span covers braces, inner newlines and inner comments).
 *
 * **Example** (Construct an empty inline table)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { TomlInlineTable } from "@beep/toml/TomlNode"
 *
 * const node = TomlInlineTable.make({ entries: [], offset: 0, length: 2 })
 * A.isReadonlyArrayEmpty(node.entries) // => true
 * ```
 *
 * @see {@link TomlInlineTable.Encoded} for fields such as `_tag` and `entries`
 * @category models
 */
export class TomlInlineTable extends S.Opaque<TomlInlineTable, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlInlineTable", {
    entries: S.Array(TomlInlineEntry).pipe(
      S.annotateKey({
        description: "Parsed key-value entries in source order within the inline table"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description:
          "Zero-based position of the opening inline-table brace in the source, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description:
          "Source span of the inline table in UTF-16 code units, including braces, inner whitespace, newlines, and comments"
      })
    )
  }).pipe(
    $I.annotate("TomlInlineTable", {
      description:
        "An inline table value node (`{ k = v, ... }`). May span multiple lines since TOML 1.1 (the span covers braces, inner newlines and inner comments)."
    })
  )
) {}

export declare namespace TomlInlineTable {
  /**
   * `TomlInlineTable` as it is encoded, written out because the node is recursive.
   *
   * @see {@link TomlInlineTable} for the schema that checks fields such as `_tag` and `entries`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlInlineTable"
    readonly entries: ReadonlyArray<TomlInlineEntry.Encoded>
    readonly length: number
    readonly offset: number
  }
}

/**
 * A recursively suspended union of all seven TOML value node types, including arrays and inline tables.
 *
 * **Details**
 *
 * A discriminated-union schema covering all seven TOML value node types.
 *
 * Defined lazily via `Schema.suspend` to break the recursive reference chain
 * `TomlValueNode → TomlArray/TomlInlineTable → TomlValueNode`.
 *
 * **Example** (Validate a recursive array node)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { TomlArray, TomlBoolean, TomlValueNode } from "@beep/toml/TomlNode"
 *
 * const node = TomlArray.make({
 *   items: [TomlBoolean.make({ value: true, offset: 1, length: 4 })],
 *   offset: 0,
 *   length: 6
 * })
 * S.is(TomlValueNode)(node) // => true
 * ```
 *
 * @see {@link TomlValueNode.Encoded} for the input alternatives including `TomlString.Encoded` and `TomlInteger.Encoded`
 * @category models
 */
export const TomlValueNode = S.Union([
  TomlString,
  TomlInteger,
  TomlFloat,
  TomlBoolean,
  TomlDateTimeLiteral,
  TomlArray,
  TomlInlineTable
]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("TomlValueNode", {
    description: "A recursively suspended union of all seven TOML value node types, including arrays and inline tables."
  })
)

export type TomlValueNode = typeof TomlValueNode.Type

export declare namespace TomlValueNode {
  /**
   * `TomlValueNode` as it is encoded, written out because arrays and inline tables recurse through it.
   *
   * @see {@link TomlValueNode} for the schema that distinguishes the cases including `TomlString.Encoded` and `TomlInteger.Encoded`
   * @category models
   */
  export type Encoded =
    | TomlString.Encoded
    | TomlInteger.Encoded
    | TomlFloat.Encoded
    | TomlBoolean.Encoded
    | TomlDateTimeLiteral.Encoded
    | TomlArray.Encoded
    | TomlInlineTable.Encoded
}

/**
 * A `key = value` expression. The span starts at the first character of the line's leading whitespace and ends after the terminating newline (or at EOF); multi-line values extend it. `comment` holds the decoded trailing comment (without `#`, one leading space stripped) when present.
 *
 * **Example** (Retain an assignment comment)
 *
 * ```ts
 * import { TomlBoolean, TomlKey, TomlKeyValue } from "@beep/toml/TomlNode"
 *
 * const expression = TomlKeyValue.make({
 *   keyPath: [TomlKey.make({ value: "enabled", kind: "bare", offset: 0, length: 7 })],
 *   value: TomlBoolean.make({ value: true, offset: 10, length: 4 }),
 *   comment: "active",
 *   offset: 0,
 *   length: 24
 * })
 * expression.comment // => "active"
 * ```
 *
 * @see {@link TomlKeyValue.Encoded} for fields such as `_tag` and `keyPath`
 * @category models
 */
export class TomlKeyValue extends S.Opaque<TomlKeyValue, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlKeyValue", {
    keyPath: S.Array(TomlKey).pipe(
      S.annotateKey({
        description:
          "Ordered key segments locating the assignment relative to the current table, with multiple segments for dotted keys"
      })
    ),
    value: S.suspend((): S.Codec<ValueNodeCase, TomlValueNode.Encoded> => TomlValueNode).pipe(
      S.annotateKey({
        description: "Parsed TOML value assigned to the expression's key path"
      })
    ),
    comment: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Optional trailing comment text with `#` removed and one leading space stripped"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description:
          "Zero-based start of the assignment's line in UTF-16 code units, including leading whitespace and any initial BOM"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description:
          "Source span of the assignment in UTF-16 code units, including leading whitespace, multiline values, trailing comment, and terminating newline"
      })
    )
  }).pipe(
    $I.annotate("TomlKeyValue", {
      description:
        "A `key = value` expression. The span starts at the first character of the line's leading whitespace and ends after the terminating newline (or at EOF); multi-line values extend it. `comment` holds the decoded trailing comment (without `#`, one leading space stripped) when present."
    })
  )
) {}
export declare namespace TomlKeyValue {
  /**
   * `TomlKeyValue` as it is encoded.
   *
   * @see {@link TomlKeyValue} for the schema that checks fields such as `_tag` and `keyPath`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlKeyValue"
    readonly keyPath: ReadonlyArray<TomlKey.Encoded>
    readonly value: TomlValueNode.Encoded
    readonly comment?: string
    readonly offset: number
    readonly length: number
  }
}

const headerCommentAndOffset = {
  comment: S.optionalKey(S.String).pipe(
    S.annotateKey({
      description: "Optional trailing header comment text with `#` removed and one leading space stripped"
    })
  ),
  offset: S.Finite.pipe(
    S.annotateKey({
      description:
        "Zero-based start of the header's line in UTF-16 code units, including leading whitespace and any initial BOM"
    })
  )
}

/**
 * A `[table]` header expression. Span contract as in TomlKeyValue.
 *
 * **Example** (Locate a named table)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { TomlKey, TomlTableHeader } from "@beep/toml/TomlNode"
 *
 * const header = TomlTableHeader.make({
 *   keyPath: [TomlKey.make({ value: "server", kind: "bare", offset: 1, length: 6 })],
 *   offset: 0,
 *   length: 9
 * })
 * A.join(A.map(header.keyPath, (key) => key.value), ".") // => "server"
 * ```
 *
 * @see {@link TomlTableHeader.Encoded} for fields such as `_tag` and `keyPath`
 * @see {@link TomlKeyValue} for the shared rules for source spans
 * @category models
 */
export class TomlTableHeader extends S.Opaque<TomlTableHeader, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlTableHeader", {
    keyPath: S.Array(TomlKey).pipe(
      S.annotateKey({
        description: "Ordered key segments locating the table from the document root"
      })
    ),
    ...headerCommentAndOffset,
    length: S.Finite.pipe(
      S.annotateKey({
        description:
          "Source span of the table header in UTF-16 code units, including leading whitespace, trailing comment, and terminating newline"
      })
    )
  }).pipe(
    $I.annotate("TomlTableHeader", {
      description: "A `[table]` header expression. Span contract as in TomlKeyValue."
    })
  )
) {}
export declare namespace TomlTableHeader {
  /**
   * `TomlTableHeader` as it is encoded.
   *
   * @see {@link TomlTableHeader} for the schema that checks fields such as `_tag` and `keyPath`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlTableHeader"
    readonly keyPath: ReadonlyArray<TomlKey.Encoded>
    readonly comment?: string
    readonly offset: number
    readonly length: number
  }
}

/**
 * A `[[array-of-tables]]` header expression. Span contract as in TomlKeyValue.
 *
 * **Example** (Locate an array of tables)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { TomlArrayTableHeader, TomlKey } from "@beep/toml/TomlNode"
 *
 * const header = TomlArrayTableHeader.make({
 *   keyPath: [TomlKey.make({ value: "products", kind: "bare", offset: 2, length: 8 })],
 *   offset: 0,
 *   length: 13
 * })
 * A.join(A.map(header.keyPath, (key) => key.value), ".") // => "products"
 * ```
 *
 * @see {@link TomlArrayTableHeader.Encoded} for fields such as `_tag` and `keyPath`
 * @see {@link TomlKeyValue} for the shared rules for source spans
 * @category models
 */
export class TomlArrayTableHeader extends S.Opaque<TomlArrayTableHeader, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlArrayTableHeader", {
    keyPath: S.Array(TomlKey).pipe(
      S.annotateKey({
        description:
          "Ordered key segments locating the array of tables from the document root, where this header opens a new element"
      })
    ),
    ...headerCommentAndOffset,
    length: S.Finite.pipe(
      S.annotateKey({
        description:
          "Source span of the array-of-tables header in UTF-16 code units, including leading whitespace, trailing comment, and terminating newline"
      })
    )
  }).pipe(
    $I.annotate("TomlArrayTableHeader", {
      description: "A `[[array-of-tables]]` header expression. Span contract as in TomlKeyValue."
    })
  )
) {}
export declare namespace TomlArrayTableHeader {
  /**
   * `TomlArrayTableHeader` as it is encoded.
   *
   * @see {@link TomlArrayTableHeader} for the schema that checks fields such as `_tag` and `keyPath`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlArrayTableHeader"
    readonly keyPath: ReadonlyArray<TomlKey.Encoded>
    readonly comment?: string
    readonly offset: number
    readonly length: number
  }
}

/**
 * A run of consecutive blank and comment-only lines, coalesced into one expression. `text` is the raw source slice, newlines included.
 *
 * **Example** (Retain comment and blank lines)
 *
 * ```ts
 * import { TomlTrivia } from "@beep/toml/TomlNode"
 *
 * const trivia = TomlTrivia.make({ text: "# note\n\n", offset: 0, length: 8 })
 * trivia.text // => "# note\n\n"
 * ```
 *
 * @see {@link TomlTrivia.Encoded} for fields such as `_tag` and `text`
 * @category models
 */
export class TomlTrivia extends S.Opaque<TomlTrivia, { readonly brand: unique symbol }>()(
  S.TaggedStruct("TomlTrivia", {
    text: S.String.pipe(
      S.annotateKey({
        description: "Raw source text of consecutive blank and comment-only lines, preserving whitespace and newlines"
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based start of the blank or comment-only run in the source, measured in UTF-16 code units"
      })
    ),
    length: S.Finite.pipe(
      S.annotateKey({
        description:
          "Source span of the blank or comment-only run in UTF-16 code units, including whitespace and newlines"
      })
    )
  }).pipe(
    $I.annotate("TomlTrivia", {
      description:
        "A run of consecutive blank and comment-only lines, coalesced into one expression. `text` is the raw source slice, newlines included."
    })
  )
) {}
export declare namespace TomlTrivia {
  /**
   * `TomlTrivia` as it is encoded.
   *
   * @see {@link TomlTrivia} for the schema that checks fields such as `_tag` and `text`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlTrivia"
    readonly text: string
    readonly offset: number
    readonly length: number
  }
}

/**
 * The union schema of the four expression types making up a document's linear CST.
 *
 * **Example** (Recognize a trivia expression)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { TomlExpression, TomlTrivia } from "@beep/toml/TomlNode"
 *
 * const trivia = TomlTrivia.make({ text: "\n", offset: 0, length: 1 })
 * S.is(TomlExpression)(trivia) // => true
 * ```
 *
 * @see {@link TomlExpression.Encoded} for the input alternatives including `TomlKeyValue.Encoded` and `TomlTableHeader.Encoded`
 * @category models
 */
export const TomlExpression = S.Union([TomlKeyValue, TomlTableHeader, TomlArrayTableHeader, TomlTrivia]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("TomlExpression", {
    description: "The union schema of the four expression types making up a document's linear CST."
  })
)

export type TomlExpression = typeof TomlExpression.Type
export declare namespace TomlExpression {
  /**
   * `TomlExpression` as it is encoded.
   *
   * @see {@link TomlExpression} for the schema that distinguishes the cases including `TomlKeyValue.Encoded` and `TomlTableHeader.Encoded`
   * @category models
   */
  export type Encoded =
    | TomlKeyValue.Encoded
    | TomlTableHeader.Encoded
    | TomlArrayTableHeader.Encoded
    | TomlTrivia.Encoded
}
