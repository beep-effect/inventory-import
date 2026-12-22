/**
 * Managed-section identities and content: section keys, ids, sections and
 * sections placed at a position in a document.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { CommentStyle } from "./CommentStyle.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The case-sensitive name of a managed section, rendered verbatim in its markers.
 *
 * **Details**
 *
 * Keys are **case-sensitive** and rendered verbatim: the key a consumer
 * declares is the key the marker carries. A file already containing
 * `SAVVY-LINT` markers is managed by declaring the key `"SAVVY-LINT"`.
 *
 * The character set is bounded so a key can always be read back out of a
 * marker unambiguously — whitespace in particular would make the scanner's
 * key capture ambiguous against the marker phrase that follows it.
 *
 * This is a checked string rather than a branded one **deliberately**: a
 * brand would force every call site through a decode step to spell
 * `SectionId.make({ key: "example-tool", … })`, and the validation a brand
 * would carry is already enforced by the check at construction.
 *
 * **Example** (Validate a case-sensitive marker key)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { SectionKey } from "@beep/managed-section/Section"
 *
 * S.is(SectionKey)("SAVVY-LINT") // => true
 * S.is(SectionKey)("two words") // => false
 * ```
 *
 * @see {@link SectionKey.Encoded} for the section key supplied as a string
 * @category models
 */
export const SectionKey = S.String.check(
  S.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]*$/u, {
    description:
      "A section key starts with an ASCII letter or digit and continues with letters, digits, dots, underscores, or hyphens.",
    message:
      "Expected a section key starting with a letter or digit and containing only letters, digits, '.', '_', or '-'."
  })
).pipe(
  $I.annotate("SectionKey", {
    description: "The case-sensitive name of a managed section, rendered verbatim in its markers."
  })
)

export type SectionKey = typeof SectionKey.Type

