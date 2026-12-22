/**
 * Models Markdown documents and the links between them. The reader parses YAML frontmatter, skips links
 * inside code and resolves destinations across documentation, goals, explorations and decisions.
 *
 * **Details**
 *
 * The one thing not to break: a document keeps its frontmatter as the YAML parser gave it, so a later step decodes it
 * with the schema of the document's type; and an edge is a tagged union, so a link written in a frontmatter field
 * joins the body's links as a case of its own.
 *
 * @packageDocumentation
 */

import type * as HashMap from "effect/HashMap"
import type * as HashSet from "effect/HashSet"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { LinkField } from "./DocumentType.schema.ts"

/**
 * A path from the repository's root, the root itself written .
 *
 * **Details**
 *
 * A path from the repository's root: never empty, the root itself written `.`.
 *
 * @see {@link RootPath.Encoded} for the root path supplied as a string
 * @category models
 */
export const RootPath = S.NonEmptyString.pipe(
  $I.annotate("RootPath", { description: "A path from the repository's root, the root itself written ." })
)

export type RootPath = typeof RootPath.Type

export declare namespace RootPath {
  /**
   * The encoded value of `RootPath`, written out.
   *
   * @see {@link RootPath} for the schema that checks the root path supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A line of a file, counted from 1 at its top
 *
 * @see {@link FileLine.Encoded} for the file line supplied as a number
 * @category models
 */
export const FileLine = S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
  $I.annotate("FileLine", { description: "A line of a file, counted from 1 at its top" })
)

export type FileLine = typeof FileLine.Type

export declare namespace FileLine {
  /**
   * The encoded value of `FileLine`, written out.
   *
   * @see {@link FileLine} for the schema that checks the file line supplied as a number
   * @category models
   */
  export type Encoded = number
}

const fileKey = RootPath.pipe(S.annotateKey({ description: "The document, from the repository's root" }))

const lineKey = FileLine.pipe(S.annotateKey({ description: "The line, counted from 1 at the top of the file" }))

/**
 * The key of a count the corpus reader reports, with what it counts as `description`.
 *
 * @category constructors
 */
export const countKey = (description: string) =>
  S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))

/**
 * The fields of what the corpus reader finds in one document: a frontmatter block that is no YAML mapping, a link to
 * a path where nothing is, and a document it could not read.
 *
 * @category models
 */
export const documentFindingFields = () => ({
  Unparsed: {
    file: fileKey,
    line: lineKey,
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why the block is no YAML mapping" }))
  },
  Missing: {
    file: fileKey,
    line: lineKey,
    written: S.NonEmptyString.pipe(S.annotateKey({ description: "The link's destination as written" }))
  },
  Unread: {
    file: fileKey,
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why it could not be read" }))
  }
})
const anchorKey = S.Option(S.NonEmptyString).pipe(
  S.annotateKey({ description: "What follows the link's #, when it names a part of its target" })
)

/**
 * A folder whose Markdown files are documents of the corpus
 *
 * **Details**
 *
 * All four folders contribute to the same graph, so a link can cross folder boundaries.
 *
 * decision: the-folders-are-joined-where-they-are
 *
 * @see {@link CorpusFolder.Encoded} for the input alternatives including `"docs"` and `"goals"`
 * @category models
 */
