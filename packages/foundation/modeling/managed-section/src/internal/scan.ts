/**
 * Linear marker scanning and line-ending normalization for managed sections.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { CommentStyle } from "../CommentStyle.schema.ts"
import { PlacedSection, Section } from "../Section.schema.ts"
import type { Eol, SectionDialect } from "../SectionDialect.ts"
import { ScanFailureReason } from "../SectionOutcome.ts"
import { $I } from "./identity.ts"

/**
 * The ambiguities refused by the managed-section scanner.
 *
 * @category models
 */
export { ScanFailureReason } from "../SectionOutcome.ts"

/**
 * The ordered list of scanner failure reasons.
 *
 * **Example** (Read the first scanner failure reason)
 *
 * ```ts
 * import { SCAN_FAILURE_REASONS } from "./scan.ts"
 *
 * void SCAN_FAILURE_REASONS[0]
 * ```
 *
 * @category constants
 */
export const SCAN_FAILURE_REASONS = ScanFailureReason.literals

/**
 * A plain scanner failure with its reason and marker location.
 *
 * **Example** (Validate a failure with an unknown key)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ScanFailure } from "./scan.ts"
 *
 * void S.is(ScanFailure)({ reason: "OrphanedEnd", line: 1, key: undefined })
 * ```
 *
 * @see {@link ScanFailure.Encoded} for fields such as `reason` and `line`
 * @category models
 */
export class ScanFailure extends S.Opaque<ScanFailure, { readonly brand: unique symbol }>()(
  S.Struct({
    reason: ScanFailureReason.pipe(S.annotateKey({ description: "The first structural ambiguity found." })),
    line: S.Finite.pipe(S.annotateKey({ description: "The one-based line of the offending marker." })),
    key: S.UndefinedOr(S.String).pipe(
      S.annotateKey({ description: "The section key, explicitly undefined when unknown." })
    )
  }).pipe($I.annotate("ScanFailure", { description: "A plain scanner failure with its reason and marker location." }))
) {}

export declare namespace ScanFailure {
  /**
   * `ScanFailure` as it is encoded.
   *
   * @see {@link ScanFailure} for the schema that checks fields such as `reason` and `line`
   * @category models
   */
  export interface Encoded {
    readonly reason: ScanFailureReason.Encoded
    readonly line: number
    readonly key: string | undefined
  }
}

/**
 * A scan that located every section unambiguously.
 *
 * **Example** (Construct an empty successful scan)
 *
 * ```ts
 * import { ScanSucceeded } from "./scan.ts"
 *
 * const result = ScanSucceeded.make({ ok: true, sections: [] })
 * void result.sections
 * ```
 *
 * @see {@link ScanSucceeded.Encoded} for fields such as `_tag` and `ok`
 * @category models
 */
export class ScanSucceeded extends S.Opaque<ScanSucceeded, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Succeeded", {
    ok: S.tag(true).pipe(S.annotateKey({ description: "The scan succeeded." })),
    sections: S.Array(S.suspend(() => PlacedSection)).pipe(
      S.annotateKey({ description: "Located sections in source order." })
    )
  }).pipe($I.annotate("ScanSucceeded", { description: "A scan that located every section unambiguously." }))
) {}

export declare namespace ScanSucceeded {
  /**
   * `ScanSucceeded` as it is encoded.
   *
   * @see {@link ScanSucceeded} for the schema that checks fields such as `_tag` and `ok`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Succeeded"
    readonly ok: true
    readonly sections: ReadonlyArray<PlacedSection.Encoded>
  }
}

/**
 * A scan refused at its first structural ambiguity.
 *
 * **Example** (Construct a failed scan)
 *
 * ```ts
 * import { ScanFailed, ScanFailure } from "./scan.ts"
 *
 * const result = ScanFailed.make({
 *   ok: false,
 *   failure: ScanFailure.make({ reason: "OrphanedEnd", line: 3, key: "tool" })
 * })
 * void result.failure.reason
 * ```
 *
 * @see {@link ScanFailed.Encoded} for fields such as `_tag` and `ok`
 * @category models
 */
export class ScanFailed extends S.Opaque<ScanFailed, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Failed", {
    ok: S.tag(false).pipe(S.annotateKey({ description: "The scan failed." })),
    failure: ScanFailure.pipe(S.annotateKey({ description: "The first structural failure." }))
  }).pipe($I.annotate("ScanFailed", { description: "A scan refused at its first structural ambiguity." }))
) {}

