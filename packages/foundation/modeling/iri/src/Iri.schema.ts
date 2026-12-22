/**
 * Use {@link IRIReference} for either an {@link IRI} or a {@link RelativeIRIReference}.
 * Use {@link AbsoluteIRI} when a scheme is required and fragments are forbidden.
 *
 * **Details**
 *
 * The schemas encode the generic RFC 3987 section 2.2 syntax directly, and enforce section 4.1's ban on bidi
 * formatting characters, which is checkable at the code point level. Section 3's IRI-to-URI mapping is not performed:
 * it depends on the source encoding, UTF-8 percent-encoding and scheme-specific `ireg-name` handling. The guidance of
 * sections 4, 5, 6 and 8 (bidi presentation, normalization and comparison, transport and security) is not pure syntax,
 * so it is documented, not baked into decoding.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "./internal/identity.ts"

type ParseEnd = number | undefined
type CodePointPredicate = (codePoint: number) => boolean

const COLON = 0x3a
const DOT = 0x2e
const FORWARD_SLASH = 0x2f
const HASH = 0x23
const PERCENT = 0x25
const QUESTION_MARK = 0x3f
const AT = 0x40

const forbiddenBidiFormattingCodePoints = [
  0x200e, // LEFT-TO-RIGHT MARK
  0x200f, // RIGHT-TO-LEFT MARK
  0x202a, // LEFT-TO-RIGHT EMBEDDING
  0x202b, // RIGHT-TO-LEFT EMBEDDING
  0x202c, // POP DIRECTIONAL FORMATTING
  0x202d, // LEFT-TO-RIGHT OVERRIDE
  0x202e // RIGHT-TO-LEFT OVERRIDE
] as const

// The RFC 3986 sub-delims: ! $ & ' ( ) * + , ; =
const subDelimCodePoints = [0x21, 0x24, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x2b, 0x2c, 0x3b, 0x3d] as const

const ucscharRanges = [
  [0x00a0, 0xd7ff],
  [0xf900, 0xfdcf],
  [0xfdf0, 0xffef],
  [0x10000, 0x1fffd],
  [0x20000, 0x2fffd],
  [0x30000, 0x3fffd],
  [0x40000, 0x4fffd],
  [0x50000, 0x5fffd],
  [0x60000, 0x6fffd],
  [0x70000, 0x7fffd],
  [0x80000, 0x8fffd],
  [0x90000, 0x9fffd],
  [0xa0000, 0xafffd],
  [0xb0000, 0xbfffd],
  [0xc0000, 0xcfffd],
  [0xd0000, 0xdfffd],
  [0xe1000, 0xefffd]
] as const satisfies ReadonlyArray<readonly [number, number]>

const iprivateRanges = [
  [0xe000, 0xf8ff],
  [0xf0000, 0xffffd],
  [0x100000, 0x10fffd]
] as const satisfies ReadonlyArray<readonly [number, number]>

/** Text that starts or ends with whitespace, as a trim would remove it. */
const outerSpacePattern = /^\s|\s$/u

const slice: {
  (start: number, end: number): (input: string) => string
  (input: string, start: number, end: number): string
} = dual(3, (input: string, start: number, end: number): string => pipe(input, Str.slice(start, end)))

const sliceFrom: {
  (start: number): (input: string) => string
  (input: string, start: number): string
} = dual(2, (input: string, start: number): string => pipe(input, Str.slice(start)))

const codePointAt: {
  (index: number): (input: string) => number | undefined
  (input: string, index: number): number | undefined
} = dual(2, (input: string, index: number): number | undefined => pipe(input, Str.codePointAt(index), O.getOrUndefined))

const findAsciiCharacter: {
  (search: string): (input: string) => number | undefined
  (input: string, search: string): number | undefined
} = dual(2, (input: string, search: string): number | undefined => {
  let index = 0

  while (index < Str.length(input)) {
    if (input[index] === search) {
      return index
    }

    index += 1
  }

  return undefined
})

