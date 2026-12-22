/**
 * The mdast-shaped core syntax tree: {@link Point} and {@link Position}, the
 * 26 core node schemas (CommonMark, the GFM extensions, frontmatter and the
 * root), the mdast content unions and the literal domains.
 *
 * **Details**
 *
 * Node `type` strings and field names match the mdast specification
 * (https://github.com/syntax-tree/mdast) exactly. Every node is a branded
 * plain-data `S.Opaque` value: construct with `X.make` (it validates and
 * copies nested nodes, and `position` defaults to `Position.synthetic`),
 * narrow with the structural `S.is` guards or the `type` discriminator.
 *
 * **Gotchas**
 *
 * The MDX node schemas live alongside the core schemas here: the content unions here ({@link FlowContent},
 * {@link PhrasingContent}, {@link MarkdownNode}) still include the MDX nodes,
 * so this module's closure loads their schemas (D-43, option M3).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * A single point in a source document: 1-based `line` and `column`, 0-based `offset`.
 *
 * @see {@link Point.Encoded} for fields such as `column` and `line`
 * @category models
 
 */
export class Point extends S.Opaque<Point, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Finite.pipe(S.annotateKey({ description: "1-based line number in the source document" })),
    column: S.Finite.pipe(
      S.annotateKey({ description: "1-based column in the source line, measured in UTF-16 code units" })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "0-based index into the source string, measured in UTF-16 code units for offset-splice editing"
      })
    )
  }).pipe(
    $I.annotate("Point", {
      description: "A single point in a source document: 1-based `line` and `column`, 0-based `offset`."
    })
  )
) {}

export declare namespace Point {
  /**
   * The plain encoded fields of {@link Point}.
   *
   * @see {@link Point} for the schema that checks fields such as `column` and `line`
   * @category models
   */
  export interface Encoded {
    readonly column: number
    readonly line: number
    readonly offset: number
  }
}

/**
 * The source span of a node: `start` inclusive, `end` exclusive.
 *
 * @see {@link Position.Encoded} for the `end` and `start` fields
 * @category models
 
 */
export class Position extends S.Opaque<Position, { readonly brand: unique symbol }>()(
  S.Struct({
    start: S.suspend(() => Point).pipe(S.annotateKey({ description: "Inclusive source point where the node begins" })),
    end: S.suspend(() => Point).pipe(
      S.annotateKey({ description: "Exclusive source point immediately after the node" })
    )
  }).pipe($I.annotate("Position", { description: "The source span of a node: `start` inclusive, `end` exclusive." }))
) {
  /**
   * The zero-width synthetic position: line 1, column 1, offset 0 at both
   * ends — the span every node class's `make` fills in when `position` is
   * omitted, and the same sentinel `Mdast.fromMdast` synthesizes for foreign
   * nodes that carry none.
   *
   * **Gotchas**
   *
   * Clearly synthetic and inert for rendering: trees carrying it serve
   * tree-level workflows (stringify, the visitor, `MarkdownFormat.modify`
   * replacement fragments, projection out), not offset-splice editing, whose
   * offsets must come from a real parse.
   *
   * **Example** (Inspect the synthetic source offset)
   *
   * ```ts
   * import { Position } from "@beep/markdown/MarkdownNode";
   *
   * void (Position.synthetic.start.offset)
   * ```
   *
   * @category constants
   */
  static readonly synthetic: Position = Position.make({
    start: Point.make({ line: 1, column: 1, offset: 0 }),
    end: Point.make({ line: 1, column: 1, offset: 0 })
  })
}

export declare namespace Position {
  /**
   * The plain encoded fields of {@link Position}.
   *
   * @see {@link Position} for the schema that checks the `end` and `start` fields
   * @category models
   */
  export interface Encoded {
    readonly end: Point.Encoded
    readonly start: Point.Encoded
  }
}

// Every node class takes `position` through this field schema: required on
// the decoded type (a parsed or decoded tree always carries a real span, so
// the mdast admission boundary is untouched) but constructor-defaulted to the
// zero-width sentinel, so a replacement fragment for `MarkdownFormat.modify`
// constructs in one line — `Text.make({ value: "shipped" })`. Constructor
// defaults apply only to `make`, never to decode or encode.
//
// `make` validates and copies: a plain-object `position` literal and an
// existing `Position` value both come back as a fresh copy, so never assert a
// constructed node's position (or any nested node) by reference; use
// `deepStrictEqual`/`Equal.equals`, which compare these plain values
// structurally.
const NodePosition = Position.pipe(S.withConstructorDefault(Effect.succeed(Position.synthetic)))

/**
 * The explicitness of a reference, per mdast's `referenceType` enum.
 *
 * @see {@link ReferenceType.Encoded} for the input alternatives including `"shortcut"` and `"collapsed"`
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const ReferenceType = LiteralKit(["shortcut", "collapsed", "full"]).pipe(
  $I.annotate("ReferenceType", {
    description: "The explicitness of a reference, per mdast's `referenceType` enum."
  })
)

export type ReferenceType = typeof ReferenceType.Type

export declare namespace ReferenceType {
  /**
   * The encoded form accepted by `ReferenceType`.
   *
   * @see {@link ReferenceType} for the schema that distinguishes the cases including `"shortcut"` and `"collapsed"`
   * @category models
   */
  export type Encoded = "shortcut" | "collapsed" | "full"
}

/**
 * The two ways CommonMark spells a heading: `atx` (`# Title`) and `setext` (a title underlined with `=` or `-`).
 *
 * @see {@link HeadingStyle.Encoded} for the input alternatives `"atx"` and `"setext"`
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const HeadingStyle = LiteralKit(["atx", "setext"]).pipe(
  $I.annotate("HeadingStyle", {
    description:
      "The two ways CommonMark spells a heading: `atx` (`# Title`) and `setext` (a title underlined with `=` or `-`)."
  })
)

export type HeadingStyle = typeof HeadingStyle.Type

export declare namespace HeadingStyle {
  /**
   * The encoded form accepted by `HeadingStyle`.
   *
   * @see {@link HeadingStyle} for the schema that distinguishes the cases `"atx"` and `"setext"`
   * @category models
   */
  export type Encoded = "atx" | "setext"
}

/**
 * The two ways CommonMark spells a hard line break: a trailing backslash or two-or-more trailing spaces.
 *
 * @see {@link BreakStyle.Encoded} for the input alternatives `"backslash"` and `"spaces"`
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const BreakStyle = LiteralKit(["backslash", "spaces"]).pipe(
  $I.annotate("BreakStyle", {
    description:
      "The two ways CommonMark spells a hard line break: a trailing backslash or two-or-more trailing spaces."
  })
)

export type BreakStyle = typeof BreakStyle.Type

export declare namespace BreakStyle {
  /**
   * The encoded form accepted by `BreakStyle`.
   *
   * @see {@link BreakStyle} for the schema that distinguishes the cases `"backslash"` and `"spaces"`
   * @category models
   */
  export type Encoded = "backslash" | "spaces"
}

/**
 * The two fence characters a fenced code block may use.
 *
 * @see {@link FenceChar.Encoded} for the backtick and tilde fence markers
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const FenceChar = LiteralKit(["`", "~"]).pipe(
  $I.annotate("FenceChar", { description: "The two fence characters a fenced code block may use." })
)

export type FenceChar = typeof FenceChar.Type

export declare namespace FenceChar {
  /**
   * The encoded form accepted by `FenceChar`.
   *
   * @see {@link FenceChar} for the schema that checks the backtick and tilde fence markers
   * @category models
   */
  export type Encoded = "`" | "~"
}

/**
 * The three bullet characters an unordered list may use.
 *
 * @see {@link BulletChar.Encoded} for the three unordered list markers
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const BulletChar = LiteralKit(["-", "*", "+"]).pipe(
  $I.annotate("BulletChar", { description: "The three bullet characters an unordered list may use." })
)

export type BulletChar = typeof BulletChar.Type

export declare namespace BulletChar {
  /**
   * The encoded form accepted by `BulletChar`.
   *
   * @see {@link BulletChar} for the schema that checks the three unordered list markers
   * @category models
   */
  export type Encoded = "-" | "*" | "+"
}

/**
 * The two delimiters an ordered list marker may use (`1.` or `1)`).
 *
 * @see {@link ListDelimiter.Encoded} for the period and closing parenthesis delimiters
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const ListDelimiter = LiteralKit([".", ")"]).pipe(
  $I.annotate("ListDelimiter", { description: "The two delimiters an ordered list marker may use (`1.` or `1)`)." })
)

export type ListDelimiter = typeof ListDelimiter.Type

export declare namespace ListDelimiter {
  /**
   * The encoded form accepted by `ListDelimiter`.
   *
   * @see {@link ListDelimiter} for the schema that checks the period and closing parenthesis delimiters
   * @category models
   */
  export type Encoded = "." | ")"
}

/**
 * The three characters a thematic break may be drawn with.
 *
 * @see {@link ThematicBreakChar.Encoded} for the three thematic break markers
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const ThematicBreakChar = LiteralKit(["-", "_", "*"]).pipe(
  $I.annotate("ThematicBreakChar", { description: "The three characters a thematic break may be drawn with." })
)

export type ThematicBreakChar = typeof ThematicBreakChar.Type

export declare namespace ThematicBreakChar {
  /**
   * The encoded form accepted by `ThematicBreakChar`.
   *
   * @see {@link ThematicBreakChar} for the schema that checks the three thematic break markers
   * @category models
   */
  export type Encoded = "-" | "_" | "*"
}

