/**
 * A marker-delimited managed document: tool-owned regions inside text whose
 * surrounding content belongs to a human, with the parse and render errors.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CommentStyle } from "@beep/managed-section/CommentStyle"
import { SectionId } from "@beep/managed-section/Section"
import type { Eol, SectionRenderError } from "@beep/managed-section/SectionDialect"
import { SectionDialect } from "@beep/managed-section/SectionDialect"
import type { SectionParseError } from "@beep/managed-section/SectionDocument"
import { SectionDocument } from "@beep/managed-section/SectionDocument"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { defect } from "@beep/utils/Defect"

import { $I } from "./internal/identity.ts"

/**
 * The region dialect rejected its own comment style.
 *
 * **Example** (Inspect a rejected region dialect)
 *
 * ```ts
 * import { RejectedRegionDialectError } from "@beep/github-reporting/ManagedDocument"
 *
 * const error = RejectedRegionDialectError.make({ message: "Unsupported region style" })
 * error.message // => "Unsupported region style"
 * ```
 *
 * @see {@link RejectedRegionDialectError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class RejectedRegionDialectError extends S.TaggedError<
  RejectedRegionDialectError,
  { readonly brand: unique symbol }
>($I.id("RejectedRegionDialectError"))(
  "RejectedRegionDialectError",
  {
    message: S.String.pipe(S.annotateKey({ description: "Explanation of the rejected comment style." }))
  },
  {
    description: "The region dialect rejected its own comment style."
  }
) {}

export declare namespace RejectedRegionDialectError {
  /**
   * `RejectedRegionDialectError` as it is encoded.
   *
   * @see {@link RejectedRegionDialectError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RejectedRegionDialectError"
    readonly message: string
  }
}

const NamePart = S.String.check(
  S.isPattern(/^[A-Za-z0-9][A-Za-z0-9_-]*$/u, {
    description:
      "Letters, digits, dashes and underscores, starting alphanumeric; dots are excluded to keep marker keys unambiguous."
  })
).pipe(
  $I.annotate("NamePart", {
    description:
      "Letters, digits, dashes and underscores, starting alphanumeric; dots are excluded to keep marker keys unambiguous."
  })
)

const REGION_DIALECT: SectionDialect = SectionDialect.make({
  phrase: "MANAGED REGION",
  styles: [CommentStyle.html]
})

const ManagedDocumentErrorKind = LiteralKit([
  "UnterminatedRegion",
  "OrphanedEnd",
  "OverlappingRegions",
  "DuplicateRegion",
  "MarkerInContent",
  "DuplicateDeclaration",
  "InvalidAttribute",
  "TrailingCarriageReturn"
]).pipe(
  $I.annotate("ManagedDocumentErrorKind", {
    description: "Which ambiguity or refusal was found."
  })
)

type ManagedDocumentErrorKind = typeof ManagedDocumentErrorKind.Type

/**
 * Raised when a managed document cannot be read or regenerated without guessing.
 *
 * **Details**
 *
 * The four structural kinds (`UnterminatedRegion`, `OrphanedEnd`,
 * `OverlappingRegions`, `DuplicateRegion`) surface at parse time and name an
 * ambiguity whose silent resolution would corrupt content a human wrote by
 * hand. The four declaration kinds surface when regions are applied:
 * `MarkerInContent` refuses region content that itself contains a line the
 * scanner would read as a region marker, `DuplicateDeclaration` refuses
 * one call that states two intentions for the same region, and
 * `InvalidAttribute` refuses region metadata whose name is outside the
 * `[A-Za-z][A-Za-z0-9_-]*` grammar or whose value contains `"` or a line
 * break — either would write a marker the region scanner could not read
 * back verbatim. `TrailingCarriageReturn` refuses content whose final bare
 * carriage return LF rendering would absorb into the boundary line ending,
 * losing a byte on the next parse.
 *
 * **Example** (Describe an ambiguous region)
 *
 * ```ts
 * import { ManagedDocumentError } from "@beep/github-reporting/ManagedDocument"
 *
 * const error = ManagedDocumentError.make({ kind: "DuplicateRegion", key: "header", markerLine: 3 })
 * error.message // => 'Managed region appears twice for region "header" at line 3'
 * ```
 *
 * @see {@link ManagedDocumentError.Encoded} for fields such as `_tag` and `kind`
 * @see {@link ManagedDocument.parse} for the operation that detects structural ambiguities
 * @category errors
 */
