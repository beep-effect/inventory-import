/**
 * Versioned text normalization shared by verified-span location and persistence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { flow } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableList from "effect/MutableList"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "../internal/identity.ts"

const MarkLeadingText = S.String.check(
  S.isPattern(/^\p{M}/u, {
    title: "Mark-Leading Text",
    description: "Checks for text whose first code point is a Unicode combining mark."
  })
).pipe($I.annotate("MarkLeadingText", { description: "Text whose first code point is a Unicode combining mark." }))

const WhitespaceCodePoint = S.String.check(
  S.isPattern(/^\s$/u, {
    title: "Whitespace Code Point",
    description: "Checks for one Unicode whitespace code point."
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
 * @see {@link NormalizedTextWithRawOffsets.Encoded} for fields such as `ends` and `starts`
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
   * @see {@link NormalizedTextWithRawOffsets} for the schema that checks fields such as `ends` and `starts`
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

// The end of an open whitespace run waits here until the run closes, so a run of any length gives one entry.
interface NormalizationScan {
  readonly starts: MutableList.MutableList<number>
  readonly ends: MutableList.MutableList<number>
  readonly points: MutableList.MutableList<string>
  readonly leadingMarks: Memo<boolean>
  readonly clusterForms: Memo<ClusterForm>
  readonly joins: Memo<boolean>
  readonly clusterStart: MutableRef.MutableRef<number>
  readonly clusterEnd: MutableRef.MutableRef<number>
  readonly openSpaceEnd: MutableRef.MutableRef<O.Option<number>>
}

const rawCluster = ({ scan, source }: { readonly scan: NormalizationScan; readonly source: string }): string =>
  Str.slice(MutableRef.get(scan.clusterStart), MutableRef.get(scan.clusterEnd))(source)

const closeSpace = (scan: NormalizationScan): void => {
  const open = MutableRef.get(scan.openSpaceEnd)
  if (O.isNone(open)) return
  MutableList.append(scan.ends, open.value)
  MutableRef.set(scan.openSpaceEnd, O.none())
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
  const clusterStart = MutableRef.get(scan.clusterStart)
  const clusterEnd = MutableRef.get(scan.clusterEnd)
  if (whitespace) {
    if (scan.openSpaceEnd.pipe(MutableRef.get, O.isNone)) {
      MutableList.append(scan.starts, clusterStart)
      MutableList.append(scan.points, " ")
    }
    MutableRef.set(scan.openSpaceEnd, O.some(clusterEnd))
    return
  }
  closeSpace(scan)
  for (let unit = 0; unit < point.length; unit++) {
    MutableList.append(scan.starts, clusterStart)
    MutableList.append(scan.ends, clusterEnd)
  }
  MutableList.append(scan.points, point)
}

const emitCluster = ({ scan, source }: { readonly scan: NormalizationScan; readonly source: string }): void => {
  const [, emitted] = formOf({ scan, text: rawCluster({ scan, source }) })
  for (const point of emitted) {
    appendNormalizedPoint({ scan, emitted: point })
  }
}

const scanPoint = ({ point, scan, source }: ScanPoint): void => {
  const clusterEnd = MutableRef.get(scan.clusterEnd)
  const pointEnd = clusterEnd + point.length
  const cluster = rawCluster({ scan, source })
  if (
    nfkcFormStartsWithMark({ scan, text: point }) ||
    scan.joins({ key: cluster + point, compute: () => joinsCluster({ scan, rawCluster: cluster, point }) })
  ) {
    MutableRef.set(scan.clusterEnd, pointEnd)
    return
  }
  emitCluster({ scan, source })
  MutableRef.set(scan.clusterStart, clusterEnd)
  MutableRef.set(scan.clusterEnd, pointEnd)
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
    clusterEnd: MutableRef.make(0),
    clusterForms: memo(),
    clusterStart: MutableRef.make(0),
    ends: MutableList.make(),
    joins: memo(),
    leadingMarks: memo(),
    openSpaceEnd: MutableRef.make<O.Option<number>>(O.none()),
    points: MutableList.make(),
    starts: MutableList.make()
  }
  for (const point of source) {
    scanPoint({ scan, source, point })
  }
  emitCluster({ scan, source })
  closeSpace(scan)

  return NormalizedTextWithRawOffsets.make({
    ends: MutableList.toArray(scan.ends),
    starts: MutableList.toArray(scan.starts),
    text: A.join(MutableList.toArray(scan.points), "")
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
