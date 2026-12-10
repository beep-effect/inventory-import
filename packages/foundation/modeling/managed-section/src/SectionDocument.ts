/**
 * The pure string-to-string core of managed sections: parsing a document
 * into sections, reconciling desired sections, and the parse error.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Section, SectionId } from "./Section.schema.ts"
import { PlacedSection } from "./Section.schema.ts"
import type { SectionRenderError } from "./SectionDialect.ts"
import { Eol, SectionDialect } from "./SectionDialect.ts"
import { CheckOutcome, SectionReconciliation } from "./SectionOutcome.ts"
import { $I } from "./internal/identity.ts"
import { ReconcileInput, reconcile } from "./internal/reconcile.ts"
import { ScanFailureReason, detectEol, identityOf, normalizeEol, scan } from "./internal/scan.ts"

export { SectionReconciliation } from "./SectionOutcome.ts"

/**
 * Raised when a document's managed-section structure cannot be read without guessing.
 *
 * **Gotchas**
 *
 * Every reason names an ambiguity whose silent resolution corrupts a file.
 * A skipped unterminated marker makes the next write append a **second** copy
 * of the section; a duplicate means every sync updates the first copy while
 * the stale second one lives on disk forever. Malformed input therefore fails
 * through the typed channel with the line that identifies it, and the user
 * fixes their file.
 *
 * **Example** (Construct a duplicate-section failure)
 *
 * ```ts
 * import { SectionParseError } from "@beep/managed-section/SectionDocument"
 *
 * const error = SectionParseError.make({ reason: "DuplicateSection", line: 7, key: "example-tool" })
 * console.log(error.message) // Managed section appears twice for section "example-tool" at line 7
 * ```
 *
 * @category errors
 */
export class SectionParseError extends S.TaggedError<SectionParseError, { readonly brand: unique symbol }>(
  $I.id("SectionParseError")
)(
  "SectionParseError",
  {
    /**
     * Which ambiguity was found.
     */
    reason: ScanFailureReason.pipe(S.annotateKey({ description: "Which ambiguity was found." })),
    /**
     * 1-based line of the offending marker.
     */
    line: S.Finite.pipe(S.annotateKey({ description: "1-based line of the offending marker." })),
    /**
     * The section key involved, when the failure names one.
     */
    key: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The section key involved, when the failure names one." })
    ),
    /**
     * The file the document came from. Absent for a document parsed from a string.
     */
    path: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The file the document came from. Absent for a document parsed from a string."
      })
    )
  },
  $I.annotations("SectionParseError", {
    description: "Raised when a document's managed-section structure cannot be read without guessing."
  })
) {
  /**
   * Explains the ambiguity, identifying its section and source location when available.
   *
   * **Example** (Describe an orphaned closing marker)
   *
   * ```ts
   * import { SectionParseError } from "@beep/managed-section/SectionDocument"
   *
   * const error = SectionParseError.make({ reason: "OrphanedEnd", line: 3 })
   * console.log(error.message) // End marker closes no open section at line 3
   * ```
   *
   * @category getters
   */
  override get message(): string {
    const where = this.path === undefined ? `line ${this.line}` : `${this.path}:${this.line}`
    const which = this.key === undefined ? "" : ` for section "${this.key}"`
    return `${REASON_PROSE[this.reason]}${which} at ${where}`
  }

  /**
   * The same failure, attributed to a file.
   *
   * **Details**
   *
   * The pure core has no path to report; the service that read the file
   * attaches one on the way out.
   *
   * **Example** (Attribute a parse failure to its file)
   *
   * ```ts
   * import { SectionParseError } from "@beep/managed-section/SectionDocument"
   *
   * const error = SectionParseError.make({ reason: "OrphanedEnd", line: 3 })
   * const attributed = SectionParseError.at(error, "config.sh")
   * console.log(attributed.message) // End marker closes no open section at config.sh:3
   * ```
   *
   * @category constructors
   */
  static readonly at: {
    /**
     * Attribute `error` to `path`.
     */
    (error: SectionParseError, path: string): SectionParseError
    /**
     * Curried attributor for a fixed `path`.
     */
    (path: string): (error: SectionParseError) => SectionParseError
  } = dual(2, (error: SectionParseError, path: string): SectionParseError =>
    SectionParseError.make({
      reason: error.reason,
      line: error.line,
      ...(error.key === undefined ? {} : { key: error.key }),
      path
    })
  )
}

