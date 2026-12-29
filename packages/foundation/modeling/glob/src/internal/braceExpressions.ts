/**
 * Reads one bracket expression (`[...]`) of a glob into its regular-expression class. A class it cannot read is a literal, never a broken expression.
 *
 * **Details**
 *
 * Ported from minimatch@10.2.5 (https://github.com/isaacs/minimatch, BlueOak-1.0.0); its notice is in the package's LICENSE.
 *
 * verbatim modulo house strictness (indexed access narrowed with
 * locals). Position-bounded iteration over one [...] class — no recursion, no
 * guard. A class is read by code point, so a character outside the basic
 * plane is one member and may end a range.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Regex from "effect/RegExp"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { defect } from "@beep/utils/Defect"

import type { Buffer } from "./buffer.ts"
import { makeBuffer } from "./buffer.ts"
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
 * @see {@link BraceExpressionError.Encoded} for the `_tag` and `message` fields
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
   * @see {@link BraceExpressionError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BraceExpressionError"
    readonly message: string
  }
}

const posixClassesAsLocaleIndependentUnicodeProperties: R.ReadonlyRecord<
  string,
  readonly [translation: string, uFlagRequired: boolean, negated?: boolean]
> = {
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
const regexpEscape = Str.replace(/[[\]{}()*+?.\\^$|]/g, "\\$&")

const joinAlreadyEscapedRanges = (ranges: ReadonlyArray<string>): string => A.join(ranges, "")

/**
 * Describes a parsed character class through its regular-expression source,
 * Unicode-flag requirement, consumed character count, and magic-pattern status.
 *
 * @category models
 */
export type ParseClassResult = readonly [src: string, uFlag: boolean, consumed: number, hasMagic: boolean]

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
    ranges: makeBuffer<string>([]),
    negs: makeBuffer<string>([]),
    i: MutableRef.make(pos + 1),
    sawStart: MutableRef.make(false),
    uflag: MutableRef.make(false),
    escaping: MutableRef.make(false),
    negate: MutableRef.make(false),
    endPos: MutableRef.make(pos),
    rangeStart: MutableRef.make(""),
    posixClassInsideRangePoisonsGlob: MutableRef.make(false)
  }
  while (MutableRef.get(scan.i) < glob.length && classStep(scan));
  return finishClass(scan)
})

const posixClassEntries = R.collect(posixClassesAsLocaleIndependentUnicodeProperties, (key, code) => ({
  entry: [key, code] satisfies [typeof key, typeof code],
  regexp: new RegExp(Regex.escape(key), "y")
}))

interface ClassScan {
  readonly endPos: MutableRef.MutableRef<number>
  readonly escaping: MutableRef.MutableRef<boolean>
  readonly glob: string
  readonly i: MutableRef.MutableRef<number>
  readonly negate: MutableRef.MutableRef<boolean>
  readonly negs: Buffer<string>
  readonly pos: number
  readonly posixClassInsideRangePoisonsGlob: MutableRef.MutableRef<boolean>
  readonly rangeStart: MutableRef.MutableRef<string>
  readonly ranges: Buffer<string>
  readonly sawStart: MutableRef.MutableRef<boolean>
  readonly uflag: MutableRef.MutableRef<boolean>
}

const classStep = (scan: ClassScan): boolean => {
  const c = O.match(Str.codePointAt(MutableRef.get(scan.i))(scan.glob), {
    onNone: () => "",
    onSome: (code) => String.fromCodePoint(code)
  })
  const control = classControlStep(scan, c)
  if (control !== undefined) return control
  if (c === "[" && !MutableRef.get(scan.escaping)) {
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
  const i = MutableRef.get(scan.i)
  const escaping = MutableRef.get(scan.escaping)
  if (opensClassNegation(c)(scan)) {
    MutableRef.set(scan.negate, true)
    MutableRef.increment(scan.i)
    return true
  }
  if (closesClass(c)(scan)) {
    MutableRef.set(scan.endPos, i + 1)
    return false
  }
  MutableRef.set(scan.sawStart, true)
  if (c === "\\" && !escaping) {
    MutableRef.set(scan.escaping, true)
    MutableRef.increment(scan.i)
    return true
  }
  return undefined
})

const opensClassNegation =
  (c: string) =>
  (scan: ClassScan): boolean =>
    (c === "!" || c === "^") && MutableRef.get(scan.i) === scan.pos + 1

const closesClass =
  (c: string) =>
  (scan: ClassScan): boolean =>
    c === "]" && MutableRef.get(scan.sawStart) && !MutableRef.get(scan.escaping)