export declare namespace ScanFailed {
  /**
   * `ScanFailed` as it is encoded.
   *
   * @see {@link ScanFailed} for the schema that checks fields such as `_tag` and `ok`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Failed"
    readonly ok: false
    readonly failure: ScanFailure.Encoded
  }
}

/**
 * Either located sections or the first ambiguity, in plain-object form.
 *
 * **Example** (Validate a successful empty scan)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ScanResult, ScanSucceeded } from "./scan.ts"
 *
 * void S.is(ScanResult)(ScanSucceeded.make({ ok: true, sections: [] }))
 * ```
 *
 * @see {@link ScanResult.Encoded} for the input alternatives `ScanSucceeded.Encoded` and `ScanFailed.Encoded`
 * @category models
 */
export const ScanResult = S.Union([ScanSucceeded, ScanFailed]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("ScanResult", {
    description: "Either located sections or the first ambiguity, in plain-object form."
  })
)

export type ScanResult = typeof ScanResult.Type

export declare namespace ScanResult {
  /**
   * `ScanResult` as it is encoded.
   *
   * @see {@link ScanResult} for the schema that distinguishes the cases `ScanSucceeded.Encoded` and `ScanFailed.Encoded`
   * @category models
   */
  export type Encoded = ScanSucceeded.Encoded | ScanFailed.Encoded
}

const failedAt = (options: {
  readonly reason: ScanFailureReason
  readonly line: number
  readonly key: string
}): ScanResult =>
  ScanFailed.make({
    ok: false,
    failure: ScanFailure.make({ reason: options.reason, line: options.line, key: options.key })
  })

/**
 * Detects a document's dominant line ending.
 *
 * **Details**
 *
 * Any CRLF makes the document CRLF.
 *
 * **Example** (Detect CRLF in mixed line endings)
 *
 * ```ts
 * import { detectEol } from "./scan.ts"
 *
 * void detectEol("first\nsecond\r\n")
 * ```
 *
 * @category getters
 */
export const detectEol = (text: string): Eol => (Str.includes("\r\n")(text) ? "\r\n" : "\n")

/**
 * Collapse CRLF to LF.
 *
 * **Details**
 *
 * Applied to section content at parse time so that the `Section` values the
 * rest of the package compares are already canonical. Doing it here rather
 * than inside equality keeps `Eq.equals` honest for a consumer comparing
 * two sections directly, and it is what stops a CRLF document from reporting
 * drift on every single run.
 *
 * **Example** (Normalize section content to LF)
 *
 * ```ts
 * import { normalizeEol } from "./scan.ts"
 *
 * void normalizeEol("first\r\nsecond")
 * ```
 *
 * @category formatting
 */
export const normalizeEol = (text: string): string => Str.replace(/\r\n/g, "\n")(text)

const stripOneLeadingBreak = (text: string): string =>
  Str.startsWith("\r\n")(text) ? Str.slice(2)(text) : Str.startsWith("\n")(text) ? Str.slice(1)(text) : text

const stripOneTrailingBreak = (text: string): string =>
  Str.endsWith("\r\n")(text) ? Str.slice(0, -2)(text) : Str.endsWith("\n")(text) ? Str.slice(0, -1)(text) : text

const lineStarts = (text: string): ReadonlyArray<number> => {
  const starts = [0]
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "\n") {
      starts.push(index + 1)
    }
  }
  return starts
}