/**
 * The two characters emphasis and strong emphasis may be marked with.
 *
 * @see {@link EmphasisChar.Encoded} for the asterisk and underscore emphasis markers
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const EmphasisChar = LiteralKit(["*", "_"]).pipe(
  $I.annotate("EmphasisChar", {
    description: "The two characters emphasis and strong emphasis may be marked with."
  })
)

export type EmphasisChar = typeof EmphasisChar.Type

export declare namespace EmphasisChar {
  /**
   * The encoded form accepted by `EmphasisChar`.
   *
   * @see {@link EmphasisChar} for the schema that checks the asterisk and underscore emphasis markers
   * @category models
   */
  export type Encoded = "*" | "_"
}

/**
 * The six legal ATX/setext heading depths.
 *
 * @see {@link HeadingDepth.Encoded} for heading levels 1 through 6
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const HeadingDepth = LiteralKit([1, 2, 3, 4, 5, 6]).pipe(
  $I.annotate("HeadingDepth", { description: "The six legal ATX/setext heading depths." })
)

export type HeadingDepth = typeof HeadingDepth.Type

export declare namespace HeadingDepth {
  /**
   * The encoded form accepted by `HeadingDepth`.
   *
   * @see {@link HeadingDepth} for the schema that checks heading levels 1 through 6
   * @category models
   */
  export type Encoded = 1 | 2 | 3 | 4 | 5 | 6
}

/**
 * The three alignments a GFM table column may declare. A `null` entry in a Table's `align` array means the column carries no alignment.
 *
 * @see {@link TableAlign.Encoded} for the input alternatives including `"left"` and `"right"`
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const TableAlign = LiteralKit(["left", "right", "center"]).pipe(
  $I.annotate("TableAlign", {
    description:
      "The three alignments a GFM table column may declare. A `null` entry in a Table's `align` array means the column carries no alignment."
  })
)

export type TableAlign = typeof TableAlign.Type

export declare namespace TableAlign {
  /**
   * The encoded form accepted by `TableAlign`.
   *
   * @see {@link TableAlign} for the schema that distinguishes the cases including `"left"` and `"right"`
   * @category models
   */
  export type Encoded = "left" | "right" | "center"
}

// --- Phrasing content -------------------------------------------------------

/**
 * Text — a run of literal characters, with entity references and backslash escapes already resolved into `value`.
 *
 * @see {@link Text.Encoded} for the `text` record with `escapeStyle` and `position`
 * @category models
 
 */
export class Text extends S.Opaque<Text, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("text").pipe(
      S.annotateKey({ description: "The `text` discriminator identifying a run of literal characters" })
    ),
    value: S.String.pipe(
      S.annotateKey({
        description: "Literal text content with entity references and backslash escapes already resolved"
      })
    ),
    // literal-case: CommonMark, GFM, and mdast specification spellings
    escapeStyle: S.optionalKey(S.Literals(["canonical", "literal"])).pipe(
      S.annotateKey({
        description:
          "Emitter instruction selecting canonical inline escaping or literal output, while retaining escapes that protect surrounding block structure"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the text run, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("Text", {
      description:
        "Text — a run of literal characters, with entity references and backslash escapes already resolved into `value`."
    })
  )
) {}

export declare namespace Text {
  /**
   * The plain encoded fields of {@link Text}.
   *
   * @see {@link Text} for the schema that checks the `text` record with `escapeStyle` and `position`
   * @category models
   */
  export interface Encoded {
    readonly escapeStyle?: "canonical" | "literal"
    readonly position: Position.Encoded
    readonly type: "text"
    readonly value: string
  }
}

/**
 * InlineCode — a code span: `foo` written between backtick fences in the source. `value` holds the span's content with the backtick fence stripped and the spec's space-stripping applied.
 *
 * @see {@link InlineCode.Encoded} for the `inlineCode` record with `position` and `value`
 * @category models
 
 */
export class InlineCode extends S.Opaque<InlineCode, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("inlineCode").pipe(
      S.annotateKey({ description: "The `inlineCode` discriminator identifying an inline code span" })
    ),
    value: S.String.pipe(
      S.annotateKey({
        description: "Code span content with backtick fences removed and CommonMark space stripping applied"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the code span, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("InlineCode", {
      description:
        "InlineCode — a code span: `foo` written between backtick fences in the source. `value` holds the span's content with the backtick fence stripped and the spec's space-stripping applied."
    })
  )
) {}

export declare namespace InlineCode {
  /**
   * The plain encoded fields of {@link InlineCode}.
   *
   * @see {@link InlineCode} for the schema that checks the `inlineCode` record with `position` and `value`
   * @category models
   */
  export interface Encoded {
    readonly position: Position.Encoded
    readonly type: "inlineCode"
    readonly value: string
  }
}

/**
 * Html — a fragment of raw HTML, kept verbatim. Used for both HTML blocks (flow) and inline raw HTML (phrasing); the same node type serves both, as mdast specifies.
 *
 * @see {@link Html.Encoded} for the `html` record with `position` and `value`
 * @category models
 
 */
export class Html extends S.Opaque<Html, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("html").pipe(
      S.annotateKey({
        description: "The `html` discriminator identifying raw HTML in block or inline position"
      })
    ),
    value: S.String.pipe(S.annotateKey({ description: "Raw HTML source preserved verbatim" })),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the HTML fragment, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("Html", {
      description:
        "Html — a fragment of raw HTML, kept verbatim. Used for both HTML blocks (flow) and inline raw HTML (phrasing); the same node type serves both, as mdast specifies."
    })
  )
) {}

export declare namespace Html {
  /**
   * The plain encoded fields of {@link Html}.
   *
   * @see {@link Html} for the schema that checks the `html` record with `position` and `value`
   * @category models
   */
  export interface Encoded {
    readonly position: Position.Encoded
    readonly type: "html"
    readonly value: string
  }
}

/**
 * Break — a hard line break.
 *
 * @see {@link Break.Encoded} for the `break` record with `breakStyle` and `position`
 * @category models
 
 */
export class Break extends S.Opaque<Break, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("break").pipe(
      S.annotateKey({ description: "The `break` discriminator identifying a hard line break" })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the hard break, constructor-defaulted to the zero-width synthetic position"
      })
    ),
    breakStyle: S.optionalKey(BreakStyle).pipe(
      S.annotateKey({
        description: "Source spelling of the hard break: a trailing backslash or two or more trailing spaces"
      })
    )
  }).pipe($I.annotate("Break", { description: "Break — a hard line break." }))
) {}

export declare namespace Break {
  /**
   * The plain encoded fields of {@link Break}.
   *
   * @see {@link Break} for the schema that checks the `break` record with `breakStyle` and `position`
   * @category models
   */
  export interface Encoded {
    readonly breakStyle?: BreakStyle
    readonly position: Position.Encoded
    readonly type: "break"
  }
}

/**
 * Image — an inline image (`![alt](url "title")`).
 *
 * @see {@link Image.Encoded} for the `image` record with `alt` and `position`
 * @category models
 
 */
export class Image extends S.Opaque<Image, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("image").pipe(
      S.annotateKey({
        description: "The `image` discriminator identifying an inline image with a direct destination"
      })
    ),
    url: S.String.pipe(
      S.annotateKey({
        description: "Image destination with source escapes resolved, without URI percent encoding"
      })
    ),
    title: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Optional image title with enclosing delimiters removed and source escapes resolved"
      })
    ),
    alt: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Plain text alternative derived from the image's bracketed content" })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the image, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe($I.annotate("Image", { description: 'Image — an inline image (`![alt](url "title")`).' }))
) {}

export declare namespace Image {
  /**
   * The plain encoded fields of {@link Image}.
   *
   * @see {@link Image} for the schema that checks the `image` record with `alt` and `position`
   * @category models
   */
  export interface Encoded {
    readonly alt?: string
    readonly position: Position.Encoded
    readonly title?: string
    readonly type: "image"
    readonly url: string
  }
}

/**
 * ImageReference — an image referring to a Definition by identifier (`![alt][ref]`).
 *
 * @see {@link ImageReference.Encoded} for the `imageReference` record with `alt` and `identifier`
 * @category models
 
 */
export class ImageReference extends S.Opaque<ImageReference, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("imageReference").pipe(
      S.annotateKey({
        description:
          "The `imageReference` discriminator identifying an image associated with a link reference definition"
      })
    ),
    identifier: S.String.pipe(
      S.annotateKey({
        description: "Normalized, lowercased reference label used to associate the image with a definition"
      })
    ),
    label: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Original reference label text with surrounding brackets removed"
      })
    ),
    referenceType: ReferenceType.pipe(
      S.annotateKey({
        description:
          "Reference spelling: `shortcut`, `collapsed`, or `full`, recording whether a separate reference label was written"
      })
    ),
    alt: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Plain text alternative derived from the reference image's bracketed content"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the image reference, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("ImageReference", {
      description: "ImageReference — an image referring to a Definition by identifier (`![alt][ref]`)."
    })
  )
) {}

export declare namespace ImageReference {
  /**
   * The plain encoded fields of {@link ImageReference}.
   *
   * @see {@link ImageReference} for the schema that checks the `imageReference` record with `alt` and `identifier`
   * @category models
   */
  export interface Encoded {
    readonly alt?: string
    readonly identifier: string
    readonly label?: string
    readonly position: Position.Encoded
    readonly referenceType: ReferenceType
    readonly type: "imageReference"
  }
}

/**
 * Emphasis — `*foo*` or `_foo_`.
 *
 * @see {@link Emphasis.Encoded} for the `emphasis` record with `children` and `markerChar`
 * @category models
 
 */
export class Emphasis extends S.Opaque<Emphasis, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("emphasis").pipe(
      S.annotateKey({
        description: "The `emphasis` discriminator identifying emphasized inline content"
      })
    ),
    children: S.Array(S.suspend((): S.Codec<PhrasingContent, PhrasingContentEncoded> => PhrasingContent)).pipe(
      S.annotateKey({
        description: "Inline content enclosed by emphasis markers, in document order"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the emphasis, constructor-defaulted to the zero-width synthetic position"
      })
    ),
    markerChar: S.optionalKey(EmphasisChar).pipe(
      S.annotateKey({ description: "Source character used for emphasis markers: `*` or `_`" })
    )
  }).pipe($I.annotate("Emphasis", { description: "Emphasis — `*foo*` or `_foo_`." }))
) {}

