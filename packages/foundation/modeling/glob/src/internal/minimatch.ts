/**
 * The minimatch engine: compiles a glob into per-segment matchers and matches paths against them. It reads no ambient platform; the platform is an option.
 *
 * **Details**
 *
 * Ported from minimatch@10.2.5 (https://github.com/isaacs/minimatch, BlueOak-1.0.0); its notice is in the package's LICENSE.
 *
 * - NO ambient environment detection: defaultPlatform (process.platform and
 *   the __MINIMATCH_TESTING_PLATFORM__ env read) is deleted; platform is an
 *   explicit option defaulting to "posix". All win32 handling (UNC, drive
 *   letters, backslash splitting, windowsNoMagicRoot) is kept behind it.
 * - Dropped surface: the minimatch() convenience function, filter, match,
 *   defaults(), sep, the nonull option (only meaningful for match lists),
 *   the debug option and its console.error wiring (the no-op debug() method
 *   and its call sites are kept so the bodies diff cleanly against
 *   upstream), and the deprecated allowWindowsEscape.
 * - maxGlobstarRecursion is validated by assertCap (a NaN or non-integer cap
 *   is a wiring bug and dies as an InvalidCap defect). The
 *   #matchGlobStarBodySections limit check is kept verbatim: exceeding it is
 *   upstream's intentional false negative — an acceptable break in
 *   correctness for security — and must never throw; match() stays total.
 * - braceExpand keeps the CVE-2022-3517 ReDoS-safe pre-check regex verbatim
 *   (credit: Yeting Li). Budget exhaustion inside the expander throws the
 *   typed guard signal instead of silently truncating (see
 *   braceExpansion.ts).
 * - The fs-walk optimizer passes (adjascentGlobstarOptimize, spelled as
 *   upstream spells it, levelOneOptimize, levelTwoFileOptimize,
 *   firstPhasePreProcess, secondPhasePreProcess, partsMatch) are kept
 *   unchanged behind optimizationLevel.
 * - Characters are counted by code point, as minimatch counts them since
 *   11.0.0, so every expression has the `u` flag. Other answers stay those of
 *   10.x. Where half of a pair in a pattern stands beside a wildcard and the
 *   path has the whole pair, upstream compares by half; an expression here
 *   does not.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { defect } from "@beep/utils/Defect"

import { EXPANSION_MAX } from "../GlobGuard.schema.ts"
import type { Platform } from "../Platform.schema.ts"
import { assertValidPattern } from "./assertValidPattern.ts"
import { AST } from "./ast.ts"
import { expand } from "./braceExpansion.ts"
import type { Buffer } from "./buffer.ts"
import { makeBuffer } from "./buffer.ts"
import { codePointLength, splitsPair } from "./codePoints.ts"
import { $I } from "./identity.ts"
import { GuardExceeded, MAX_GLOBSTAR_RECURSION, MAX_SPLIT_CELLS, assertCap } from "./limits.ts"
import type { EngineOptionsInput, MMRegExp, ParseReturn, ParseReturnFiltered } from "./types.ts"
import { GLOBSTAR } from "./types.ts"

/**
 * The marker that stands for a `**` segment in a parsed pattern.
 *
 * @category constants
 */
export { GLOBSTAR }
/**
 * The engine options a caller may pass, in their encoded form.
 *
 * @category models
 */
export type { EngineOptionsInput } from "./types.ts"
/**
 * One parsed segment of a pattern: a literal, the globstar marker or a compiled expression.
 *
 * @category models
 */
export type { ParseReturn } from "./types.ts"

/**
 * Programmer error raised when the internal matcher reaches an impossible state while matching a path against a compiled pattern.
 *
 * **Example** (Describe an engine invariant violation)
 *
 * ```ts
 * import { MinimatchError } from "./minimatch.ts"
 *
 * const error = MinimatchError.make({ message: "Unexpected matching state" })
 * error.message // => "Unexpected matching state"
 * ```
 *
 * @see {@link MinimatchError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class MinimatchError extends S.TaggedError<MinimatchError, { readonly brand: unique symbol }>(
  $I.id("MinimatchError")
)(
  "MinimatchError",
  {
    message: S.String.pipe(
      S.annotateKey({
        description: "Describes the internal matching invariant that was violated."
      })
    )
  },
  {
    description:
      "Programmer error raised when the internal matcher reaches an impossible state while matching a path against a compiled pattern."
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace MinimatchError {
  /**
   * `MinimatchError` as it is encoded.
   *
   * @see {@link MinimatchError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "MinimatchError"
    readonly message: string
  }
}

/** Where `x` first stands in `xs` at or after `from`, or -1, as a native `indexOf` answers. */
/** Whether a segment is the empty text; a hole a sparse list leaves reads as no segment. */
const isEmptySegment = (segment: string | undefined): boolean => P.isString(segment) && Str.isEmpty(segment)

const indexOfFrom: {
  <T>(xs: ReadonlyArray<T>, x: T, from: number): number
  <T>(x: T, from: number): (xs: ReadonlyArray<T>) => number
} = dual(3, <T>(xs: ReadonlyArray<T>, x: T, from: number): number =>
  O.getOrElse(
    A.findFirstIndex(xs, (v, i) => i >= from && v === x),
    () => -1
  )
)

/** A copy of `xs` with `value` at `index`, as assigning to that index of a copy answers. */
const replacedAt: {
  <T>(xs: ReadonlyArray<T>, index: number, value: T): Array<T>
  <T>(index: number, value: T): (xs: ReadonlyArray<T>) => Array<T>
} = dual(3, <T>(xs: ReadonlyArray<T>, index: number, value: T): Array<T> =>
  A.map(xs, (x, i) => (i === index ? value : x))
)

/** The members of `xs` from `start` up to `end`, as a native `slice` answers. */
const sliceOf: {
  <T>(xs: ReadonlyArray<T>, start: number, end: number): Array<T>
  <T>(start: number, end: number): (xs: ReadonlyArray<T>) => Array<T>
} = dual(3, <T>(xs: ReadonlyArray<T>, start: number, end: number): Array<T> => A.take(A.drop(xs, start), end - start))