const lineAt: {
  (starts: ReadonlyArray<number>, offset: number): number
  (offset: number): (starts: ReadonlyArray<number>) => number
} = dual(2, (starts: ReadonlyArray<number>, offset: number): number => {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (A.getUnsafe(starts, mid) <= offset) {
      low = mid
    } else {
      high = mid - 1
    }
  }
  return low + 1
})

interface MarkerHit {
  readonly attributes?: R.ReadonlyRecord<string, string>
  readonly end: number
  readonly key: string
  readonly isBegin: boolean
  readonly start: number
  readonly style: CommentStyle
}

/**
 * The identity two sections must share to be duplicates of each other.
 *
 * **Details**
 *
 * The key and comment-style identity are separated by NUL. Content and attributes
 * do not participate in this identity.
 *
 * **Example** (Compare direct and curried section identities)
 *
 * ```ts
 * import { CommentStyle } from "@beep/managed-section/CommentStyle"
 * import { identityOf } from "./scan.ts"
 *
 * void (identityOf("tool", CommentStyle.hash) === identityOf(CommentStyle.hash)("tool"))
 * ```
 *
 * @category getters
 */
export const identityOf: {
  /**
   * Data-first: compute the identity for a section key and comment style.
   *
   * **Example** (Compute directly)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { identityOf } from "./scan.ts"
   *
   * void identityOf("tool", CommentStyle.hash)
   * ```
   */
  (key: string, style: CommentStyle): string
  /**
   * Data-last: compute the identity for a fixed comment style.
   *
   * **Example** (Apply in a pipe)
   *
   * ```ts
   * import { CommentStyle } from "@beep/managed-section/CommentStyle"
   * import { identityOf } from "./scan.ts"
   *
   * void identityOf(CommentStyle.hash)("tool")
   * ```
   */
  (style: CommentStyle): (key: string) => string
} = dual(2, (key: string, style: CommentStyle): string => `${key}\u0000${style.id}`)

const collectHits: {
  (text: string, dialect: SectionDialect): ReadonlyArray<MarkerHit>
  (dialect: SectionDialect): (text: string) => ReadonlyArray<MarkerHit>
} = dual(2, (text: string, dialect: SectionDialect): ReadonlyArray<MarkerHit> => {
  const hits: Array<MarkerHit> = []
  const countedMarkerStarts = MutableHashSet.empty<number>()
  for (const [style, match, attributes] of dialect.markerMatches(text)) {
    const startOption = O.fromUndefinedOr(match.index)
    if (O.isNone(startOption)) continue
    const start = startOption.value
    if (MutableHashSet.has(countedMarkerStarts, start)) continue
    MutableHashSet.add(countedMarkerStarts, start)
    hits.push({
      isBegin: match[1] === "BEGIN",
      key: A.getUnsafe(match, 2),
      style,
      start,
      end: start + match[0].length,
      attributes
    })
  }
  return A.sort(
    hits,
    Order.mapInput(Order.Number, (hit: MarkerHit) => hit.start)
  )
})

const placeSection = (options: {
  readonly text: string
  readonly starts: ReadonlyArray<number>
  readonly open: MarkerHit
  readonly hit: MarkerHit
}): PlacedSection => {
  const inner = stripOneTrailingBreak(
    stripOneLeadingBreak(Str.slice(options.open.end, options.hit.start)(options.text))
  )
  const content = normalizeEol(inner)
  const section = O.match(O.fromUndefinedOr(options.open.attributes), {
    onNone: () =>
      Section.make({
        key: options.open.key,
        commentStyle: options.open.style,
        content
      }),
    onSome: (attributes) =>
      Section.make({
        key: options.open.key,
        commentStyle: options.open.style,
        content,
        attributes
      })
  })
  return PlacedSection.make({
    section,
    start: options.open.start,
    end: options.hit.end,
    line: lineAt(options.starts, options.open.start)
  })
}

