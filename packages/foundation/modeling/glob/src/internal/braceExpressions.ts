/**
 * Reads one bracket expression (`[...]`) of a glob into its regular-expression class. A class it cannot read is a literal, never a broken expression.
 *
 * **Details**
 *
 * Ported from minimatch@10.2.5 (https://github.com/isaacs/minimatch, BlueOak-1.0.0); its notice is in the package's LICENSE.
 *
 * verbatim modulo house strictness (indexed access narrowed with
 * locals). Position-bounded iteration over one [...] class — no recursion, no
 * guard.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Regex from "effect/RegExp"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { defect } from "@beep/utils/Defect"

import { $I } from "./identity.ts"

/**
 * Programmer error raised when the character-class parser is invoked at a position that does not begin a brace expression.
 *
 * **Details**
 *
 * The character-class parser raises this error when the supplied position does
 * not begin a brace expression.
 *
 * **Example** (Describe an invalid parser invocation)
 *
 * ```ts
 * import { BraceExpressionError } from "./braceExpressions.ts"
 *
 * const error = BraceExpressionError.make({ message: "not in a brace expression" })
 * error.message // => "not in a brace expression"
 * ```
 *
 * @category errors
 */
export class BraceExpressionError extends S.TaggedError<BraceExpressionError, { readonly brand: unique symbol }>(
  $I.id("BraceExpressionError")
)(
  "BraceExpressionError",
  {
    message: S.String.pipe(
      S.annotateKey({
        description: "Explains why character-class parsing was called outside a brace expression."
      })
    )
  },
  {
    description:
      "Programmer error raised when the character-class parser is invoked at a position that does not begin a brace expression."
  }
) {}