// literal-case: the names of the repository's document folders
export const CorpusFolder = LiteralKit(["docs", "goals", "explorations", "decisions"]).pipe(
  $I.annotate("CorpusFolder", { description: "A folder whose Markdown files are documents of the corpus" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type CorpusFolder = typeof CorpusFolder.Type

export declare namespace CorpusFolder {
  /**
   * `CorpusFolder` encodes as `"docs"`, `"goals"`, `"explorations"`, or `"decisions"`.
   *
   * @see {@link CorpusFolder} for the schema that distinguishes the cases including `"docs"` and `"goals"`
   * @category models
   */
  export type Encoded = "docs" | "goals" | "explorations" | "decisions"
}

/**
 * Nothing, one value or a list, where a mapping was wanted
 *
 * **Details**
 *
 * What a frontmatter block holds when YAML reads it as something other than a mapping: nothing, one value, or a list.
 *
 * @see {@link FrontmatterHolds.Encoded} for the input alternatives including `"Empty"` and `"Scalar"`
 * @see {@link Frontmatter} for how the reader reports a block that is not a mapping
 * @category models
 */
export const FrontmatterHolds = LiteralKit(["Empty", "Scalar", "List"]).pipe(
  $I.annotate("FrontmatterHolds", { description: "Nothing, one value or a list, where a mapping was wanted" }),
  withStatics((schema) => ({
    holdsSentence: schema.match({
      Empty: () => "it is empty",
      Scalar: () => "YAML reads it as one value",
      List: () => "YAML reads it as a list"
    })
  }))
)

export type FrontmatterHolds = typeof FrontmatterHolds.Type

export declare namespace FrontmatterHolds {
  /**
   * The encoded value of `FrontmatterHolds`, written out.
   *
   * @see {@link FrontmatterHolds} for the schema that distinguishes the cases including `"Empty"` and `"Scalar"`
   * @category models
   */
  export type Encoded = "Empty" | "Scalar" | "List"
}

/**
 * A document's frontmatter as YAML reads it
 *
 * **Details**
 *
 * A document's frontmatter as YAML reads it: none (the file does not open with `---`), a mapping, a block YAML reads as
 * no mapping, or one it cannot read at all (an unclosed block among them). A mapping keeps its values as the parser gave
 * them, for a schema of the document's type to decode, and the line of each top-level key.
 *
 * @see {@link Frontmatter.Encoded} for the input alternatives including `Absent.Encoded` and `Mapping.Encoded`
 * @see {@link FileLine} for the line numbers recorded for top-level keys
 * @see {@link FrontmatterHolds} for what YAML can contain instead of a mapping
 * @category models
 */
export const Frontmatter = S.TaggedUnion({
  Absent: {},
  Mapping: {
    fields: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "Each top-level key with its value as the YAML parser gave it" })
    ),
    itemLines: S.Record(S.String, S.Array(FileLine)).pipe(
      S.annotateKey({ description: "The line of each sequence entry" })
    ),
    keys: S.Record(S.String, FileLine).pipe(
      S.annotateKey({ description: "The line of each top-level key in the file" })
    )
  },
  NotMapping: {
    line: lineKey,
    holds: FrontmatterHolds.pipe(S.annotateKey({ description: "What YAML read the block as" }))
  },
  Unparsed: {
    line: lineKey,
    reason: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Why the block is no YAML mapping: the parser's words, or a key that is not text" })
    )
  }
}).pipe($I.annotate("CorpusFrontmatter", { description: "A document's frontmatter as YAML reads it" }))

export type Frontmatter = typeof Frontmatter.Type

export declare namespace Frontmatter {
  /**
   * Narrows `Frontmatter` to records whose `_tag` is `"Absent"`.
   *
   * @category models
   */
  export type Absent = Extract<Frontmatter, { readonly _tag: "Absent" }>
  /**
   * The wire representation of the `Absent` case of `Frontmatter` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Absent {
    /**
     * The `Absent` case of `Frontmatter` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Absent"
    }
  }
  /**
   * Narrows `Frontmatter` to records whose `_tag` is `"Mapping"`.
   *
   * @category models
   */
  export type Mapping = Extract<Frontmatter, { readonly _tag: "Mapping" }>
  /**
   * The wire representation of the `Mapping` case of `Frontmatter` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Mapping {
    /**
     * The `Mapping` case of `Frontmatter` in its serialized form, with `fields`, `itemLines`, `keys`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Mapping"
      readonly fields: { readonly [key: string]: unknown }
      readonly itemLines: { readonly [key: string]: ReadonlyArray<number> }
      readonly keys: { readonly [key: string]: number }
    }
  }
  /**
   * Narrows `Frontmatter` to records whose `_tag` is `"NotMapping"`.
   *
   * @category models
   */
  export type NotMapping = Extract<Frontmatter, { readonly _tag: "NotMapping" }>
  /**
   * The wire representation of the `NotMapping` case of `Frontmatter` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotMapping {
    /**
     * The `NotMapping` case of `Frontmatter` in its serialized form, with `line`, `holds`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotMapping"
      readonly line: number
      readonly holds: FrontmatterHolds.Encoded
    }
  }
  /**
   * Narrows `Frontmatter` to records whose `_tag` is `"Unparsed"`.
   *
   * @category models
   */
  export type Unparsed = Extract<Frontmatter, { readonly _tag: "Unparsed" }>
  /**
   * The wire representation of the `Unparsed` case of `Frontmatter` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unparsed {
    /**
     * The `Unparsed` case of `Frontmatter` in its serialized form, with `line`, `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unparsed"
      readonly line: number
      readonly reason: string
    }
  }
  /**
   * The encoded form accepted by the `Frontmatter` schema.
   *
   * @see {@link Frontmatter} for the schema that distinguishes the cases including `Absent.Encoded` and `Mapping.Encoded`
   * @category models
   */
  export type Encoded = Absent.Encoded | Mapping.Encoded | NotMapping.Encoded | Unparsed.Encoded
}