export declare namespace SectionParseError {
  /**
   * `SectionParseError` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SectionParseError"
    readonly reason: ScanFailureReason.Encoded
    readonly line: number
    readonly key?: string
    readonly path?: string
  }
}

const REASON_PROSE: Record<ScanFailureReason, string> = {
  UnterminatedSection: "Managed section is never closed",
  OrphanedEnd: "End marker closes no open section",
  OverlappingSections: "Managed section opens inside another",
  DuplicateSection: "Managed section appears twice"
}

/**
 * A parsed document: its text, the dialect it was read with, and every managed section found in it.
 *
 * **Details**
 *
 * This is the package's pure core. Parsing, inspection, reconciliation and
 * removal are all string-to-string, so every interesting invariant —
 * idempotency, text preservation, ordering normalization, line-ending
 * handling, marker-injection refusal — is assertable from a string literal
 * with no layer, no runtime and no filesystem.
 *
 * **Example** (Parse a document and reconcile a section)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { CommentStyle } from "@beep/managed-section/CommentStyle"
 * import { SectionId } from "@beep/managed-section/Section"
 * import { SectionDocument } from "@beep/managed-section/SectionDocument"
 *
 * const doc = SectionDocument.parseResult("# User preamble\n")
 * const id = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
 * let changed = false
 * if (Result.isSuccess(doc)) {
 *   const next = doc.success.reconcile([id.section("echo hello")])
 *   changed = Result.isSuccess(next) && next.success.changed
 * }
 * console.log(changed) // true
 * ```
 *
 * @category models
 */
export class SectionDocument extends S.Class<SectionDocument, { readonly brand: unique symbol }>(
  $I.id("SectionDocument")
)(
  {
    /**
     * The document's source text, exactly as parsed.
     */
    text: S.String.pipe(S.annotateKey({ description: "The document's source text, exactly as parsed." })),
    /**
     * The marker vocabulary this document was read with.
     */
    dialect: SectionDialect.pipe(S.annotateKey({ description: "The marker vocabulary this document was read with." })),
    /**
     * Every managed section found, in document order.
     */
    sections: S.Array(PlacedSection).pipe(
      S.annotateKey({ description: "Every managed section found, in document order." })
    ),
    /**
     * The document's dominant line ending.
     */
    eol: Eol.pipe(S.annotateKey({ description: "The document's dominant line ending." }))
  },
  $I.annotations("SectionDocument", {
    description: "A parsed document: its text, the dialect it was read with, and every managed section found in it."
  })
) {
  /**
   * Parse a document. The synchronous primitive.
   *
   * **Details**
   *
   * Pure computation exposes the sync form as the primitive; {@link SectionDocument.parse}
   * derives from this and adds only the tracing span, so the two cannot drift.
   * Synchronous callers — a lint hook, a build plugin — use this directly and
   * never build an Effect runtime.
   *
   * **Example** (Parse source without an Effect runtime)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * const result = SectionDocument.parseResult("# User preamble\n")
   * console.log(Result.isSuccess(result) && result.success.sections.length) // 0
   * ```
   *
   * @category converting
   */
  static readonly parseResult: {
    /**
     * Parse `text` synchronously with an optional dialect.
     */
    (text: string, dialect?: SectionDialect): Result.Result<SectionDocument, SectionParseError>
    /**
     * Curried synchronous parser for a fixed dialect.
     */
    (dialect?: SectionDialect): (text: string) => Result.Result<SectionDocument, SectionParseError>
  } = dual(
    (args) => P.isString(args[0]),
    (
      text: string,
      dialect: SectionDialect = SectionDialect.default
    ): Result.Result<SectionDocument, SectionParseError> => {
      const scanned = scan(text, dialect)
      if (!scanned.ok) {
        const { reason, line, key } = scanned.failure
        return Result.fail(SectionParseError.make({ reason, line, ...(key === undefined ? {} : { key }) }))
      }
      return Result.succeed(SectionDocument.make({ text, dialect, sections: scanned.sections, eol: detectEol(text) }))
    }
  )

  /**
   * Parse a document, in `Effect`.
   *
   * **Details**
   *
   * Defined in terms of {@link SectionDocument.parseResult} — synchronous
   * callers can use that variant directly.
   *
   * **Example** (Run document parsing in an Effect)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * const doc = Effect.runSync(SectionDocument.parse("# User preamble\n"))
   * console.log(doc.text === "# User preamble\n") // true
   * ```
   *
   * @category converting
   */
  static readonly parse: {
    /**
     * Parse `text` in `Effect` with an optional dialect.
     */
    (text: string, dialect?: SectionDialect): Effect.Effect<SectionDocument, SectionParseError>
    /**
     * Curried Effect parser for a fixed dialect.
     */
    (dialect?: SectionDialect): (text: string) => Effect.Effect<SectionDocument, SectionParseError>
  } = dual(
    (args) => P.isString(args[0]),
    Effect.fn("SectionDocument.parse")(
      (
        text: string,
        dialect: SectionDialect = SectionDialect.default
      ): Effect.Effect<SectionDocument, SectionParseError> =>
        Effect.fromResult(SectionDocument.parseResult(text, dialect))
    )
  )

  /**
   * The section with this identity, if the document has one.
   *
   * **Example** (Read a section from its rendered markers)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * const id = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
   * const source = Effect.runSync(Effect.fromResult(SectionDocument.parseResult("")))
   *   .dialect.render(id.section("echo hello"))
   * const text = Effect.runSync(Effect.fromResult(source))
   * const doc = Effect.runSync(SectionDocument.parse(text))
   * console.log(O.getOrUndefined(doc.read(id))?.content) // echo hello
   * ```
   *
   * @category getters
   */
  read(id: SectionId): O.Option<Section> {
    const identity = identityOf(id.key, id.commentStyle)
    return O.map(
      A.findFirst(this.sections, (placed) => identityOf(placed.section.key, placed.section.commentStyle) === identity),
      (placed) => placed.section
    )
  }

  /**
   * Whether the document carries a section with this identity.
   *
   * **Example** (Test for an absent section identity)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * const id = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
   * const doc = Effect.runSync(SectionDocument.parse("# User preamble\n"))
   * console.log(doc.has(id)) // false
   * ```
   *
   * @category predicates
   */
  has(id: SectionId): boolean {
    return O.isSome(this.read(id))
  }

  /**
   * Compare a declared section against the document, changing nothing.
   *
   * **Details**
   *
   * Total: there is no way for a comparison to fail. Line endings are
   * normalized on both sides, so a CRLF document does not report drift
   * against LF content forever.
   *
   * **Example** (Detect a section missing from a document)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   * import { CheckOutcome } from "@beep/managed-section/SectionOutcome"
   *
   * const id = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
   * const doc = Effect.runSync(SectionDocument.parse(""))
   * console.log(CheckOutcome.$is("Absent")(doc.check(id.section("echo hello")))) // true
   * ```
   *
   * @category getters
   */
  check(section: Section): CheckOutcome {
    const expected = section.withContent(normalizeEol(section.content))
    const current = this.read(section.id)
    if (O.isNone(current)) {
      return CheckOutcome.Absent({ id: section.id })
    }
    return Eq.equals(current.value, expected)
      ? CheckOutcome.UpToDate({ section: current.value })
      : CheckOutcome.Drifted({ onDisk: current.value, expected })
  }

  /**
   * Fit a declared set of sections into this document.
   *
   * **Details**
   *
   * Declared sections come back **in declared order** — the ordering
   * normalization is a guarantee consumers depend on, not a side effect.
   * Text outside a managed span and sections this dialect does not own are
   * preserved byte-for-byte. Nothing is rendered into the output until every
   * declared section has rendered successfully, so a refusal leaves the
   * document untouched.
   *
   * **Example** (Insert a section while preserving the preamble)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * const id = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
   * const doc = Effect.runSync(SectionDocument.parse("# User preamble\n"))
   * const result = Effect.runSync(Effect.fromResult(doc.reconcile([id.section("echo hello")])))
   * console.log(result.changed) // true
   * ```
   *
   * @category combinators
   */
  reconcile(sections: ReadonlyArray<Section>): Result.Result<SectionReconciliation, SectionRenderError> {
    return reconcile(
      ReconcileInput.make({
        text: this.text,
        placed: this.sections,
        declared: A.map(sections, (section) => section.withContent(normalizeEol(section.content))),
        dialect: this.dialect,
        eol: this.eol
      })
    )
  }

  /**
   * The document with this section removed, or `none` if it was not there.
   *
   * **Details**
   *
   * The blank lines around the removed block collapse into a single
   * separator, so repeated removals never accumulate gaps.
   *
   * **Example** (Remove a section and retain surrounding text)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * const id = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
   * const doc = Effect.runSync(SectionDocument.parse("# User preamble\n"))
   * const result = Effect.runSync(Effect.fromResult(doc.reconcile([id.section("echo hello")])))
   * const updated = Effect.runSync(SectionDocument.parse(result.text))
   * console.log(O.getOrUndefined(updated.remove(id)) === doc.text) // true
   * ```
   *
   * @category combinators
   */
  remove(id: SectionId): O.Option<string> {
    const identity = identityOf(id.key, id.commentStyle)
    const placed = A.findFirst(
      this.sections,
      (candidate) => identityOf(candidate.section.key, candidate.section.commentStyle) === identity
    )
    if (O.isNone(placed)) {
      return O.none()
    }
    const found = placed.value
    const eol: Eol = this.eol
    const bom = Str.startsWith("\uFEFF")(this.text) ? "\uFEFF" : ""
    const before = Str.replace(/(?:\r?\n)+$/, "")(Str.slice(bom.length, found.start)(this.text))
    const after = Str.replace(/^(?:\r?\n)+/, "")(Str.slice(found.end)(this.text))
    if (before !== "" && after !== "") {
      return O.some(`${bom}${before}${eol}${eol}${after}`)
    }
    if (before !== "") {
      return O.some(`${bom}${before}${eol}`)
    }
    return O.some(bom + after)
  }
}

export declare namespace SectionDocument {
  /**
   * `SectionDocument` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly dialect: SectionDialect.Encoded
    readonly sections: ReadonlyArray<PlacedSection.Encoded>
    readonly eol: Eol.Encoded
  }
}