export declare namespace Emphasis {
  /**
   * The plain encoded fields of {@link Emphasis}.
   *
   * @see {@link Emphasis} for the schema that checks the `emphasis` record with `children` and `markerChar`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<PhrasingContentEncoded>
    readonly markerChar?: EmphasisChar
    readonly position: Position.Encoded
    readonly type: "emphasis"
  }
}

/**
 * Strong — `**foo**` or `__foo__`.
 *
 * @see {@link Strong.Encoded} for the `strong` record with `children` and `markerChar`
 * @category models
 
 */
export class Strong extends S.Opaque<Strong, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("strong").pipe(
      S.annotateKey({
        description: "The `strong` discriminator identifying strongly emphasized inline content"
      })
    ),
    children: S.Array(S.suspend((): S.Codec<PhrasingContent, PhrasingContentEncoded> => PhrasingContent)).pipe(
      S.annotateKey({
        description: "Inline content enclosed by strong emphasis markers, in document order"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the strong emphasis, constructor-defaulted to the zero-width synthetic position"
      })
    ),
    markerChar: S.optionalKey(EmphasisChar).pipe(
      S.annotateKey({
        description: "Source character doubled for strong emphasis markers: `*` or `_`"
      })
    )
  }).pipe($I.annotate("Strong", { description: "Strong — `**foo**` or `__foo__`." }))
) {}

export declare namespace Strong {
  /**
   * The plain encoded fields of {@link Strong}.
   *
   * @see {@link Strong} for the schema that checks the `strong` record with `children` and `markerChar`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<PhrasingContentEncoded>
    readonly markerChar?: EmphasisChar
    readonly position: Position.Encoded
    readonly type: "strong"
  }
}

/**
 * Delete — GFM strikethrough (`~~foo~~`). Content that is no longer accurate or relevant.
 *
 * @see {@link Delete.Encoded} for the `delete` record with `children` and `position`
 * @category models
 
 */
export class Delete extends S.Opaque<Delete, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("delete").pipe(
      S.annotateKey({ description: "The `delete` discriminator identifying GFM strikethrough content" })
    ),
    children: S.Array(S.suspend((): S.Codec<PhrasingContent, PhrasingContentEncoded> => PhrasingContent)).pipe(
      S.annotateKey({
        description: "Inline content marked as no longer accurate or relevant by strikethrough, in document order"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the strikethrough, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("Delete", {
      description: "Delete — GFM strikethrough (`~~foo~~`). Content that is no longer accurate or relevant."
    })
  )
) {}

export declare namespace Delete {
  /**
   * The plain encoded fields of {@link Delete}.
   *
   * @see {@link Delete} for the schema that checks the `delete` record with `children` and `position`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<PhrasingContentEncoded>
    readonly position: Position.Encoded
    readonly type: "delete"
  }
}

/**
 * Link — an inline link (`[text](url "title")`), including autolinks.
 *
 * @see {@link Link.Encoded} for the `link` record with `children` and `position`
 * @category models
 
 */
export class Link extends S.Opaque<Link, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("link").pipe(
      S.annotateKey({
        description: "The `link` discriminator identifying an inline link or autolink with a direct destination"
      })
    ),
    url: S.String.pipe(
      S.annotateKey({
        description: "Link destination with source escapes resolved, without URI percent encoding"
      })
    ),
    title: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Optional link title with enclosing delimiters removed and source escapes resolved"
      })
    ),
    children: S.Array(S.suspend((): S.Codec<PhrasingContent, PhrasingContentEncoded> => PhrasingContent)).pipe(
      S.annotateKey({ description: "Inline content displayed as the link text, in document order" })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the link, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe($I.annotate("Link", { description: 'Link — an inline link (`[text](url "title")`), including autolinks.' }))
) {}

export declare namespace Link {
  /**
   * The plain encoded fields of {@link Link}.
   *
   * @see {@link Link} for the schema that checks the `link` record with `children` and `position`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<PhrasingContentEncoded>
    readonly position: Position.Encoded
    readonly title?: string
    readonly type: "link"
    readonly url: string
  }
}

/**
 * LinkReference — a link referring to a Definition by identifier (`[text][ref]`).
 *
 * @see {@link LinkReference.Encoded} for the `linkReference` record with `children` and `identifier`
 * @see {@link Definition} for the link destination matched by `identifier`
 * @category models
 
 */
export class LinkReference extends S.Opaque<LinkReference, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("linkReference").pipe(
      S.annotateKey({
        description: "The `linkReference` discriminator identifying a link associated with a reference definition"
      })
    ),
    identifier: S.String.pipe(
      S.annotateKey({
        description: "Normalized, lowercased reference label used to associate the link with a definition"
      })
    ),
    label: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Original reference label text with surrounding brackets removed"
      })
    ),
    referenceType: ReferenceType.pipe(
      S.annotateKey({
        description:
          "Reference spelling: `shortcut`, `collapsed`, or `full`, recording whether a separate reference label was written"
      })
    ),
    children: S.Array(S.suspend((): S.Codec<PhrasingContent, PhrasingContentEncoded> => PhrasingContent)).pipe(
      S.annotateKey({
        description: "Inline content displayed as the reference link's text, in document order"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the link reference, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("LinkReference", {
      description: "LinkReference — a link referring to a Definition by identifier (`[text][ref]`)."
    })
  )
) {}

export declare namespace LinkReference {
  /**
   * The plain encoded fields of {@link LinkReference}.
   *
   * @see {@link LinkReference} for the schema that checks the `linkReference` record with `children` and `identifier`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<PhrasingContentEncoded>
    readonly identifier: string
    readonly label?: string
    readonly position: Position.Encoded
    readonly referenceType: ReferenceType
    readonly type: "linkReference"
  }
}

/**
 * FootnoteReference — a GFM footnote marker (`[^alpha]`), associating this point in the text with a FootnoteDefinition by identifier.
 *
 * @see {@link FootnoteReference.Encoded} for the `footnoteReference` record with `identifier` and `label`
 * @see {@link FootnoteDefinition} for the footnote body matched by `identifier`
 * @category models
 
 */
export class FootnoteReference extends S.Opaque<FootnoteReference, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("footnoteReference").pipe(
      S.annotateKey({
        description: "The `footnoteReference` discriminator identifying a GFM footnote marker"
      })
    ),
    identifier: S.String.pipe(
      S.annotateKey({
        description: "Normalized, lowercased footnote label used to associate the marker with a footnote definition"
      })
    ),
    label: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Original footnote label text without the surrounding brackets and leading caret"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the footnote marker, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("FootnoteReference", {
      description:
        "FootnoteReference — a GFM footnote marker (`[^alpha]`), associating this point in the text with a FootnoteDefinition by identifier."
    })
  )
) {}

export declare namespace FootnoteReference {
  /**
   * The plain encoded fields of {@link FootnoteReference}.
   *
   * @see {@link FootnoteReference} for the schema that checks the `footnoteReference` record with `identifier` and `label`
   * @category models
   */
  export interface Encoded {
    readonly identifier: string
    readonly label?: string
    readonly position: Position.Encoded
    readonly type: "footnoteReference"
  }
}

/**
 * Nodes admitted as inline text and markup, including constructed MDX text elements and expressions.
 *
 * @see {@link PhrasingContent.Encoded} for the alternatives defined by `PhrasingContentEncoded`
 * @category models
 
 */
export const PhrasingContent: S.Codec<PhrasingContentShape, PhrasingContentEncoded> = S.suspend(() =>
  S.Union([
    Break,
    Delete,
    Emphasis,
    FootnoteReference,
    Html,
    Image,
    ImageReference,
    InlineCode,
    Link,
    LinkReference,
    MdxJsxTextElement,
    MdxTextExpression,
    Strong,
    Text
  ]).pipe(S.toTaggedUnion("type"))
).pipe(
  $I.annotate("PhrasingContent", {
    description: "Nodes admitted as inline text and markup, including constructed MDX text elements and expressions."
  })
)

export type PhrasingContent = typeof PhrasingContent.Type

export declare namespace PhrasingContent {
  /**
   * The encoded form accepted by `PhrasingContent`.
   *
   * @see {@link PhrasingContent} for the schema that checks the alternatives defined by `PhrasingContentEncoded`
   * @category models
   */
  export type Encoded = PhrasingContentEncoded
}

type PhrasingContentShape =
  | Break
  | Delete
  | Emphasis
  | FootnoteReference
  | Html
  | Image
  | ImageReference
  | InlineCode
  | Link
  | LinkReference
  | MdxJsxTextElement
  | MdxTextExpression
  | Strong
  | Text

// --- Flow content -----------------------------------------------------------

/**
 * ThematicBreak — a horizontal rule (`---`, `***`, `___`).
 *
 * @see {@link ThematicBreak.Encoded} for the `thematicBreak` record with `markerChar` and `position`
 * @category models
 
 */
export class ThematicBreak extends S.Opaque<ThematicBreak, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("thematicBreak").pipe(
      S.annotateKey({
        description: "The `thematicBreak` discriminator identifying a horizontal rule"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the horizontal rule, constructor-defaulted to the zero-width synthetic position"
      })
    ),
    markerChar: S.optionalKey(ThematicBreakChar).pipe(
      S.annotateKey({
        description: "Source character used to draw the horizontal rule: `-`, `_`, or `*`"
      })
    )
  }).pipe($I.annotate("ThematicBreak", { description: "ThematicBreak — a horizontal rule (`---`, `***`, `___`)." }))
) {}