const findAsciiCharacterFromEnd: {
  (search: string): (input: string) => number | undefined
  (input: string, search: string): number | undefined
} = dual(2, (input: string, search: string): number | undefined => {
  let index = Str.length(input) - 1

  while (index >= 0) {
    if (input[index] === search) {
      return index
    }

    index -= 1
  }

  return undefined
})

const countAsciiCharacter: {
  (search: string): (input: string) => number
  (input: string, search: string): number
} = dual(2, (input: string, search: string): number => {
  let count = 0
  let index = 0

  while (index < Str.length(input)) {
    if (input[index] === search) {
      count += 1
    }

    index += 1
  }

  return count
})

const findDoubleColon: {
  (start: number): (input: string) => number | undefined
  (input: string, start: number): number | undefined
} = dual(2, (input: string, start: number): number | undefined => {
  let index = start

  while (index + 1 < Str.length(input)) {
    if (input[index] === ":" && input[index + 1] === ":") {
      return index
    }

    index += 1
  }

  return undefined
})

const isCodePointInRanges: {
  (ranges: ReadonlyArray<readonly [number, number]>): (codePoint: number) => boolean
  (codePoint: number, ranges: ReadonlyArray<readonly [number, number]>): boolean
} = dual(2, (codePoint: number, ranges: ReadonlyArray<readonly [number, number]>): boolean =>
  pipe(
    ranges,
    A.some(([start, end]) => Num.between(codePoint, { minimum: start, maximum: end }))
  )
)

const isAlpha = (codePoint: number): boolean =>
  Num.between(codePoint, { minimum: 0x41, maximum: 0x5a }) || Num.between(codePoint, { minimum: 0x61, maximum: 0x7a })

const isDigit = (codePoint: number): boolean => Num.between(codePoint, { minimum: 0x30, maximum: 0x39 })

const isHexDigit = (codePoint: number): boolean =>
  isDigit(codePoint) ||
  Num.between(codePoint, { minimum: 0x41, maximum: 0x46 }) ||
  Num.between(codePoint, { minimum: 0x61, maximum: 0x66 })

const isAsciiUnreserved = (codePoint: number): boolean =>
  isAlpha(codePoint) ||
  isDigit(codePoint) ||
  codePoint === 0x2d ||
  codePoint === DOT ||
  codePoint === 0x5f ||
  codePoint === 0x7e

const isCodePointListed: {
  (codePoints: ReadonlyArray<number>): (codePoint: number) => boolean
  (codePoint: number, codePoints: ReadonlyArray<number>): boolean
} = dual(2, (codePoint: number, codePoints: ReadonlyArray<number>): boolean =>
  pipe(
    codePoints,
    A.some((candidate) => candidate === codePoint)
  )
)

const isSubDelim = (codePoint: number): boolean => isCodePointListed(codePoint, subDelimCodePoints)

const isForbiddenBidiFormattingCodePoint = (codePoint: number): boolean =>
  isCodePointListed(codePoint, forbiddenBidiFormattingCodePoints)

const isUcschar = (codePoint: number): boolean => isCodePointInRanges(codePoint, ucscharRanges)

const isIprivate = (codePoint: number): boolean => isCodePointInRanges(codePoint, iprivateRanges)

const isIunreserved = (codePoint: number): boolean =>
  !isForbiddenBidiFormattingCodePoint(codePoint) && (isAsciiUnreserved(codePoint) || isUcschar(codePoint))

const isPctEncodedAt: {
  (index: number): (input: string) => boolean
  (input: string, index: number): boolean
} = dual(2, (input: string, index: number): boolean => {
  const first = codePointAt(input, index + 1)
  const second = codePointAt(input, index + 2)

  return input[index] === "%" && first !== undefined && second !== undefined && isHexDigit(first) && isHexDigit(second)
})

// How far one scan step advances: a width in code units, "stop" at a stop code point, undefined when invalid.
type ScanStep = number | "stop" | undefined

const codePointWidth = (codePoint: number): number => (codePoint > 0xffff ? 2 : 1)