export declare namespace BraceExpressionError {
  /**
   * `BraceExpressionError` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BraceExpressionError"
    readonly message: string
  }
}

const posixClassesAsLocaleIndependentUnicodeProperties: {
  [posixClass: string]: [translation: string, uFlagRequired: boolean, negated?: boolean]
} = {
  "[:alnum:]": ["\\p{L}\\p{Nl}\\p{Nd}", true],
  "[:alpha:]": ["\\p{L}\\p{Nl}", true],
  "[:ascii:]": ["\\x00-\\x7f", false],
  "[:blank:]": ["\\p{Zs}\\t", true],
  "[:cntrl:]": ["\\p{Cc}", true],
  "[:digit:]": ["\\p{Nd}", true],
  "[:graph:]": ["\\p{Z}\\p{C}", true, true],
  "[:lower:]": ["\\p{Ll}", true],
  "[:print:]": ["\\p{C}", true],
  "[:punct:]": ["\\p{P}", true],
  "[:space:]": ["\\p{Z}\\t\\r\\n\\v\\f", true],
  "[:upper:]": ["\\p{Lu}", true],
  "[:word:]": ["\\p{L}\\p{Nl}\\p{Nd}\\p{Pc}", true],
  "[:xdigit:]": ["A-Fa-f0-9", false]
}

const escapeOnlyTheFewMetacharsBracketsNeed = Str.replace(/[[\]\\-]/g, "\\$&")
const regexpEscape = Str.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&")

const joinAlreadyEscapedRanges = (ranges: Array<string>): string => A.join(ranges, "")

/**
 * Describes a parsed character class through its regular-expression source,
 * Unicode-flag requirement, consumed character count, and magic-pattern status.
 *
 * @category models
 */
export type ParseClassResult = [src: string, uFlag: boolean, consumed: number, hasMagic: boolean]

/**
 * Parses a glob character class at the supplied position into equivalent
 * regular-expression source.
 *
 * **Details**
 *
 * The result indicates whether the `/u` flag needs to be applied and the number
 * of characters consumed to parse the character class. This also removes
 * out-of-order ranges and returns `($.)` if the entire class is no good.
 * The source in that case is `$.`, which cannot match.
 * An unterminated class returns empty source, consumes zero characters, and
 * has no magic; a class containing one literal character also has no magic.
 *
 * **Gotchas**
 *
 * The supplied position must point to `[`; otherwise the parser raises
 * {@link BraceExpressionError}.
 *
 * **Example** (Inspect a character range)
 *
 * ```ts
 * import { parseClass } from "./braceExpressions.ts"
 *
 * parseClass("[a-c]", 0) // => ["[a-c]", false, 5, true]
 * ```
 *
 * @category converting
 */
export const parseClass: {
  /**
   * Data-last: the position first, for a pipe.
   *
   * **Example** (Parse a class in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { parseClass } from "./braceExpressions.ts"
   *
   * pipe("[a-c]", parseClass(0)) // => ["[a-c]", false, 5, true]
   * ```
   */
  (position: number): (glob: string) => ParseClassResult
  /**
   * Data-first: the glob, then the position of its `[`.
   *
   * **Example** (Inspect a character range)
   *
   * ```ts
   * import { parseClass } from "./braceExpressions.ts"
   *
   * parseClass("[a-c]", 0) // => ["[a-c]", false, 5, true]
   * ```
   */
  (glob: string, position: number): ParseClassResult
} = dual(2, (glob: string, position: number): ParseClassResult => {
  const pos = position
  if (!O.contains("[")(Str.charAt(pos)(glob))) {
    return defect(BraceExpressionError.make({ message: "not in a brace expression" }))
  }
  const scan: ClassScan = {
    glob,
    pos,
    ranges: [],
    negs: [],
    i: pos + 1,
    sawStart: false,
    uflag: false,
    escaping: false,
    negate: false,
    endPos: pos,
    rangeStart: "",
    posixClassInsideRangePoisonsGlob: false
  }
  while (scan.i < glob.length && classStep(scan));
  return finishClass(scan)
})

const posixClassEntries = A.map(R.toEntries(posixClassesAsLocaleIndependentUnicodeProperties), (entry) => ({
  entry,
  regexp: new RegExp(Regex.escape(entry[0]), "y")
}))

interface ClassScan {
  endPos: number
  escaping: boolean
  readonly glob: string
  i: number
  negate: boolean
  readonly negs: Array<string>
  readonly pos: number
  posixClassInsideRangePoisonsGlob: boolean
  rangeStart: string
  readonly ranges: Array<string>
  sawStart: boolean
  uflag: boolean
}

const classStep = (scan: ClassScan): boolean => {
  const c = String(scan.glob[scan.i])
  const control = classControlStep(scan, c)
  if (control !== undefined) return control
  if (c === "[" && !scan.escaping) {
    const posix = consumePosixClass(scan)
    if (posix !== undefined) return posix
  }
  classCharacter(scan, c)
  return true
}

const classControlStep: {
  (scan: ClassScan, c: string): boolean | undefined
  (c: string): (scan: ClassScan) => boolean | undefined
} = dual(2, (scan: ClassScan, c: string): boolean | undefined => {
  if ((c === "!" || c === "^") && scan.i === scan.pos + 1) {
    scan.negate = true
    scan.i++
    return true
  }
  if (c === "]" && scan.sawStart && !scan.escaping) {
    scan.endPos = scan.i + 1
    return false
  }
  scan.sawStart = true
  if (c === "\\" && !scan.escaping) {
    scan.escaping = true
    scan.i++
    return true
  }
  return undefined
})

const consumePosixClass = (scan: ClassScan): boolean | undefined => {
  for (const { entry, regexp } of posixClassEntries) {
    regexp.lastIndex = scan.i
    if (regexp.test(scan.glob)) return applyPosixClass(scan, entry)
  }
  return undefined
}

const applyPosixClass: {
  (
    scan: ClassScan,
    entry: readonly [string, readonly [translation: string, uFlagRequired: boolean, negated?: boolean]]
  ): boolean
  (
    entry: readonly [string, readonly [translation: string, uFlagRequired: boolean, negated?: boolean]]
  ): (scan: ClassScan) => boolean
} = dual(
  2,
  (
    scan: ClassScan,
    [cls, [unip, u, neg]]: readonly [string, readonly [translation: string, uFlagRequired: boolean, negated?: boolean]]
  ): boolean => {
    if (Str.isNonEmpty(scan.rangeStart)) {
      scan.posixClassInsideRangePoisonsGlob = true
      return false
    }
    scan.i += cls.length
    if (neg === true) scan.negs.push(unip)
    else scan.ranges.push(unip)
    scan.uflag = scan.uflag || u
    return true
  }
)

const classCharacter: {
  (scan: ClassScan, c: string): void
  (c: string): (scan: ClassScan) => void
} = dual(2, (scan: ClassScan, c: string): void => {
  scan.escaping = false
  if (Str.isNonEmpty(scan.rangeStart)) {
    closeRange(scan, c)
    return
  }
  if (scan.glob[scan.i + 1] === "-" && scan.glob[scan.i + 2] === "]") {
    scan.ranges.push(escapeOnlyTheFewMetacharsBracketsNeed(`${c}-`))
    scan.i += 2
    return
  }
  if (scan.glob[scan.i + 1] === "-") {
    scan.rangeStart = c
    scan.i += 2
    return
  }
  scan.ranges.push(escapeOnlyTheFewMetacharsBracketsNeed(c))
  scan.i++
})

const closeRange: {
  (scan: ClassScan, c: string): void
  (c: string): (scan: ClassScan) => void
} = dual(2, (scan: ClassScan, c: string): void => {
  if (c > scan.rangeStart) {
    scan.ranges.push(
      `${escapeOnlyTheFewMetacharsBracketsNeed(scan.rangeStart)}-${escapeOnlyTheFewMetacharsBracketsNeed(c)}`
    )
  } else if (c === scan.rangeStart) {
    scan.ranges.push(escapeOnlyTheFewMetacharsBracketsNeed(c))
  }
  scan.rangeStart = ""
  scan.i++
})

const finishClass = (scan: ClassScan): ParseClassResult => {
  const { glob, pos, ranges, negs, endPos } = scan
  if (scan.posixClassInsideRangePoisonsGlob) return ["$.", false, glob.length - pos, true]
  if (endPos < scan.i) {
    return ["", false, 0, false]
  }
  if (A.isReadonlyArrayEmpty(ranges) && A.isReadonlyArrayEmpty(negs)) {
    return ["$.", false, glob.length - pos, true]
  }
  return singleLiteralCharClassIsAnEscapeNotMagic(scan) ?? [combinedClass(scan), scan.uflag, endPos - pos, true]
}

const singleLiteralCharClassIsAnEscapeNotMagic = (scan: ClassScan): ParseClassResult | undefined => {
  const { ranges, negs } = scan
  const soleRange = ranges[0]
  if (A.isReadonlyArrayNonEmpty(negs) || ranges.length !== 1 || soleRange === undefined || scan.negate) return undefined
  if (!/^\\?.$/.test(soleRange)) return undefined
  const r = soleRange.length === 2 ? Str.slice(-1)(soleRange) : soleRange
  return [regexpEscape(r), false, scan.endPos - scan.pos, false]
}

const combinedClass = (scan: ClassScan): string => {
  const { ranges, negs, negate } = scan
  const sranges = `[${negate ? "^" : ""}${joinAlreadyEscapedRanges(ranges)}]`
  const snegs = `[${negate ? "" : "^"}${joinAlreadyEscapedRanges(negs)}]`
  if (A.isReadonlyArrayNonEmpty(ranges) && A.isReadonlyArrayNonEmpty(negs)) return `(${sranges}|${snegs})`
  return A.isReadonlyArrayNonEmpty(ranges) ? sranges : snegs
}