const starDotExtRE = /^\*+([^+@!?*[(]*)$/
const starDotExtTest = (ext: string) => (f: string) => !Str.startsWith(".")(f) && Str.endsWith(ext)(f)
const starDotExtTestDot = (ext: string) => (f: string) => Str.endsWith(ext)(f)
/** Whether a text ends with these whole characters. As upstream, only `nocase` asks it: with the case kept, half of a pair may end a text. */
const endsWithWhole = (end: string) => (text: string) =>
  Str.endsWith(end)(text) && !splitsPair(text, text.length - end.length)
const starDotExtTestNocase = (ext: string) => {
  const lower = Str.toLowerCase(ext)
  return (f: string) => !Str.startsWith(".")(f) && endsWithWhole(lower)(Str.toLowerCase(f))
}
const starDotExtTestNocaseDot = (ext: string) => {
  const lower = Str.toLowerCase(ext)
  return (f: string) => endsWithWhole(lower)(Str.toLowerCase(f))
}
const starDotStarRE = /^\*+\.\*+$/
const starDotStarTest = (f: string) => !Str.startsWith(".")(f) && Str.includes(".")(f)
const starDotStarTestDot = (f: string) => f !== "." && f !== ".." && Str.includes(".")(f)
const dotStarRE = /^\.\*+$/
const dotStarTest = (f: string) => f !== "." && f !== ".." && Str.startsWith(".")(f)
const starRE = /^\*+$/
const starTest = (f: string) => Str.isNonEmpty(f) && !Str.startsWith(".")(f)
const starTestDot = (f: string) => Str.isNonEmpty(f) && f !== "." && f !== ".."
const qmarksRE = /^\?+([^+@!?*[(]*)?$/
const qmarksTestNoExt = ([$0]: [string]) => {
  const len = codePointLength($0)
  return (f: string) => codePointLength(f) === len && !Str.startsWith(".")(f)
}
const qmarksTestNoExtDot = ([$0]: [string]) => {
  const len = codePointLength($0)
  return (f: string) => codePointLength(f) === len && f !== "." && f !== ".."
}
const qmarksNocaseWith =
  (noextFor: (m: [string]) => (f: string) => boolean) =>
  ([$0, ext = ""]: RegExpMatchArray) => {
    const noext = noextFor([$0])
    if (Str.isEmpty(ext)) return noext
    const lower = Str.toLowerCase(ext)
    return (f: string) => noext(f) && endsWithWhole(lower)(Str.toLowerCase(f))
  }
const qmarksCaseWith =
  (noextFor: (m: [string]) => (f: string) => boolean) =>
  ([$0, ext = ""]: RegExpMatchArray) => {
    const noext = noextFor([$0])
    return Str.isEmpty(ext) ? noext : (f: string) => noext(f) && Str.endsWith(ext)(f)
  }
const qmarksTestNocase = qmarksNocaseWith(qmarksTestNoExt)
const qmarksTestNocaseDot = qmarksNocaseWith(qmarksTestNoExtDot)
const qmarksTestDot = qmarksCaseWith(qmarksTestNoExtDot)
const qmarksTest = qmarksCaseWith(qmarksTestNoExt)

const anyCharButSlashUnescapedSinceNewRegExpTakesSlashLiterally = "[^/]"

const star = `${anyCharButSlashUnescapedSinceNewRegExpTakesSlashLiterally}*?`

const twoStarAnySegmentsButDotOrDotDot = "(?:(?!(?:\\/|^)(?:\\.{1,2})($|\\/)).)*?"

const twoStarNoSegmentStartingWithDot = "(?:(?!(?:\\/|^)\\.).)*?"

const reDoSSafeBraceSetProbe = /\{(?:(?!\{).)*}/

const doubleBackslashPairs = Str.replace(/\\\\/g, "\\\\\\\\")
const escapeBracketedBraces = Str.replace(/\[([{}])\]/g, "[\\$1]")

/**
 * Expands brace alternatives and numeric ranges into concrete glob patterns.
 *
 * **Details**
 *
 * Invalid brace sets remain unexpanded. With `nobrace`, the original pattern is returned
 * as the only result. Expansion budgets are passed to the guarded brace expander.
 *
 * **Example** (Expand file extensions)
 *
 * ```ts
 * import { braceExpand } from "./minimatch.ts"
 *
 * braceExpand("file.{ts,js}") // => ["file.ts", "file.js"]
 * ```
 *
 * @category converting
 */
export const braceExpand: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Expand extensions in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { braceExpand } from "./minimatch.ts"
   *
   * pipe("file.{ts,js}", braceExpand({ nobrace: false })) // => ["file.ts", "file.js"]
   * ```
   */
  (options?: EngineOptionsInput): (pattern: string) => Array<string>
  /**
   * Data-first: the pattern, then the options.
   *
   * **Example** (Keep braces with nobrace)
   *
   * ```ts
   * import { braceExpand } from "./minimatch.ts"
   *
   * braceExpand("file.{ts,js}", { nobrace: true }) // => ["file.{ts,js}"]
   * ```
   */
  (pattern: string, options?: EngineOptionsInput): Array<string>
} = dual(
  (args) => P.isString(args[0]),
  (pattern: string, options: EngineOptionsInput = {}): Array<string> => {
    assertValidPattern(pattern)

    if (options.nobrace === true || !reDoSSafeBraceSetProbe.test(pattern)) {
      return [pattern]
    }

    const opts = options.braceExpandMax === undefined ? {} : { max: options.braceExpandMax }
    const backslashPairsKeptEscaped = doubleBackslashPairs(pattern)
    const braceInput =
      options.windowsPathsNoEscape === true
        ? escapeBracketedBraces(backslashPairsKeptEscaped)
        : backslashPairsKeptEscaped
    return expand(braceInput, opts)
  }
)

const squeezeEmptyAndDotParts = (parts: Array<string>): boolean => {
  const squeezed = squeezeInteriorParts(parts)
  return collapseLoneDotPair(parts) || squeezed
}

const isEmptyOrDot = (p: string | undefined): boolean => p === "." || (P.isString(p) && Str.isEmpty(p))

const squeezeInteriorParts = (parts: Array<string>): boolean => {
  let didSomething = false
  for (let i = 1; i < parts.length - 1; i++) {
    const isUncLead =
      i === 1 && O.exists(A.get(parts, i), isEmptySegment) && P.isString(parts[0]) && Str.isEmpty(parts[0])
    if (!isUncLead && isEmptyOrDot(parts[i])) {
      didSomething = true
      parts.splice(i, 1)
      i--
    }
  }
  return didSomething
}

const collapseLoneDotPair = (parts: Array<string>): boolean => {
  if (parts[0] !== "." || parts.length !== 2 || !isEmptyOrDot(parts[1])) return false
  parts.pop()
  return true
}

const nonCollapsibleParents = HashSet.make("", ".", "..", "**")
const isCollapsibleParent = (p: string | undefined): p is string =>
  p !== undefined && !HashSet.has(nonCollapsibleParents, p)

const collapseParentSegments: {
  (parts: Array<string>, removedPairInPlace: (dotDotIndex: number, parent: string) => boolean): boolean
  (removedPairInPlace: (dotDotIndex: number, parent: string) => boolean): (parts: Array<string>) => boolean
} = dual(2, (parts: Array<string>, removedPairInPlace: (dotDotIndex: number, parent: string) => boolean): boolean => {
  let didSomething = false
  let dd = indexOfFrom(parts, "..", 1)
  while (dd !== -1) {
    const p = parts[dd - 1]
    if (isCollapsibleParent(p) && removedPairInPlace(dd, p)) {
      didSomething = true
      const resumeTwoPlacesBackAfterRemoval = dd - 2
      dd = resumeTwoPlacesBackAfterRemoval
    }
    dd = indexOfFrom(parts, "..", dd + 1)
  }
  return didSomething
})

const globMagic = /[?*]|[+@!]\(.*?\)|\[|]/
const regExpEscape = Str.replace(/[[\]{}()*+?.\\^$|]/g, "\\$&")

const fastTestForMostCommonPartShapesFirstMatchWins: {
  (pattern: string, options: EngineOptionsInput): null | ((f: string) => boolean)
  (options: EngineOptionsInput): (pattern: string) => null | ((f: string) => boolean)
} = dual(2, (pattern: string, options: EngineOptionsInput): null | ((f: string) => boolean) => {
  if (starRE.test(pattern)) return options.dot === true ? starTestDot : starTest
  const mStarDotExt = O.getOrNull(Str.match(starDotExtRE)(pattern))
  if (mStarDotExt !== null) return mStarDotExt[1] === undefined ? null : starDotExtTestFor(options)(mStarDotExt[1])
  return selectLaterFastTest(pattern, options)
})

const selectLaterFastTest: {
  (pattern: string, options: EngineOptionsInput): null | ((f: string) => boolean)
  (options: EngineOptionsInput): (pattern: string) => null | ((f: string) => boolean)
} = dual(2, (pattern: string, options: EngineOptionsInput): null | ((f: string) => boolean) => {
  const mQmarks = O.getOrNull(Str.match(qmarksRE)(pattern))
  if (mQmarks !== null) return qmarksTestFor(options)(mQmarks)
  if (starDotStarRE.test(pattern)) return options.dot === true ? starDotStarTestDot : starDotStarTest
  return dotStarRE.test(pattern) ? dotStarTest : null
})

const starDotExtTestFor = (options: EngineOptionsInput): ((ext: string) => (f: string) => boolean) => {
  if (options.nocase === true) return options.dot === true ? starDotExtTestNocaseDot : starDotExtTestNocase
  return options.dot === true ? starDotExtTestDot : starDotExtTest
}

const qmarksTestFor = (options: EngineOptionsInput): ((m: RegExpMatchArray) => (f: string) => boolean) => {
  if (options.nocase === true) return options.dot === true ? qmarksTestNocaseDot : qmarksTestNocase
  return options.dot === true ? qmarksTestDot : qmarksTest
}

const demoteGlobstars = (globParts: Array<Array<string>>): void => {
  for (const partset of globParts) {
    for (let j = 0; j < partset.length; j++) {
      if (partset[j] === "**") partset[j] = "*"
    }
  }
}

const isUncHostPart = (p: string | undefined): boolean => p === "?" || (p !== undefined && !globMagic.test(p))

const isUncRootWithoutMagicInHostOrShare = (s: ReadonlyArray<string>): boolean =>
  P.isString(s[0]) &&
  Str.isEmpty(s[0]) &&
  P.isString(s[1]) &&
  Str.isEmpty(s[1]) &&
  isUncHostPart(s[2]) &&
  s[3] !== undefined &&
  !globMagic.test(s[3])

const isDriveLetter = (p: unknown): boolean => P.isString(p) && /^[a-z]:$/i.test(p)

const isUncDriveSetWithLiteralQuestionHost: {
  (p: ReadonlyArray<ParseReturnFiltered>, rawGlobParts: ReadonlyArray<string> | undefined): boolean
  (rawGlobParts: ReadonlyArray<string> | undefined): (p: ReadonlyArray<ParseReturnFiltered>) => boolean
} = dual(
  2,
  (p: ReadonlyArray<ParseReturnFiltered>, rawGlobParts: ReadonlyArray<string> | undefined): boolean =>
    P.isString(p[0]) &&
    Str.isEmpty(p[0]) &&
    P.isString(p[1]) &&
    Str.isEmpty(p[1]) &&
    rawGlobParts?.[2] === "?" &&
    isDriveLetter(p[3])
)

const collapsesIntoParent = (prev: string | undefined): boolean =>
  prev !== undefined && Str.isNonEmpty(prev) && prev !== ".." && prev !== "." && prev !== "**"

const isEmptyTextPart = (part: ParseReturn | undefined): boolean => P.isString(part) && Str.isEmpty(part)

const driveLetterIndexOfPlainOrUncDrivePath = (parts: ReadonlyArray<ParseReturn>): number | undefined => {
  if (isDriveLetter(parts[0])) return 0
  return isEmptyTextPart(parts[0]) && isEmptyTextPart(parts[1]) && parts[2] === "?" && isDriveLetter(parts[3])
    ? 3
    : undefined
}

/** Where file and pattern share a drive letter, by index in each, with the file's spelling of it. */
const sharedDriveLetter: {
  (file: ReadonlyArray<string>, pattern: ReadonlyArray<ParseReturn>): O.Option<readonly [number, number, string]>
  (pattern: ReadonlyArray<ParseReturn>): (file: ReadonlyArray<string>) => O.Option<readonly [number, number, string]>
} = dual(
  2,
  (file: ReadonlyArray<string>, pattern: ReadonlyArray<ParseReturn>): O.Option<readonly [number, number, string]> => {
    const fdi = driveLetterIndexOfPlainOrUncDrivePath(file)
    const pdi = driveLetterIndexOfPlainOrUncDrivePath(pattern)
    if (fdi === undefined || pdi === undefined) return O.none()
    const fd = file[fdi]
    const pd = pattern[pdi]
    if (!P.isString(fd) || !P.isString(pd) || Str.toLowerCase(fd) !== Str.toLowerCase(pd)) return O.none()
    return O.some([fdi, pdi, fd])
  }
)

const emptyOrDots = HashSet.make("", ".", "..")
const isNamedSegment = (p: string | undefined): boolean => p !== undefined && !HashSet.has(emptyOrDots, p)

const dedupeGlobstarRun: {
  (parts: Array<string>, gs: number): void
  (gs: number): (parts: Array<string>) => void
} = dual(2, (parts: Array<string>, gs: number): void => {
  let lastGlobstarOfRun = gs
  while (parts[lastGlobstarOfRun + 1] === "**") lastGlobstarOfRun++
  const redundantGlobstarsAfterFirst = lastGlobstarOfRun - gs
  if (redundantGlobstarsAfterFirst > 0) parts.splice(gs + 1, redundantGlobstarsAfterFirst)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/glob/decisions/2026-11-23-minimatch-optimizer-rewrites.md
interface SplitCellBudget {
  readonly copiedCells: MutableRef.MutableRef<number>
}

const reserveSplitRow: {
  (parts: Array<string>, globParts: Array<Array<string>>, max: number, budget: SplitCellBudget): void
  (globParts: Array<Array<string>>, max: number, budget: SplitCellBudget): (parts: Array<string>) => void
} = dual(4, (parts: Array<string>, globParts: Array<Array<string>>, max: number, budget: SplitCellBudget): void => {
  if (globParts.length >= max) {
    return defect(GuardExceeded.fromReason("ExpansionBudgetExceeded", max, globParts.length + 1))
  }
  const copiedCells = MutableRef.get(budget.copiedCells) + parts.length - 1
  if (copiedCells > MAX_SPLIT_CELLS) {
    return defect(GuardExceeded.fromReason("ExpansionBudgetExceeded", MAX_SPLIT_CELLS, copiedCells))
  }
  MutableRef.set(budget.copiedCells, copiedCells)
})

const splitGlobstarParents: {
  (parts: Array<string>, globParts: Array<Array<string>>, max: number, budget: SplitCellBudget): boolean
  (globParts: Array<Array<string>>, max: number, budget: SplitCellBudget): (parts: Array<string>) => boolean
} = dual(4, (parts: Array<string>, globParts: Array<Array<string>>, max: number, budget: SplitCellBudget): boolean => {
  let didSomething = false
  let gs = indexOfFrom(parts, "**", 0)
  while (gs !== -1) {
    dedupeGlobstarRun(parts, gs)
    if (parts[gs + 1] === ".." && isNamedSegment(parts[gs + 2]) && isNamedSegment(parts[gs + 3])) {
      reserveSplitRow(parts, globParts, max, budget)
      didSomething = true
      parts.splice(gs, 1)
      const other = A.copy(parts)
      other[gs] = "**"
      globParts.push(other)
      gs--
    }
    gs = indexOfFrom(parts, "**", gs + 1)
  }
  return didSomething
})

const collapseFirstPhaseParent: {
  (parts: Array<string>, dd: number): boolean
  (dd: number): (parts: Array<string>) => boolean
} = dual(2, (parts: Array<string>, dd: number): boolean => {
  const needDot = dd === 1 && parts[dd + 1] === "**"
  const splin = needDot ? ["."] : []
  parts.splice(dd - 1, 2, ...splin)
  if (A.isReadonlyArrayEmpty(parts)) parts.push("")
  return true
})

interface PartsMatchMergeCursor {
  readonly ai: MutableRef.MutableRef<number>
  readonly bi: MutableRef.MutableRef<number>
  readonly result: Buffer<string>
  readonly sideAStarAlreadyCovered: MutableRef.MutableRef<"" | "a" | "b">
}

const skipEmptyGlobstar: {
  (merge: PartsMatchMergeCursor, a: ReadonlyArray<string>, b: ReadonlyArray<string>, av: string, bv: string): boolean
  (
    a: ReadonlyArray<string>,
    b: ReadonlyArray<string>,
    av: string,
    bv: string
  ): (merge: PartsMatchMergeCursor) => boolean
} = dual(
  5,
  (
    merge: PartsMatchMergeCursor,
    a: ReadonlyArray<string>,
    b: ReadonlyArray<string>,
    av: string,
    bv: string
  ): boolean => {
    if (av === "**" && bv === a[MutableRef.get(merge.ai) + 1]) {
      merge.result.push(av)
      MutableRef.increment(merge.ai)
      return true
    }
    if (bv === "**" && av === b[MutableRef.get(merge.bi) + 1]) {
      merge.result.push(bv)
      MutableRef.increment(merge.bi)
      return true
    }
    return false
  }
)

const claimEqual: {
  (merge: PartsMatchMergeCursor, av: string, bv: string): boolean
  (av: string, bv: string): (merge: PartsMatchMergeCursor) => boolean
} = dual(3, (merge: PartsMatchMergeCursor, av: string, bv: string): boolean => {
  merge.result.push(MutableRef.get(merge.sideAStarAlreadyCovered) === "b" ? bv : av)
  MutableRef.increment(merge.ai)
  MutableRef.increment(merge.bi)
  return true
})

const claimStar: {
  (merge: PartsMatchMergeCursor, side: "a" | "b", star: string): boolean
  (side: "a" | "b", star: string): (merge: PartsMatchMergeCursor) => boolean
} = dual(3, (merge: PartsMatchMergeCursor, side: "a" | "b", star: string): boolean => {
  if (MutableRef.get(merge.sideAStarAlreadyCovered) === (side === "a" ? "b" : "a")) return false
  MutableRef.set(merge.sideAStarAlreadyCovered, side)
  merge.result.push(star)
  MutableRef.increment(merge.ai)
  MutableRef.increment(merge.bi)
  return true
})

const matchOneRemainder: {
  (file: ReadonlyArray<string>, fi: number, pi: number, partial: boolean, pl: number): boolean
  (fi: number, pi: number, partial: boolean, pl: number): (file: ReadonlyArray<string>) => boolean
} = dual(5, (file: ReadonlyArray<string>, fi: number, pi: number, partial: boolean, pl: number): boolean => {
  const fl = file.length
  const ranOutOfPatternAndFileTogether = fi === fl && pi === pl
  if (ranOutOfPatternAndFileTogether) return true
  const ranOutOfFileWithPatternLeftOkOnlyMidFsWalk = fi === fl
  if (ranOutOfFileWithPatternLeftOkOnlyMidFsWalk) return partial
  const patternExhaustedSoOnlyATrailingSlashSegmentMayRemainLikeAbSlashUnderAStar =
    fi === fl - 1 && P.isString(file[fi]) && Str.isEmpty(file[fi])
  return patternExhaustedSoOnlyATrailingSlashSegmentMayRemainLikeAbSlashUnderAStar
})

interface GlobstarSections {
  readonly body: ReadonlyArray<ParseReturn>
  readonly head: ReadonlyArray<ParseReturn>
  readonly tail: ReadonlyArray<ParseReturn>
}

const globstarSections: {
  (pattern: ReadonlyArray<ParseReturn>, patternIndex: number, partial: boolean): GlobstarSections
  (patternIndex: number, partial: boolean): (pattern: ReadonlyArray<ParseReturn>) => GlobstarSections
} = dual(3, (pattern: ReadonlyArray<ParseReturn>, patternIndex: number, partial: boolean): GlobstarSections => {
  const firstgs = indexOfFrom(pattern, GLOBSTAR, patternIndex)
  const lastgs = O.getOrElse(
    A.findLastIndex(pattern, (p) => p === GLOBSTAR),
    () => -1
  )
  const head = sliceOf(pattern, patternIndex, firstgs)
  return partial
    ? { head, body: A.drop(pattern, firstgs + 1), tail: [] }
    : { head, body: sliceOf(pattern, firstgs + 1, lastgs), tail: A.drop(pattern, lastgs + 1) }
})

type BodySection = readonly [section: ReadonlyArray<ParseReturn>, lastPossibleFileIndex: number]

const globstarBodySegments: {
  (body: ReadonlyArray<ParseReturn>, searchableFileLength: number): ReadonlyArray<BodySection>
  (searchableFileLength: number): (body: ReadonlyArray<ParseReturn>) => ReadonlyArray<BodySection>
} = dual(2, (body: ReadonlyArray<ParseReturn>, searchableFileLength: number): ReadonlyArray<BodySection> => {
  let currentBody: Array<ParseReturn> = []
  const sections: Array<Array<ParseReturn>> = [currentBody]
  let nonGsParts = 0
  const nonGsPartsSums: Array<number> = [0]
  for (const b of body) {
    if (b === GLOBSTAR) {
      nonGsPartsSums.push(nonGsParts)
      currentBody = []
      sections.push(currentBody)
    } else {
      currentBody.push(b)
      nonGsParts++
    }
  }
  return A.map(A.zip(sections, A.reverse(nonGsPartsSums)), ([section, nonGlobstarPartsAfter]): BodySection => [
    section,
    searchableFileLength - (nonGlobstarPartsAfter + section.length)
  ])
})

interface BodySectionSearch {
  readonly bodySegments: ReadonlyArray<BodySection>
  readonly file: ReadonlyArray<string>
  readonly partial: boolean
  readonly sawTail: boolean
}

const regExpSourceOfPartCollectingFlags: {
  (p: ParseReturnFiltered, flags: MutableHashSet.MutableHashSet<string>): string | typeof GLOBSTAR | undefined
  (flags: MutableHashSet.MutableHashSet<string>): (p: ParseReturnFiltered) => string | typeof GLOBSTAR | undefined
} = dual(
  2,
  (p: ParseReturnFiltered, flags: MutableHashSet.MutableHashSet<string>): string | typeof GLOBSTAR | undefined => {
    if (p instanceof RegExp) {
      for (const f of p.flags) MutableHashSet.add(flags, f)
    }
    return P.isString(p) ? regExpEscape(p) : p === GLOBSTAR ? GLOBSTAR : p._src
  }
)

const rewriteGlobstarAt: {
  (
    pp: Array<string | typeof GLOBSTAR | undefined>,
    p: string | typeof GLOBSTAR | undefined,
    i: number,
    twoStar: string
  ): void
  (
    p: string | typeof GLOBSTAR | undefined,
    i: number,
    twoStar: string
  ): (pp: Array<string | typeof GLOBSTAR | undefined>) => void
} = dual(
  4,
  (
    pp: Array<string | typeof GLOBSTAR | undefined>,
    p: string | typeof GLOBSTAR | undefined,
    i: number,
    twoStar: string
  ): void => {
    const next = pp[i + 1]
    const prev = pp[i - 1]
    if (p !== GLOBSTAR || prev === GLOBSTAR) return
    if (prev === undefined) {
      rewriteLeadingGlobstar(pp, i, next, twoStar)
      return
    }
    if (next === undefined) {
      pp[i - 1] = `${prev}(?:\\/|\\/${twoStar})?`
    } else if (next !== GLOBSTAR) {
      pp[i - 1] = `${prev}(?:\\/|\\/${twoStar}\\/)${next}`
      pp[i + 1] = GLOBSTAR
    }
  }
)

const rewriteLeadingGlobstar: {
  (
    pp: Array<string | typeof GLOBSTAR | undefined>,
    i: number,
    next: string | typeof GLOBSTAR | undefined,
    twoStar: string
  ): void
  (
    i: number,
    next: string | typeof GLOBSTAR | undefined,
    twoStar: string
  ): (pp: Array<string | typeof GLOBSTAR | undefined>) => void
} = dual(
  4,
  (
    pp: Array<string | typeof GLOBSTAR | undefined>,
    i: number,
    next: string | typeof GLOBSTAR | undefined,
    twoStar: string
  ): void => {
    if (next !== undefined && next !== GLOBSTAR) {
      pp[i + 1] = `(?:\\/|${twoStar}\\/)?${next}`
    } else {
      pp[i] = twoStar
    }
  }
)

const progressivelyLongerPrefixAlternativesForPartialMatch = (filtered: Array<string>): string => {
  const prefixes: Array<string> = []
  for (let i = 1; i <= filtered.length; i++) {
    prefixes.push(A.join(A.take(filtered, i), "/"))
  }
  return `(?:${A.join(prefixes, "|")})`
}

const lastNonEmptySegment = (ff: Array<string>): string => {
  let filename = ""
  for (const segment of ff) {
    if (Str.isNonEmpty(segment)) filename = segment
  }
  return filename
}

const PAIRWISE_DEDUPE_CEILING_AVOIDING_QUADRATIC_WORK = 1000

const isNonEmptyAlternativeDroppingSparseHolesNativeFilterSkipped = (gs: ReadonlyArray<string> | undefined): boolean =>
  gs !== undefined && A.isReadonlyArrayNonEmpty(gs)

const presentLikeNativeFilterSkippingSparseHoles: {
  (array: ReadonlyArray<unknown>, i: number): boolean
  (i: number): (array: ReadonlyArray<unknown>) => boolean
} = dual(2, (array: ReadonlyArray<unknown>, i: number): boolean => i in array)

const undefinedAsEmptyLikeNativeJoin = (p: string | undefined): string => p ?? ""

const ROOT_SLASH_IS_A_PARTIAL_PREFIX_OF_EVERY_PATTERN = "\\/"

const regExpCompileFailureShouldBeImpossible = (): false => false

const defineOwnTestSinceAssigningOverAFrozenPrototypeThrows: {
  (re: object, fastTest: (f: string) => boolean): void
  (fastTest: (f: string) => boolean): (re: object) => void
} = dual(2, (re: object, fastTest: (f: string) => boolean): void => {
  Reflect.defineProperty(re, "test", { value: fastTest })
})

/** How a path is compared: whole, or as a partial path a walker may still extend. */
interface MatchOptions {
  readonly partial: boolean
}

/** Whether a globstar may match an empty run when two alternatives are merged. */
interface PartsMatchOptions {
  readonly emptyGSMatch: boolean
}

type MatchedOrFalseToKeepWalkingOrNullToGiveUp = boolean | null

/**
 * Gives the pattern alternative with the file's spelling of their shared drive letter, as upstream writes it into the
 * alternative in place: a row of the matcher's own set is replaced in the set, so the set reads as upstream's does.
 */
const adoptDriveSpelling: {
  (self: Minimatch, pattern: ReadonlyArray<ParseReturn>, index: number, spelling: string): ReadonlyArray<ParseReturn>
  (
    pattern: ReadonlyArray<ParseReturn>,
    index: number,
    spelling: string
  ): (self: Minimatch) => ReadonlyArray<ParseReturn>
} = dual(
  4,
  (
    self: Minimatch,
    pattern: ReadonlyArray<ParseReturn>,
    index: number,
    spelling: string
  ): ReadonlyArray<ParseReturn> => {
    if (pattern[index] === spelling) return pattern
    const adopted = replacedAt(pattern, index, spelling)
    if (A.some(self.set, (row) => row === pattern))
      self.set = A.map(self.set, (row) => (row === pattern ? replacedAt(row, index, spelling) : row))
    return adopted
  }
)

/**
 * Matches path segments against one pattern alternative, normalizing the segments in place first at optimization
 * level 2, as upstream's `matchOne` does.
 */
const matchAlternative: {
  (self: Minimatch, fileInput: Array<string>, pattern: ReadonlyArray<ParseReturn>, partial: boolean): boolean
  (fileInput: Array<string>, pattern: ReadonlyArray<ParseReturn>, partial: boolean): (self: Minimatch) => boolean
} = dual(
  4,
  (self: Minimatch, fileInput: Array<string>, pattern: ReadonlyArray<ParseReturn>, partial: boolean): boolean => {
    const shared = self.isWindows ? sharedDriveLetter(fileInput, pattern) : O.none()
    const [fileStartIndex, patternStartIndex, row] = O.match(shared, {
      onNone: () => [0, 0, pattern] as const,
      onSome: ([fdi, pdi, fd]) => [fdi, pdi, adoptDriveSpelling(self, pattern, pdi, fd)] as const
    })

    const { optimizationLevel = 1 } = self.options
    const file = optimizationLevel >= 2 ? self.levelTwoFileOptimize(fileInput) : fileInput

    if (A.contains(row, GLOBSTAR)) {
      return matchGlobstar(self, file, row, partial, fileStartIndex, patternStartIndex)
    }

    return matchSegmentsFrom(self, file, row, partial, fileStartIndex, patternStartIndex)
  }
)

const isSegmentAGlobstarNeverCrosses: {
  (self: Minimatch, f: string): boolean
  (f: string): (self: Minimatch) => boolean
} = dual(
  2,
  (self: Minimatch, f: string): boolean =>
    f === "." || f === ".." || (self.options.dot !== true && Str.startsWith(".")(f))
)

const firstPhasePassOverOneAlternativeChanged: {
  (
    self: Minimatch,
    parts: Array<string>,
    globParts: Array<Array<string>>,
    max: number,
    budget: SplitCellBudget
  ): boolean
  (
    parts: Array<string>,
    globParts: Array<Array<string>>,
    max: number,
    budget: SplitCellBudget
  ): (self: Minimatch) => boolean
} = dual(
  5,
  (
    self: Minimatch,
    parts: Array<string>,
    globParts: Array<Array<string>>,
    max: number,
    budget: SplitCellBudget
  ): boolean => {
    let didSomething = splitGlobstarParents(parts, globParts, max, budget)

    if (!self.preserveMultipleSlashes && squeezeEmptyAndDotParts(parts)) didSomething = true

    if (collapseParentSegments(parts, (dd) => collapseFirstPhaseParent(parts, dd))) didSomething = true
    return didSomething
  }
)

const mergeIntoFirstLaterMatch: {
  (self: Minimatch, globParts: Array<ReadonlyArray<string>>, i: number): void
  (globParts: Array<ReadonlyArray<string>>, i: number): (self: Minimatch) => void
} = dual(3, (self: Minimatch, globParts: Array<ReadonlyArray<string>>, i: number): void => {
  for (let j = i + 1; j < globParts.length; j++) {
    const a = globParts[i]
    const b = globParts[j]
    if (a === undefined || b === undefined) continue
    const matched = Minimatch.partsMatch(self, a, b, { emptyGSMatch: !self.preserveMultipleSlashes })
    if (matched !== false) {
      globParts[i] = []
      globParts[j] = matched
      return
    }
  }
})

/**
 * Matches globstar-delimited head, body, and tail sections against candidate segments.
 *
 * **Example** (Match a globstar between literal segments)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { Minimatch } from "./minimatch.ts"
 *
 * const matcher = new Minimatch(A.join(["src", "**", "file.ts"], "/"))
 * matcher.match("src/internal/file.ts") // => true
 * ```
 *
 * @category predicates
 */
const matchGlobstar: {
  (
    self: Minimatch,
    file: ReadonlyArray<string>,
    pattern: ReadonlyArray<ParseReturn>,
    partial: boolean,
    fileIndexInput: number,
    patternIndex: number
  ): boolean
  (
    file: ReadonlyArray<string>,
    pattern: ReadonlyArray<ParseReturn>,
    partial: boolean,
    fileIndexInput: number,
    patternIndex: number
  ): (self: Minimatch) => boolean
} = dual(
  6,
  (
    self: Minimatch,
    file: ReadonlyArray<string>,
    pattern: ReadonlyArray<ParseReturn>,
    partial: boolean,
    fileIndexInput: number,
    patternIndex: number
  ): boolean => {
    const { head, body, tail } = globstarSections(pattern, patternIndex, partial)

    if (
      A.isReadonlyArrayNonEmpty(head) &&
      !matchSegmentsFrom(self, sliceOf(file, fileIndexInput, fileIndexInput + head.length), head, partial, 0, 0)
    ) {
      return false
    }
    const fileIndex = fileIndexInput + head.length

    const fileTailMatch = fileSegmentsANonEmptyTailConsumesAtFileEnd(self, file, tail, partial, fileIndex)
    if (fileTailMatch === undefined) return false

    const sawTail = fileTailMatch !== 0 && !Number.isNaN(fileTailMatch)
    if (A.isReadonlyArrayEmpty(body)) {
      return emptyBodyHasNoBadDotsAndSomethingAfterHeadUnlessTailed(
        self,
        file,
        fileIndex,
        fileTailMatch,
        partial,
        sawTail
      )
    }

    const search: BodySectionSearch = {
      file,
      bodySegments: globstarBodySegments(body, file.length - fileTailMatch),
      partial,
      sawTail
    }
    return matchGlobStarBodySections(self, search, fileIndex, 0, 0) === true
  }
)

const fileSegmentsANonEmptyTailConsumesAtFileEnd: {
  (
    self: Minimatch,
    file: ReadonlyArray<string>,
    tail: ReadonlyArray<ParseReturn>,
    partial: boolean,
    fileIndex: number
  ): number | undefined
  (
    file: ReadonlyArray<string>,
    tail: ReadonlyArray<ParseReturn>,
    partial: boolean,
    fileIndex: number
  ): (self: Minimatch) => number | undefined
} = dual(
  5,
  (
    self: Minimatch,
    file: ReadonlyArray<string>,
    tail: ReadonlyArray<ParseReturn>,
    partial: boolean,
    fileIndex: number
  ): number | undefined => {
    if (A.isReadonlyArrayEmpty(tail)) return 0
    const headPlusTailOverrunFile = tail.length + fileIndex > file.length
    if (headPlusTailOverrunFile) return undefined

    const tailStart = file.length - tail.length
    if (matchSegmentsFrom(self, file, tail, partial, tailStart, 0)) return tail.length
    const retryWithoutTrailingEmptySegmentSoABSlashMatchesAGlobstarStar =
      O.exists(A.last(file), isEmptySegment) && fileIndex + tail.length !== file.length
    if (!retryWithoutTrailingEmptySegmentSoABSlashMatchesAGlobstarStar) return undefined
    return matchSegmentsFrom(self, file, tail, partial, tailStart - 1, 0) ? tail.length + 1 : undefined
  }
)

const emptyBodyHasNoBadDotsAndSomethingAfterHeadUnlessTailed: {
  (
    self: Minimatch,
    file: ReadonlyArray<string>,
    fileIndex: number,
    fileTailMatch: number,
    partial: boolean,
    sawTail: boolean
  ): boolean
  (
    file: ReadonlyArray<string>,
    fileIndex: number,
    fileTailMatch: number,
    partial: boolean,
    sawTail: boolean
  ): (self: Minimatch) => boolean
} = dual(
  6,
  (
    self: Minimatch,
    file: ReadonlyArray<string>,
    fileIndex: number,
    fileTailMatch: number,
    partial: boolean,
    sawTail: boolean
  ): boolean => {
    let sawSome = sawTail
    for (let i = fileIndex; i < file.length - fileTailMatch; i++) {
      sawSome = true
      if (isSegmentAGlobstarNeverCrosses(self, String(file[i]))) return false
    }
    return partial || sawSome
  }
)

/**
 * Searches ordered globstar body sections within their remaining candidate bounds.
 *
 * **Example** (Match multiple globstar body sections)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { Minimatch } from "./minimatch.ts"
 *
 * const matcher = new Minimatch(A.join(["src", "**", "lib", "**", "file.ts"], "/"))
 * matcher.match("src/internal/lib/nested/file.ts") // => true
 * ```
 *
 * @category predicates
 */
const matchGlobStarBodySections: {
  (
    self: Minimatch,
    search: BodySectionSearch,
    fileIndexInput: number,
    bodyIndex: number,
    globStarDepth: number
  ): MatchedOrFalseToKeepWalkingOrNullToGiveUp
  (
    search: BodySectionSearch,
    fileIndexInput: number,
    bodyIndex: number,
    globStarDepth: number
  ): (self: Minimatch) => MatchedOrFalseToKeepWalkingOrNullToGiveUp
} = dual(
  5,
  (
    self: Minimatch,
    search: BodySectionSearch,
    fileIndexInput: number,
    bodyIndex: number,
    globStarDepth: number
  ): MatchedOrFalseToKeepWalkingOrNullToGiveUp => {
    const bs = search.bodySegments[bodyIndex]
    if (bs === undefined) return trailingSegmentsClean(self, search, fileIndexInput)

    const [body, lastPossibleFileIndex] = bs
    for (let fileIndex = fileIndexInput; fileIndex <= lastPossibleFileIndex; fileIndex++) {
      const sub = matchBodySectionAt(self, search, body, fileIndex, bodyIndex, globStarDepth)
      if (sub !== false) return sub
      const f = search.file[fileIndex]
      if (f !== undefined && isSegmentAGlobstarNeverCrosses(self, f)) return false
    }
    return search.partial || null
  }
)

const trailingSegmentsClean: {
  (self: Minimatch, search: BodySectionSearch, fileIndex: number): boolean
  (search: BodySectionSearch, fileIndex: number): (self: Minimatch) => boolean
} = dual(3, (self: Minimatch, search: BodySectionSearch, fileIndex: number): boolean => {
  let sawTail = search.sawTail
  for (let i = fileIndex; i < search.file.length; i++) {
    sawTail = true
    const f = search.file[i]
    if (f === undefined || isSegmentAGlobstarNeverCrosses(self, f)) return false
  }
  return sawTail
})

const matchBodySectionAt: {
  (
    self: Minimatch,
    search: BodySectionSearch,
    body: ReadonlyArray<ParseReturn>,
    fileIndex: number,
    bodyIndex: number,
    globStarDepth: number
  ): MatchedOrFalseToKeepWalkingOrNullToGiveUp
  (
    search: BodySectionSearch,
    body: ReadonlyArray<ParseReturn>,
    fileIndex: number,
    bodyIndex: number,
    globStarDepth: number
  ): (self: Minimatch) => MatchedOrFalseToKeepWalkingOrNullToGiveUp
} = dual(
  6,
  (
    self: Minimatch,
    search: BodySectionSearch,
    body: ReadonlyArray<ParseReturn>,
    fileIndex: number,
    bodyIndex: number,
    globStarDepth: number
  ): MatchedOrFalseToKeepWalkingOrNullToGiveUp => {
    const m = matchSegmentsFrom(self, A.take(search.file, fileIndex + body.length), body, search.partial, fileIndex, 0)
    const recursionCapHitIsAnIntentionalFalseNegativeForSecurity = globStarDepth >= self.maxGlobstarRecursion
    if (!m || recursionCapHitIsAnIntentionalFalseNegativeForSecurity) return false
    return matchGlobStarBodySections(self, search, fileIndex + body.length, bodyIndex + 1, globStarDepth + 1)
  }
)

/**
 * Compares non-globstar segments from the supplied file and pattern offsets.
 *
 * **Example** (Match a literal segment sequence)
 *
 * ```ts
 * import { Minimatch } from "./minimatch.ts"
 *
 * const matcher = new Minimatch("src/file.ts")
 * matcher.match("src/file.ts") // => true
 * ```
 *
 * @category predicates
 */
const matchSegmentsFrom: {
  (
    self: Minimatch,
    file: ReadonlyArray<string>,
    pattern: ReadonlyArray<ParseReturn>,
    partial: boolean,
    fileIndex: number,
    patternIndex: number
  ): boolean
  (
    file: ReadonlyArray<string>,
    pattern: ReadonlyArray<ParseReturn>,
    partial: boolean,
    fileIndex: number,
    patternIndex: number
  ): (self: Minimatch) => boolean
} = dual(
  6,
  (
    self: Minimatch,
    file: ReadonlyArray<string>,
    pattern: ReadonlyArray<ParseReturn>,
    partial: boolean,
    fileIndex: number,
    patternIndex: number
  ): boolean => {
    const fl = file.length
    const pl = pattern.length
    let fi = fileIndex
    let pi = patternIndex
    for (; fi < fl && pi < pl; fi++, pi++) {
      self.debug("matchOne loop")
      if (!segmentHit(self, pattern, pattern[pi], file[fi])) return false
    }
    return matchOneRemainder(file, fi, pi, partial, pl)
  }
)

const segmentHit: {
  (self: Minimatch, pattern: ReadonlyArray<ParseReturn>, p: ParseReturn | undefined, f: string | undefined): boolean
  (pattern: ReadonlyArray<ParseReturn>, p: ParseReturn | undefined, f: string | undefined): (self: Minimatch) => boolean
} = dual(
  4,
  (
    self: Minimatch,
    pattern: ReadonlyArray<ParseReturn>,
    p: ParseReturn | undefined,
    f: string | undefined
  ): boolean => {
    if (p === undefined || f === undefined) return false

    self.debug(pattern, p, f)

    const unreachableSinceMakeFiltersFalseAndGlobstarsSplitFirst = p === false || p === GLOBSTAR
    if (unreachableSinceMakeFiltersFalseAndGlobstarsSplitFirst) {
      return false
    }

    if (P.isString(p)) {
      const hit = f === p
      self.debug("string match", p, f, hit)
      return hit
    }
    const hit = p._matchSegment !== undefined ? p._matchSegment(f) : p.test(f)
    self.debug("pattern match", p, f, hit)
    return hit
  }
)

const alternativeSource: {
  (
    self: Minimatch,
    pattern: ReadonlyArray<ParseReturnFiltered>,
    flags: MutableHashSet.MutableHashSet<string>,
    twoStar: string
  ): string
  (
    pattern: ReadonlyArray<ParseReturnFiltered>,
    flags: MutableHashSet.MutableHashSet<string>,
    twoStar: string
  ): (self: Minimatch) => string
} = dual(
  4,
  (
    self: Minimatch,
    pattern: ReadonlyArray<ParseReturnFiltered>,
    flags: MutableHashSet.MutableHashSet<string>,
    twoStar: string
  ): string => {
    const pp: Array<string | typeof GLOBSTAR | undefined> = A.map(pattern, (p) =>
      regExpSourceOfPartCollectingFlags(p, flags)
    )
    A.forEach(pp, (p, i) => rewriteGlobstarAt(pp, p, i, twoStar))
    const filtered = pipe(
      pp,
      A.filter((p, i): p is string | undefined => p !== GLOBSTAR && presentLikeNativeFilterSkippingSparseHoles(pp, i)),
      A.map(undefinedAsEmptyLikeNativeJoin)
    )

    if (self.partial && A.isReadonlyArrayNonEmpty(filtered))
      return progressivelyLongerPrefixAlternativesForPartialMatch(filtered)

    return A.join(filtered, "/")
  }
)

const anyAlternativeMatches: {
  (self: Minimatch, ff: Array<string>, partial: boolean): boolean
  (ff: Array<string>, partial: boolean): (self: Minimatch) => boolean
} = dual(3, (self: Minimatch, ff: Array<string>, partial: boolean): boolean => {
  const filename = lastNonEmptySegment(ff)
  for (const pattern of self.set) {
    const file = self.options.matchBase === true && pattern.length === 1 ? [filename] : ff
    if (matchAlternative(self, file, pattern, partial)) return true
  }
  return false
})

/**
 * Compiles a glob pattern once for repeated path matching and pattern inspection.
 *
 * **Details**
 *
 * The platform defaults explicitly to `posix`; Windows path handling requires `platform: "win32"`.
 * The globstar recursion cap bounds matching work; reaching it yields a false negative
 * instead of throwing, preserving the upstream security tradeoff.
 *
 * **Example** (Match a nested TypeScript path)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { Minimatch } from "./minimatch.ts"
 *
 * const matcher = new Minimatch(A.join(["src", "**", "*.ts"], "/"))
 * matcher.match("src/internal/parser.ts") // => true
 * ```
 *
 * @category models
 */
export class Minimatch {
  readonly #set = MutableRef.make<ReadonlyArray<ReadonlyArray<ParseReturnFiltered>>>([])
  readonly #pattern = MutableRef.make<string>("")
  readonly #negate = MutableRef.make<boolean>(false)
  readonly #comment = MutableRef.make<boolean>(false)
  readonly #empty = MutableRef.make<boolean>(false)
  readonly #globSet = MutableRef.make<ReadonlyArray<string>>([])
  readonly #globParts = MutableRef.make<ReadonlyArray<ReadonlyArray<string>>>([])
  readonly #regexp = MutableRef.make<false | null | MMRegExp>(null)
  /**
   * The engine options supplied when this matcher was constructed.
   *
   * **Example** (Inspect options)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*.ts", { dot: true })
   * matcher.options.dot // => true
   * ```
   *
   * @category configuration
   */
  readonly options: EngineOptionsInput
  /**
   * The compiled segment alternatives retained after parsing and validation.
   *
   * **Example** (Inspect set)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*.ts", {})
   * matcher.set.length // => 1
   * ```
   *
   * @category models
   */
  get set(): ReadonlyArray<ReadonlyArray<ParseReturnFiltered>> {
    return MutableRef.get(this.#set)
  }
  /**
   * Replaces the value `set` reads, for a caller that recompiles or inspects the matcher by hand.
   *
   * **Example** (Replace and read back)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*.ts")
   * matcher.set = matcher.set
   * matcher.set === matcher.set // => true
   * ```
   *
   * @category models
   */
  set set(value: ReadonlyArray<ReadonlyArray<ParseReturnFiltered>>) {
    MutableRef.set(this.#set, value)
  }
  /**
   * The working pattern after path normalization and leading-negation parsing.
   *
   * **Example** (Inspect pattern)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("!file.ts", {})
   * matcher.pattern // => "file.ts"
   * ```
   *
   * @category models
   */
  get pattern(): string {
    return MutableRef.get(this.#pattern)
  }
  /**
   * Replaces the value `pattern` reads, for a caller that recompiles or inspects the matcher by hand.
   *
   * **Example** (Replace and read back)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*.ts")
   * matcher.pattern = matcher.pattern
   * matcher.pattern === matcher.pattern // => true
   * ```
   *
   * @category models
   */
  set pattern(value: string) {
    MutableRef.set(this.#pattern, value)
  }

  /**
   * Whether backslashes in the input pattern are treated as path separators.
   *
   * **Example** (Inspect windowsPathsNoEscape)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.ts", { windowsPathsNoEscape: true })
   * matcher.windowsPathsNoEscape // => true
   * ```
   *
   * @category configuration
   */
  readonly windowsPathsNoEscape: boolean
  /**
   * Whether leading negation markers remain literal pattern content.
   *
   * **Example** (Inspect nonegate)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.ts", { nonegate: true })
   * matcher.nonegate // => true
   * ```
   *
   * @category configuration
   */
  readonly nonegate: boolean
  /**
   * Whether the parsed pattern has an odd number of leading negation markers.
   *
   * **Example** (Inspect negate)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("!file.ts", {})
   * matcher.negate // => true
   * ```
   *
   * @category models
   */
  get negate(): boolean {
    return MutableRef.get(this.#negate)
  }
  /**
   * Whether the pattern was recognized as a comment rather than a matching pattern.
   *
   * **Example** (Inspect comment)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("#comment", {})
   * matcher.comment // => true
   * ```
   *
   * @category models
   */
  get comment(): boolean {
    return MutableRef.get(this.#comment)
  }
  /**
   * Whether the matcher was initialized with an empty pattern.
   *
   * **Example** (Inspect empty)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("", {})
   * matcher.empty // => true
   * ```
   *
   * @category models
   */
  get empty(): boolean {
    return MutableRef.get(this.#empty)
  }
  /**
   * Whether splitting and optimization preserve repeated path separators.
   *
   * **Example** (Inspect preserveMultipleSlashes)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.ts", { preserveMultipleSlashes: true })
   * matcher.preserveMultipleSlashes // => true
   * ```
   *
   * @category configuration
   */
  readonly preserveMultipleSlashes: boolean
  /**
   * The default prefix-matching mode used by path matching.
   *
   * **Example** (Inspect partial)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.ts", { partial: true })
   * matcher.partial // => true
   * ```
   *
   * @category configuration
   */
  readonly partial: boolean
  /**
   * The deduplicated brace-expanded patterns before segment preprocessing.
   *
   * **Example** (Inspect globSet)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.{ts,js}", {})
   * matcher.globSet // => ["file.ts", "file.js"]
   * ```
   *
   * @category models
   */
  get globSet(): ReadonlyArray<string> {
    return MutableRef.get(this.#globSet)
  }
  /**
   * The preprocessed path-segment alternatives used to build the compiled set.
   *
   * **Example** (Inspect globParts)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("src/file.ts", {})
   * matcher.globParts[0] // => ["src", "file.ts"]
   * ```
   *
   * @category models
   */
  get globParts(): ReadonlyArray<ReadonlyArray<string>> {
    return MutableRef.get(this.#globParts)
  }
  /**
   * Whether pattern compilation uses case-insensitive matching.
   *
   * **Example** (Inspect nocase)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.ts", { nocase: true })
   * matcher.nocase // => true
   * ```
   *
   * @category configuration
   */
  readonly nocase: boolean

  /**
   * Whether the explicitly selected platform enables Windows path handling.
   *
   * **Example** (Inspect isWindows)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.ts", { platform: "win32" })
   * matcher.isWindows // => true
   * ```
   *
   * @category configuration
   */
  readonly isWindows: boolean
  /**
   * The explicit path platform, defaulting to POSIX without ambient detection.
   *
   * **Example** (Inspect platform)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.ts", {})
   * matcher.platform // => "posix"
   * ```
   *
   * @category configuration
   */
  readonly platform: Platform
  /**
   * Whether Windows drive and UNC roots are kept literal during pattern compilation.
   *
   * **Example** (Inspect windowsNoMagicRoot)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.ts", { platform: "win32", nocase: true })
   * matcher.windowsNoMagicRoot // => true
   * ```
   *
   * @category configuration
   */
  readonly windowsNoMagicRoot: boolean
  /**
   * The validated recursion cap used when matching globstar body sections.
   *
   * **Example** (Inspect maxGlobstarRecursion)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.ts", { maxGlobstarRecursion: 5 })
   * matcher.maxGlobstarRecursion // => 5
   * ```
   *
   * @category configuration
   */
  readonly maxGlobstarRecursion: number

  /**
   * The cached whole-pattern regular expression, initially null and false when compilation fails.
   *
   * **Example** (Inspect regexp)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.ts", {})
   * matcher.regexp // => null
   * ```
   *
   * @category models
   */
  get regexp(): false | null | MMRegExp {
    return MutableRef.get(this.#regexp)
  }
  /**
   * Replaces the value `regexp` reads, for a caller that recompiles or inspects the matcher by hand.
   *
   * **Example** (Replace and read back)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*.ts")
   * matcher.regexp = matcher.regexp
   * matcher.regexp === matcher.regexp // => true
   * ```
   *
   * @category models
   */
  set regexp(value: false | null | MMRegExp) {
    MutableRef.set(this.#regexp, value)
  }
  /**
   * Validates and compiles a pattern using explicit engine options.
   *
   * **Example** (Construct a case-insensitive matcher)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*.TS", { nocase: true })
   * matcher.match("file.ts") // => true
   * ```
   *
   * @category constructors
   */
  constructor(pattern: string, options: EngineOptionsInput = {}) {
    assertValidPattern(pattern)

    this.options = options
    this.maxGlobstarRecursion = assertCap(
      "maxGlobstarRecursion",
      options.maxGlobstarRecursion ?? MAX_GLOBSTAR_RECURSION
    )
    MutableRef.set(this.#pattern, pattern)
    this.platform = options.platform ?? "posix"
    this.isWindows = this.platform === "win32"
    this.windowsPathsNoEscape = options.windowsPathsNoEscape === true
    if (this.windowsPathsNoEscape) {
      MutableRef.set(this.#pattern, Str.replace(/\\/g, "/")(this.pattern))
    }
    this.preserveMultipleSlashes = options.preserveMultipleSlashes === true
    MutableRef.set(this.#regexp, null)
    MutableRef.set(this.#negate, false)
    this.nonegate = options.nonegate === true
    MutableRef.set(this.#comment, false)
    MutableRef.set(this.#empty, false)
    this.partial = options.partial === true
    this.nocase = this.options.nocase === true
    this.windowsNoMagicRoot =
      options.windowsNoMagicRoot !== undefined ? options.windowsNoMagicRoot : !!(this.isWindows && this.nocase)

    MutableRef.set(this.#globSet, [])
    MutableRef.set(this.#globParts, [])
    MutableRef.set(this.#set, [])

    this.make()
  }

  /**
   * Detects whether compiled path segments contain glob syntax.
   *
   * **Details**
   *
   * Brace alternatives count as magic only when `magicalBraces` is enabled.
   *
   * **Example** (Distinguish a literal path from a glob)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * new Minimatch("file.ts").hasMagic() // => false
   * new Minimatch("*.ts").hasMagic() // => true
   * ```
   *
   * @category predicates
   */
  hasMagic(): boolean {
    if (this.options.magicalBraces === true && this.set.length > 1) {
      return true
    }
    for (const pattern of this.set) {
      for (const part of pattern) {
        if (!P.isString(part)) return true
      }
    }
    return false
  }

  /**
   * Accepts engine diagnostic calls without producing output.
   *
   * **Details**
   *
   * The upstream debug option and console wiring are dropped; call sites remain for fidelity.
   *
   * **Example** (Observe the no-op diagnostic return)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*.ts")
   * matcher.debug("inspection") // => undefined
   * ```
   *
   * @category diagnostics
   */
  debug(..._args: Array<unknown>) {
    // no-op: the upstream debug option and its console.error wiring are
    // dropped; call sites are kept for diffability against upstream.
  }

  /**
   * Builds the compiled alternatives and path segments used by this matcher.
   *
   * **Example** (Compile a replacement pattern)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*.ts")
   * matcher.pattern = "*.js"
   * matcher.make()
   * matcher.match("file.js") // => true
   * ```
   *
   * @category converting
   */
  make() {
    if (this.#markTrivial()) return

    this.parseNegate()

    MutableRef.set(this.#globSet, A.dedupe(this.braceExpand()))

    this.debug(this.pattern, this.globSet)

    const rawGlobParts = A.map(this.globSet, (s) => this.slashSplit(s))
    MutableRef.set(this.#globParts, this.preprocess(rawGlobParts))
    this.debug(this.pattern, this.globParts)

    const set = A.map(this.globParts, (s) => this.#compileGlobParts(s))

    this.debug(this.pattern, set)

    MutableRef.set(
      this.#set,
      A.filter(set, (s): s is Array<ParseReturnFiltered> => A.every(s, (p) => p !== false))
    )

    if (this.isWindows) this.#restoreLiteralUncQuestionMarks()

    this.debug(this.pattern, this.set)
  }

  #markTrivial(): boolean {
    if (this.options.nocomment !== true && this.pattern[0] === "#") {
      MutableRef.set(this.#comment, true)
      return true
    }
    if (Str.isEmpty(this.pattern)) {
      MutableRef.set(this.#empty, true)
      return true
    }
    return false
  }

  #compileGlobParts(s: ReadonlyArray<string>): Array<ParseReturn> {
    const rooted = this.isWindows && this.windowsNoMagicRoot ? this.#compileRootedParts(s) : undefined
    return rooted ?? A.map(s, (ss) => this.parse(ss))
  }

  #compileRootedParts(s: ReadonlyArray<string>): Array<ParseReturn> | undefined {
    const root = s[0]
    if (isUncRootWithoutMagicInHostOrShare(s)) {
      return [...A.take(s, 4), ...A.map(A.drop(s, 4), (ss) => this.parse(ss))]
    }
    if (root !== undefined && /^[a-z]:/i.test(root)) {
      return [root, ...A.map(A.drop(s, 1), (ss) => this.parse(ss))]
    }
    return undefined
  }

  #restoreLiteralUncQuestionMarks(): void {
    const globParts = this.globParts
    MutableRef.set(
      this.#set,
      A.map(this.set, (p, i) => (isUncDriveSetWithLiteralQuestionHost(p, globParts[i]) ? replacedAt(p, 2, "?") : p))
    )
  }

  // https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/glob/decisions/2026-11-23-minimatch-optimizer-rewrites.md
  /**
   * Simplifies split pattern alternatives using the configured optimization level.
   *
   * **Details**
   *
   * The transformations prepare patterns for faster filesystem walking. Some passes mutate
   * the supplied segment arrays, and `noglobstar` replaces globstars with single stars.
   *
   * **Example** (Collapse adjacent globstars during preprocessing)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*", { optimizationLevel: 0 })
   * const parts = matcher.preprocess([["src", "**", "**", "file.ts"]])
   * parts[0] // => ["src","**","file.ts"]
   * ```
   *
   * @category normalization
   */
  preprocess(globPartsInput: Array<Array<string>>) {
    if (this.options.noglobstar === true) demoteGlobstars(globPartsInput)
    return this.#optimizeGlobParts(globPartsInput)
  }

  #optimizeGlobParts(globParts: Array<Array<string>>): Array<ReadonlyArray<string>> {
    const { optimizationLevel = 1 } = this.options
    if (optimizationLevel >= 2) {
      return this.secondPhasePreProcess(this.firstPhasePreProcess(globParts))
    }
    if (optimizationLevel >= 1) {
      return this.levelOneOptimize(globParts)
    }
    return this.adjascentGlobstarOptimize(globParts)
  }

  /**
   * Collapses consecutive globstar segments in each pattern alternative.
   *
   * **Details**
   *
   * Segment arrays are edited in place. The method name preserves the upstream spelling.
   *
   * **Example** (Collapse repeated globstars)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*")
   * const parts = matcher.adjascentGlobstarOptimize([["**", "**", "file.ts"]])
   * parts[0] // => ["**","file.ts"]
   * ```
   *
   * @category normalization
   */
  adjascentGlobstarOptimize(globParts: Array<Array<string>>) {
    return A.map(globParts, (parts) => {
      let gs = indexOfFrom(parts, "**", 0)
      while (gs !== -1) {
        let i = gs
        while (parts[i + 1] === "**") {
          i++
        }
        if (i !== gs) {
          parts.splice(gs, i - gs)
        }
        gs = indexOfFrom(parts, "**", gs + 1)
      }
      return parts
    })
  }

  /**
   * Collapses adjacent globstars and resolves reducible parent-directory segments.
   *
   * **Example** (Resolve a parent segment)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*")
   * const parts = matcher.levelOneOptimize([["src", "internal", "..", "file.ts"]])
   * parts[0] // => ["src", "file.ts"]
   * ```
   *
   * @category normalization
   */
  levelOneOptimize(globParts: Array<Array<string>>) {
    return A.map(globParts, (partsInput) => {
      const parts = A.reduce(partsInput, A.empty<string>(), (set: Array<string>, part) => {
        const prev = set[set.length - 1]
        if (part === "**" && prev === "**") {
          return set
        }
        if (part === ".." && collapsesIntoParent(prev)) {
          set.pop()
          return set
        }
        set.push(part)
        return set
      })
      return A.isReadonlyArrayEmpty(parts) ? [""] : parts
    })
  }

  /**
   * Normalizes candidate path segments for level-two matching.
   *
   * **Details**
   *
   * Array inputs are mutated. UNC roots and Windows drive roots are preserved;
   * `preserveMultipleSlashes` disables removal of interior empty and dot segments.
   *
   * **Example** (Normalize a candidate path)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*")
   * matcher.levelTwoFileOptimize("src/./internal/../file.ts") // => ["src", "file.ts"]
   * ```
   *
   * @category normalization
   */
  levelTwoFileOptimize(partsInput: string | Array<string>) {
    const parts = A.isArray(partsInput) ? partsInput : this.slashSplit(partsInput)
    let didSomething = false

    do {
      didSomething = false
      if (!this.preserveMultipleSlashes && squeezeEmptyAndDotParts(parts)) didSomething = true

      const collapsed = collapseParentSegments(parts, (dd, p) => {
        if (this.isWindows && /^[a-z]:$/i.test(p)) return false
        parts.splice(dd - 1, 2)
        return true
      })
      if (collapsed) didSomething = true
    } while (didSomething)
    return A.isReadonlyArrayEmpty(parts) ? [""] : parts
  }

  /**
   * Simplifies individual pattern alternatives for aggressive filesystem-walk optimization.
   *
   * **Details**
   *
   * This pass mutates its input and can append alternatives while reducing globstar-parent combinations.
   *
   * **Example** (Simplify an individual pattern)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*")
   * const parts = matcher.firstPhasePreProcess([["src", ".", "file.ts"]])
   * parts[0] // => ["src", "file.ts"]
   * ```
   *
   * @category normalization
   */
  firstPhasePreProcess(globParts: Array<Array<string>>) {
    const max = assertCap("braceExpandMax", this.options.braceExpandMax ?? EXPANSION_MAX)
    if (globParts.length > max) {
      return defect(GuardExceeded.fromReason("ExpansionBudgetExceeded", max, globParts.length))
    }
    const budget: SplitCellBudget = { copiedCells: MutableRef.make(0) }
    let didSomething = false
    do {
      didSomething = false
      for (const parts of globParts) {
        if (firstPhasePassOverOneAlternativeChanged(this, parts, globParts, max, budget)) didSomething = true
      }
    } while (didSomething)

    return globParts
  }

  /**
   * Merges redundant pattern alternatives after individual-pattern simplification.
   *
   * **Details**
   *
   * Up to 1,000 input alternatives are edited before the retained alternatives
   * are returned. Larger sets skip pairwise deduplication and retain every
   * alternative, preserving the same matching language.
   *
   * **Example** (Deduplicate pattern alternatives)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*")
   * const parts = matcher.secondPhasePreProcess([["src", "file.ts"], ["src", "file.ts"]])
   * parts.length // => 1
   * ```
   *
   * @category normalization
   */
  secondPhasePreProcess(globParts: Array<ReadonlyArray<string>>): Array<ReadonlyArray<string>> {
    if (globParts.length > PAIRWISE_DEDUPE_CEILING_AVOIDING_QUADRATIC_WORK) return globParts
    for (let i = 0; i < globParts.length - 1; i++) mergeIntoFirstLaterMatch(this, globParts, i)
    return A.filter(globParts, isNonEmptyAlternativeDroppingSparseHolesNativeFilterSkipped)
  }

  /**
   * Finds a shared pattern that covers two compatible segment arrays.
   *
   * **Details**
   *
   * Incompatible alternatives return `false`. Empty globstar matches are considered only
   * when `emptyGSMatch` is enabled, and the final alternatives must have equal lengths.
   *
   * **Example** (Cover a literal with a wildcard pattern)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*")
   * Minimatch.partsMatch(matcher, ["src", "*"], ["src", "file.ts"], { emptyGSMatch: false }) // => ["src", "*"]
   * ```
   *
   * @category normalization
   */
  static readonly partsMatch: {
    /**
     * Data-first: the matcher, both segment arrays and the options.
     *
     * **Example** (Cover a literal with a wildcard pattern)
     *
     * ```ts
     * import { Minimatch } from "./minimatch.ts"
     *
     * Minimatch.partsMatch(new Minimatch("*"), ["src", "*"], ["src", "file.ts"], { emptyGSMatch: false }) // => ["src", "*"]
     * ```
     */
    (
      self: Minimatch,
      a: ReadonlyArray<string>,
      b: ReadonlyArray<string>,
      options: PartsMatchOptions
    ): false | ReadonlyArray<string>
    /**
     * Data-last: both segment arrays and the options, then the matcher.
     *
     * **Example** (Find no cover for different literals)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Minimatch } from "./minimatch.ts"
     *
     * pipe(new Minimatch("*"), Minimatch.partsMatch(["src"], ["lib"], { emptyGSMatch: false })) // => false
     * ```
     */
    (
      a: ReadonlyArray<string>,
      b: ReadonlyArray<string>,
      options: PartsMatchOptions
    ): (self: Minimatch) => false | ReadonlyArray<string>
  } = dual(
    4,
    (
      self: Minimatch,
      a: ReadonlyArray<string>,
      b: ReadonlyArray<string>,
      options: PartsMatchOptions
    ): false | ReadonlyArray<string> => {
      const emptyGSMatch = options.emptyGSMatch
      const merge: PartsMatchMergeCursor = {
        ai: MutableRef.make(0),
        bi: MutableRef.make(0),
        sideAStarAlreadyCovered: MutableRef.make<"" | "a" | "b">(""),
        result: makeBuffer<string>([])
      }
      while (MutableRef.get(merge.ai) < a.length && MutableRef.get(merge.bi) < b.length) {
        if (!Minimatch.#partsMatchStep(self, merge, a, b, emptyGSMatch)) return false
      }
      const identicalOnceLoopEndsIfLengthsMatch = a.length === b.length
      return identicalOnceLoopEndsIfLengthsMatch && merge.result.items()
    }
  )

  static readonly #partsMatchStep: {
    (
      self: Minimatch,
      merge: PartsMatchMergeCursor,
      a: ReadonlyArray<string>,
      b: ReadonlyArray<string>,
      emptyGSMatch: boolean
    ): boolean
    (
      merge: PartsMatchMergeCursor,
      a: ReadonlyArray<string>,
      b: ReadonlyArray<string>,
      emptyGSMatch: boolean
    ): (self: Minimatch) => boolean
  } = dual(
    5,
    (
      self: Minimatch,
      merge: PartsMatchMergeCursor,
      a: ReadonlyArray<string>,
      b: ReadonlyArray<string>,
      emptyGSMatch: boolean
    ): boolean => {
      const av = a[MutableRef.get(merge.ai)]
      const bv = b[MutableRef.get(merge.bi)]
      if (av === undefined || bv === undefined) return false
      if (av === bv) return claimEqual(merge, av, bv)
      if (emptyGSMatch && skipEmptyGlobstar(merge, a, b, av, bv)) return true
      return Minimatch.#claimCoveringStar(self, merge, av, bv)
    }
  )

  static readonly #claimCoveringStar: {
    (self: Minimatch, merge: PartsMatchMergeCursor, av: string, bv: string): boolean
    (merge: PartsMatchMergeCursor, av: string, bv: string): (self: Minimatch) => boolean
  } = dual(4, (self: Minimatch, merge: PartsMatchMergeCursor, av: string, bv: string): boolean => {
    if (Minimatch.#starCovers(self, av, bv)) return claimStar(merge, "a", av)
    if (Minimatch.#starCovers(self, bv, av)) return claimStar(merge, "b", bv)
    return false
  })

  static readonly #starCovers: {
    (self: Minimatch, star: string, other: string): boolean
    (star: string, other: string): (self: Minimatch) => boolean
  } = dual(
    3,
    (self: Minimatch, star: string, other: string): boolean =>
      star === "*" &&
      Str.isNonEmpty(other) &&
      (self.options.dot === true || !Str.startsWith(".")(other)) &&
      other !== "**"
  )

  /**
   * Consumes leading negation markers and records their parity.
   *
   * **Details**
   *
   * With `nonegate`, the pattern is left untouched. Otherwise the consumed markers
   * are removed from `pattern`; each marker toggles the negation flag.
   *
   * **Example** (Parse a replacement negated pattern)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.ts")
   * matcher.pattern = "!file.js"
   * matcher.parseNegate()
   * matcher.negate // => true
   * ```
   *
   * @category converting
   */
  parseNegate() {
    if (this.nonegate) return

    const pattern = this.pattern
    let negate = false
    let negateOffset = 0

    for (let i = 0; i < pattern.length && pattern[i] === "!"; i++) {
      negate = !negate
      negateOffset++
    }

    if (negateOffset !== 0) MutableRef.set(this.#pattern, Str.slice(negateOffset)(pattern))
    MutableRef.set(this.#negate, negate)
  }

  /**
   * Matches candidate path segments against one compiled pattern alternative.
   *
   * **Details**
   *
   * Partial matching accepts an exhausted candidate when all its segments matched,
   * even if the pattern still has segments remaining.
   *
   * **Example** (Match literal path segments)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("src/file.ts")
   * Minimatch.matchOne(matcher, ["src", "file.ts"], ["src", "file.ts"], { partial: false }) // => true
   * ```
   *
   * @category predicates
   */
  static readonly matchOne: {
    /**
     * Data-first: the matcher, the path segments, the pattern alternative and the options.
     *
     * **Example** (Match literal path segments)
     *
     * ```ts
     * import { Minimatch } from "./minimatch.ts"
     *
     * Minimatch.matchOne(new Minimatch("src/file.ts"), ["src", "file.ts"], ["src", "file.ts"], { partial: false }) // => true
     * ```
     */
    (
      self: Minimatch,
      fileInput: ReadonlyArray<string>,
      pattern: ReadonlyArray<ParseReturn>,
      options: MatchOptions
    ): boolean
    /**
     * Data-last: the path segments, the pattern alternative and the options, then the matcher.
     *
     * **Example** (Match a partial path in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Minimatch } from "./minimatch.ts"
     *
     * pipe(new Minimatch("src/file.ts"), Minimatch.matchOne(["src"], ["src", "file.ts"], { partial: true })) // => true
     * ```
     */
    (
      fileInput: ReadonlyArray<string>,
      pattern: ReadonlyArray<ParseReturn>,
      options: MatchOptions
    ): (self: Minimatch) => boolean
  } = dual(
    4,
    (
      self: Minimatch,
      fileInput: ReadonlyArray<string>,
      pattern: ReadonlyArray<ParseReturn>,
      options: MatchOptions
    ): boolean => matchAlternative(self, A.copy(fileInput), pattern, options.partial)
  )

  /**
   * Expands brace alternatives using this matcher’s current pattern and options.
   *
   * **Example** (Expand the matcher pattern)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("file.{ts,js}")
   * matcher.braceExpand() // => ["file.ts", "file.js"]
   * ```
   *
   * @category converting
   */
  braceExpand() {
    return braceExpand(this.pattern, this.options)
  }

  /**
   * Compiles one path segment into a literal, regular expression, or globstar marker.
   *
   * **Details**
   *
   * Common star and question-mark patterns receive optimized test functions.
   * An invalid compiled segment can return `false`.
   *
   * **Example** (Identify a globstar segment)
   *
   * ```ts
   * import { GLOBSTAR, Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*")
   * matcher.parse("**") === GLOBSTAR // => true
   * ```
   *
   * @category converting
   */
  parse(pattern: string): ParseReturn {
    assertValidPattern(pattern)

    const options = this.options

    if (pattern === "**") return GLOBSTAR
    if (Str.isEmpty(pattern)) return ""

    const fastTest = fastTestForMostCommonPartShapesFirstMatchWins(pattern, options)

    const re = AST.fromGlob(pattern, this.options).toMMPattern()
    if (fastTest !== null && P.isObjectKeyword(re) && !P.isFunction(re)) {
      defineOwnTestSinceAssigningOverAFrozenPrototypeThrows(re, fastTest)
    }
    return re
  }

  /**
   * Builds and caches a regular expression for the compiled alternatives.
   *
   * **Details**
   *
   * Prefer `match` for path matching; this method is convenient when a regular
   * expression is needed. It returns `false` when there are no compiled alternatives
   * or regular-expression construction fails.
   *
   * **Example** (Test a compiled regular expression)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*.ts")
   * const regexp = matcher.makeRe()
   * regexp === false ? false : regexp.test("file.ts") // => true
   * ```
   *
   * @category converting
   */
  makeRe(): false | MMRegExp {
    if (this.regexp !== null) return this.regexp

    const set = this.set

    if (A.isReadonlyArrayEmpty(set)) {
      MutableRef.set(this.#regexp, false)
      return false
    }
    const options = this.options

    const twoStar =
      options.noglobstar === true
        ? star
        : options.dot === true
          ? twoStarAnySegmentsButDotOrDotDot
          : twoStarNoSegmentStartingWithDot
    const flags = MutableHashSet.fromIterable(options.nocase === true ? ["i", "u"] : ["u"])

    let re = pipe(
      set,
      A.map((pattern) => alternativeSource(this, pattern, flags, twoStar)),
      A.join("|")
    )

    re = Minimatch.#anchorWholePath(this, re, set.length > 1)

    const regexp = Result.getOrElse(
      Result.try(() => new RegExp(re, A.join(flags, ""))),
      regExpCompileFailureShouldBeImpossible
    )
    MutableRef.set(this.#regexp, regexp)
    return regexp
  }

  static readonly #anchorWholePath: {
    (self: Minimatch, source: string, alternationNeedsGroupSoAnchorsSpanEveryBranch: boolean): string
    (source: string, alternationNeedsGroupSoAnchorsSpanEveryBranch: boolean): (self: Minimatch) => string
  } = dual(3, (self: Minimatch, source: string, alternationNeedsGroupSoAnchorsSpanEveryBranch: boolean): string => {
    const [open, close] = alternationNeedsGroupSoAnchorsSpanEveryBranch ? ["(?:", ")"] : ["", ""]
    let re = `^${open}${source}${close}$`

    if (self.partial) {
      re = `^(?:${ROOT_SLASH_IS_A_PARTIAL_PREFIX_OF_EVERY_PATTERN}|${open}${Str.slice(1, -1)(re)}${close})$`
    }

    return self.negate ? `^(?!${re}).+$` : re
  })

  /**
   * Splits a path into segments while respecting slash-preservation and Windows roots.
   *
   * **Details**
   *
   * Windows UNC paths keep their leading double slash. Other repeated slashes are
   * coalesced unless `preserveMultipleSlashes` is enabled.
   *
   * **Example** (Coalesce repeated path separators)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*")
   * matcher.slashSplit("src//file.ts") // => ["src", "file.ts"]
   * ```
   *
   * @category converting
   */
  slashSplit(p: string) {
    if (this.preserveMultipleSlashes) {
      return Str.split("/")(p)
    }
    const windowsUncLeadKeepsItsDoubleSlash = this.isWindows && /^\/\/[^/]+/.test(p)
    if (windowsUncLeadKeepsItsDoubleSlash) {
      const emptySegmentTheCoalescingSplitLoses = ""
      return [emptySegmentTheCoalescingSplitLoses, ...Str.split(/\/+/)(p)]
    }
    return Str.split(/\/+/)(p)
  }

  /**
   * Tests a candidate path against the compiled alternatives and negation options.
   *
   * **Details**
   *
   * Comment patterns reject candidates; empty patterns match only an empty candidate.
   * Windows candidates normalize backslashes. With `matchBase`, a single-segment
   * pattern is tested against the candidate basename; partial matching permits prefixes.
   *
   * **Example** (Match a TypeScript file)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const matcher = new Minimatch("*.ts")
   * matcher.match("file.ts") // => true
   * matcher.match("file.js") // => false
   * ```
   *
   * @category predicates
   */
  match(fInput: string): boolean {
    return Minimatch.matchWith(this, fInput, { partial: this.partial })
  }

  /**
   * Tests a path against the pattern, comparing it as a partial path when the options say so.
   *
   * @category predicates
   */
  static readonly matchWith: {
    /**
     * Data-first: the matcher, the path and the options.
     *
     * **Example** (Match a whole path)
     *
     * ```ts
     * import { Minimatch } from "./minimatch.ts"
     *
     * Minimatch.matchWith(new Minimatch("src/*.ts"), "src/a.ts", { partial: false }) // => true
     * ```
     */
    (self: Minimatch, fInput: string, options: MatchOptions): boolean
    /**
     * Data-last: the path and the options, then the matcher.
     *
     * **Example** (Match a partial path in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { Minimatch } from "./minimatch.ts"
     *
     * pipe(new Minimatch("src/*.ts"), Minimatch.matchWith("src", { partial: true })) // => true
     * ```
     */
    (fInput: string, options: MatchOptions): (self: Minimatch) => boolean
  } = dual(3, (self: Minimatch, fInput: string, how: MatchOptions): boolean => {
    const partial = how.partial
    self.debug("match", fInput, self.pattern)
    const trivial = Minimatch.#trivialMatch(self, fInput, partial)
    if (trivial !== undefined) return trivial

    const options = self.options

    const forwardSlashedSinceSegmentsSplitOnSlashOnly = self.isWindows ? A.join(Str.split("\\")(fInput), "/") : fInput

    const ff = self.slashSplit(forwardSlashedSinceSegmentsSplitOnSlashOnly)
    self.debug(self.pattern, "split", ff)

    const set = self.set
    self.debug(self.pattern, "set", set)

    if (anyAlternativeMatches(self, ff, partial)) return options.flipNegate === true || !self.negate

    return options.flipNegate !== true && self.negate
  })

  static readonly #trivialMatch: {
    (self: Minimatch, fInput: string, partial: boolean): boolean | undefined
    (fInput: string, partial: boolean): (self: Minimatch) => boolean | undefined
  } = dual(3, (self: Minimatch, fInput: string, partial: boolean): boolean | undefined => {
    if (self.comment) return false
    if (self.empty) return Str.isEmpty(fInput)
    if (fInput === "/" && partial) return true
    return undefined
  })
}
