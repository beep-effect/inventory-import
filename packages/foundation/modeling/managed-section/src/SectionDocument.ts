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
import { CheckOutcome, ScanFailureReason, SectionReconciliation } from "./SectionOutcome.ts"
import { $I } from "./internal/identity.ts"
import { ReconcileInput, reconcile } from "./internal/reconcile.ts"
import { detectEol, identityOf, normalizeEol, scan } from "./internal/scan.ts"

/**
 * The resulting text, per-section outcomes and byte-change indicator.
 *
 * @category models
 */
export { SectionReconciliation } from "./SectionOutcome.ts"

/**
 * Raised when a document's managed-section structure cannot be read without guessing.
 *
 * **Gotchas**
 *
 * Each {@link ScanFailureReason} names an ambiguity whose silent resolution corrupts a file.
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
 * void error.message
 * ```
 *
 * @see {@link SectionParseError.Encoded} for fields such as `_tag` and `reason`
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
  {
    description: "Raised when a document's managed-section structure cannot be read without guessing."
  }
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
   * void error.message
   * ```
   *
   * @category getters
   */
  override get message(): string {
    const where = O.match(O.fromUndefinedOr(this.path), {
      onNone: () => `line ${this.line}`,
      onSome: (path) => `${path}:${this.line}`
    })
    const which = O.match(O.fromUndefinedOr(this.key), {
      onNone: () => "",
      onSome: (key) => ` for section "${key}"`
    })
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
   * void attributed.message
   * ```
   *
   * @category constructors
   */
  static readonly at: {
    /**
     * Data-first: attribute `error` to `path`.
     *
     * **Example** (Attribute directly)
     *
     * ```ts
     * import { SectionParseError } from "@beep/managed-section/SectionDocument"
     *
     * const error = SectionParseError.make({ reason: "OrphanedEnd", line: 3 })
     * void SectionParseError.at(error, "config.sh")
     * ```
     */
    (error: SectionParseError, path: string): SectionParseError
    /**
     * Data-last: attribute a parse failure to `path`.
     *
     * **Example** (Attribute in a pipe)
     *
     * ```ts
     * import { SectionParseError } from "@beep/managed-section/SectionDocument"
     *
     * const error = SectionParseError.make({ reason: "OrphanedEnd", line: 3 })
     * void SectionParseError.at("config.sh")(error)
     * ```
     */
    (path: string): (error: SectionParseError) => SectionParseError
  } = dual(2, (error: SectionParseError, path: string): SectionParseError =>
    O.match(O.fromUndefinedOr(error.key), {
      onNone: () => SectionParseError.make({ reason: error.reason, line: error.line, path }),
      onSome: (key) => SectionParseError.make({ reason: error.reason, line: error.line, key, path })
    })
  )
  /**
   * Guards whether an unknown value is a {@link SectionParseError}.
   *
   * **Example** (Guard a parse error)
   *
   * ```ts
   * import { SectionParseError } from "@beep/managed-section/SectionDocument"
   *
   * SectionParseError.is(SectionParseError.make({ reason: "OrphanedEnd", line: 1 })) // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(SectionParseError)
}

export declare namespace SectionParseError {
  /**
   * `SectionParseError` as it is encoded.
   *
   * @see {@link SectionParseError} for the schema that checks fields such as `_tag` and `reason`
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
 * const next = Result.flatMap(doc, (parsed) => parsed.reconcile([id.section("echo hello")]))
 * void Result.isSuccess(next)
 * ```
 *
 * @see {@link SectionDocument.Encoded} for fields such as `text` and `dialect`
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
  {
    description: "A parsed document: its text, the dialect it was read with, and every managed section found in it."
  }
) {
  /**
   * Guards whether an unknown value is a {@link SectionDocument}.
   *
   * **Example** (Guard a parsed document)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * SectionDocument.parseResult("").pipe(Result.getOrThrow, SectionDocument.is) // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(SectionDocument)

  /**
   * Decodes a {@link SectionDocument} from its encoded shape into a `Result`.
   *
   * **Example** (Access the sync decoder)
   *
   * ```ts
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * void SectionDocument.decodeResult
   * ```
   *
   * @category converting
   */
  static readonly decodeResult = S.decodeResult(SectionDocument)

  /**
   * Decodes an unknown value into a {@link SectionDocument} `Result`.
   *
   * **Example** (Reject an unknown non-document value)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * Result.isFailure(SectionDocument.decodeUnknownResult({})) // => true
   * ```
   *
   * @category converting
   */
  static readonly decodeUnknownResult = S.decodeUnknownResult(SectionDocument)

