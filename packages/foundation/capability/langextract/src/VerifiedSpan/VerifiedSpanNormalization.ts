/**
 * Versioned text normalization shared by verified-span location and persistence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { flow } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../internal/identity.ts"

const MarkLeadingText = S.String.check(
  S.isPattern(/^\p{M}/u, {
    title: "Mark-Leading Text",
    description: "Checks for text whose first code point is a Unicode combining mark.",
    message: "Expected text that starts with a Unicode combining-mark code point."
  })
).pipe($I.annotate("MarkLeadingText", { description: "Text whose first code point is a Unicode combining mark." }))

const WhitespaceCodePoint = S.String.check(
  S.isPattern(/^\s$/u, {
    title: "Whitespace Code Point",
    description: "Checks for one Unicode whitespace code point.",
    message: "Expected one Unicode whitespace code point."
  })
).pipe($I.annotate("WhitespaceCodePoint", { description: "One Unicode whitespace code point." }))

/**
 * Normalized locator text paired with the raw UTF-16 source range behind each normalized code unit.
 *
 * **Example** (Read the normalized text)
 *
 * ```ts
 * import { NormalizedTextWithRawOffsets } from "@beep/langextract/VerifiedSpan/VerifiedSpanNormalization"
 *
 * NormalizedTextWithRawOffsets.make({ ends: [1], starts: [0], text: "a" }).text // => "a"
 * ```
 *
 * @category models
 */
export class NormalizedTextWithRawOffsets extends S.Opaque<
  NormalizedTextWithRawOffsets,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    ends: S.Array(S.Natural),
    starts: S.Array(S.Natural),
    text: S.String
  }).pipe(
    $I.annotate("NormalizedTextWithRawOffsets", {
      description: "Normalized locator text paired with the raw UTF-16 source range behind each normalized code unit."
    })
  )
) {}

export declare namespace NormalizedTextWithRawOffsets {
  /**
   * Encoded representation of {@link NormalizedTextWithRawOffsets}.
   *
   * @category models
   */
  export interface Encoded {
    readonly ends: ReadonlyArray<number>
    readonly starts: ReadonlyArray<number>
    readonly text: string
  }
}

const isMarkLeading = S.is(MarkLeadingText)
const isWhitespace = S.is(WhitespaceCodePoint)
const normalizeUnicode = Str.normalize("NFKC")
const straightenQuotes = flow(Str.replace(/[‘’‚‛]/gu, "'"), Str.replace(/[“”„‟]/gu, '"'))

type EmittedPoint = readonly [point: string, whitespace: boolean]

type ClusterForm = readonly [nfkcForJoinChecks: string, quoteStraightenedPoints: ReadonlyArray<EmittedPoint>]

const MAX_MEMO_KEY_LENGTH = 32

interface MemoLookup<Value> {
  readonly key: string
  readonly compute: () => Value
}

type Memo<Value> = (lookup: MemoLookup<Value>) => Value

const memo = <Value>(): Memo<Value> => {
  const cache = MutableHashMap.empty<string, Value>()
  return ({ compute, key }) => {
    if (key.length > MAX_MEMO_KEY_LENGTH) {
      return compute()
    }
    const cached = MutableHashMap.get(cache, key)
    if (O.isSome(cached)) {
      return cached.value
    }
    const value = compute()
    MutableHashMap.set(cache, key, value)
    return value
  }
}

const clusterForm = (rawCluster: string): ClusterForm => {
  const normalized = normalizeUnicode(rawCluster)
  return [normalized, A.map(A.fromIterable(straightenQuotes(normalized)), (point) => [point, isWhitespace(point)])]
}

interface NormalizationScan {
  readonly starts: Array<number>
  readonly ends: Array<number>
  readonly points: Array<string>
  readonly leadingMarks: Memo<boolean>
  readonly clusterForms: Memo<ClusterForm>
  readonly joins: Memo<boolean>
  clusterStart: number
  clusterEnd: number
  lastPointIsSpace: boolean
}

interface ScanText {
  readonly scan: NormalizationScan
  readonly text: string
}

interface ScanPoint {
  readonly scan: NormalizationScan
  readonly source: string
  readonly point: string
}

const formOf = ({ scan, text }: ScanText): ClusterForm =>
  scan.clusterForms({ key: text, compute: () => clusterForm(text) })