const isAllowedCodePoint: {
  (allowCodePoint: CodePointPredicate): (codePoint: number) => boolean
  (codePoint: number, allowCodePoint: CodePointPredicate): boolean
} = dual(
  2,
  (codePoint: number, allowCodePoint: CodePointPredicate): boolean =>
    !isForbiddenBidiFormattingCodePoint(codePoint) && allowCodePoint(codePoint)
)

const scanStepAt: {
  (index: number, allowCodePoint: CodePointPredicate, stopCodePoint: CodePointPredicate): (input: string) => ScanStep
  (input: string, index: number, allowCodePoint: CodePointPredicate, stopCodePoint: CodePointPredicate): ScanStep
} = dual(
  4,
  (input: string, index: number, allowCodePoint: CodePointPredicate, stopCodePoint: CodePointPredicate): ScanStep => {
    const codePoint = codePointAt(input, index)

    if (codePoint === undefined) {
      return undefined
    }

    if (stopCodePoint(codePoint)) {
      return "stop"
    }

    if (codePoint === PERCENT) {
      return isPctEncodedAt(input, index) ? 3 : undefined
    }

    return isAllowedCodePoint(codePoint, allowCodePoint) ? codePointWidth(codePoint) : undefined
  }
)

const scanComponent: {
  (
    start: number,
    allowCodePoint: CodePointPredicate,
    stopCodePoint: CodePointPredicate,
    minimumLength: number
  ): (input: string) => ParseEnd
  (
    input: string,
    start: number,
    allowCodePoint: CodePointPredicate,
    stopCodePoint: CodePointPredicate,
    minimumLength: number
  ): ParseEnd
} = dual(
  5,
  (
    input: string,
    start: number,
    allowCodePoint: CodePointPredicate,
    stopCodePoint: CodePointPredicate,
    minimumLength: number
  ): ParseEnd => {
    let consumed = 0
    let index = start

    while (index < Str.length(input)) {
      const step = scanStepAt(input, index, allowCodePoint, stopCodePoint)

      if (step === undefined) {
        return undefined
      }

      if (step === "stop") {
        break
      }

      index += step
      consumed += step
    }

    return consumed >= minimumLength ? index : undefined
  }
)

const scanEntireComponent: {
  (allowCodePoint: CodePointPredicate): (input: string) => boolean
  (input: string, allowCodePoint: CodePointPredicate): boolean
} = dual(2, (input: string, allowCodePoint: CodePointPredicate): boolean => {
  const end = scanComponent(input, 0, allowCodePoint, () => false, 0)

  return end === Str.length(input)
})

const isValidPort = (input: string): boolean => scanEntireComponent(input, isDigit)

const isValidH16 = (input: string): boolean => {
  const length = Str.length(input)

  if (!Num.between(length, { minimum: 1, maximum: 4 })) {
    return false
  }

  return scanEntireComponent(input, isHexDigit)
}

const isValidIPv4Octet = (input: string): boolean => {
  const length = Str.length(input)
  if (!Num.between(length, { minimum: 1, maximum: 3 }) || !scanEntireComponent(input, isDigit)) {
    return false
  }
  // Only the single digit "0" may start with a zero, and the value must fit in a byte.
  const startsWithZero = codePointAt(input, 0) === 0x30
  return (length === 1 || !startsWithZero) && O.exists(Num.parse(input), (value) => value <= 255)
}

const isValidIPv4Address = (input: string): boolean => {
  const octets = pipe(input, Str.split("."))

  if (octets.length !== 4) {
    return false
  }

  return pipe(octets, A.every(isValidIPv4Octet))
}

// How many 16-bit pieces one IPv6 segment stands for: an IPv4 tail counts two.
const ipv6SegmentWidth: {
  (allowIpv4Tail: boolean): (segment: string) => number | undefined
  (segment: string, allowIpv4Tail: boolean): number | undefined
} = dual(2, (segment: string, allowIpv4Tail: boolean): number | undefined => {
  if (Str.isEmpty(segment)) {
    return undefined
  }

  if (findAsciiCharacter(segment, ".") !== undefined) {
    return allowIpv4Tail && isValidIPv4Address(segment) ? 2 : undefined
  }

  return isValidH16(segment) ? 1 : undefined
})