export declare namespace ThematicBreak {
  /**
   * The plain encoded fields of {@link ThematicBreak}.
   *
   * @see {@link ThematicBreak} for the schema that checks the `thematicBreak` record with `markerChar` and `position`
   * @category models
   */
  export interface Encoded {
    readonly markerChar?: ThematicBreakChar
    readonly position: Position.Encoded
    readonly type: "thematicBreak"
  }
}

/**
 * Code — a code block, fenced or indented.
 *
 * @see {@link Code.Encoded} for the `code` record with `fenceChar` and `fenceLength`
 * @category models
 
 */
export class Code extends S.Opaque<Code, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("code").pipe(
      S.annotateKey({ description: "The `code` discriminator identifying a fenced or indented code block" })
    ),
    value: S.String.pipe(
      S.annotateKey({ description: "Code block content with fence lines or code indentation removed" })
    ),
    lang: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Language token preceding the first whitespace run in a fenced code block's info string"
      })
    ),
    meta: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Additional fence info following the language token and its separating whitespace"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the code block, constructor-defaulted to the zero-width synthetic position"
      })
    ),
    fenceChar: S.optionalKey(FenceChar).pipe(
      S.annotateKey({
        description: "Source fence character, backtick or tilde; absent on parsed indented code blocks"
      })
    ),
    fenceLength: S.optionalKey(S.Finite).pipe(
      S.annotateKey({
        description: "Number of repeated characters in the opening fence; absent on parsed indented code blocks"
      })
    ),
    unterminated: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description:
          "Present and true on a parsed fenced block that no closing fence ended (the document or its container ended first)"
      })
    )
  }).pipe($I.annotate("Code", { description: "Code — a code block, fenced or indented." }))
) {}

export declare namespace Code {
  /**
   * The plain encoded fields of {@link Code}.
   *
   * @see {@link Code} for the schema that checks the `code` record with `fenceChar` and `fenceLength`
   * @category models
   */
  export interface Encoded {
    readonly fenceChar?: FenceChar
    readonly fenceLength?: number
    readonly lang?: string
    readonly meta?: string
    readonly position: Position.Encoded
    readonly type: "code"
    readonly unterminated?: boolean
    readonly value: string
  }
}

/**
 * Definition — a link reference definition (`[ref]: /url "title"`).
 *
 * @see {@link Definition.Encoded} for the `definition` record with `identifier` and `label`
 * @category models
 
 */
export class Definition extends S.Opaque<Definition, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("definition").pipe(
      S.annotateKey({
        description: "The `definition` discriminator identifying a link reference definition"
      })
    ),
    identifier: S.String.pipe(
      S.annotateKey({
        description: "Normalized, lowercased label used to associate links and images with this definition"
      })
    ),
    label: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Original definition label text with surrounding brackets removed"
      })
    ),
    url: S.String.pipe(
      S.annotateKey({
        description: "Defined link or image destination with source escapes resolved, without URI percent encoding"
      })
    ),
    title: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Optional destination title with enclosing delimiters removed and source escapes resolved"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description:
          "Source span of the reference definition, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("Definition", { description: 'Definition — a link reference definition (`[ref]: /url "title"`).' })
  )
) {}

export declare namespace Definition {
  /**
   * The plain encoded fields of {@link Definition}.
   *
   * @see {@link Definition} for the schema that checks the `definition` record with `identifier` and `label`
   * @category models
   */
  export interface Encoded {
    readonly identifier: string
    readonly label?: string
    readonly position: Position.Encoded
    readonly title?: string
    readonly type: "definition"
    readonly url: string
  }
}

/**
 * FootnoteDefinition — a GFM footnote definition (`[^alpha]: bravo.`), the content a FootnoteReference points at.
 *
 * @see {@link FootnoteDefinition.Encoded} for the `footnoteDefinition` record with `children` and `identifier`
 * @see {@link FootnoteReference} for the inline marker that points here by `identifier`
 * @category models
 
 */
export class FootnoteDefinition extends S.Opaque<FootnoteDefinition, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("footnoteDefinition").pipe(
      S.annotateKey({
        description: "The `footnoteDefinition` discriminator identifying a GFM footnote definition"
      })
    ),
    identifier: S.String.pipe(
      S.annotateKey({
        description: "Normalized, lowercased label used to associate footnote markers with this definition"
      })
    ),
    label: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Original footnote label text without the surrounding brackets and leading caret"
      })
    ),
    children: S.Array(S.suspend((): S.Codec<FlowContent, FlowContentEncoded> => FlowContent)).pipe(
      S.annotateKey({
        description: "Block content forming the footnote body, in document order"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description:
          "Source span of the footnote definition, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("FootnoteDefinition", {
      description:
        "FootnoteDefinition — a GFM footnote definition (`[^alpha]: bravo.`), the content a FootnoteReference points at."
    })
  )
) {}

export declare namespace FootnoteDefinition {
  /**
   * The plain encoded fields of {@link FootnoteDefinition}.
   *
   * @see {@link FootnoteDefinition} for the schema that checks the `footnoteDefinition` record with `children` and `identifier`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<FlowContentEncoded>
    readonly identifier: string
    readonly label?: string
    readonly position: Position.Encoded
    readonly type: "footnoteDefinition"
  }
}

/**
 * Paragraph — a run of phrasing content.
 *
 * @see {@link Paragraph.Encoded} for the `paragraph` record with `children` and `position`
 * @category models
 
 */
export class Paragraph extends S.Opaque<Paragraph, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("paragraph").pipe(
      S.annotateKey({
        description: "The `paragraph` discriminator identifying a paragraph of inline content"
      })
    ),
    children: S.Array(S.suspend((): S.Codec<PhrasingContent, PhrasingContentEncoded> => PhrasingContent)).pipe(
      S.annotateKey({ description: "Inline content forming the paragraph, in document order" })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the paragraph, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe($I.annotate("Paragraph", { description: "Paragraph — a run of phrasing content." }))
) {}

export declare namespace Paragraph {
  /**
   * The plain encoded fields of {@link Paragraph}.
   *
   * @see {@link Paragraph} for the schema that checks the `paragraph` record with `children` and `position`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<PhrasingContentEncoded>
    readonly position: Position.Encoded
    readonly type: "paragraph"
  }
}

/**
 * Heading — an ATX or setext heading of depth 1 to 6.
 *
 * @see {@link Heading.Encoded} for the `heading` record with `children` and `depth`
 * @category models
 
 */
export class Heading extends S.Opaque<Heading, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("heading").pipe(
      S.annotateKey({ description: "The `heading` discriminator identifying an ATX or setext heading" })
    ),
    depth: HeadingDepth.pipe(
      S.annotateKey({ description: "Heading level from 1 to 6, with 1 representing the highest level" })
    ),
    children: S.Array(S.suspend((): S.Codec<PhrasingContent, PhrasingContentEncoded> => PhrasingContent)).pipe(
      S.annotateKey({ description: "Inline content forming the heading text, in document order" })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the heading, constructor-defaulted to the zero-width synthetic position"
      })
    ),
    headingStyle: S.optionalKey(HeadingStyle).pipe(
      S.annotateKey({
        description: "Source spelling of the heading: `atx` hash markers or a `setext` underline"
      })
    )
  }).pipe($I.annotate("Heading", { description: "Heading — an ATX or setext heading of depth 1 to 6." }))
) {}

export declare namespace Heading {
  /**
   * The plain encoded fields of {@link Heading}.
   *
   * @see {@link Heading} for the schema that checks the `heading` record with `children` and `depth`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<PhrasingContentEncoded>
    readonly depth: HeadingDepth
    readonly headingStyle?: HeadingStyle
    readonly position: Position.Encoded
    readonly type: "heading"
  }
}

/**
 * ListItem — one item of a List.
 *
 * @see {@link ListItem.Encoded} for the `listItem` record with `checked` and `children`
 * @see {@link List} for the list that holds these items
 * @category models
 
 */
export class ListItem extends S.Opaque<ListItem, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("listItem").pipe(
      S.annotateKey({ description: "The `listItem` discriminator identifying one item in a list" })
    ),
    spread: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether blank lines separate the item's child blocks; absent means unknown"
      })
    ),
    children: S.Array(S.suspend((): S.Codec<FlowContent, FlowContentEncoded> => FlowContent)).pipe(
      S.annotateKey({ description: "Block content belonging to the list item, in document order" })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the list item, constructor-defaulted to the zero-width synthetic position"
      })
    ),
    checked: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Task completion state: `true` for done, `false` for unfinished, absent for an ordinary list item"
      })
    )
  }).pipe($I.annotate("ListItem", { description: "ListItem — one item of a List." }))
) {}

export declare namespace ListItem {
  /**
   * The plain encoded fields of {@link ListItem}.
   *
   * @see {@link ListItem} for the schema that checks the `listItem` record with `checked` and `children`
   * @category models
   */
  export interface Encoded {
    readonly checked?: boolean
    readonly children: ReadonlyArray<FlowContentEncoded>
    readonly position: Position.Encoded
    readonly spread?: boolean
    readonly type: "listItem"
  }
}

/**
 * List — an ordered or unordered list.
 *
 * @see {@link List.Encoded} for the `list` record with `bulletChar` and `children`
 * @category models
 
 */