const consumePosixClass = (scan: ClassScan): boolean | undefined => {
  for (const { entry, regexp } of posixClassEntries) {
    regexp.lastIndex = MutableRef.get(scan.i)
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
    const rangeStart = MutableRef.get(scan.rangeStart)
    if (Str.isNonEmpty(rangeStart)) {
      MutableRef.set(scan.posixClassInsideRangePoisonsGlob, true)
      return false
    }
    MutableRef.update(scan.i, (i) => i + cls.length)
    if (neg === true) scan.negs.push(unip)
    else scan.ranges.push(unip)
    MutableRef.update(scan.uflag, (uflag) => uflag || u)
    return true
  }
)

const classCharacter: {
  (scan: ClassScan, c: string): void
  (c: string): (scan: ClassScan) => void
} = dual(2, (scan: ClassScan, c: string): void => {
  MutableRef.set(scan.escaping, false)
  MutableRef.update(scan.uflag, (uflag) => uflag || c.length === 2)
  const rangeStart = MutableRef.get(scan.rangeStart)
  if (Str.isNonEmpty(rangeStart)) {
    closeRange(scan, c)
    return
  }
  const next = MutableRef.get(scan.i) + c.length
  if (scan.glob[next] === "-" && scan.glob[next + 1] === "]") {
    scan.ranges.push(escapeOnlyTheFewMetacharsBracketsNeed(`${c}-`))
    MutableRef.set(scan.i, next + 1)
    return
  }
  if (scan.glob[next] === "-") {
    MutableRef.set(scan.rangeStart, c)
    MutableRef.set(scan.i, next + 1)
    return
  }
  scan.ranges.push(escapeOnlyTheFewMetacharsBracketsNeed(c))
  MutableRef.set(scan.i, next)
})

const byCodePoint = Order.mapInput(Order.Number, (c: string) => O.getOrElse(Str.codePointAt(c, 0), () => 0))

const closeRange: {
  (scan: ClassScan, c: string): void
  (c: string): (scan: ClassScan) => void
} = dual(2, (scan: ClassScan, c: string): void => {
  const rangeStart = MutableRef.get(scan.rangeStart)
  if (Order.isGreaterThan(byCodePoint)(c, rangeStart)) {
    scan.ranges.push(`${escapeOnlyTheFewMetacharsBracketsNeed(rangeStart)}-${escapeOnlyTheFewMetacharsBracketsNeed(c)}`)
  } else if (c === rangeStart) {
    scan.ranges.push(escapeOnlyTheFewMetacharsBracketsNeed(c))
  }
  MutableRef.set(scan.rangeStart, "")
  MutableRef.update(scan.i, (i) => i + c.length)
})

const finishClass = (scan: ClassScan): ParseClassResult => {
  const { glob, pos } = scan
  const ranges = scan.ranges.items()
  const negs = scan.negs.items()
  const endPos = MutableRef.get(scan.endPos)
  if (MutableRef.get(scan.posixClassInsideRangePoisonsGlob)) return ["$.", false, glob.length - pos, true]
  if (endPos < MutableRef.get(scan.i)) {
    return ["", false, 0, false]
  }
  if (A.isReadonlyArrayEmpty(ranges) && A.isReadonlyArrayEmpty(negs)) {
    return ["$.", false, glob.length - pos, true]
  }
  return (
    singleLiteralCharClassIsAnEscapeNotMagic(scan) ?? [
      combinedClass(scan),
      MutableRef.get(scan.uflag),
      endPos - pos,
      true
    ]
  )
}

const singleLiteralCharClassIsAnEscapeNotMagic = (scan: ClassScan): ParseClassResult | undefined => {
  const ranges = scan.ranges.items()
  const negs = scan.negs.items()
  const soleRange = ranges[0]
  if (A.isReadonlyArrayNonEmpty(negs) || ranges.length !== 1 || soleRange === undefined || MutableRef.get(scan.negate))
    return undefined
  if (!/^\\?.$/u.test(soleRange)) return undefined
  const r = Str.startsWith("\\")(soleRange) ? Str.slice(1)(soleRange) : soleRange
  return [regexpEscape(r), false, MutableRef.get(scan.endPos) - scan.pos, false]
}

const combinedClass = (scan: ClassScan): string => {
  const ranges = scan.ranges.items()
  const negs = scan.negs.items()
  const negate = MutableRef.get(scan.negate)
  const sranges = `[${negate ? "^" : ""}${joinAlreadyEscapedRanges(ranges)}]`
  const snegs = `[${negate ? "" : "^"}${joinAlreadyEscapedRanges(negs)}]`
  if (A.isReadonlyArrayNonEmpty(ranges) && A.isReadonlyArrayNonEmpty(negs)) return `(${sranges}|${snegs})`
  return A.isReadonlyArrayNonEmpty(ranges) ? sranges : snegs
}