const parseIpv6Side: {
  (allowIpv4Tail: boolean): (input: string) => number | undefined
  (input: string, allowIpv4Tail: boolean): number | undefined
} = dual(2, (input: string, allowIpv4Tail: boolean): number | undefined => {
  if (Str.isEmpty(input)) {
    return 0
  }

  const segments = pipe(input, Str.split(":"))
  let count = 0
  let index = 0

  for (const segment of segments) {
    const width = ipv6SegmentWidth(segment, allowIpv4Tail && index === segments.length - 1)

    if (width === undefined) {
      return undefined
    }

    count += width
    index += 1
  }

  return count
})

const isValidIPv6Address = (input: string): boolean => {
  const doubleColonIndex = findDoubleColon(input, 0)

  if (doubleColonIndex === undefined) {
    const count = parseIpv6Side(input, true)

    return count === 8
  }

  if (findDoubleColon(input, doubleColonIndex + 2) !== undefined) {
    return false
  }

  const left = slice(input, 0, doubleColonIndex)
  const right = sliceFrom(input, doubleColonIndex + 2)
  const rightIsEmpty = Str.isEmpty(right)
  const leftCount = parseIpv6Side(left, rightIsEmpty)
  const rightCount = parseIpv6Side(right, true)

  if (leftCount === undefined || rightCount === undefined) {
    return false
  }

  return leftCount + rightCount < 8
}

const endOfHexDigits: {
  (start: number): (input: string) => number
  (input: string, start: number): number
} = dual(2, (input: string, start: number): number => {
  let index = start

  while (index < Str.length(input)) {
    const codePoint = codePointAt(input, index)

    if (codePoint === undefined || !isHexDigit(codePoint)) {
      break
    }

    index += 1
  }

  return index
})

const isIPvFutureCodePoint = (codePoint: number): boolean =>
  isAsciiUnreserved(codePoint) || isSubDelim(codePoint) || codePoint === COLON

const isValidIPvFuture = (input: string): boolean => {
  if (Str.length(input) < 4 || input[0] !== "v") {
    return false
  }

  const index = endOfHexDigits(input, 1)

  if (index === 1 || input[index] !== ".") {
    return false
  }

  return scanEntireComponent(sliceFrom(input, index + 1), isIPvFutureCodePoint)
}

const isValidIpLiteral = (input: string): boolean => isValidIPv6Address(input) || isValidIPvFuture(input)

const isValidIRegName = (input: string): boolean =>
  scanEntireComponent(input, (codePoint) => isIunreserved(codePoint) || isSubDelim(codePoint))

const isValidIUserInfo = (input: string): boolean =>
  scanEntireComponent(input, (codePoint) => isIunreserved(codePoint) || isSubDelim(codePoint) || codePoint === COLON)

const isValidPortSuffix = (remainder: string): boolean =>
  Str.isEmpty(remainder) || (remainder[0] === ":" && isValidPort(sliceFrom(remainder, 1)))

const isValidBracketedHostPort = (input: string): boolean => {
  const closeBracketIndex = findAsciiCharacter(input, "]")

  if (closeBracketIndex === undefined) {
    return false
  }

  return (
    isValidIpLiteral(slice(input, 1, closeBracketIndex)) && isValidPortSuffix(sliceFrom(input, closeBracketIndex + 1))
  )
}

const isValidPlainHostPort = (input: string): boolean => {
  if (countAsciiCharacter(input, ":") > 1) {
    return false
  }

  const colonIndex = findAsciiCharacterFromEnd(input, ":")

  if (colonIndex !== undefined && !isValidPort(sliceFrom(input, colonIndex + 1))) {
    return false
  }

  const host = colonIndex === undefined ? input : slice(input, 0, colonIndex)

  return isValidIPv4Address(host) || isValidIRegName(host)
}