  /**
   * Structural equivalence over two parsed {@link SectionDocument} values.
   *
   * **Example** (Compare two parsed documents)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * const doc = Result.getOrThrow(SectionDocument.parseResult(""))
   * SectionDocument.equivalence(doc, doc) // => true
   * ```
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(SectionDocument)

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
   * void Result.isSuccess(result)
   * ```
   *
   * @category converting
   */
  static readonly parseResult: {
    /**
     * Data-first: parse `text` synchronously with an optional dialect.
     *
     * **Example** (Parse directly)
     *
     * ```ts
     * import { SectionDialect } from "@beep/managed-section/SectionDialect"
     * import { SectionDocument } from "@beep/managed-section/SectionDocument"
     *
     * void SectionDocument.parseResult("# User preamble\n", SectionDialect.default)
     * ```
     */
    (text: string, dialect?: SectionDialect): Result.Result<SectionDocument, SectionParseError>
    /**
     * Data-last: parse source text synchronously with a fixed dialect.
     *
     * **Example** (Parse in a pipe)
     *
     * ```ts
     * import { SectionDialect } from "@beep/managed-section/SectionDialect"
     * import { SectionDocument } from "@beep/managed-section/SectionDocument"
     *
     * void SectionDocument.parseResult(SectionDialect.default)("# User preamble\n")
     * ```
     */
    (dialect?: SectionDialect): (text: string) => Result.Result<SectionDocument, SectionParseError>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, dialect?: SectionDialect): Result.Result<SectionDocument, SectionParseError> => {
      const scanWithDialect = (activeDialect: SectionDialect): Result.Result<SectionDocument, SectionParseError> => {
        const scanned = scan(text, activeDialect)
        if (!scanned.ok) {
          const { reason, line, key } = scanned.failure
          return O.fromUndefinedOr(key).pipe(
            O.match({
              onNone: () => SectionParseError.make({ reason, line }),
              onSome: (sectionKey) => SectionParseError.make({ reason, line, key: sectionKey })
            }),
            Result.fail
          )
        }
        return Result.succeed(
          SectionDocument.make({ text, dialect: activeDialect, sections: scanned.sections, eol: detectEol(text) })
        )
      }
      return O.match(O.fromUndefinedOr(dialect), {
        onNone: () => scanWithDialect(SectionDialect.default),
        onSome: scanWithDialect
      })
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
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * const program = SectionDocument.parse("# User preamble\n")
   * void program
   * ```
   *
   * @category converting
   */
  static readonly parse: {
    /**
     * Data-first: parse `text` in `Effect` with an optional dialect.
     *
     * **Example** (Parse directly)
     *
     * ```ts
     * import { SectionDialect } from "@beep/managed-section/SectionDialect"
     * import { SectionDocument } from "@beep/managed-section/SectionDocument"
     *
     * void SectionDocument.parse("# User preamble\n", SectionDialect.default)
     * ```
     */
    (text: string, dialect?: SectionDialect): Effect.Effect<SectionDocument, SectionParseError>
    /**
     * Data-last: parse source text in `Effect` with a fixed dialect.
     *
     * **Example** (Parse in a pipe)
     *
     * ```ts
     * import { SectionDialect } from "@beep/managed-section/SectionDialect"
     * import { SectionDocument } from "@beep/managed-section/SectionDocument"
     *
     * void SectionDocument.parse(SectionDialect.default)("# User preamble\n")
     * ```
     */
    (dialect?: SectionDialect): (text: string) => Effect.Effect<SectionDocument, SectionParseError>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, dialect?: SectionDialect): Effect.Effect<SectionDocument, SectionParseError> =>
      Effect.fromResult(SectionDocument.parseResult(text, dialect)).pipe(Effect.withSpan("SectionDocument.parse"))
  )

  /**
   * The section with this identity, if the document has one.
   *
   * **Example** (Read a section from its rendered markers)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * const id = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
   * const program = Effect.gen(function* () {
   *   const text = yield* Effect.fromResult(SectionDialect.default.render(id.section("echo hello")))
   *   const doc = yield* SectionDocument.parse(text)
   *   return doc.read(id)
   * })
   * void program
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
   * import * as Result from "effect/Result"
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * const id = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
   * const present = Result.map(SectionDocument.parseResult("# User preamble\n"), (doc) => doc.has(id))
   * void present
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
   * import * as Result from "effect/Result"
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   * import { CheckOutcome } from "@beep/managed-section/SectionOutcome"
   *
   * const id = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
   * const outcome = Result.map(SectionDocument.parseResult(""), (doc) =>
   *   CheckOutcome.$is("Absent")(doc.check(id.section("echo hello")))
   * )
   * void outcome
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
   * import * as Result from "effect/Result"
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * const id = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
   * const reconciled = Result.flatMap(SectionDocument.parseResult("# User preamble\n"), (doc) =>
   *   doc.reconcile([id.section("echo hello")])
   * )
   * void reconciled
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
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { SectionId } from "@beep/managed-section/Section"
   * import { SectionDocument } from "@beep/managed-section/SectionDocument"
   *
   * const id = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
   * const program = Effect.gen(function* () {
   *   const doc = yield* SectionDocument.parse("# User preamble\n")
   *   const reconciled = yield* Effect.fromResult(doc.reconcile([id.section("echo hello")]))
   *   const updated = yield* SectionDocument.parse(reconciled.text)
   *   return updated.remove(id)
   * })
   * void program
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
    if (Str.isNonEmpty(before) && Str.isNonEmpty(after)) {
      return O.some(`${bom}${before}${eol}${eol}${after}`)
    }
    if (Str.isNonEmpty(before)) {
      return O.some(`${bom}${before}${eol}`)
    }
    return O.some(bom + after)
  }
}

export declare namespace SectionDocument {
  /**
   * `SectionDocument` as it is encoded.
   *
   * @see {@link SectionDocument} for the schema that checks fields such as `text` and `dialect`
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly dialect: SectionDialect.Encoded
    readonly sections: ReadonlyArray<PlacedSection.Encoded>
    readonly eol: Eol.Encoded
  }
}