export declare namespace SectionKey {
  /**
   * `SectionKey` as it is encoded.
   *
   * @see {@link SectionKey} for the schema that checks the section key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * What identifies a managed section inside a document: its key and the comment style its markers are written in.
 *
 * **Gotchas**
 *
 * `commentStyle` is **required, with no default**. A defaulted style is how a
 * caller who forgets the argument writes `#` markers into a TypeScript file —
 * a syntax error in the user's own source, produced silently by an omission.
 *
 * **Example** (Create a named section with hash markers)
 *
 * ```ts
 * import { CommentStyle } from "@beep/managed-section/CommentStyle"
 * import { SectionId } from "@beep/managed-section/Section"
 *
 * const ToolSection = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
 * const block = ToolSection.section("echo hello")
 * block.content // => "echo hello"
 * ```
 *
 * @see {@link SectionId.Encoded} for the `key` and `commentStyle` fields
 * @category models
 */
export class SectionId extends S.Class<SectionId, { readonly brand: unique symbol }>($I.id("SectionId"))(
  {
    /**
     * The section's name, exactly as it appears in the markers.
     */
    key: SectionKey.pipe(S.annotateKey({ description: "The section's name, exactly as it appears in the markers." })),
    /**
     * How this section's markers are commented out.
     */
    commentStyle: CommentStyle.pipe(S.annotateKey({ description: "How this section's markers are commented out." }))
  },
  {
    description:
      "What identifies a managed section inside a document: its key and the comment style its markers are written in."
  }
) {
  /**
   * Decodes an unknown input into a `SectionId` `Result`.
   *
   * **Example** (Decode an unknown section identity)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { SectionId } from "@beep/managed-section/Section"
   *
   * Result.isFailure(SectionId.decodeUnknownResult({ key: "tool" })) // => true
   * ```
   *
   * @category converting
   */
  static readonly decodeUnknownResult = S.decodeUnknownResult(SectionId)

  /**
   * Pair this identity with the content a tool wants inside it.
   *
   * **Details**
   *
   * `attributes` become `name="value"` pairs on the section's BEGIN marker,
   * emitted in the record's insertion order. They are metadata, not identity:
   * see {@link Section} for the grammar and the equality rules.
   *
   * **Example** (Attach marker metadata to content)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   *
   * const id = SectionId.make({ key: "tool", commentStyle: CommentStyle.hash })
   * id.section("echo hello", { origin: "ci" }).attributes.origin // => "ci"
   * ```
   *
   * @category constructors
   */
  section(...args: readonly [content: string, attributes?: R.ReadonlyRecord<string, string>]): Section {
    const [content, attributes] = args
    return O.match(O.fromUndefinedOr(attributes), {
      onNone: () => Section.make({ key: this.key, commentStyle: this.commentStyle, content }),
      onSome: (attrs) => Section.make({ key: this.key, commentStyle: this.commentStyle, content, attributes: attrs })
    })
  }
}

export declare namespace SectionId {
  /**
   * `SectionId` as it is encoded.
   *
   * @see {@link SectionId} for the schema that checks the `key` and `commentStyle` fields
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly commentStyle: CommentStyle.Encoded
  }
}

/**
 * A managed section: an identity plus the content its owner wants between the markers.
 *
 * **Details**
 *
 * Equality is **structural and whitespace-significant**: a template change that
 * alters only indentation is a real change and reaches the file. The one
 * normalization this package applies is to line endings, and it happens at
 * parse time rather than inside equality, so `Equal.equals` stays honest for
 * a consumer comparing two sections directly.
 *
 * `attributes` are `name="value"` pairs carried on the BEGIN marker — metadata
 * a tool wants readable from the marker line itself, without opening the
 * content. They **participate in equality** (an attribute change is real
 * drift) but **never in identity**: the section a marker names is decided by
 * key and comment style alone, so changing an attribute updates a block in
 * place rather than orphaning it. Equality over attributes is record equality
 * — order-insensitive, so two sections carrying the same pairs in different
 * insertion orders compare equal — while an actual rewrite renders the pairs
 * in the record's insertion order. Omitting the field and passing `{}` are
 * the same section: the constructor defaults to an empty record.
 *
 * Attribute names must match `[A-Za-z][A-Za-z0-9_-]*` and values may not
 * contain `"` or a line break; violations fail typed at render, not here, so
 * runtime data can never turn construction into a defect.
 *
 * **Example** (Construct a section with empty metadata)
 *
 * ```ts
 * import * as R from "effect/Record"
 * import { CommentStyle } from "@beep/managed-section/CommentStyle"
 * import { Section } from "@beep/managed-section/Section"
 *
 * const section = Section.make({ key: "tool", commentStyle: CommentStyle.hash, content: "echo hello" })
 * R.isEmptyReadonlyRecord(section.attributes) // => true
 * ```
 *
 * @see {@link Section.Encoded} for fields such as `key` and `commentStyle`
 * @see {@link SectionId} for how the key and comment style identify a section
 * @category models
 */
export class Section extends S.Class<Section, { readonly brand: unique symbol }>($I.id("Section"))(
  {
    /**
     * The section's name, exactly as it appears in the markers.
     */
    key: SectionKey.pipe(S.annotateKey({ description: "The section's name, exactly as it appears in the markers." })),
    /**
     * How this section's markers are commented out.
     */
    commentStyle: CommentStyle.pipe(S.annotateKey({ description: "How this section's markers are commented out." })),
    /**
     * Everything between the markers, exclusive of the boundary line breaks.
     */
    content: S.String.pipe(
      S.annotateKey({
        description: "Everything between the markers, exclusive of the boundary line breaks."
      })
    ),
    /**
     * The BEGIN marker's `name="value"` pairs. Empty when the marker carries none.
     */
    attributes: S.Record(S.String, S.String).pipe(
      S.withConstructorDefault(Effect.succeed({})),
      S.annotateKey({
        description: 'The BEGIN marker\'s `name="value"` pairs. Empty when the marker carries none.'
      })
    )
  },
  {
    description: "A managed section: an identity plus the content its owner wants between the markers."
  }
) {
  /**
   * Structural equivalence over two managed sections.
   *
   * **Example** (Compare two sections)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { Section } from "@beep/managed-section/Section"
   *
   * const a = Section.make({ key: "tool", commentStyle: CommentStyle.hash, content: "echo" })
   * const b = Section.make({ key: "tool", commentStyle: CommentStyle.hash, content: "echo" })
   * Section.equivalence(a, b) // => true
   * ```
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(Section)

  /**
   * This section's identity, without its content.
   *
   * **Example** (Recover the section identity)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { Section } from "@beep/managed-section/Section"
   *
   * const section = Section.make({ key: "tool", commentStyle: CommentStyle.hash, content: "echo hello" })
   * section.id.key // => "tool"
   * ```
   *
   * @category getters
   */
  get id(): SectionId {
    return SectionId.make({ key: this.key, commentStyle: this.commentStyle })
  }

  /**
   * The same section carrying different content. Attributes are preserved.
   *
   * **Example** (Replace content while preserving metadata)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   *
   * const id = SectionId.make({ key: "tool", commentStyle: CommentStyle.hash })
   * const updated = id.section("old", { origin: "ci" }).withContent("new")
   * updated.content // => "new"
   * updated.attributes.origin // => "ci"
   * ```
   *
   * @category combinators
   */
  withContent(content: string): Section {
    return Section.make({ key: this.key, commentStyle: this.commentStyle, content, attributes: this.attributes })
  }
}

export declare namespace Section {
  /**
   * `Section` as it is encoded.
   *
   * @see {@link Section} for the schema that checks fields such as `key` and `commentStyle`
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly commentStyle: CommentStyle.Encoded
    readonly content: string
    readonly attributes: { readonly [x: string]: string }
  }
}

/**
 * A managed section as found in a document, carrying the span it occupies.
 *
 * **Details**
 *
 * `start` and `end` bound the **whole** block, from the first character of
 * the begin marker to one past the last character of the end marker, so
 * `text.slice(start, end)` is exactly the block as written. `line` is 1-based
 * and points at the begin marker, which is what a diagnostic needs.
 *
 * **Example** (Inspect a parsed block span)
 *
 * ```ts
 * import { CommentStyle } from "@beep/managed-section/CommentStyle"
 * import { PlacedSection, SectionId } from "@beep/managed-section/Section"
 *
 * const id = SectionId.make({ key: "tool", commentStyle: CommentStyle.hash })
 * const placed = PlacedSection.make({ section: id.section("echo hello"), start: 0, end: 80, line: 1 })
 * placed.end - placed.start // => 80
 * placed.line // => 1
 * ```
 *
 * @see {@link PlacedSection.Encoded} for fields such as `section` and `start`
 * @category models
 */
export class PlacedSection extends S.Opaque<PlacedSection, { readonly brand: unique symbol }>()(
  S.Struct({
    /**
     * The section, with line endings already normalized to `\n`.
     */
    section: Section.pipe(
      S.annotateKey({
        description: "The section, with line endings already normalized to `\\n`."
      })
    ),
    /**
     * Offset of the begin marker's first character.
     */
    start: S.Finite.pipe(S.annotateKey({ description: "Offset of the begin marker's first character." })),
    /**
     * Offset one past the end marker's last character.
     */
    end: S.Finite.pipe(S.annotateKey({ description: "Offset one past the end marker's last character." })),
    /**
     * 1-based line of the begin marker.
     */
    line: S.Finite.pipe(S.annotateKey({ description: "1-based line of the begin marker." }))
  }).pipe(
    $I.annotate("PlacedSection", {
      description: "A managed section as found in a document, carrying the span it occupies."
    })
  )
) {}

export declare namespace PlacedSection {
  /**
   * `PlacedSection` as it is encoded.
   *
   * @see {@link PlacedSection} for the schema that checks fields such as `section` and `start`
   * @category models
   */
  export interface Encoded {
    readonly section: Section.Encoded
    readonly start: number
    readonly end: number
    readonly line: number
  }
}