const isValidHostPort = (input: string): boolean =>
  input[0] === "[" ? isValidBracketedHostPort(input) : isValidPlainHostPort(input)

// A slash, question mark or hash ends an authority or a path segment.
const isComponentDelimiter = (character: string | undefined): boolean =>
  character === "/" || character === "?" || character === "#"

const endOfAuthority: {
  (start: number): (input: string) => number
  (input: string, start: number): number
} = dual(2, (input: string, start: number): number => {
  let end = start

  while (end < Str.length(input) && !isComponentDelimiter(input[end])) {
    end += 1
  }

  return end
})

const isValidAuthority = (authority: string): boolean => {
  if (countAsciiCharacter(authority, "@") > 1) {
    return false
  }

  const atIndex = findAsciiCharacter(authority, "@")

  if (atIndex === undefined) {
    return isValidHostPort(authority)
  }

  return isValidIUserInfo(slice(authority, 0, atIndex)) && isValidHostPort(sliceFrom(authority, atIndex + 1))
}

const parseAuthority: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd => {
  const end = endOfAuthority(input, start)

  return isValidAuthority(slice(input, start, end)) ? end : undefined
})

const parseIsegment: {
  (start: number, minimumLength: number, allowColon: boolean): (input: string) => ParseEnd
  (input: string, start: number, minimumLength: number, allowColon: boolean): ParseEnd
} = dual(4, (input: string, start: number, minimumLength: number, allowColon: boolean): ParseEnd =>
  scanComponent(
    input,
    start,
    (codePoint) =>
      isIunreserved(codePoint) || isSubDelim(codePoint) || codePoint === AT || (allowColon && codePoint === COLON),
    (codePoint) => codePoint === FORWARD_SLASH || codePoint === QUESTION_MARK || codePoint === HASH,
    minimumLength
  )
)

const parseIPathAbempty: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd => {
  let index = start

  while (index < Str.length(input) && input[index] === "/") {
    const segmentEnd = parseIsegment(input, index + 1, 0, true)

    if (segmentEnd === undefined) {
      return undefined
    }

    index = segmentEnd
  }

  return index
})

// A path whose first segment is not empty, then any number of "/" segments. The first segment of a relative
// reference's path may not hold a colon, so it cannot be read as a scheme.
const parseLeadingSegmentPath: {
  (start: number, allowColonInFirstSegment: boolean): (input: string) => ParseEnd
  (input: string, start: number, allowColonInFirstSegment: boolean): ParseEnd
} = dual(3, (input: string, start: number, allowColonInFirstSegment: boolean): ParseEnd => {
  const firstSegmentEnd = parseIsegment(input, start, 1, allowColonInFirstSegment)

  return firstSegmentEnd === undefined ? undefined : parseIPathAbempty(input, firstSegmentEnd)
})

const startsSegmentAt: {
  (index: number): (input: string) => boolean
  (input: string, index: number): boolean
} = dual(2, (input: string, index: number): boolean => index < Str.length(input) && !isComponentDelimiter(input[index]))

const parseIPathAbsolute: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd => {
  const index = start + 1

  return startsSegmentAt(input, index) ? parseLeadingSegmentPath(input, index, true) : index
})

const parseAuthorityPath: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd => {
  const authorityEnd = parseAuthority(input, start)

  return authorityEnd === undefined ? undefined : parseIPathAbempty(input, authorityEnd)
})

const parseSlashPath: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd =>
  input[start + 1] === "/" ? parseAuthorityPath(input, start + 2) : parseIPathAbsolute(input, start)
)