export class List extends S.Opaque<List, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("list").pipe(
      S.annotateKey({ description: "The `list` discriminator identifying an ordered or unordered list" })
    ),
    ordered: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Whether the list uses numbered markers rather than bullets; absent means unknown"
      })
    ),
    start: S.optionalKey(S.Finite).pipe(
      S.annotateKey({
        description: "Starting number from an ordered list's first marker; absent on parsed unordered lists"
      })
    ),
    spread: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description:
          "Whether blank lines separate items or blocks within items, making the list loose; absent means unknown"
      })
    ),
    children: S.Array(S.suspend((): S.Codec<ListContent, ListContentEncoded> => ListContent)).pipe(
      S.annotateKey({ description: "List items in document order" })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the list, constructor-defaulted to the zero-width synthetic position"
      })
    ),
    bulletChar: S.optionalKey(BulletChar).pipe(
      S.annotateKey({
        description: "Source marker character for an unordered list: `-`, `*`, or `+`"
      })
    ),
    delimiter: S.optionalKey(ListDelimiter).pipe(
      S.annotateKey({
        description: "Source character following an ordered list's marker number: `.` or `)`"
      })
    )
  }).pipe($I.annotate("List", { description: "List — an ordered or unordered list." }))
) {}

export declare namespace List {
  /**
   * The plain encoded fields of {@link List}.
   *
   * @see {@link List} for the schema that checks the `list` record with `bulletChar` and `children`
   * @category models
   */
  export interface Encoded {
    readonly bulletChar?: BulletChar
    readonly children: ReadonlyArray<ListContentEncoded>
    readonly delimiter?: ListDelimiter
    readonly ordered?: boolean
    readonly position: Position.Encoded
    readonly spread?: boolean
    readonly start?: number
    readonly type: "list"
  }
}

/**
 * Blockquote — a section quoted from somewhere else.
 *
 * @see {@link Blockquote.Encoded} for the `blockquote` record with `children` and `position`
 * @category models
 
 */
export class Blockquote extends S.Opaque<Blockquote, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("blockquote").pipe(
      S.annotateKey({ description: "The `blockquote` discriminator identifying a quoted section" })
    ),
    children: S.Array(S.suspend((): S.Codec<FlowContent, FlowContentEncoded> => FlowContent)).pipe(
      S.annotateKey({
        description: "Block content contained in the quoted section, in document order"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the blockquote, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe($I.annotate("Blockquote", { description: "Blockquote — a section quoted from somewhere else." }))
) {}

export declare namespace Blockquote {
  /**
   * The plain encoded fields of {@link Blockquote}.
   *
   * @see {@link Blockquote} for the schema that checks the `blockquote` record with `children` and `position`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<FlowContentEncoded>
    readonly position: Position.Encoded
    readonly type: "blockquote"
  }
}

/**
 * TableCell — one cell of a TableRow: a header cell if its grandparent Table's first row, a data cell otherwise.
 *
 * @see {@link TableCell.Encoded} for the `tableCell` record with `children` and `position`
 * @see {@link TableRow} for the row that holds this cell
 * @see {@link Table} for the table that sets column alignment
 * @category models
 
 */
export class TableCell extends S.Opaque<TableCell, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("tableCell").pipe(
      S.annotateKey({
        description: "The `tableCell` discriminator identifying a header or data cell in a GFM table"
      })
    ),
    children: S.Array(S.suspend((): S.Codec<PhrasingContent, PhrasingContentEncoded> => PhrasingContent)).pipe(
      S.annotateKey({ description: "Inline content forming the table cell, in document order" })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description:
          "Source span of the trimmed cell content, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("TableCell", {
      description:
        "TableCell — one cell of a TableRow: a header cell if its grandparent Table's first row, a data cell otherwise."
    })
  )
) {}

export declare namespace TableCell {
  /**
   * The plain encoded fields of {@link TableCell}.
   *
   * @see {@link TableCell} for the schema that checks the `tableCell` record with `children` and `position`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<PhrasingContentEncoded>
    readonly position: Position.Encoded
    readonly type: "tableCell"
  }
}

/**
 * Table-cell nodes admitted as children of a table row.
 *
 * @see {@link RowContent.Encoded} for the encoded cell in a table row
 * @see {@link TableCell} for the only node a row admits
 * @category models
 
 */
export const RowContent: S.Codec<RowContentShape, RowContentEncoded> = S.suspend(() => S.Union([TableCell])).pipe(
  $I.annotate("RowContent", { description: "Table-cell nodes admitted as children of a table row." })
)

export type RowContent = typeof RowContent.Type

export declare namespace RowContent {
  /**
   * The encoded form accepted by {@link RowContent}.
   *
   * @see {@link RowContent} for the schema that checks a cell in a table row
   * @category models
   */
  export type Encoded = RowContentEncoded
}

type RowContentShape = TableCell

/**
 * TableRow — one row of a Table: the labels of the columns if it is the table's first row, a data row otherwise.
 *
 * @see {@link TableRow.Encoded} for the `tableRow` record with `children` and `position`
 * @see {@link TableCell} for the cells held in `children`
 * @see {@link Table} for the table whose first row supplies the column labels
 * @category models
 
 */
export class TableRow extends S.Opaque<TableRow, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("tableRow").pipe(
      S.annotateKey({
        description: "The `tableRow` discriminator identifying a header or data row in a GFM table"
      })
    ),
    children: S.Array(S.suspend((): S.Codec<RowContent, RowContentEncoded> => RowContent)).pipe(
      S.annotateKey({ description: "Table cells in column order" })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the table row, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("TableRow", {
      description:
        "TableRow — one row of a Table: the labels of the columns if it is the table's first row, a data row otherwise."
    })
  )
) {}

export declare namespace TableRow {
  /**
   * The plain encoded fields of {@link TableRow}.
   *
   * @see {@link TableRow} for the schema that checks the `tableRow` record with `children` and `position`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<RowContentEncoded>
    readonly position: Position.Encoded
    readonly type: "tableRow"
  }
}

/**
 * Table-row nodes admitted as children of a table.
 *
 * @see {@link TableContent.Encoded} for the encoded row in a table
 * @see {@link TableRow} for the only node a table admits
 * @category models
 
 */
export const TableContent: S.Codec<TableContentShape, TableContentEncoded> = S.suspend(() => S.Union([TableRow])).pipe(
  $I.annotate("TableContent", { description: "Table-row nodes admitted as children of a table." })
)

export type TableContent = typeof TableContent.Type

export declare namespace TableContent {
  /**
   * The encoded form accepted by {@link TableContent}.
   *
   * @see {@link TableContent} for the schema that checks a row in a table
   * @category models
   */
  export type Encoded = TableContentEncoded
}

type TableContentShape = TableRow

/**
 * Table — GFM two-dimensional data.
 *
 * @see {@link Table.Encoded} for the `table` record with `align` and `children`
 * @category models
 
 */
export class Table extends S.Opaque<Table, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("table").pipe(S.annotateKey({ description: "The `table` discriminator identifying a GFM table" })),
    align: TableAlign.pipe(
      S.NullOr,
      S.Array,
      S.optionalKey,
      S.annotateKey({
        description:
          "Declared alignment per column; `null` means no declared alignment, while an absent array means unknown"
      })
    ),
    children: S.Array(S.suspend((): S.Codec<TableContent, TableContentEncoded> => TableContent)).pipe(
      S.annotateKey({
        description: "Table rows in document order, with the first row supplying column labels"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the table, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe($I.annotate("Table", { description: "Table — GFM two-dimensional data." }))
) {}

export declare namespace Table {
  /**
   * The plain encoded fields of {@link Table}.
   *
   * @see {@link Table} for the schema that checks the `table` record with `align` and `children`
   * @category models
   */
  export interface Encoded {
    readonly align?: ReadonlyArray<TableAlign | null>
    readonly children: ReadonlyArray<TableContentEncoded>
    readonly position: Position.Encoded
    readonly type: "table"
  }
}

/**
 * Nodes admitted as block content, including GFM tables and footnotes and constructed MDX flow content.
 *
 * @see {@link FlowContent.Encoded} for the encoded block nodes allowed in flow content
 * @see {@link MdxJsxFlowElement} for a block JSX element
 * @see {@link MdxFlowExpression} for a block expression
 * @see {@link FootnoteDefinition} for a footnote body
 * @see {@link Table} for a GFM table
 * @category models
 
 */
export const FlowContent: S.Codec<FlowContentShape, FlowContentEncoded> = S.suspend(() =>
  S.Union([
    Blockquote,
    Code,
    Definition,
    FootnoteDefinition,
    Heading,
    Html,
    List,
    MdxFlowExpression,
    MdxJsxFlowElement,
    Paragraph,
    Table,
    ThematicBreak
  ]).pipe(S.toTaggedUnion("type"))
).pipe(
  $I.annotate("FlowContent", {
    description: "Nodes admitted as block content, including GFM tables and footnotes and constructed MDX flow content."
  })
)

export type FlowContent = typeof FlowContent.Type

export declare namespace FlowContent {
  /**
   * The encoded form accepted by {@link FlowContent}.
   *
   * @see {@link FlowContent} for the schema that checks block nodes allowed in flow content
   * @category models
   */
  export type Encoded = FlowContentEncoded
}

type FlowContentShape =
  | Blockquote
  | Code
  | Definition
  | FootnoteDefinition
  | Heading
  | Html
  | List
  | MdxFlowExpression
  | MdxJsxFlowElement
  | Paragraph
  | Table
  | ThematicBreak

/**
 * List-item nodes admitted as children of a list.
 *
 * @see {@link ListContent.Encoded} for the encoded item in a list
 * @see {@link ListItem} for the only node a list admits
 * @category models
 
 */
export const ListContent: S.Codec<ListContentShape, ListContentEncoded> = S.suspend(() => S.Union([ListItem])).pipe(
  $I.annotate("ListContent", { description: "List-item nodes admitted as children of a list." })
)

export type ListContent = typeof ListContent.Type

export declare namespace ListContent {
  /**
   * The encoded form accepted by {@link ListContent}.
   *
   * @see {@link ListContent} for the schema that checks an item in a list
   * @category models
   */
  export type Encoded = ListContentEncoded
}

type ListContentShape = ListItem

// --- MDX --------------------------------------------------------------------
//
// The MDX node vocabulary, shaped exactly to the mdast-util-mdx contracts
// (mdast-util-mdx-jsx@3.2.0, mdast-util-mdx-expression@2.0.1,
// mdast-util-mdxjs-esm@2.0.1 — the vendored serialization oracles): the JSX
// element pair with their attribute carriers, the expression pair and the ESM
// node. The parser NEVER produces these — MDX syntax is not parsed (a `<` or
// `{` in source stays CommonMark text/HTML) — they exist for construction and
// serialization: synthesize a tree carrying them and `Markdown.stringify`
// emits valid MDX. The ecosystem's `data.estree` compiler annotation is
// deliberately NOT modeled: this package has no estree vocabulary,
// serialization never consults it, and the `Mdast` admission boundary drops
// it silently the way it drops every foreign `data` field.

/**
 * MdxJsxAttributeValueExpression — a JSX attribute value written as an expression (`<a b={c} />`); `value` holds the expression source text between the braces, never evaluated or parsed.
 *
 * @see {@link MdxJsxAttributeValueExpression.Encoded} for the `mdxJsxAttributeValueExpression` record with `position` and `value`
 * @category models
 
 */
export class MdxJsxAttributeValueExpression extends S.Opaque<
  MdxJsxAttributeValueExpression,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("mdxJsxAttributeValueExpression").pipe(
      S.annotateKey({
        description:
          "The `mdxJsxAttributeValueExpression` discriminator identifying an expression used as a JSX attribute value"
      })
    ),
    value: S.String.pipe(
      S.annotateKey({
        description: "Unevaluated expression source between the braces of a JSX attribute value"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description:
          "Source span of the attribute value expression, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("MdxJsxAttributeValueExpression", {
      description:
        "MdxJsxAttributeValueExpression — a JSX attribute value written as an expression (`<a b={c} />`); `value` holds the expression source text between the braces, never evaluated or parsed."
    })
  )
) {}

export declare namespace MdxJsxAttributeValueExpression {
  /**
   * The plain encoded fields of {@link MdxJsxAttributeValueExpression}.
   *
   * @see {@link MdxJsxAttributeValueExpression} for the schema that checks the `mdxJsxAttributeValueExpression` record with `position` and `value`
   * @category models
   */
  export interface Encoded {
    readonly position: Position.Encoded
    readonly type: "mdxJsxAttributeValueExpression"
    readonly value: string
  }
}

const MdxJsxName = S.NonEmptyString.pipe(
  $I.annotate("MdxJsxName", {
    description: "A non-empty JSX element or attribute name, including namespace spelling."
  })
)

/**
 * MdxJsxAttribute — a named JSX attribute (`<a b="c" />`). `value` is a string literal, a MdxJsxAttributeValueExpression, or — for a boolean attribute (`<a b />`) — absent or `null`, both of which the mdast-util-mdx-jsx contract spells (its parser writes `null`; absence is the constructed-tree spelling). The serializer treats the two identically.
 *
 * @see {@link MdxJsxAttribute.Encoded} for the `mdxJsxAttribute` record with `name` and `position`
 * @see {@link MdxJsxAttributeValueExpression} for an unevaluated expression supplied as the attribute value
 * @category models
 
 */
export class MdxJsxAttribute extends S.Opaque<MdxJsxAttribute, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("mdxJsxAttribute").pipe(
      S.annotateKey({
        description: "The `mdxJsxAttribute` discriminator identifying a named JSX attribute"
      })
    ),
    name: MdxJsxName.pipe(
      S.annotateKey({
        description: "Non-empty JSX attribute name, including namespace spelling when present"
      })
    ),
    value: S.Union([MdxJsxAttributeValueExpression, S.String]).pipe(
      S.NullOr,
      S.optionalKey,
      S.annotateKey({
        description: "Attribute string literal or unevaluated expression; absent or null denotes a boolean attribute"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the named attribute, constructor-defaulted to the synthetic position"
      })
    )
  }).pipe(
    $I.annotate("MdxJsxAttribute", {
      description:
        'MdxJsxAttribute — a named JSX attribute (`<a b="c" />`). `value` is a string literal, a MdxJsxAttributeValueExpression, or — for a boolean attribute (`<a b />`) — absent or `null`, both of which the mdast-util-mdx-jsx contract spells (its parser writes `null`; absence is the constructed-tree spelling). The serializer treats the two identically.'
    })
  )
) {}