/**
 * A document's text after its frontmatter, and where it starts
 *
 * **Details**
 *
 * The body of a document: its text after the frontmatter, and the line of the file it starts on.
 *
 * @see {@link Body.Encoded} for the `first` and `text` fields
 * @category models
 */
export class Body extends S.Opaque<Body, { readonly brand: unique symbol }>()(
  S.Struct({
    first: lineKey,
    text: S.String.pipe(
      S.annotateKey({ description: "The text after the frontmatter, the whole file when it has none" })
    )
  }).pipe($I.annotate("Body", { description: "A document's text after its frontmatter, and where it starts" }))
) {}

export declare namespace Body {
  /**
   * The encoded value of `Body`, written out.
   *
   * @see {@link Body} for the schema that checks the `first` and `text` fields
   * @category models
   */
  export interface Encoded {
    readonly first: number
    readonly text: string
  }
}

/**
 * A link's destination as the body writes it
 *
 * **Details**
 *
 * A link as its body writes it: the destination between the parentheses (or the angle brackets of an autolink), and
 * the line it is on.
 *
 * @see {@link WrittenLink.Encoded} for the `line` and `destination` fields
 * @category models
 */
export class WrittenLink extends S.Opaque<WrittenLink, { readonly brand: unique symbol }>()(
  S.Struct({
    line: lineKey,
    destination: S.String.pipe(S.annotateKey({ description: "The destination as written, escapes undone" }))
  }).pipe($I.annotate("WrittenLink", { description: "A link's destination as the body writes it" }))
) {}