export class ManagedDocumentError extends S.TaggedError<ManagedDocumentError, { readonly brand: unique symbol }>(
  $I.id("ManagedDocumentError")
)(
  "ManagedDocumentError",
  {
    /**
     * Which ambiguity or refusal was found.
     */
    kind: ManagedDocumentErrorKind.pipe(S.annotateKey({ description: "Which ambiguity or refusal was found." })),
    /**
     * 1-based line of the offending marker, for the structural kinds.
     *
     * **Gotchas**
     *
     * Not named `line`: JavaScriptCore (Bun) gives every `Error` its own
     * non-enumerable `line` property, so an absent `line` field would read
     * as the construction site's line and a present one would vanish from
     * `Object.keys`.
     */
    markerLine: S.optionalKey(S.Finite).pipe(
      S.annotateKey({
        description: "1-based line of the offending marker, for the structural kinds."
      })
    ),
    /**
     * The region key involved, when the failure names one.
     */
    key: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The region key involved, when the failure names one." })
    ),
    /**
     * The offending metadata attribute's name, for `InvalidAttribute`.
     */
    attribute: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The offending metadata attribute's name, for `InvalidAttribute`."
      })
    )
  },
  {
    description: "Raised when a managed document cannot be read or regenerated without guessing."
  }
) {
  /**
   * Guards whether an unknown value is a {@link ManagedDocumentError}.
   *
   * @category predicates
   */
  static readonly is = S.is(ManagedDocumentError)

  /**
   * Explains the refusal, including the region key, attribute and line when supplied.
   *
   * **Example** (Format invalid metadata)
   *
   * ```ts
   * import { ManagedDocumentError } from "@beep/github-reporting/ManagedDocument"
   *
   * const error = ManagedDocumentError.make({ kind: "InvalidAttribute", key: "header", attribute: "status", markerLine: 4 })
   * error.message // => 'Region metadata has an invalid attribute name or value for region "header" (attribute "status") at line 4'
   * ```
   *
   * @category getters
   */
  override get message(): string {
    const which = O.match(O.fromUndefinedOr(this.key), {
      onNone: () => "",
      onSome: (key) => ` for region "${key}"`
    })
    const named = O.match(O.fromUndefinedOr(this.attribute), {
      onNone: () => "",
      onSome: (attribute) => ` (attribute "${attribute}")`
    })
    const where = O.match(O.fromUndefinedOr(this.markerLine), {
      onNone: () => "",
      onSome: (markerLine) => ` at line ${markerLine}`
    })
    return `${KIND_PROSE[this.kind]}${which}${named}${where}`
  }
}