// The part between the scheme (or the start of a relative reference) and the query: an authority and path, an
// absolute path, a path that starts with a segment, or nothing.
const parseHierarchicalPart: {
  (start: number, allowColonInFirstSegment: boolean): (input: string) => ParseEnd
  (input: string, start: number, allowColonInFirstSegment: boolean): ParseEnd
} = dual(3, (input: string, start: number, allowColonInFirstSegment: boolean): ParseEnd => {
  if (input[start] === "/") {
    return parseSlashPath(input, start)
  }

  return startsSegmentAt(input, start) ? parseLeadingSegmentPath(input, start, allowColonInFirstSegment) : start
})

const isIfragmentCodePoint = (codePoint: number): boolean =>
  isIunreserved(codePoint) ||
  isSubDelim(codePoint) ||
  codePoint === COLON ||
  codePoint === AT ||
  codePoint === FORWARD_SLASH ||
  codePoint === QUESTION_MARK

const isIqueryCodePoint = (codePoint: number): boolean => isIfragmentCodePoint(codePoint) || isIprivate(codePoint)

// An optional component: the marker that opens it, the code points it allows and the code points that end it.
interface OptionalComponentSyntax {
  readonly marker: "?" | "#"
  readonly allowCodePoint: CodePointPredicate
  readonly stopCodePoint: CodePointPredicate
}

const iqueryComponent: OptionalComponentSyntax = {
  marker: "?",
  allowCodePoint: isIqueryCodePoint,
  stopCodePoint: (codePoint) => codePoint === HASH
}

const ifragmentComponent: OptionalComponentSyntax = {
  marker: "#",
  allowCodePoint: isIfragmentCodePoint,
  stopCodePoint: () => false
}

const parseOptionalComponent: {
  (start: number, component: OptionalComponentSyntax): (input: string) => ParseEnd
  (input: string, start: number, component: OptionalComponentSyntax): ParseEnd
} = dual(3, (input: string, start: number, component: OptionalComponentSyntax): ParseEnd =>
  input[start] === component.marker
    ? scanComponent(input, start + 1, component.allowCodePoint, component.stopCodePoint, 0)
    : start
)

// After the first letter a scheme holds letters, digits, "+", "-" and ".".
const isSchemeTailCodePoint = (codePoint: number): boolean =>
  isAlpha(codePoint) || isDigit(codePoint) || codePoint === 0x2b || codePoint === 0x2d || codePoint === DOT

// The index of the colon that ends the scheme, or undefined when a code point before it is not allowed.
// Whether a scheme stops at an index: at its colon, or at a code point a scheme does not allow.
const stopsSchemeAt =
  (input: string) =>
  (index: number): boolean =>
    input[index] === ":" || !isSchemeTailCodePoint(codePointAt(input, index) ?? -1)

const endOfSchemeTail: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd =>
  start >= Str.length(input)
    ? undefined
    : pipe(
        A.range(start, Str.length(input) - 1),
        A.findFirst(stopsSchemeAt(input)),
        O.filter((index) => input[index] === ":"),
        O.getOrUndefined
      )
)

const parseScheme: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd => {
  const first = codePointAt(input, start)

  if (first === undefined || !isAlpha(first)) {
    return undefined
  }

  return endOfSchemeTail(input, start + 1)
})

const parseAbsoluteIriEnd = (input: string): ParseEnd => {
  const schemeEnd = parseScheme(input, 0)

  if (schemeEnd === undefined) {
    return undefined
  }

  const hierPartEnd = parseHierarchicalPart(input, schemeEnd + 1, true)

  if (hierPartEnd === undefined) {
    return undefined
  }

  return parseOptionalComponent(input, hierPartEnd, iqueryComponent)
}

const parseIriEnd = (input: string): ParseEnd => {
  const index = parseAbsoluteIriEnd(input)

  if (index === undefined) {
    return undefined
  }

  return parseOptionalComponent(input, index, ifragmentComponent)
}

const parseRelativeIriReferenceEnd = (input: string): ParseEnd => {
  let index = parseHierarchicalPart(input, 0, false)

  if (index === undefined) {
    return undefined
  }

  index = parseOptionalComponent(input, index, iqueryComponent)

  if (index === undefined) {
    return undefined
  }

  return parseOptionalComponent(input, index, ifragmentComponent)
}

