/**
 * RFC 3987 IRI schemas: an IRI, an absolute IRI, an IRI reference and a relative IRI reference.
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

const isSubDelim = (codePoint: number): boolean =>
  codePoint === 0x21 ||
  codePoint === 0x24 ||
  codePoint === 0x26 ||
  codePoint === 0x27 ||
  codePoint === 0x28 ||
  codePoint === 0x29 ||
  codePoint === 0x2a ||
  codePoint === 0x2b ||
  codePoint === 0x2c ||
  codePoint === 0x3b ||
  codePoint === 0x3d

const isForbiddenBidiFormattingCodePoint = (codePoint: number): boolean =>
  pipe(
    forbiddenBidiFormattingCodePoints,
    A.some((candidate) => candidate === codePoint)
  )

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
      const codePoint = codePointAt(input, index)

      if (codePoint === undefined) {
        return undefined
      }

      const width = codePoint > 0xffff ? 2 : 1

      if (stopCodePoint(codePoint)) {
        break
      }

      if (codePoint === PERCENT) {
        if (!isPctEncodedAt(input, index)) {
          return undefined
        }

        index += 3
        consumed += 3
        continue
      }

      if (isForbiddenBidiFormattingCodePoint(codePoint)) {
        return undefined
      }

      if (!allowCodePoint(codePoint)) {
        return undefined
      }

      index += width
      consumed += width
    }

    if (consumed >= minimumLength) {
      return index
    }

    return undefined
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
    if (Str.isEmpty(segment)) {
      return undefined
    }

    const isLast = index === segments.length - 1
    const hasDot = findAsciiCharacter(segment, ".") !== undefined

    if (hasDot) {
      if (!allowIpv4Tail || !isLast || !isValidIPv4Address(segment)) {
        return undefined
      }

      count += 2
      index += 1
      continue
    }

    if (!isValidH16(segment)) {
      return undefined
    }

    count += 1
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

const isValidIPvFuture = (input: string): boolean => {
  if (Str.length(input) < 4 || input[0] !== "v") {
    return false
  }

  let index = 1

  while (index < Str.length(input)) {
    const codePoint = codePointAt(input, index)

    if (codePoint === undefined || !isHexDigit(codePoint)) {
      break
    }

    index += 1
  }

  if (index === 1 || input[index] !== ".") {
    return false
  }

  const tail = sliceFrom(input, index + 1)

  return scanEntireComponent(
    tail,
    (codePoint) => isAsciiUnreserved(codePoint) || isSubDelim(codePoint) || codePoint === COLON
  )
}

const isValidIpLiteral = (input: string): boolean => isValidIPv6Address(input) || isValidIPvFuture(input)

const isValidIRegName = (input: string): boolean =>
  scanEntireComponent(input, (codePoint) => isIunreserved(codePoint) || isSubDelim(codePoint))

const isValidIUserInfo = (input: string): boolean =>
  scanEntireComponent(input, (codePoint) => isIunreserved(codePoint) || isSubDelim(codePoint) || codePoint === COLON)

const isValidHostPort = (input: string): boolean => {
  if (input[0] === "[") {
    const closeBracketIndex = findAsciiCharacter(input, "]")

    if (closeBracketIndex === undefined) {
      return false
    }

    const host = slice(input, 1, closeBracketIndex)
    const remainder = sliceFrom(input, closeBracketIndex + 1)

    if (!isValidIpLiteral(host)) {
      return false
    }

    if (Str.isEmpty(remainder)) {
      return true
    }

    return remainder[0] === ":" && isValidPort(sliceFrom(remainder, 1))
  }

  if (countAsciiCharacter(input, ":") > 1) {
    return false
  }

  const colonIndex = findAsciiCharacterFromEnd(input, ":")
  const host = colonIndex === undefined ? input : slice(input, 0, colonIndex)
  const port = colonIndex === undefined ? undefined : sliceFrom(input, colonIndex + 1)

  if (port !== undefined && !isValidPort(port)) {
    return false
  }

  return isValidIPv4Address(host) || isValidIRegName(host)
}

const parseAuthority: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd => {
  let end = start

  while (end < Str.length(input)) {
    const character = input[end]

    if (character === "/" || character === "?" || character === "#") {
      break
    }

    end += 1
  }

  const authority = slice(input, start, end)
  const atCount = countAsciiCharacter(authority, "@")

  if (atCount > 1) {
    return undefined
  }

  const atIndex = findAsciiCharacter(authority, "@")
  const userInfo = atIndex === undefined ? undefined : slice(authority, 0, atIndex)
  const hostPort = atIndex === undefined ? authority : sliceFrom(authority, atIndex + 1)

  if (userInfo !== undefined && !isValidIUserInfo(userInfo)) {
    return undefined
  }

  return isValidHostPort(hostPort) ? end : undefined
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

const parseIPathAbsolute: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd => {
  let index = start + 1

  if (index < Str.length(input) && input[index] !== "/" && input[index] !== "?" && input[index] !== "#") {
    const firstSegmentEnd = parseIsegment(input, index, 1, true)

    if (firstSegmentEnd === undefined) {
      return undefined
    }

    index = firstSegmentEnd

    while (index < Str.length(input) && input[index] === "/") {
      const segmentEnd = parseIsegment(input, index + 1, 0, true)

      if (segmentEnd === undefined) {
        return undefined
      }

      index = segmentEnd
    }
  }

  return index
})

const parseIPathRootless: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd => {
  const firstSegmentEnd = parseIsegment(input, start, 1, true)

  if (firstSegmentEnd === undefined) {
    return undefined
  }

  let index = firstSegmentEnd

  while (index < Str.length(input) && input[index] === "/") {
    const segmentEnd = parseIsegment(input, index + 1, 0, true)

    if (segmentEnd === undefined) {
      return undefined
    }

    index = segmentEnd
  }

  return index
})

const parseIPathNoScheme: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd => {
  const firstSegmentEnd = parseIsegment(input, start, 1, false)

  if (firstSegmentEnd === undefined) {
    return undefined
  }

  let index = firstSegmentEnd

  while (index < Str.length(input) && input[index] === "/") {
    const segmentEnd = parseIsegment(input, index + 1, 0, true)

    if (segmentEnd === undefined) {
      return undefined
    }

    index = segmentEnd
  }

  return index
})

const parseIQuery: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd =>
  scanComponent(
    input,
    start,
    (codePoint) =>
      isIunreserved(codePoint) ||
      isSubDelim(codePoint) ||
      codePoint === COLON ||
      codePoint === AT ||
      codePoint === FORWARD_SLASH ||
      codePoint === QUESTION_MARK ||
      isIprivate(codePoint),
    (codePoint) => codePoint === HASH,
    0
  )
)

const parseIFragment: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd =>
  scanComponent(
    input,
    start,
    (codePoint) =>
      isIunreserved(codePoint) ||
      isSubDelim(codePoint) ||
      codePoint === COLON ||
      codePoint === AT ||
      codePoint === FORWARD_SLASH ||
      codePoint === QUESTION_MARK,
    () => false,
    0
  )
)

const parseOptionalComponent: {
  (
    start: number,
    marker: "?" | "#",
    parseComponent: (input: string, start: number) => ParseEnd
  ): (input: string) => ParseEnd
  (
    input: string,
    start: number,
    marker: "?" | "#",
    parseComponent: (input: string, start: number) => ParseEnd
  ): ParseEnd
} = dual(
  4,
  (
    input: string,
    start: number,
    marker: "?" | "#",
    parseComponent: (input: string, start: number) => ParseEnd
  ): ParseEnd => (input[start] === marker ? parseComponent(input, start + 1) : start)
)

const parseIHierPart: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd => {
  if (input[start] === "/" && input[start + 1] === "/") {
    const authorityEnd = parseAuthority(input, start + 2)

    return authorityEnd === undefined ? undefined : parseIPathAbempty(input, authorityEnd)
  }

  if (input[start] === "/") {
    return parseIPathAbsolute(input, start)
  }

  if (start === Str.length(input) || input[start] === "?" || input[start] === "#") {
    return start
  }

  return parseIPathRootless(input, start)
})

const parseIRelativePart: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd => {
  if (input[start] === "/" && input[start + 1] === "/") {
    const authorityEnd = parseAuthority(input, start + 2)

    return authorityEnd === undefined ? undefined : parseIPathAbempty(input, authorityEnd)
  }

  if (input[start] === "/") {
    return parseIPathAbsolute(input, start)
  }

  if (start === Str.length(input) || input[start] === "?" || input[start] === "#") {
    return start
  }

  return parseIPathNoScheme(input, start)
})

const parseScheme: {
  (start: number): (input: string) => ParseEnd
  (input: string, start: number): ParseEnd
} = dual(2, (input: string, start: number): ParseEnd => {
  const first = codePointAt(input, start)

  if (first === undefined || !isAlpha(first)) {
    return undefined
  }

  let index = start + 1

  while (index < Str.length(input)) {
    const character = input[index]

    if (character === ":") {
      return index
    }

    const codePoint = codePointAt(input, index)

    if (
      codePoint === undefined ||
      (!isAlpha(codePoint) && !isDigit(codePoint) && character !== "+" && character !== "-" && character !== ".")
    ) {
      return undefined
    }

    index += 1
  }

  return undefined
})

const parseAbsoluteIriEnd = (input: string): ParseEnd => {
  const schemeEnd = parseScheme(input, 0)

  if (schemeEnd === undefined) {
    return undefined
  }

  const hierPartEnd = parseIHierPart(input, schemeEnd + 1)

  if (hierPartEnd === undefined) {
    return undefined
  }

  return parseOptionalComponent(input, hierPartEnd, "?", parseIQuery)
}

const parseIriEnd = (input: string): ParseEnd => {
  const index = parseAbsoluteIriEnd(input)

  if (index === undefined) {
    return undefined
  }

  return parseOptionalComponent(input, index, "#", parseIFragment)
}

const parseRelativeIriReferenceEnd = (input: string): ParseEnd => {
  let index = parseIRelativePart(input, 0)

  if (index === undefined) {
    return undefined
  }

  index = parseOptionalComponent(input, index, "?", parseIQuery)

  if (index === undefined) {
    return undefined
  }

  return parseOptionalComponent(input, index, "#", parseIFragment)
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
   * @category models
   */
  export type Encoded = string
}

/**
 * RFC 3987 relative IRI reference syntax (`irelative-ref`).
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
   * @category models
   */
  export type Encoded = string
}

/**
 * RFC 3987 absolute IRI syntax without a fragment component.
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
   * @category models
   */
  export type Encoded = string
}

/**
 * RFC 3987 IRI syntax.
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
   * @category models
   */
  export type Encoded = string
}