export declare namespace ManagedDocumentError {
  /**
   * `ManagedDocumentError` as it is encoded.
   *
   * @see {@link ManagedDocumentError} for the schema that checks fields such as `_tag` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ManagedDocumentError"
    readonly kind:
      | "UnterminatedRegion"
      | "OrphanedEnd"
      | "OverlappingRegions"
      | "DuplicateRegion"
      | "MarkerInContent"
      | "DuplicateDeclaration"
      | "InvalidAttribute"
      | "TrailingCarriageReturn"
    readonly markerLine?: number
    readonly key?: string
    readonly attribute?: string
  }
}

const KIND_PROSE: R.ReadonlyRecord<ManagedDocumentErrorKind, string> = {
  UnterminatedRegion: "Managed region is never closed",
  OrphanedEnd: "Region end marker closes no open region",
  OverlappingRegions: "Managed region opens inside another",
  DuplicateRegion: "Managed region appears twice",
  MarkerInContent: "Region content contains a managed-region marker",
  DuplicateDeclaration: "Region was declared twice in one call",
  InvalidAttribute: "Region metadata has an invalid attribute name or value",
  TrailingCarriageReturn: "Region content ends in a bare carriage return that LF rendering cannot preserve"
}

const REGION_KIND_BY_SECTION_REASON: R.ReadonlyRecord<SectionParseError["reason"], ManagedDocumentErrorKind> = {
  UnterminatedSection: "UnterminatedRegion",
  OrphanedEnd: "OrphanedEnd",
  OverlappingSections: "OverlappingRegions",
  DuplicateSection: "DuplicateRegion"
}

const corruptLayoutError = (failure: SectionParseError): ManagedDocumentError =>
  O.match(O.fromUndefinedOr(failure.key), {
    onNone: () =>
      ManagedDocumentError.make({
        kind: REGION_KIND_BY_SECTION_REASON[failure.reason],
        markerLine: failure.line
      }),
    onSome: (key) =>
      ManagedDocumentError.make({
        kind: REGION_KIND_BY_SECTION_REASON[failure.reason],
        markerLine: failure.line,
        key
      })
  })

const mapRenderError: {
  (failure: SectionRenderError): (regionKey: string) => ManagedDocumentError
  (regionKey: string, failure: SectionRenderError): ManagedDocumentError
} = dual(2, (regionKey: string, failure: SectionRenderError): ManagedDocumentError => {
  if (failure.reason === "UnknownCommentStyle") {
    return defect(
      RejectedRegionDialectError.make({
        message: "ManagedDocument: the region dialect rejected its own comment style"
      })
    )
  }
  const kind: ManagedDocumentErrorKind = failure.reason
  return O.match(O.fromUndefinedOr(failure.attribute), {
    onNone: () => ManagedDocumentError.make({ kind, key: regionKey }),
    onSome: (attribute) => ManagedDocumentError.make({ kind, key: regionKey, attribute })
  })
})

/**
 * Source text and identity of a managed document.
 *
 * **Details**
 *
 * Options identifying a managed document inside a text that may not carry one
 * yet.
 *
 * **Example** (Validate ManagedDocumentSource input)
 *
 * ```ts
 * import { ManagedDocumentSource } from "@beep/github-reporting/ManagedDocument"
 *
 * ManagedDocumentSource.is({ namespace: "release", key: "summary", text: "human text" }) // => true
 * ```
 *
 * @see {@link ManagedDocumentSource.Encoded} for fields such as `namespace` and `key`
 * @category models
 */
export class ManagedDocumentSource extends S.Opaque<ManagedDocumentSource, { readonly brand: unique symbol }>()(
  S.Struct({
    /**
     * Whose document this is, such as the action's name.
     */
    namespace: S.String.pipe(
      S.annotateKey({
        description: "Whose document this is, such as the action's name."
      })
    ),
    /**
     * Which document, within the namespace.
     */
    key: S.String.pipe(S.annotateKey({ description: "Which document, within the namespace." })),
    /**
     * The current text; absent and empty text both start a fresh document.
     */
    text: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "The current text; absent and empty text both start a fresh document."
      })
    )
  }).pipe($I.annotate("ManagedDocumentSource", { description: "Source text and identity of a managed document." }))
) {
  /**
   * Guards whether an unknown value is a {@link ManagedDocumentSource}.
   *
   * @category predicates
   */
  static readonly is = S.is(ManagedDocumentSource)

  /**
   * Decodes a {@link ManagedDocumentSource} synchronously as a `Result`.
   *
   * @category converting
   */
  static readonly decodeResult = S.decodeResult(ManagedDocumentSource)

  /**
   * Encodes a {@link ManagedDocumentSource} synchronously as a `Result`.
   *
   * @category converting
   */
  static readonly encodeResult = S.encodeResult(ManagedDocumentSource)
}

export declare namespace ManagedDocumentSource {
  /**
   * The plain source shape {@link ManagedDocument.parseResult} accepts, so a caller can pass an object literal.
   *
   * @see {@link ManagedDocumentSource} for the schema that checks fields such as `namespace` and `key`
   * @category models
   */
  export interface Encoded {
    readonly namespace: string
    readonly key: string
    readonly text?: string
  }
}

/**
 * A marker-delimited document: named regions a tool owns, inside text a human may also edit.
 *
 * **Details**
 *
 * The one primitive behind both the sticky PR comment and the managed PR
 * description. A sentinel HTML comment (`<!-- namespace:key -->`) identifies
 * the document; each region is delimited by HTML-comment markers keyed
 * `namespace.key.region`; and everything outside the managed regions is
 * preserved byte-for-byte on regeneration. Regions are **replaced from
 * current state, never appended** — applying the same region twice yields one
 * region carrying the latest content, which is what makes a check that
 * resolves many times safe to re-render.
 *
 * The region engine is `@beep/managed-section`'s pure `SectionDocument`, fixed to
 * the HTML comment style, the one style GitHub renders invisibly, and the
 * `MANAGED REGION` phrase. That phrase differs from the engine's default, so
 * ordinary `MANAGED SECTION` blocks in the same text are never mistaken for
 * regions. Everything here is string → string.
 *
 * Construct with {@link ManagedDocument.parseResult} — create-or-update in
 * one call, so the consumer never branches on whether the document exists
 * yet. `ManagedDocument.make` is the raw schema constructor and performs no
 * structural validation.
 *
 * **Example** (Parse a managed document and replace its regions)
 *
 * ```ts
 * import * as Result from "effect/Result"
 *
 * import { ManagedDocument } from "@beep/github-reporting/ManagedDocument"
 *
 * const doc = ManagedDocument.parseResult({ namespace: "my-action", key: "release", text: "Human notes" })
 * const next = Result.flatMap(doc, (document) =>
 *   document.withRegionsResult([
 *     ["header", "## Validating Release"],
 *     ["footer", "generated by my-action"]
 *   ])
 * )
 * Result.isSuccess(next) // => true
 * ```
 *
 * @see {@link ManagedDocument.Encoded} for fields such as `namespace` and `key`
 * @category models
 */