export declare namespace MdxJsxAttribute {
  /**
   * The plain encoded fields of {@link MdxJsxAttribute}.
   *
   * @see {@link MdxJsxAttribute} for the schema that checks the `mdxJsxAttribute` record with `name` and `position`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly position: Position.Encoded
    readonly type: "mdxJsxAttribute"
    readonly value?: MdxJsxAttributeValueExpression.Encoded | string | null
  }
}

/**
 * MdxJsxExpressionAttribute — a JSX attribute written whole as an expression (`<a {...b} />`); `value` holds the expression source text between the braces.
 *
 * @see {@link MdxJsxExpressionAttribute.Encoded} for the `mdxJsxExpressionAttribute` record with `position` and `value`
 * @category models
 
 */
export class MdxJsxExpressionAttribute extends S.Opaque<MdxJsxExpressionAttribute, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("mdxJsxExpressionAttribute").pipe(
      S.annotateKey({
        description:
          "The `mdxJsxExpressionAttribute` discriminator identifying a JSX attribute written wholly as an expression"
      })
    ),
    value: S.String.pipe(
      S.annotateKey({
        description:
          "Expression source between the braces of a JSX expression attribute, including spread syntax when present"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description:
          "Source span of the expression attribute, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("MdxJsxExpressionAttribute", {
      description:
        "MdxJsxExpressionAttribute — a JSX attribute written whole as an expression (`<a {...b} />`); `value` holds the expression source text between the braces."
    })
  )
) {}

export declare namespace MdxJsxExpressionAttribute {
  /**
   * The plain encoded fields of {@link MdxJsxExpressionAttribute}.
   *
   * @see {@link MdxJsxExpressionAttribute} for the schema that checks the `mdxJsxExpressionAttribute` record with `position` and `value`
   * @category models
   */
  export interface Encoded {
    readonly position: Position.Encoded
    readonly type: "mdxJsxExpressionAttribute"
    readonly value: string
  }
}

/**
 * The union of every node that may appear in a JSX element's `attributes` array. A real `Schema.Union`, as documented on `RowContent`.
 *
 * @see {@link MdxJsxAttributeContent.Encoded} for the alternatives defined by `MdxJsxAttributeContentEncoded`
 * @see {@link RowContent} for the same union pattern applied to a single kind of node
 * @see {@link MdxJsxExpressionAttribute} for a spread expression in place of a named attribute
 * @see {@link MdxJsxAttribute} for a named attribute
 * @category models
 
 */
export const MdxJsxAttributeContent: S.Codec<MdxJsxAttributeContentShape, MdxJsxAttributeContentEncoded> = S.Union([
  MdxJsxAttribute,
  MdxJsxExpressionAttribute
]).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("MdxJsxAttributeContent", {
    description:
      "The union of every node that may appear in a JSX element's `attributes` array. A real `Schema.Union`, as documented on `RowContent`."
  })
)

export type MdxJsxAttributeContent = typeof MdxJsxAttributeContent.Type

export declare namespace MdxJsxAttributeContent {
  /**
   * The encoded form accepted by `MdxJsxAttributeContent`.
   *
   * @see {@link MdxJsxAttributeContent} for the schema that checks the alternatives defined by `MdxJsxAttributeContentEncoded`
   * @category models
   */
  export type Encoded = MdxJsxAttributeContentEncoded
}

type MdxJsxAttributeContentShape = MdxJsxAttribute | MdxJsxExpressionAttribute

const mdxFragmentAttributes = S.makeFilter(
  (element: { readonly name: string | null; readonly attributes: ReadonlyArray<MdxJsxAttributeContent> }) =>
    P.isNotNull(element.name) || A.isReadonlyArrayEmpty(element.attributes),
  {
    message: "an MDX JSX fragment cannot carry attributes",
    description: "An MDX JSX fragment has no attribute spelling and must carry an empty attributes array."
  }
)

const mdxJsxElementCommonFields = {
  name: S.NullOr(MdxJsxName).pipe(
    S.annotateKey({
      description: "Non-empty JSX element name, or null for a fragment that cannot carry attributes"
    })
  ),
  attributes: S.Array(MdxJsxAttributeContent).pipe(
    S.annotateKey({
      description: "Named and expression attributes in source order; empty for a fragment"
    })
  )
} as const

/**
 * MdxJsxFlowElement — a JSX element in flow (block) position (`<Component />` on its own lines). `name` is `null` for a fragment (`<></>`); children are flow content, per the oracle's `BlockContent | DefinitionContent` model.
 *
 * @see {@link MdxJsxFlowElement.Encoded} for the `mdxJsxFlowElement` record with `attributes` and `children`
 * @category models
 
 */
export class MdxJsxFlowElement extends S.Opaque<MdxJsxFlowElement, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("mdxJsxFlowElement").pipe(
      S.annotateKey({
        description: "The `mdxJsxFlowElement` discriminator identifying a JSX element in block position"
      })
    ),
    ...mdxJsxElementCommonFields,
    children: S.Array(S.suspend((): S.Codec<FlowContent, FlowContentEncoded> => FlowContent)).pipe(
      S.annotateKey({
        description: "Block content enclosed by the JSX element, in document order"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the block JSX element, constructor-defaulted to the synthetic position"
      })
    )
  }).pipe(
    S.check(mdxFragmentAttributes),
    $I.annotate("MdxJsxFlowElement", {
      description:
        "MdxJsxFlowElement — a JSX element in flow (block) position (`<Component />` on its own lines). `name` is `null` for a fragment (`<></>`); children are flow content, per the oracle's `BlockContent | DefinitionContent` model."
    })
  )
) {}