const closesSameKeyAndStyle: {
  (open: MarkerHit, hit: MarkerHit): boolean
  (hit: MarkerHit): (open: MarkerHit) => boolean
} = dual(2, (open: MarkerHit, hit: MarkerHit): boolean => open.key === hit.key && open.style.id === hit.style.id)

const closeOpenSection = (options: {
  readonly text: string
  readonly starts: ReadonlyArray<number>
  readonly open: O.Option<MarkerHit>
  readonly hit: MarkerHit
  readonly firstSeenAt: MutableHashMap.MutableHashMap<string, number>
}): Result.Result<PlacedSection, ScanResult> => {
  if (O.isNone(options.open) || !closesSameKeyAndStyle(options.open.value, options.hit)) {
    return Result.fail(
      failedAt({ reason: "OrphanedEnd", line: lineAt(options.starts, options.hit.start), key: options.hit.key })
    )
  }
  const opened = options.open.value
  const identity = identityOf(opened.key, opened.style)
  if (MutableHashMap.has(options.firstSeenAt, identity)) {
    return Result.fail(
      failedAt({ reason: "DuplicateSection", line: lineAt(options.starts, opened.start), key: opened.key })
    )
  }
  MutableHashMap.set(options.firstSeenAt, identity, opened.start)
  return Result.succeed(placeSection({ text: options.text, starts: options.starts, open: opened, hit: options.hit }))
}

/**
 * Locate every managed section, in document order.
 *
 * **Details**
 *
 * A bounded linear pass — no recursion, so no stack-overflow surface on
 * hostile input. Sections cannot nest: a begin marker encountered while
 * another section is open is `OverlappingSections`, not an inner block.
 *
 * **Example** (Locate a section from generated marker lines)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { CommentStyle } from "@beep/managed-section/CommentStyle"
 * import { SectionId } from "@beep/managed-section/Section"
 * import { SectionDialect } from "@beep/managed-section/SectionDialect"
 * import { scan } from "./scan.ts"
 *
 * const dialect = SectionDialect.default
 * const id = SectionId.make({ key: "tool", commentStyle: CommentStyle.hash })
 * const text = A.join([dialect.beginMarker(id), "echo hello", dialect.endMarker(id)], "\n")
 * const result = scan(text, dialect)
 * void result.ok
 * ```
 *
 * @category converting
 */
export const scan: {
  /**
   * Data-first: scan document text with a dialect.
   *
   * **Example** (Scan directly)
   *
   * ```ts
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   * import { scan } from "./scan.ts"
   *
   * void scan("plain\n", SectionDialect.default).ok
   * ```
   */
  (text: string, dialect: SectionDialect): ScanResult
  /**
   * Data-last: scan document text for a fixed dialect.
   *
   * **Example** (Apply in a pipe)
   *
   * ```ts
   * import { SectionDialect } from "@beep/managed-section/SectionDialect"
   * import { scan } from "./scan.ts"
   *
   * void scan(SectionDialect.default)("plain\n").ok
   * ```
   */
  (dialect: SectionDialect): (text: string) => ScanResult
} = dual(2, (text: string, dialect: SectionDialect): ScanResult => {
  const starts = lineStarts(text)
  const sections: Array<PlacedSection> = []
  const firstSeenAt = MutableHashMap.empty<string, number>()
  let open: O.Option<MarkerHit> = O.none()

  for (const hit of collectHits(text, dialect)) {
    if (hit.isBegin) {
      if (O.isSome(open)) {
        return failedAt({ reason: "OverlappingSections", line: lineAt(starts, hit.start), key: hit.key })
      }
      open = O.some(hit)
      continue
    }
    const placed = closeOpenSection({ text, starts, open, hit, firstSeenAt })
    if (Result.isFailure(placed)) return placed.failure
    sections.push(placed.success)
    open = O.none()
  }

  return O.match(open, {
    onNone: () => ScanSucceeded.make({ ok: true, sections }),
    onSome: (opened) => failedAt({ reason: "UnterminatedSection", line: lineAt(starts, opened.start), key: opened.key })
  })
})