export class ManagedDocument extends S.Class<ManagedDocument, { readonly brand: unique symbol }>(
  $I.id("ManagedDocument")
)(
  {
    /**
     * Whose document this is.
     */
    namespace: NamePart.pipe(S.annotateKey({ description: "Whose document this is." })),
    /**
     * Which document, within that namespace.
     */
    key: NamePart.pipe(S.annotateKey({ description: "Which document, within that namespace." })),
    /**
     * The document's full text, sentinel and regions included.
     */
    text: S.String.pipe(S.annotateKey({ description: "The document's full text, sentinel and regions included." }))
  },
  {
    description: "A marker-delimited document: named regions a tool owns, inside text a human may also edit."
  }
) {
  /**
   * Read a document out of existing text, or begin a fresh one.
   *
   * **Details**
   *
   * The synchronous primitive; {@link ManagedDocument.parse} derives from it.
   * Absent text, empty text and text that carries no sentinel are all legal —
   * the sentinel and regions are added by the first
   * {@link ManagedDocument.withRegionsResult}. Only a *structurally corrupt*
   * region layout fails, because every structural ambiguity is a case where
   * a silent choice would destroy content a human wrote.
   *
   * **Example** (Begin a fresh document)
   *
   * ```ts
   * import * as Result from "effect/Result"
   *
   * import { ManagedDocument } from "@beep/github-reporting/ManagedDocument"
   *
   * Result.isSuccess(ManagedDocument.parseResult({ namespace: "my-action", key: "release" })) // => true
   * ```
   *
   * @category converting
   */
  static parseResult(source: ManagedDocumentSource.Encoded): Result.Result<ManagedDocument, ManagedDocumentError> {
    const document = O.match(O.fromUndefinedOr(source.text), {
      onNone: () => ManagedDocument.make({ namespace: source.namespace, key: source.key, text: "" }),
      onSome: (text) => ManagedDocument.make({ namespace: source.namespace, key: source.key, text })
    })
    return document.scan().pipe(
      Result.mapError(corruptLayoutError),
      Result.map(() => document)
    )
  }

  /**
   * Read a document out of existing text, in `Effect`.
   *
   * **Details**
   *
   * Defined in terms of {@link ManagedDocument.parseResult} — synchronous
   * callers can use that variant directly.
   *
   * **Example** (Parse without external services)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ManagedDocument } from "@beep/github-reporting/ManagedDocument"
   *
   * Effect.isEffect(ManagedDocument.parse({ namespace: "my-action", key: "release" })) // => true
   * ```
   *
   * @category converting
   */
  static readonly parse = Effect.fn("ManagedDocument.parse")(function* (
    source: ManagedDocumentSource.Encoded
  ): Effect.fn.Return<ManagedDocument, ManagedDocumentError> {
    return yield* Effect.fromResult(ManagedDocument.parseResult(source))
  })

  /**
   * The HTML comment identifying this document, `<!-- namespace:key -->`.
   *
   * **Example** (Render the identity sentinel)
   *
   * ```ts
   * import { ManagedDocument } from "@beep/github-reporting/ManagedDocument"
   *
   * const doc = ManagedDocument.make({ namespace: "my-action", key: "release", text: "" })
   * doc.sentinel // => "<!-- my-action:release -->"
   * ```
   *
   * @category getters
   */
  get sentinel(): string {
    return `<!-- ${this.namespace}:${this.key} -->`
  }

  /**
   * Checks whether text carries this document's sentinel.
   *
   * **Example** (Match the identity sentinel)
   *
   * ```ts
   * import { ManagedDocument } from "@beep/github-reporting/ManagedDocument"
   *
   * const doc = ManagedDocument.make({ namespace: "my-action", key: "release", text: "" })
   * doc.matches("<!-- my-action:release -->") // => true
   * ```
   *
   * @category predicates
   */
  matches(text: string): boolean {
    return Str.includes(this.sentinel)(text)
  }

  /**
   * The content of one region, if the document carries it.
   *
   * **Example** (Look up an absent region)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { ManagedDocument } from "@beep/github-reporting/ManagedDocument"
   *
   * const doc = ManagedDocument.make({ namespace: "my-action", key: "release", text: "" })
   * O.isNone(doc.region("header")) // => true
   * ```
   *
   * @category getters
   */
  region(key: string): O.Option<string> {
    return O.map(this.entry(key), (found) => found.content)
  }

  /**
   * One region's content and metadata together, if the document carries it.
   *
   * **Details**
   *
   * `meta` is the region's `name="value"` marker attributes, empty when the
   * marker carries none. Metadata never participates in region
   * addressability — this looks up by key exactly as
   * {@link ManagedDocument.region} does.
   *
   * **Example** (Read region metadata)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   *
   * import { ManagedDocument } from "@beep/github-reporting/ManagedDocument"
   *
   * const doc = ManagedDocument.make({ namespace: "my-action", key: "release", text: "" })
   * const status = Result.match(doc.withRegionsResult([["header", "Ready", { status: "ok" }]]), {
   *   onFailure: () => "",
   *   onSuccess: (updated) =>
   *     O.match(updated.entry("header"), { onNone: () => "", onSome: (entry) => entry.meta.status })
   * })
   * status // => "ok"
   * ```
   *
   * @category getters
   */
  entry(key: string): O.Option<{ readonly content: string; readonly meta: R.ReadonlyRecord<string, string> }> {
    return O.map(
      A.findFirst(this.ownRegions(), (candidate) => candidate.key === key),
      (found) => ({
        content: found.content,
        meta: found.meta
      })
    )
  }

  /**
   * Every region this document carries, in document order.
   *
   * **Details**
   *
   * `meta` is always present: a region whose marker carries no attributes
   * reports an empty record, so callers never branch on absence.
   *
   * **Example** (Read regions in document order)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Result from "effect/Result"
   *
   * import { ManagedDocument } from "@beep/github-reporting/ManagedDocument"
   *
   * const doc = ManagedDocument.make({ namespace: "my-action", key: "release", text: "" })
   * const keys = Result.match(
   *   doc.withRegionsResult([
   *     ["header", "Ready"],
   *     ["footer", "Done"]
   *   ]),
   *   {
   *     onFailure: () => "",
   *     onSuccess: (updated) => A.join(A.map(updated.regions, (region) => region.key), ",")
   *   }
   * )
   * keys // => "header,footer"
   * ```
   *
   * @category getters
   */
  get regions(): ReadonlyArray<{
    readonly key: string
    readonly content: string
    readonly meta: R.ReadonlyRecord<string, string>
  }> {
    return this.ownRegions()
  }

  /**
   * The document with these regions replaced from current state.
   *
   * **Details**
   *
   * The synchronous primitive; {@link ManagedDocument.withRegions} derives
   * from it. Each entry pairs a region key with its full new content, plus
   * optional metadata. A region already present is **replaced in place**; a
   * region not present yet is added; regions not named are left exactly as
   * they are; and every byte outside a managed region survives untouched.
   * Applying entries that change nothing returns byte-identical text, which
   * is what lets a caller compare-and-skip instead of issuing a write.
   *
   * `meta` becomes `name="value"` attributes on the region's BEGIN marker.
   * It round-trips verbatim through {@link ManagedDocument.entry}, survives
   * writes by parties that do not know about it — a region not named in a
   * call keeps its content *and* its metadata untouched — and never
   * participates in region addressability: a region is found by key alone,
   * so changing metadata updates the region in place. A two-element entry
   * supplies no metadata. Names must match
   * `[A-Za-z][A-Za-z0-9_-]*` and values may not contain `"` or a line
   * break; violations fail typed as `InvalidAttribute`.
   *
   * **Gotchas**
   *
   * Region keys share the name grammar `namespace` and `key` obey; a key
   * outside it is a wiring error and throws at construction rather than
   * surfacing in the typed channel.
   *
   * **Example** (Replace a region in place)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   *
   * import { ManagedDocument } from "@beep/github-reporting/ManagedDocument"
   *
   * const doc = ManagedDocument.make({ namespace: "my-action", key: "release", text: "" })
   * const next = Result.flatMap(doc.withRegionsResult([["header", "Pending"]]), (first) =>
   *   first.withRegionsResult([["header", "Ready"]])
   * )
   * const content = Result.match(next, {
   *   onFailure: () => "",
   *   onSuccess: (updated) => O.match(updated.region("header"), { onNone: () => "", onSome: (value) => `>${value}` })
   * })
   * content // => ">Ready"
   * ```
   *
   * @category combinators
   */
  withRegionsResult(
    entries: ReadonlyArray<readonly [key: string, content: string, meta?: R.ReadonlyRecord<string, string>]>
  ): Result.Result<ManagedDocument, ManagedDocumentError> {
    const parsed = this.scan()
    if (Result.isFailure(parsed)) {
      return parsed.failure.pipe(corruptLayoutError, Result.fail)
    }
    const declared = A.map(entries, ([key, content, meta]) => {
      const id = SectionId.make({ key: this.wireKey(key), commentStyle: CommentStyle.html })
      return O.match(O.fromUndefinedOr(meta), {
        onNone: () => id.section(content),
        onSome: (attributes) => id.section(content, attributes)
      })
    })
    const reconciled = parsed.success.reconcile(declared)
    if (Result.isFailure(reconciled)) {
      return Result.fail(mapRenderError(this.regionKeyOf(reconciled.failure.key), reconciled.failure))
    }
    const withSentinel = this.ensureSentinel({ text: reconciled.success.text, eol: parsed.success.eol })
    return Result.succeed(ManagedDocument.make({ namespace: this.namespace, key: this.key, text: withSentinel }))
  }

  /**
   * The document with these regions replaced, in `Effect`.
   *
   * **Details**
   *
   * Defined in terms of {@link ManagedDocument.withRegionsResult} —
   * synchronous callers can use that variant directly.
   *
   * **Example** (Update a document in Effect)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ManagedDocument } from "@beep/github-reporting/ManagedDocument"
   *
   * const doc = ManagedDocument.make({ namespace: "my-action", key: "release", text: "" })
   * Effect.isEffect(doc.withRegions([["header", "Ready"]])) // => true
   * ```
   *
   * @category combinators
   */
  withRegions(
    entries: ReadonlyArray<readonly [key: string, content: string, meta?: R.ReadonlyRecord<string, string>]>
  ): Effect.Effect<ManagedDocument, ManagedDocumentError> {
    return Effect.fromResult(this.withRegionsResult(entries))
  }

  readonly #scanned: MutableRef.MutableRef<O.Option<Result.Result<SectionDocument, SectionParseError>>> =
    MutableRef.make(O.none())

  private scan(): Result.Result<SectionDocument, SectionParseError> {
    const cached = MutableRef.get(this.#scanned)
    if (O.isSome(cached)) {
      return cached.value
    }
    const parsed = SectionDocument.parseResult(this.text, REGION_DIALECT)
    MutableRef.set(this.#scanned, O.some(parsed))
    return parsed
  }

  private get wirePrefix(): string {
    return `${this.namespace}.${this.key}.`
  }

  private wireKey(region: string): string {
    return `${this.wirePrefix}${region}`
  }

  private regionKeyOf(declaredWireKey: string): string {
    return Str.slice(this.wirePrefix.length)(declaredWireKey)
  }

  private ownRegions(): ReadonlyArray<{
    readonly key: string
    readonly content: string
    readonly meta: R.ReadonlyRecord<string, string>
  }> {
    const parsed = this.scan()
    if (Result.isFailure(parsed)) {
      return []
    }
    const prefix = this.wirePrefix
    return pipe(
      parsed.success.sections,
      A.filter((placed) => Str.startsWith(prefix)(placed.section.key)),
      A.map((placed) => ({
        key: Str.slice(prefix.length)(placed.section.key),
        content: placed.section.content,
        meta: placed.section.attributes
      }))
    )
  }

  private ensureSentinel(params: { readonly text: string; readonly eol: Eol }): string {
    if (Str.includes(this.sentinel)(params.text)) {
      return params.text
    }
    const separator = Str.isEmpty(params.text) || Str.endsWith("\n")(params.text) ? "" : params.eol
    return `${params.text}${separator}${this.sentinel}${params.eol}`
  }
}

export declare namespace ManagedDocument {
  /**
   * `ManagedDocument` as it is encoded.
   *
   * @see {@link ManagedDocument} for the schema that checks fields such as `namespace` and `key`
   * @category models
   */
  export interface Encoded {
    readonly namespace: string
    readonly key: string
    readonly text: string
  }
}