export declare namespace MdxJsxFlowElement {
  /**
   * The plain encoded fields of {@link MdxJsxFlowElement}.
   *
   * @see {@link MdxJsxFlowElement} for the schema that checks the `mdxJsxFlowElement` record with `attributes` and `children`
   * @category models
   */
  export interface Encoded {
    readonly attributes: ReadonlyArray<MdxJsxAttributeContentEncoded>
    readonly children: ReadonlyArray<FlowContentEncoded>
    readonly name: string | null
    readonly position: Position.Encoded
    readonly type: "mdxJsxFlowElement"
  }
}

/**
 * MdxJsxTextElement — a JSX element in text (phrasing) position (`a <b>c</b> d`). `name` is `null` for a fragment; children are phrasing content. Refuses attributes on a fragment and an empty-string name, on the same terms as MdxJsxFlowElement.
 *
 * @see {@link MdxJsxTextElement.Encoded} for the `mdxJsxTextElement` record with `attributes` and `children`
 * @see {@link MdxJsxFlowElement} for the shared rules for names and fragment attributes
 * @category models
 
 */
export class MdxJsxTextElement extends S.Opaque<MdxJsxTextElement, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("mdxJsxTextElement").pipe(
      S.annotateKey({
        description: "The `mdxJsxTextElement` discriminator identifying a JSX element in inline position"
      })
    ),
    ...mdxJsxElementCommonFields,
    children: S.Array(S.suspend((): S.Codec<PhrasingContent, PhrasingContentEncoded> => PhrasingContent)).pipe(
      S.annotateKey({
        description: "Inline content enclosed by the JSX element, in document order"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the inline JSX element, constructor-defaulted to the synthetic position"
      })
    )
  }).pipe(
    S.check(mdxFragmentAttributes),
    $I.annotate("MdxJsxTextElement", {
      description:
        "MdxJsxTextElement — a JSX element in text (phrasing) position (`a <b>c</b> d`). `name` is `null` for a fragment; children are phrasing content. Refuses attributes on a fragment and an empty-string name, on the same terms as MdxJsxFlowElement."
    })
  )
) {}

export declare namespace MdxJsxTextElement {
  /**
   * The plain encoded fields of {@link MdxJsxTextElement}.
   *
   * @see {@link MdxJsxTextElement} for the schema that checks the `mdxJsxTextElement` record with `attributes` and `children`
   * @category models
   */
  export interface Encoded {
    readonly attributes: ReadonlyArray<MdxJsxAttributeContentEncoded>
    readonly children: ReadonlyArray<PhrasingContentEncoded>
    readonly name: string | null
    readonly position: Position.Encoded
    readonly type: "mdxJsxTextElement"
  }
}

/**
 * MdxFlowExpression — an expression in flow (block) position (`{a + b}` on its own lines); `value` holds the expression source text between the braces.
 *
 * @see {@link MdxFlowExpression.Encoded} for the `mdxFlowExpression` record with `position` and `value`
 * @category models
 
 */
export class MdxFlowExpression extends S.Opaque<MdxFlowExpression, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("mdxFlowExpression").pipe(
      S.annotateKey({
        description: "The `mdxFlowExpression` discriminator identifying an MDX expression in block position"
      })
    ),
    value: S.String.pipe(
      S.annotateKey({
        description: "Expression source between braces in an MDX block expression"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the block expression, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("MdxFlowExpression", {
      description:
        "MdxFlowExpression — an expression in flow (block) position (`{a + b}` on its own lines); `value` holds the expression source text between the braces."
    })
  )
) {}

export declare namespace MdxFlowExpression {
  /**
   * The plain encoded fields of {@link MdxFlowExpression}.
   *
   * @see {@link MdxFlowExpression} for the schema that checks the `mdxFlowExpression` record with `position` and `value`
   * @category models
   */
  export interface Encoded {
    readonly position: Position.Encoded
    readonly type: "mdxFlowExpression"
    readonly value: string
  }
}

/**
 * MdxTextExpression — an expression in text (phrasing) position (`a {b} c`); `value` holds the expression source text between the braces.
 *
 * @see {@link MdxTextExpression.Encoded} for the `mdxTextExpression` record with `position` and `value`
 * @category models
 
 */
export class MdxTextExpression extends S.Opaque<MdxTextExpression, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("mdxTextExpression").pipe(
      S.annotateKey({
        description: "The `mdxTextExpression` discriminator identifying an MDX expression within inline content"
      })
    ),
    value: S.String.pipe(
      S.annotateKey({
        description: "Expression source between braces in an inline MDX expression"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the inline expression, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("MdxTextExpression", {
      description:
        "MdxTextExpression — an expression in text (phrasing) position (`a {b} c`); `value` holds the expression source text between the braces."
    })
  )
) {}

export declare namespace MdxTextExpression {
  /**
   * The plain encoded fields of {@link MdxTextExpression}.
   *
   * @see {@link MdxTextExpression} for the schema that checks the `mdxTextExpression` record with `position` and `value`
   * @category models
   */
  export interface Encoded {
    readonly position: Position.Encoded
    readonly type: "mdxTextExpression"
    readonly value: string
  }
}

/**
 * MdxjsEsm — an MDX ESM block (`import`/`export` statements); `value` holds the statement source verbatim.
 *
 * @see {@link MdxjsEsm.Encoded} for the `mdxjsEsm` record with `position` and `value`
 * @category models
 
 */
export class MdxjsEsm extends S.Opaque<MdxjsEsm, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("mdxjsEsm").pipe(
      S.annotateKey({
        description: "The `mdxjsEsm` discriminator identifying an MDX import or export block"
      })
    ),
    value: S.String.pipe(S.annotateKey({ description: "Import or export statement source preserved verbatim" })),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the ESM block, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("MdxjsEsm", {
      description:
        "MdxjsEsm — an MDX ESM block (`import`/`export` statements); `value` holds the statement source verbatim."
    })
  )
) {}

export declare namespace MdxjsEsm {
  /**
   * The plain encoded fields of {@link MdxjsEsm}.
   *
   * @see {@link MdxjsEsm} for the schema that checks the `mdxjsEsm` record with `position` and `value`
   * @category models
   */
  export interface Encoded {
    readonly position: Position.Encoded
    readonly type: "mdxjsEsm"
    readonly value: string
  }
}

// --- Frontmatter ------------------------------------------------------------

/**
 * The frontmatter formats the capture recognizes, keyed by their opening fence: `---` is yaml, `+++` is toml and `---json` is json.
 *
 * @see {@link FrontmatterFormat.Encoded} for the input alternatives including `"yaml"` and `"toml"`
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const FrontmatterFormat = LiteralKit(["yaml", "toml", "json"]).pipe(
  $I.annotate("FrontmatterFormat", {
    description:
      "The frontmatter formats the capture recognizes, keyed by their opening fence: `---` is yaml, `+++` is toml and `---json` is json."
  })
)

export type FrontmatterFormat = typeof FrontmatterFormat.Type

export declare namespace FrontmatterFormat {
  /**
   * The encoded form accepted by `FrontmatterFormat`.
   *
   * @see {@link FrontmatterFormat} for the schema that distinguishes the cases including `"yaml"` and `"toml"`
   * @category models
   */
  export type Encoded = "yaml" | "toml" | "json"
}

/**
 * Frontmatter — the raw, fidelity-preserving capture of a document's metadata block. `value` is the source text between the fences, exactly as written (never inline-parsed, never decoded); `format` records which fence captured it. The position spans the whole block including both fence lines.
 *
 * @see {@link Frontmatter.Encoded} for the `frontmatter` record with `format` and `position`
 * @see {@link FrontmatterFormat} for which fence selects each format
 * @category models
 
 */
export class Frontmatter extends S.Opaque<Frontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("frontmatter").pipe(
      S.annotateKey({
        description: "The `frontmatter` discriminator identifying a captured document metadata block"
      })
    ),
    format: FrontmatterFormat.pipe(
      S.annotateKey({
        description: "Metadata format selected by the opening fence: `yaml`, `toml`, or `json`"
      })
    ),
    value: S.String.pipe(
      S.annotateKey({
        description: "Raw metadata source between the fence lines, preserved without parsing or decoding"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description:
          "Source span including both frontmatter fence lines, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe(
    $I.annotate("Frontmatter", {
      description:
        "Frontmatter — the raw, fidelity-preserving capture of a document's metadata block. `value` is the source text between the fences, exactly as written (never inline-parsed, never decoded); `format` records which fence captured it. The position spans the whole block including both fence lines."
    })
  )
) {}

export declare namespace Frontmatter {
  /**
   * The plain encoded fields of {@link Frontmatter}.
   *
   * @see {@link Frontmatter} for the schema that checks the `frontmatter` record with `format` and `position`
   * @category models
   */
  export interface Encoded {
    readonly format: FrontmatterFormat
    readonly position: Position.Encoded
    readonly type: "frontmatter"
    readonly value: string
  }
}

/**
 * Captured frontmatter metadata admitted at the document root.
 *
 * @see {@link FrontmatterContent.Encoded} for the encoded frontmatter record
 * @see {@link Frontmatter} for the single node admitted here
 * @category models
 
 */
export const FrontmatterContent: S.Codec<FrontmatterContentShape, FrontmatterContentEncoded> = S.suspend(
  () => Frontmatter
).pipe(
  $I.annotate("FrontmatterContent", { description: "Captured frontmatter metadata admitted at the document root." })
)

export type FrontmatterContent = typeof FrontmatterContent.Type

export declare namespace FrontmatterContent {
  /**
   * The encoded form accepted by {@link FrontmatterContent}.
   *
   * @see {@link FrontmatterContent} for the schema that checks a frontmatter record
   * @category models
   */
  export type Encoded = FrontmatterContentEncoded
}

type FrontmatterContentShape = Frontmatter

// --- Root -------------------------------------------------------------------

/**
 * Root — a whole document, and the only node that is never a child.
 *
 * @see {@link Root.Encoded} for the `root` record with `children` and `position`
 * @category models
 
 */
export class Root extends S.Opaque<Root, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CommonMark, GFM, and mdast specification spellings
    type: S.tag("root").pipe(S.annotateKey({ description: "The `root` discriminator identifying the whole document" })),
    children: S.Array(
      S.suspend(
        (): S.Codec<
          Frontmatter | MdxjsEsm | FlowContent,
          Frontmatter.Encoded | MdxjsEsm.Encoded | FlowContentEncoded
        > =>
          S.Union([
            Frontmatter,
            MdxjsEsm,
            Blockquote,
            Code,
            Definition,
            FootnoteDefinition,
            Heading,
            Html,
            List,
            MdxFlowExpression,
            MdxJsxFlowElement,
            Paragraph,
            Table,
            ThematicBreak
          ]).pipe(S.toTaggedUnion("type"))
      )
    ).pipe(
      S.annotateKey({
        description: "Top-level document content in order, admitting frontmatter, MDX ESM blocks, and flow content"
      })
    ),
    position: NodePosition.pipe(
      S.annotateKey({
        description: "Source span of the whole document, constructor-defaulted to the zero-width synthetic position"
      })
    )
  }).pipe($I.annotate("Root", { description: "Root — a whole document, and the only node that is never a child." }))
) {}