const nfkcFormStartsWithMark = ({ scan, text }: ScanText): boolean =>
  scan.leadingMarks({ key: text, compute: () => isMarkLeading(formOf({ scan, text })[0]) })

const joinsCluster = (join: {
  readonly scan: NormalizationScan
  readonly rawCluster: string
  readonly point: string
}): boolean =>
  normalizeUnicode(join.rawCluster + join.point) !==
  formOf({ scan: join.scan, text: join.rawCluster })[0] + formOf({ scan: join.scan, text: join.point })[0]

const appendNormalizedPoint = ({
  emitted: [point, whitespace],
  scan
}: {
  readonly scan: NormalizationScan
  readonly emitted: EmittedPoint
}): void => {
  const { clusterEnd, clusterStart, ends, points, starts } = scan
  if (!whitespace) {
    for (let unit = 0; unit < point.length; unit++) {
      starts.push(clusterStart)
      ends.push(clusterEnd)
    }
    points.push(point)
    scan.lastPointIsSpace = false
    return
  }
  if (scan.lastPointIsSpace) {
    ends[ends.length - 1] = clusterEnd
    return
  }
  starts.push(clusterStart)
  ends.push(clusterEnd)
  points.push(" ")
  scan.lastPointIsSpace = true
}

const emitCluster = ({ scan, source }: { readonly scan: NormalizationScan; readonly source: string }): void => {
  const [, emitted] = formOf({ scan, text: Str.slice(scan.clusterStart, scan.clusterEnd)(source) })
  for (const point of emitted) {
    appendNormalizedPoint({ scan, emitted: point })
  }
}

const scanPoint = ({ point, scan, source }: ScanPoint): void => {
  const pointEnd = scan.clusterEnd + point.length
  const rawCluster = Str.slice(scan.clusterStart, scan.clusterEnd)(source)
  if (
    nfkcFormStartsWithMark({ scan, text: point }) ||
    scan.joins({ key: rawCluster + point, compute: () => joinsCluster({ scan, rawCluster, point }) })
  ) {
    scan.clusterEnd = pointEnd
    return
  }
  emitCluster({ scan, source })
  scan.clusterStart = scan.clusterEnd
  scan.clusterEnd = pointEnd
}

/**
 * Normalizes locator text while keeping the raw UTF-16 range behind every normalized code unit.
 *
 * **Details**
 *
 * One left-to-right pass splits the source into raw clusters, half-open UTF-16 ranges whose code points normalize as
 * one unit. A cluster closes as soon as the next code point does not join it, and its output depends only on output
 * already emitted, so each cluster is normalized and appended during the scan. Every normalized code unit gets one
 * entry in `starts` and `ends`, so a raw code unit may sit behind several entries. A whitespace run collapses to one
 * space whose raw range spans the whole run. An empty source yields empty text and empty offset maps.
 *
 * **Example** (Normalize locator text with offsets)
 *
 * ```ts
 * import { normalizeWithRawOffsets } from "@beep/langextract/VerifiedSpan/VerifiedSpanNormalization"
 *
 * normalizeWithRawOffsets("office").text // => "office"
 * ```
 *
 * @category converting
 */
export const normalizeWithRawOffsets = (source: string): NormalizedTextWithRawOffsets => {
  const scan: NormalizationScan = {
    clusterEnd: 0,
    clusterForms: memo(),
    clusterStart: 0,
    ends: [],
    joins: memo(),
    lastPointIsSpace: false,
    leadingMarks: memo(),
    points: [],
    starts: []
  }
  for (const point of source) {
    scanPoint({ scan, source, point })
  }
  emitCluster({ scan, source })

  return NormalizedTextWithRawOffsets.make({
    ends: scan.ends,
    starts: scan.starts,
    text: A.join(scan.points, "")
  })
}

/**
 * Normalizes text only for deterministic location and persisted association checks.
 *
 * **Details**
 *
 * The result uses NFKC, straight quote equivalents and collapsed whitespace. It is never evidence text: a successful
 * API always recovers and emits a raw source slice.
 *
 * **Example** (Normalize locator candidate text)
 *
 * ```ts
 * import { normalizeTextLocator } from "@beep/langextract/VerifiedSpan/VerifiedSpanNormalization"
 *
 * normalizeTextLocator("“ofﬁce”\nrecord") // => "\"office\" record"
 * ```
 *
 * @category converting
 */
export const normalizeTextLocator = (value: string): string => normalizeWithRawOffsets(value).text