export declare namespace WrittenLink {
  /**
   * The encoded value of `WrittenLink`, written out.
   *
   * @see {@link WrittenLink} for the schema that checks the `line` and `destination` fields
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly destination: string
  }
}

/**
 * A heading of a body, outside code
 *
 * **Details**
 *
 * A heading as a body writes it, outside code, a quote and a list item: an ATX heading (`#` to `######`) or a setext one
 * (words underlined with `=` or `-`), its level, its words with any closing run of `#` taken off, and the line it starts
 * on. OKF 0.3 reads a reserved file by its headings: an `index.md` has a section under one, a `log.md` a date for each.
 *
 * @see {@link WrittenHeading.Encoded} for fields such as `line` and `level`
 * @category models
 */
export class WrittenHeading extends S.Opaque<WrittenHeading, { readonly brand: unique symbol }>()(
  S.Struct({
    line: lineKey,
    level: S.Int.check(S.isBetween({ minimum: 1, maximum: 6 })).pipe(
      S.annotateKey({ description: "How many # open it, from 1 to 6" })
    ),
    text: S.String.pipe(S.annotateKey({ description: "Its words, trimmed, a closing run of # taken off" }))
  }).pipe($I.annotate("WrittenHeading", { description: "A heading of a body, outside code" }))
) {}

export declare namespace WrittenHeading {
  /**
   * The encoded value of `WrittenHeading`, written out.
   *
   * @see {@link WrittenHeading} for the schema that checks fields such as `line` and `level`
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly level: number
    readonly text: string
  }
}

/**
 * The links and the headings a body writes outside code
 *
 * **Details**
 *
 * What a body writes outside code: every link, each with the line its destination is on, and every heading of the
 * body's own, each with the line it starts on, both in the order written.
 *
 * @see {@link ReadBody.Encoded} for the `links` and `headings` fields
 * @category models
 */
export class ReadBody extends S.Opaque<ReadBody, { readonly brand: unique symbol }>()(
  S.Struct({
    links: S.Array(WrittenLink).pipe(S.annotateKey({ description: "Its links outside code, in the order written" })),
    headings: S.Array(WrittenHeading).pipe(
      S.annotateKey({ description: "Its headings outside code, a quote and a list item, in the order written" })
    )
  }).pipe($I.annotate("ReadBody", { description: "The links and the headings a body writes outside code" }))
) {}

export declare namespace ReadBody {
  /**
   * The encoded value of `ReadBody`, written out.
   *
   * @see {@link ReadBody} for the schema that checks the `links` and `headings` fields
   * @category models
   */
  export interface Encoded {
    readonly links: ReadonlyArray<WrittenLink.Encoded>
    readonly headings: ReadonlyArray<WrittenHeading.Encoded>
  }
}

/**
 * The paths a link may name, and the documents among them
 *
 * **Details**
 *
 * The paths a link may name: every file git would commit and every folder above one, and the documents of the corpus
 * among the files.
 *
 * @see {@link KnownPaths.Encoded} for the `files` and `documents` fields
 * @category models
 */
export class KnownPaths extends S.Opaque<KnownPaths, { readonly brand: unique symbol }>()(
  S.Struct({
    files: S.HashSet(RootPath).pipe(
      S.annotateKey({ description: "Every file and every folder above one, from the root" })
    ),
    documents: S.HashSet(RootPath).pipe(S.annotateKey({ description: "The documents of the corpus, from the root" }))
  }).pipe($I.annotate("KnownPaths", { description: "The paths a link may name, and the documents among them" }))
) {}

export declare namespace KnownPaths {
  /**
   * The encoded value of `KnownPaths`, written out.
   *
   * @see {@link KnownPaths} for the schema that checks the `files` and `documents` fields
   * @category models
   */
  export interface Encoded {
    readonly files: HashSet.HashSet<string>
    readonly documents: HashSet.HashSet<string>
  }
}

/**
 * What a link points at, resolved
 *
 * **Details**
 *
 * What a link points at, resolved against the file that holds it: a document of the corpus, another file or folder of
 * the repository, a path where nothing is, or an address outside the repository.
 *
 * @see {@link LinkTarget.Encoded} for the input alternatives including `Document.Encoded` and `File.Encoded`
 * @category models
 */
export const LinkTarget = S.TaggedUnion({
  Document: {
    path: fileKey,
    anchor: anchorKey
  },
  File: {
    path: RootPath.pipe(
      S.annotateKey({ description: "The file or folder, from the repository's root; . is the root" })
    ),
    anchor: anchorKey
  },
  Missing: {
    path: RootPath.pipe(
      S.annotateKey({ description: "Where the link leads, from the repository's root; as written when it leaves it" })
    ),
    anchor: anchorKey
  },
  External: {
    url: S.NonEmptyString.pipe(S.annotateKey({ description: "The address, with its scheme" }))
  }
}).pipe($I.annotate("LinkTarget", { description: "What a link points at, resolved" }))

export type LinkTarget = typeof LinkTarget.Type

export declare namespace LinkTarget {
  /**
   * Narrows `LinkTarget` to records whose `_tag` is `"Document"`.
   *
   * @category models
   */
  export type Document = Extract<LinkTarget, { readonly _tag: "Document" }>
  /**
   * The wire representation of the `Document` case of `LinkTarget` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Document {
    /**
     * The `Document` case of `LinkTarget` in its serialized form, with `path`, `anchor`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Document"
      readonly path: string
      readonly anchor: O.Option<string>
    }
  }
  /**
   * Narrows `LinkTarget` to records whose `_tag` is `"File"`.
   *
   * @category models
   */
  export type File = Extract<LinkTarget, { readonly _tag: "File" }>
  /**
   * The wire representation of the `File` case of `LinkTarget` is available as `Encoded`.
   *
   * @category models
   */
  export namespace File {
    /**
     * The `File` case of `LinkTarget` in its serialized form, with `path`, `anchor`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "File"
      readonly path: string
      readonly anchor: O.Option<string>
    }
  }
  /**
   * Narrows `LinkTarget` to records whose `_tag` is `"Missing"`.
   *
   * @category models
   */
  export type Missing = Extract<LinkTarget, { readonly _tag: "Missing" }>
  /**
   * The wire representation of the `Missing` case of `LinkTarget` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The `Missing` case of `LinkTarget` in its serialized form, with `path`, `anchor`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
      readonly path: string
      readonly anchor: O.Option<string>
    }
  }
  /**
   * Narrows `LinkTarget` to records whose `_tag` is `"External"`. Read the decoded payload from `url`.
   *
   * @category models
   */
  export type External = Extract<LinkTarget, { readonly _tag: "External" }>
  /**
   * The wire representation of the `External` case of `LinkTarget` is available as `Encoded`.
   *
   * @category models
   */
  export namespace External {
    /**
     * The `External` case of `LinkTarget` in its serialized form, with `url`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "External"
      readonly url: string
    }
  }
  /**
   * The encoded form accepted by the `LinkTarget` schema.
   *
   * @see {@link LinkTarget} for the schema that distinguishes the cases including `Document.Encoded` and `File.Encoded`
   * @category models
   */
  export type Encoded = Document.Encoded | File.Encoded | Missing.Encoded | External.Encoded
}

/**
 * A link of a document's body, resolved
 *
 * **Details**
 *
 * A link of a document's body: where it is written, what it says, and what it points at.
 *
 * @see {@link BodyLink.Encoded} for fields such as `line` and `written`
 * @category models
 */
export class BodyLink extends S.Opaque<BodyLink, { readonly brand: unique symbol }>()(
  S.Struct({
    line: lineKey,
    written: S.String.pipe(
      S.annotateKey({
        description: "The destination as written; empty for `[text]()`, which points at its own document"
      })
    ),
    target: LinkTarget.pipe(S.annotateKey({ description: "What it points at, resolved against its file" }))
  }).pipe($I.annotate("BodyLink", { description: "A link of a document's body, resolved" }))
) {}

export declare namespace BodyLink {
  /**
   * The encoded value of `BodyLink`, written out.
   *
   * @see {@link BodyLink} for the schema that checks fields such as `line` and `written`
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly written: string
    readonly target: LinkTarget.Encoded
  }
}

/**
 * One document of the corpus, read
 *
 * **Details**
 *
 * One document of the corpus: its path, its folder, its `type` when its frontmatter names one in words, its
 * frontmatter, and the links and headings of its body.
 *
 * @see {@link Document.Encoded} for fields such as `path` and `folder`
 * @category models
 */
export class Document extends S.Opaque<Document, { readonly brand: unique symbol }>()(
  S.Struct({
    path: fileKey,
    folder: CorpusFolder.pipe(S.annotateKey({ description: "The folder of the corpus it is in" })),
    type: S.Option(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Its frontmatter's `type`, when that is a mapping whose `type` is text in words" })
    ),
    frontmatter: Frontmatter.pipe(S.annotateKey({ description: "Its frontmatter as YAML reads it" })),
    links: S.Array(BodyLink).pipe(S.annotateKey({ description: "The links of its body, in the order written" })),
    steps: S.Record(S.String, S.NonEmptyArray(FileLine)).pipe(
      S.annotateKey({ description: "The numbered rows of a plan by first cell" })
    ),
    headings: S.Array(WrittenHeading).pipe(
      S.annotateKey({ description: "The headings of its body, outside code, in the order written" })
    )
  }).pipe($I.annotate("Document", { description: "One document of the corpus, read" }))
) {}

export declare namespace Document {
  /**
   * The encoded value of `Document`, written out.
   *
   * @see {@link Document} for the schema that checks fields such as `path` and `folder`
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly folder: CorpusFolder.Encoded
    readonly type: O.Option<string>
    readonly frontmatter: Frontmatter.Encoded
    readonly steps: { readonly [key: string]: readonly [number, ...ReadonlyArray<number>] }
    readonly links: ReadonlyArray<BodyLink.Encoded>
    readonly headings: ReadonlyArray<WrittenHeading.Encoded>
  }
}

/**
 * The target of a link field or its refusal
 *
 * **Details**
 *
 * The outcome of resolving a written field value against the corpus.
 *
 * Each outcome as written.
 *
 * @see {@link FieldTarget.Encoded} for the input alternatives including `Resolved.Encoded` and `Missing.Encoded`
 * @category models
 */
export const FieldTarget = S.TaggedUnion({
  Resolved: {
    path: fileKey,
    part: anchorKey,
    line: S.Option(FileLine).pipe(S.annotateKey({ description: "The numbered plan row, when named" }))
  },
  Missing: { reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why the identifier cannot be resolved" })) },
  WrongKind: { reason: S.NonEmptyString.pipe(S.annotateKey({ description: "The kind the field actually names" })) },
  Ambiguous: { reason: S.NonEmptyString.pipe(S.annotateKey({ description: "The rows sharing a step number" })) },
  Legacy: { reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why the frozen value stays a finding" })) }
}).pipe($I.annotate("FieldTarget", { description: "The target of a link field or its refusal" }))

export type FieldTarget = typeof FieldTarget.Type

export declare namespace FieldTarget {
  /**
   * Narrows `FieldTarget` to records whose `_tag` is `"Resolved"`.
   *
   * @category models
   */
  export type Resolved = Extract<FieldTarget, { readonly _tag: "Resolved" }>
  /**
   * The wire representation of the `Resolved` case of `FieldTarget` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Resolved {
    /**
     * The `Resolved` case of `FieldTarget` in its serialized form, with `path`, `part`, `line`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Resolved"
      readonly path: string
      readonly part: O.Option<string>
      readonly line: O.Option<number>
    }
  }
  /**
   * Narrows `FieldTarget` to records whose `_tag` is `"Missing"`. Read the decoded payload from `reason`.
   *
   * @category models
   */
  export type Missing = Extract<FieldTarget, { readonly _tag: "Missing" }>
  /**
   * The wire representation of the `Missing` case of `FieldTarget` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The `Missing` case of `FieldTarget` in its serialized form, with `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
      readonly reason: string
    }
  }
  /**
   * Narrows `FieldTarget` to records whose `_tag` is `"WrongKind"`. Read the decoded payload from `reason`.
   *
   * @category models
   */
  export type WrongKind = Extract<FieldTarget, { readonly _tag: "WrongKind" }>
  /**
   * The wire representation of the `WrongKind` case of `FieldTarget` is available as `Encoded`.
   *
   * @category models
   */
  export namespace WrongKind {
    /**
     * The `WrongKind` case of `FieldTarget` in its serialized form, with `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WrongKind"
      readonly reason: string
    }
  }
  /**
   * Narrows `FieldTarget` to records whose `_tag` is `"Legacy"`. Read the decoded payload from `reason`.
   *
   * @category models
   */
  export type Legacy = Extract<FieldTarget, { readonly _tag: "Legacy" }>
  /**
   * The wire representation of the `Legacy` case of `FieldTarget` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Legacy {
    /**
     * The `Legacy` case of `FieldTarget` in its serialized form, with `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Legacy"
      readonly reason: string
    }
  }
  /**
   * Narrows `FieldTarget` to records whose `_tag` is `"Ambiguous"`. Read the decoded payload from `reason`.
   *
   * @category models
   */
  export type Ambiguous = Extract<FieldTarget, { readonly _tag: "Ambiguous" }>
  /**
   * The wire representation of the `Ambiguous` case of `FieldTarget` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Ambiguous {
    /**
     * The `Ambiguous` case of `FieldTarget` in its serialized form, with `reason`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ambiguous"
      readonly reason: string
    }
  }
  /**
   * The encoded form accepted by the `FieldTarget` schema.
   *
   * @see {@link FieldTarget} for the schema that distinguishes the cases including `Resolved.Encoded` and `Missing.Encoded`
   * @category models
   */
  export type Encoded = Resolved.Encoded | Missing.Encoded | WrongKind.Encoded | Legacy.Encoded | Ambiguous.Encoded
}

/**
 * One document pointing at another
 *
 * **Details**
 *
 * A body link between documents or a typed field with its resolution outcome.
 *
 * @see {@link Edge.Encoded} for the input alternatives `Body.Encoded` and `Field.Encoded`
 * @category models
 */
export const Edge = S.TaggedUnion({
  Field: {
    from: fileKey,
    line: lineKey,
    field: LinkField.pipe(S.annotateKey({ description: "The frontmatter key" })),
    written: S.String.pipe(S.annotateKey({ description: "The value as written" })),
    target: FieldTarget.pipe(S.annotateKey({ description: "The result of resolving the identifier" }))
  },
  Body: {
    from: fileKey,
    to: RootPath.pipe(S.annotateKey({ description: "The document it points at, from the repository's root" })),
    line: lineKey,
    anchor: anchorKey
  }
}).pipe(
  $I.annotate("Edge", { description: "One document pointing at another" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type Edge = typeof Edge.Type

export declare namespace Edge {
  /**
   * Narrows `Edge` to records whose `_tag` is `"Body"`.
   *
   * @category models
   */
  export type Body = Extract<Edge, { readonly _tag: "Body" }>
  /**
   * The wire representation of the `Body` case of `Edge` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Body {
    /**
     * The `Body` case of `Edge` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Body"
      readonly from: string
      readonly to: string
      readonly line: number
      readonly anchor: O.Option<string>
    }
  }
  /**
   * Narrows `Edge` to records whose `_tag` is `"Field"`.
   *
   * @category models
   */
  export type Field = Extract<Edge, { readonly _tag: "Field" }>
  /**
   * The wire representation of the `Field` case of `Edge` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Field {
    /**
     * The `Field` case of `Edge` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Field"
      readonly from: string
      readonly line: number
      readonly field: LinkField.Encoded
      readonly written: string
      readonly target: FieldTarget.Encoded
    }
  }
  /**
   * The encoded form accepted by the `Edge` schema.
   *
   * @see {@link Edge} for the schema that distinguishes the cases `Body.Encoded` and `Field.Encoded`
   * @category models
   */
  export type Encoded = Body.Encoded | Field.Encoded
}

/**
 * A document of the corpus that could not be read
 *
 * **Details**
 *
 * A document git lists that could not be read (a link to nothing, say, or to a folder): its path and the reason.
 *
 * @see {@link UnreadDocument.Encoded} for the `path` and `reason` fields
 * @category models
 */
export class UnreadDocument extends S.Opaque<UnreadDocument, { readonly brand: unique symbol }>()(
  S.Struct({
    path: fileKey,
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why it could not be read" }))
  }).pipe($I.annotate("UnreadDocument", { description: "A document of the corpus that could not be read" }))
) {}

export declare namespace UnreadDocument {
  /**
   * The encoded value of `UnreadDocument`, written out.
   *
   * @see {@link UnreadDocument} for the schema that checks the `path` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly reason: string
  }
}

/**
 * The corpus: its documents and the edges between them
 *
 * **Details**
 *
 * The corpus as a graph: every document by its path, every edge between two of them, and the documents that could not
 * be read. A question of the documents is a function of this value.
 *
 * @see {@link DocumentGraph.Encoded} for fields such as `documents` and `edges`
 * @category models
 */
export class DocumentGraph extends S.Opaque<DocumentGraph, { readonly brand: unique symbol }>()(
  S.Struct({
    documents: S.HashMap(RootPath, Document).pipe(S.annotateKey({ description: "Every document, by its path" })),
    edges: S.Array(Edge).pipe(S.annotateKey({ description: "Every edge, by document and then by line" })),
    unread: S.Array(UnreadDocument).pipe(
      S.annotateKey({ description: "Each document git lists that could not be read, by its path" })
    )
  }).pipe($I.annotate("DocumentGraph", { description: "The corpus: its documents and the edges between them" }))
) {}

export declare namespace DocumentGraph {
  /**
   * The encoded value of `DocumentGraph`, written out.
   *
   * @see {@link DocumentGraph} for the schema that checks fields such as `documents` and `edges`
   * @category models
   */
  export interface Encoded {
    readonly documents: HashMap.HashMap<string, Document.Encoded>
    readonly edges: ReadonlyArray<Edge.Encoded>
    readonly unread: ReadonlyArray<UnreadDocument.Encoded>
  }
}