export declare namespace Root {
  /**
   * The plain encoded fields of {@link Root}.
   *
   * @see {@link Root} for the schema that checks the `root` record with `children` and `position`
   * @category models
   */
  export interface Encoded {
    readonly children: ReadonlyArray<Frontmatter.Encoded | MdxjsEsm.Encoded | FlowContentEncoded>
    readonly position: Position.Encoded
    readonly type: "root"
  }
}

type MarkdownNodeShape =
  | Root
  | FrontmatterContent
  | FlowContent
  | ListContent
  | MdxjsEsm
  | PhrasingContent
  | RowContent
  | TableContent

/**
 * Every node admitted in a markdown tree, including the root and all content categories.
 *
 * @see {@link MarkdownNode.Encoded} for the alternatives defined by `MarkdownNodeEncoded`
 * @category models
 
 */
export const MarkdownNode: S.Codec<MarkdownNodeShape, MarkdownNodeEncoded> = S.suspend(() =>
  S.Union([
    Root,
    Frontmatter,
    Blockquote,
    Code,
    Definition,
    FootnoteDefinition,
    Heading,
    Html,
    List,
    ListItem,
    MdxFlowExpression,
    MdxJsxFlowElement,
    MdxjsEsm,
    Paragraph,
    Table,
    TableRow,
    TableCell,
    ThematicBreak,
    Break,
    Delete,
    Emphasis,
    FootnoteReference,
    Image,
    ImageReference,
    InlineCode,
    Link,
    LinkReference,
    MdxJsxTextElement,
    MdxTextExpression,
    Strong,
    Text
  ]).pipe(S.toTaggedUnion("type"))
).pipe(
  $I.annotate("MarkdownNode", {
    description: "Every node admitted in a markdown tree, including the root and all content categories."
  })
)

export type MarkdownNode = typeof MarkdownNode.Type

export declare namespace MarkdownNode {
  /**
   * The encoded form accepted by `MarkdownNode`.
   *
   * @see {@link MarkdownNode} for the schema that checks the alternatives defined by `MarkdownNodeEncoded`
   * @category models
   */
  export type Encoded = MarkdownNodeEncoded
}

/**
 * The union of every node `type` tag this package produces — the selector
 * vocabulary of `MarkdownDocument.find`/`findAll`.
 *
 * @category models
 */
export type MarkdownNodeType = MarkdownNode["type"]

/**
 * The node whose `type` tag is `T` — how a type-string selector narrows
 * its result (`MarkdownNodeOfType<"heading">` is {@link Heading}).
 *
 * @category models
 */
export type MarkdownNodeOfType<T extends MarkdownNodeType> = Extract<MarkdownNode, { readonly type: T }>

/**
 * The encoded (wire) shape of {@link PhrasingContent}.
 *
 * @category models
 */
export type PhrasingContentEncoded =
  | Break.Encoded
  | Delete.Encoded
  | Emphasis.Encoded
  | FootnoteReference.Encoded
  | Html.Encoded
  | Image.Encoded
  | ImageReference.Encoded
  | InlineCode.Encoded
  | Link.Encoded
  | LinkReference.Encoded
  | MdxJsxTextElement.Encoded
  | MdxTextExpression.Encoded
  | Strong.Encoded
  | Text.Encoded

/**
 * The encoded (wire) shape of {@link FlowContent}.
 *
 * @category models
 */
export type FlowContentEncoded =
  | Blockquote.Encoded
  | Code.Encoded
  | Definition.Encoded
  | FootnoteDefinition.Encoded
  | Heading.Encoded
  | Html.Encoded
  | List.Encoded
  | MdxFlowExpression.Encoded
  | MdxJsxFlowElement.Encoded
  | Paragraph.Encoded
  | Table.Encoded
  | ThematicBreak.Encoded

/**
 * The encoded (wire) shape of {@link ListContent}.
 *
 * @category models
 */
export type ListContentEncoded = ListItem.Encoded

/**
 * The encoded (wire) shape of {@link RowContent}.
 *
 * @category models
 */
export type RowContentEncoded = TableCell.Encoded

/**
 * The encoded (wire) shape of {@link TableContent}.
 *
 * @category models
 */
export type TableContentEncoded = TableRow.Encoded

/**
 * The encoded (wire) shape of {@link MdxJsxAttributeContent}.
 *
 * @category models
 */
export type MdxJsxAttributeContentEncoded = MdxJsxAttribute.Encoded | MdxJsxExpressionAttribute.Encoded

/**
 * The encoded (wire) shape of {@link FrontmatterContent}.
 *
 * @category models
 */
export type FrontmatterContentEncoded = Frontmatter.Encoded

/**
 * The encoded (wire) shape of {@link MarkdownNode}.
 *
 * @category models
 */
export type MarkdownNodeEncoded =
  | Root.Encoded
  | FrontmatterContentEncoded
  | FlowContentEncoded
  | ListContentEncoded
  | MdxjsEsm.Encoded
  | PhrasingContentEncoded
  | RowContentEncoded
  | TableContentEncoded

/**
 * Every node `type` discriminator: the 26 core tags and the 8 MDX tags, including the three JSX attribute carriers.
 *
 * @see {@link MarkdownNodeKind.Encoded} for the input alternatives including `"root"` and `"paragraph"`
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const MarkdownNodeKind = LiteralKit([
  Root.fields.type.schema.literal,
  Frontmatter.fields.type.schema.literal,
  Blockquote.fields.type.schema.literal,
  Code.fields.type.schema.literal,
  Definition.fields.type.schema.literal,
  FootnoteDefinition.fields.type.schema.literal,
  Heading.fields.type.schema.literal,
  Html.fields.type.schema.literal,
  List.fields.type.schema.literal,
  ListItem.fields.type.schema.literal,
  Paragraph.fields.type.schema.literal,
  Table.fields.type.schema.literal,
  TableRow.fields.type.schema.literal,
  TableCell.fields.type.schema.literal,
  ThematicBreak.fields.type.schema.literal,
  Break.fields.type.schema.literal,
  Delete.fields.type.schema.literal,
  Emphasis.fields.type.schema.literal,
  FootnoteReference.fields.type.schema.literal,
  Image.fields.type.schema.literal,
  ImageReference.fields.type.schema.literal,
  InlineCode.fields.type.schema.literal,
  Link.fields.type.schema.literal,
  LinkReference.fields.type.schema.literal,
  Strong.fields.type.schema.literal,
  Text.fields.type.schema.literal,
  MdxjsEsm.fields.type.schema.literal,
  MdxFlowExpression.fields.type.schema.literal,
  MdxTextExpression.fields.type.schema.literal,
  MdxJsxFlowElement.fields.type.schema.literal,
  MdxJsxTextElement.fields.type.schema.literal,
  MdxJsxAttribute.fields.type.schema.literal,
  MdxJsxExpressionAttribute.fields.type.schema.literal,
  MdxJsxAttributeValueExpression.fields.type.schema.literal
]).pipe(
  $I.annotate("MarkdownNodeKind", {
    description:
      "Every node `type` discriminator: the 26 core tags and the 8 MDX tags, including the three JSX attribute carriers."
  })
)

export type MarkdownNodeKind = typeof MarkdownNodeKind.Type

export declare namespace MarkdownNodeKind {
  /**
   * The encoded form accepted by `MarkdownNodeKind`.
   *
   * @see {@link MarkdownNodeKind} for the schema that distinguishes the cases including `"root"` and `"paragraph"`
   * @category models
   */
  export type Encoded =
    | "root"
    | "paragraph"
    | "heading"
    | "thematicBreak"
    | "blockquote"
    | "list"
    | "listItem"
    | "code"
    | "html"
    | "definition"
    | "table"
    | "tableRow"
    | "tableCell"
    | "footnoteDefinition"
    | "frontmatter"
    | "mdxJsxFlowElement"
    | "mdxFlowExpression"
    | "mdxjsEsm"
    | "text"
    | "inlineCode"
    | "break"
    | "emphasis"
    | "strong"
    | "delete"
    | "link"
    | "image"
    | "linkReference"
    | "imageReference"
    | "footnoteReference"
    | "mdxJsxTextElement"
    | "mdxTextExpression"
    | "mdxJsxAttribute"
    | "mdxJsxExpressionAttribute"
    | "mdxJsxAttributeValueExpression"
}