const isAbsoluteIri = (input: string): boolean => parseAbsoluteIriEnd(input) === Str.length(input)

const isIri = (input: string): boolean => parseIriEnd(input) === Str.length(input)

const isRelativeIriReference = (input: string): boolean => parseRelativeIriReferenceEnd(input) === Str.length(input)

const isIriReference = (input: string): boolean => isIri(input) || isRelativeIriReference(input)

/** What one IRI schema's checks are made from: its name, its words and the syntax it accepts. */
interface ChecksSpec {
  readonly identifier: string
  readonly title: string
  readonly description: string
  readonly message: string
  readonly predicate: (value: string) => boolean
}

const makeTrimmedSyntaxChecks = (spec: ChecksSpec) =>
  [
    // The syntax check below gives the generators a constructive IRI pattern, so this check adds none of its own.
    S.makeFilter(
      (value: string) =>
        outerSpacePattern.test(value)
          ? `${spec.title} values must not contain leading or trailing whitespace`
          : undefined,
      {
        title: `${spec.title} Trimmed`,
        description: `${spec.description} without leading or trailing whitespace.`
      }
    ),
    S.makeFilter((value: string) => (spec.predicate(value) ? undefined : spec.message), {
      title: `${spec.title} Syntax`,
      description: spec.description,
      arbitraryConstraint: {
        patterns: [
          pipe(spec.identifier, Str.startsWith("Relative"))
            ? /^[a-z][a-z0-9/]{0,30}$/
            : /^https:\/\/example\.org\/[a-z0-9]{1,30}$/
        ]
      }
    })
  ] as const

const makeReferenceChecks = (spec: ChecksSpec) =>
  S.makeFilterGroup(makeTrimmedSyntaxChecks(spec), { title: spec.title, description: spec.description })

const makeNonEmptyReferenceChecks = (spec: ChecksSpec) =>
  S.makeFilterGroup(
    [
      S.makeFilter((value: string) => (Str.isNonEmpty(value) ? undefined : `${spec.title} values must not be empty`), {
        title: `${spec.title} Non Empty`,
        description: `${spec.description} that is not empty.`
      }),
      ...makeTrimmedSyntaxChecks(spec)
    ],
    { title: spec.title, description: spec.description }
  )

const iriReferenceChecks = makeReferenceChecks({
  identifier: "IRIReference",
  title: "IRI Reference",
  description: "An RFC 3987 IRI reference.",
  message: "Expected a valid RFC 3987 IRI reference",
  predicate: isIriReference
})

const relativeIriReferenceChecks = makeReferenceChecks({
  identifier: "RelativeIRIReference",
  title: "Relative IRI Reference",
  description: "An RFC 3987 relative IRI reference.",
  message: "Expected a valid RFC 3987 relative IRI reference",
  predicate: isRelativeIriReference
})

const absoluteIriChecks = makeNonEmptyReferenceChecks({
  identifier: "AbsoluteIRI",
  title: "Absolute IRI",
  description: "An RFC 3987 absolute IRI without a fragment component.",
  message: "Expected a valid RFC 3987 absolute IRI",
  predicate: isAbsoluteIri
})

const iriChecks = makeNonEmptyReferenceChecks({
  identifier: "IRI",
  title: "IRI",
  description: "An RFC 3987 IRI.",
  message: "Expected a valid RFC 3987 IRI",
  predicate: isIri
})

/**
 * RFC 3987 IRI reference syntax, including both absolute and relative forms.
 *
 * **Details**
 *
 * An RFC 3987 reference accepts either an {@link IRI} or a {@link RelativeIRIReference}.
 *
 * **Example** (Decode an absolute IRI reference)
 *
 * ```ts
 * import { IRIReference } from "@beep/iri/Iri"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * const decoded = Effect.runSync(S.decodeEffect(IRIReference)("https://example.org/resource"))
 * decoded // => "https://example.org/resource"
 * ```
 *
 * @see {@link IRIReference.Encoded} for the text before decoding
 * @category models
 */
export const IRIReference = S.String.pipe(
  S.check(iriReferenceChecks),
  S.brand("IRIReference"),
  $I.annotate("IRIReference", {
    description: "RFC 3987 IRI reference syntax, including both absolute and relative forms."
  })
)

export type IRIReference = typeof IRIReference.Type

export declare namespace IRIReference {
  /**
   * An IRI reference as it is written.
   *
   * @see {@link IRIReference} for the check that accepts both absolute and relative references
   * @category models
   */
  export type Encoded = string
}

/**
 * RFC 3987 relative IRI reference syntax (`irelative-ref`).
 *
 * **Details**
 *
 * Use {@link IRIReference} to allow both absolute and relative references.
 *
 * **Example** (Decode a relative IRI path)
 *
 * ```ts
 * import { RelativeIRIReference } from "@beep/iri/Iri"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * const decoded = Effect.runSync(S.decodeEffect(RelativeIRIReference)("/path/to/resource"))
 * decoded // => "/path/to/resource"
 * ```
 *
 * @see {@link RelativeIRIReference.Encoded} for the text of a relative reference
 * @category models
 */
export const RelativeIRIReference = S.String.check(relativeIriReferenceChecks).pipe(
  S.brand("RelativeIRIReference"),
  $I.annotate("RelativeIRIReference", {
    description: "RFC 3987 relative IRI reference syntax (`irelative-ref`)."
  })
)

export type RelativeIRIReference = typeof RelativeIRIReference.Type

export declare namespace RelativeIRIReference {
  /**
   * A relative IRI reference as it is written.
   *
   * @see {@link RelativeIRIReference} for the check that rules out a scheme
   * @category models
   */
  export type Encoded = string
}

/**
 * RFC 3987 absolute IRI syntax without a fragment component.
 *
 * **Details**
 *
 * Use {@link IRI} to allow a fragment.
 *
 * **Example** (Decode an absolute IRI)
 *
 * ```ts
 * import { AbsoluteIRI } from "@beep/iri/Iri"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * const decoded = Effect.runSync(S.decodeEffect(AbsoluteIRI)("https://example.org"))
 * decoded // => "https://example.org"
 * ```
 *
 * @see {@link AbsoluteIRI.Encoded} for the text before decoding
 * @category models
 */
export const AbsoluteIRI = S.String.pipe(
  S.check(absoluteIriChecks),
  S.brand("AbsoluteIRI"),
  $I.annotate("AbsoluteIRI", {
    description: "RFC 3987 absolute IRI syntax without a fragment component."
  })
)

export type AbsoluteIRI = typeof AbsoluteIRI.Type

export declare namespace AbsoluteIRI {
  /**
   * An absolute IRI as it is written.
   *
   * @see {@link AbsoluteIRI} for the check that requires a scheme and excludes fragments
   * @category models
   */
  export type Encoded = string
}

/**
 * RFC 3987 IRI syntax.
 *
 * **Details**
 *
 * An RFC 3987 IRI requires a scheme. Use {@link AbsoluteIRI} to exclude fragments or
 * {@link IRIReference} to allow relative references.
 *
 * **Example** (Decode an IRI with a fragment)
 *
 * ```ts
 * import { IRI } from "@beep/iri/Iri"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * const decoded = Effect.runSync(S.decodeEffect(IRI)("https://example.org/page#section"))
 * decoded // => "https://example.org/page#section"
 * ```
 *
 * @see {@link IRI.Encoded} for the text of an IRI
 * @category models
 */
export const IRI = S.String.pipe(
  S.check(iriChecks),
  S.brand("IRI"),
  $I.annotate("IRI", {
    description: "RFC 3987 IRI syntax."
  })
)

export type IRI = typeof IRI.Type

export declare namespace IRI {
  /**
   * An IRI as it is written.
   *
   * @see {@link IRI} for the check that accepts a scheme and an optional fragment
   * @category models
   */
  export type Encoded = string
}
