/**
 * The strict SemVer 2.0.0 parser and printer behind `SemVer`, `Comparator` and `Range`. A parse is pure and
 * total, answering a value or the position where the input stopped matching. It rejects `v` prefixes, leading
 * zeros and unsafe integers.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, flow, pipe } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { ComparatorOperator } from "../ComparatorOperator.schema.ts"
import type { PartialParts } from "./desugar.ts"
import { desugarCaret, desugarHyphen, desugarTilde, desugarXRange } from "./desugar.ts"
import { ComparatorParts, VersionParts } from "./order.ts"

/**
 * Outcome of a grammar entry point: parsed value or input + failure position.
 *
 * **Details**
 *
 * On failure, `position` is a zero-based offset into `input`; narrow on `ok` to access the parsed value or diagnostic.
 *
 * @category models
 */
export type ParseResult<A> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly input: string; readonly position: number }

interface ParserState {
  readonly input: string
  readonly len: number
  readonly pos: MutableRef.MutableRef<number>
}

// A parse step's outcome: its value, or the position where the input stopped matching.
type Parsed<A> = Result.Result<A, number>

const fail: {
  (s: ParserState, position?: number): Parsed<never>
  (position?: number): (s: ParserState) => Parsed<never>
} = dual(
  (args) => P.isObjectKeyword(args[0]),
  (s: ParserState, position?: number): Parsed<never> => Result.fail(position ?? MutableRef.get(s.pos))
)

const peek = (s: ParserState): string | undefined =>
  MutableRef.get(s.pos) < s.len ? s.input[MutableRef.get(s.pos)] : undefined

const advanceCheckedChar = (s: ParserState): string => {
  const pos = MutableRef.get(s.pos)
  const ch = Str.slice(pos, pos + 1)(s.input)
  MutableRef.increment(s.pos)
  return ch
}

const isDigit = (ch: string): boolean => ch >= "0" && ch <= "9"

const isLetter = (ch: string): boolean => (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z")

const isIdentChar = (ch: string): boolean => isDigit(ch) || isLetter(ch) || ch === "-"

const atEnd = (s: ParserState): boolean => MutableRef.get(s.pos) >= s.len

const peekDigit = (s: ParserState): boolean => {
  const ch = peek(s)
  return ch !== undefined && isDigit(ch)
}

const peekIdentChar = (s: ParserState): boolean => {
  const ch = peek(s)
  return ch !== undefined && isIdentChar(ch)
}

const accept: {
  (ch: string): (s: ParserState) => boolean
  (s: ParserState, ch: string): boolean
} = dual(2, (s: ParserState, ch: string): boolean => {
  if (peek(s) !== ch) return false
  MutableRef.increment(s.pos)
  return true
})

const toNumericIdentifier: {
  (start: number, digits: string): (s: ParserState) => Parsed<number>
  (s: ParserState, start: number, digits: string): Parsed<number>
} = dual(3, (s: ParserState, start: number, digits: string): Parsed<number> => {
  const value = Number(digits)
  if ((digits.length > 1 && digits[0] === "0") || !Number.isSafeInteger(value)) {
    MutableRef.set(s.pos, start)
    return fail(s, start)
  }
  return Result.succeed(value)
})

const scanIdentifier = (s: ParserState): Parsed<string> => {
  if (!peekIdentChar(s)) {
    return fail(s)
  }
  let token = ""
  while (peekIdentChar(s)) {
    token += advanceCheckedChar(s)
  }
  return Result.succeed(token)
}

const nonDigitPattern = /[^0-9]/

const parseNumericIdentifier = (s: ParserState): Parsed<number> => {
  const start = MutableRef.get(s.pos)
  if (!peekDigit(s)) {
    return fail(s)
  }

  let digits = ""
  while (peekDigit(s)) {
    digits += advanceCheckedChar(s)
  }

  return toNumericIdentifier(s, start, digits)
}

const parsePrereleaseIdentifier = (s: ParserState): Parsed<string | number> => {
  const start = MutableRef.get(s.pos)
  return Result.flatMap(scanIdentifier(s), (token): Parsed<string | number> =>
    nonDigitPattern.test(token) ? Result.succeed(token) : toNumericIdentifier(s, start, token)
  )
}

const parseBuildIdentifier = scanIdentifier

// One identifier, then more after each ".", as prerelease and build identifiers are written.
const parseDotted: {
  <A>(identifier: (s: ParserState) => Parsed<A>): (s: ParserState) => Parsed<Array<A>>
  <A>(s: ParserState, identifier: (s: ParserState) => Parsed<A>): Parsed<Array<A>>
} = dual(2, <A>(s: ParserState, identifier: (s: ParserState) => Parsed<A>): Parsed<Array<A>> =>
  Result.gen(function* () {
    const identifiers: Array<A> = [yield* identifier(s)]
    while (!atEnd(s) && peek(s) === ".") {
      advanceCheckedChar(s)
      identifiers.push(yield* identifier(s))
    }
    return identifiers
  })
)

const parsePreRelease = (s: ParserState): Parsed<Array<string | number>> => parseDotted(s, parsePrereleaseIdentifier)

const parseBuild = (s: ParserState): Parsed<Array<string>> => parseDotted(s, parseBuildIdentifier)

// The next character must be `ch`, which is consumed.
const expect: {
  (ch: string): (s: ParserState) => Parsed<void>
  (s: ParserState, ch: string): Parsed<void>
} = dual(2, (s: ParserState, ch: string): Parsed<void> => (accept(s, ch) ? Result.void : fail(s)))

const parseVersionBody = (s: ParserState): Parsed<VersionParts> =>
  Result.gen(function* () {
    const major = yield* parseNumericIdentifier(s)
    yield* expect(s, ".")
    const minor = yield* parseNumericIdentifier(s)
    yield* expect(s, ".")
    const patch = yield* parseNumericIdentifier(s)
    const prerelease = !atEnd(s) && accept(s, "-") ? yield* parsePreRelease(s) : []
    const build = !atEnd(s) && accept(s, "+") ? yield* parseBuild(s) : []
    if (!atEnd(s)) {
      return yield* fail(s)
    }
    return VersionParts.make({ major, minor, patch, prerelease, build })
  })

const atEntryPoint: {
  <A>(core: (s: ParserState) => Parsed<A>): (trimmed: string) => ParseResult<A>
  <A>(trimmed: string, core: (s: ParserState) => Parsed<A>): ParseResult<A>
} = dual(2, <A>(trimmed: string, core: (s: ParserState) => Parsed<A>): ParseResult<A> =>
  Result.match(core({ input: trimmed, pos: MutableRef.make(0), len: trimmed.length }), {
    onSuccess: (value): ParseResult<A> => ({ ok: true, value }),
    onFailure: (position): ParseResult<A> => ({ ok: false, input: trimmed, position })
  })
)

const parseVersionCore = (s: ParserState): Parsed<VersionParts> => {
  const first = peek(s)
  if (first === "v" || first === "V" || first === "=") {
    return fail(s, 0)
  }

  return parseVersionBody(s)
}

/**
 * Parses a strict SemVer 2.0.0 version string into structural version parts.
 *
 * **Details**
 *
 * Surrounding whitespace is trimmed. A nonempty failing input reports its position in the trimmed string; an empty input reports the original string and position zero.
 *
 * **Gotchas**
 *
 * The entire trimmed input must be consumed. Version prefixes `v`, `V`, and `=` are rejected, as are leading zeros in numeric identifiers and integers outside the safe range. Build identifiers may contain leading zeros.
 *
 * **Example** (Accept a strict version and reject a prefix)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { pipe } from "effect/Function"
 * import { parseVersion } from "./grammar.ts"
 *
 * const parsed = parseVersion(" 1.2.3-alpha.1+build.01 ")
 * if (parsed.ok) {
 *   pipe(parsed.value.prerelease, A.map(String), A.join(".")) // => "alpha.1"
 * }
 * parseVersion("v1.2.3").ok // => false
 * ```
 *
 * @category converting
 */
export const parseVersion = (raw: string): ParseResult<VersionParts> => {
  const trimmed = Str.trim(raw)

  if (Str.isEmpty(trimmed)) {
    return { ok: false, input: raw, position: 0 }
  }

  return atEntryPoint(trimmed, parseVersionCore)
}

const parseXR = (s: ParserState): Parsed<number | null> => {
  const ch = peek(s)
  if (ch === "x" || ch === "X" || ch === "*") {
    advanceCheckedChar(s)
    return Result.succeed(null)
  }
  return parseNumericIdentifier(s)
}

const finishPartial: {
  (major: number | null, minor: number | null, patch: number | null): (s: ParserState) => Parsed<PartialParts.Encoded>
  (s: ParserState, major: number | null, minor: number | null, patch: number | null): Parsed<PartialParts.Encoded>
} = dual(
  4,
  (s: ParserState, major: number | null, minor: number | null, patch: number | null): Parsed<PartialParts.Encoded> =>
    patch === null
      ? Result.succeed({ major, minor, patch, prerelease: [], build: [] })
      : Result.gen(function* () {
          const prerelease = accept(s, "-") ? yield* parsePreRelease(s) : []
          const build = accept(s, "+") ? yield* parseBuild(s) : []
          return { major, minor, patch, prerelease, build }
        })
)

const parsePartial = (s: ParserState): Parsed<PartialParts.Encoded> =>
  Result.gen(function* () {
    const major = yield* parseXR(s)
    if (!accept(s, ".")) {
      return yield* finishPartial(s, major, null, null)
    }
    const minor = yield* parseXR(s)
    const patch = accept(s, ".") ? yield* parseXR(s) : null
    return yield* finishPartial(s, major, minor, patch)
  })

const parseRelation: {
  (strict: ComparatorOperator, inclusive: ComparatorOperator): (s: ParserState) => ComparatorOperator
  (s: ParserState, strict: ComparatorOperator, inclusive: ComparatorOperator): ComparatorOperator
} = dual(3, (s: ParserState, strict: ComparatorOperator, inclusive: ComparatorOperator): ComparatorOperator =>
  accept(s, "=") ? inclusive : strict
)

const parseOperator = (s: ParserState): ComparatorOperator | null => {
  if (accept(s, ">")) return parseRelation(s, ">", ">=")
  if (accept(s, "<")) return parseRelation(s, "<", "<=")
  return accept(s, "=") ? "=" : null
}

const skipSpaces = (s: ParserState): void => {
  while (!atEnd(s) && peek(s) === " ") {
    advanceCheckedChar(s)
  }
}

const isHyphenRange = (s: ParserState): boolean =>
  MutableRef.get(s.pos) + 2 < s.len &&
  s.input[MutableRef.get(s.pos)] === " " &&
  s.input[MutableRef.get(s.pos) + 1] === "-" &&
  s.input[MutableRef.get(s.pos) + 2] === " "

const isOrSeparator = (s: ParserState): boolean => {
  let pos = MutableRef.get(s.pos)
  while (pos < s.len && s.input[pos] === " ") {
    pos++
  }
  return pos + 1 < s.len && s.input[pos] === "|" && s.input[pos + 1] === "|"
}

const consumeOrSeparator = (s: ParserState): void => {
  skipSpaces(s)
  advanceCheckedChar(s)
  advanceCheckedChar(s)
  skipSpaces(s)
}

const isMalformedPartial = (partial: PartialParts.Encoded): boolean =>
  (partial.major === null && (partial.minor !== null || partial.patch !== null)) ||
  (partial.minor === null && partial.patch !== null)

const parsePrimitive = (s: ParserState): Parsed<ReadonlyArray<ComparatorParts>> => {
  const operator = parseOperator(s)
  return Result.flatMap(parsePartial(s), (partial) =>
    isMalformedPartial(partial) ? fail(s) : Result.succeed(desugarXRange(operator, partial))
  )
}

const parseTilde = (s: ParserState): Parsed<ReadonlyArray<ComparatorParts>> =>
  peek(s) === ">" ? fail(s) : Result.map(parsePartial(s), desugarTilde)

const parseSimple = (s: ParserState): Parsed<ReadonlyArray<ComparatorParts>> => {
  if (accept(s, "~")) return parseTilde(s)
  if (accept(s, "^")) return Result.map(parsePartial(s), desugarCaret)
  return parsePrimitive(s)
}

const atRangeEnd = (s: ParserState): boolean => atEnd(s) || isOrSeparator(s)

const parseHyphenRange = (s: ParserState): Parsed<ReadonlyArray<ComparatorParts>> =>
  Result.gen(function* () {
    const lower = yield* parsePartial(s)
    if (!isHyphenRange(s)) {
      return yield* fail(s)
    }
    advanceCheckedChar(s)
    advanceCheckedChar(s)
    advanceCheckedChar(s)
    const upper = yield* parsePartial(s)
    return desugarHyphen(lower, upper)
  })

const parseRangeComparators = (s: ParserState): Parsed<ReadonlyArray<ComparatorParts>> => {
  skipSpaces(s)

  const posBeforeHyphenAttempt = MutableRef.get(s.pos)
  const hyphenAttempt = parseHyphenRange(s)
  if (Result.isSuccess(hyphenAttempt)) return hyphenAttempt
  MutableRef.set(s.pos, posBeforeHyphenAttempt)

  return Result.gen(function* () {
    const comparators: Array<ComparatorParts> = [...(yield* parseSimple(s))]
    while (!atRangeEnd(s) && peek(s) === " ") {
      skipSpaces(s)
      comparators.push(...(yield* parseSimple(s)))
    }
    return comparators
  })
}

/**
 * Parses a range expression into comparator sets (OR of ANDs).
 *
 * **Details**
 *
 * The empty string parses as the match-all range. Surrounding whitespace is trimmed; caret, tilde, wildcard, and hyphen sugar expand into primitive comparators. Each inner set is a conjunction, and the outer array is a disjunction.
 *
 * **Gotchas**
 *
 * The entire trimmed input must be consumed. Spaces separate comparators within a set; Ruby-style `~>` is rejected.
 *
 * **Example** (Expand caret sugar and an empty range)
 *
 * ```ts
 * import { parseRange, formatRange } from "./grammar.ts"
 *
 * const parsed = parseRange("^1.2.3")
 * if (parsed.ok) {
 *   formatRange(parsed.value) // => ">=1.2.3 <2.0.0-0"
 * }
 * const empty = parseRange("")
 * if (empty.ok) {
 *   empty.value.length // => 1
 *   empty.value[0]?.length // => 1
 * }
 * ```
 *
 * @category converting
 */
export const parseRange = (raw: string): ParseResult<ReadonlyArray<ReadonlyArray<ComparatorParts>>> => {
  const trimmed = Str.trim(raw)

  if (Str.isEmpty(trimmed)) {
    return {
      ok: true,
      value: [desugarXRange(null, { major: null, minor: null, patch: null, prerelease: [], build: [] })]
    }
  }

  return atEntryPoint(trimmed, (s) =>
    Result.gen(function* () {
      const sets: Array<ReadonlyArray<ComparatorParts>> = [yield* parseRangeComparators(s)]
      while (!atEnd(s) && isOrSeparator(s)) {
        consumeOrSeparator(s)
        sets.push(yield* parseRangeComparators(s))
      }
      if (!atEnd(s)) {
        return yield* fail(s)
      }
      return sets
    })
  )
}

const parseComparatorCore = (s: ParserState): Parsed<ComparatorParts> => {
  const operator = parseOperator(s)

  const ch = peek(s)
  if (ch === ">" || ch === "<" || ch === "=") {
    return fail(s)
  }

  return Result.map(parseVersionBody(s), (version) => ComparatorParts.make({ operator: operator ?? "=", version }))
}

/**
 * Parses a single comparator string (optional operator + complete version).
 *
 * **Details**
 *
 * A missing operator means `=`. Surrounding whitespace is trimmed.
 *
 * **Gotchas**
 *
 * Wildcards and range sugar are not allowed; all three numeric version components are required, and the entire trimmed input must be consumed.
 *
 * **Example** (Default to equality and reject wildcards)
 *
 * ```ts
 * import { parseComparator } from "./grammar.ts"
 *
 * const parsed = parseComparator("1.2.3")
 * if (parsed.ok) {
 *   parsed.value.operator // => "="
 * }
 * parseComparator(">=1.2.x").ok // => false
 * ```
 *
 * @category converting
 */
export const parseComparator = (raw: string): ParseResult<ComparatorParts> => {
  const trimmed = Str.trim(raw)

  if (Str.isEmpty(trimmed)) {
    return { ok: false, input: raw, position: 0 }
  }

  return atEntryPoint(trimmed, parseComparatorCore)
}

/**
 * Prints a version as `major.minor.patch[-prerelease][+build]`.
 *
 * **Details**
 *
 * Prerelease and build identifiers are dot-separated; their suffixes are omitted when the corresponding arrays are empty.
 *
 * **Example** (Print prerelease and build identifiers)
 *
 * ```ts
 * import { formatVersion } from "./grammar.ts"
 *
 * formatVersion({
 *   major: 1, minor: 2, patch: 3,
 *   prerelease: ["alpha", 1], build: ["build", "01"]
 * })
 * // => "1.2.3-alpha.1+build.01"
 * ```
 *
 * @category formatting
 */
export const formatVersion = (v: VersionParts.Encoded): string => {
  let s = `${v.major}.${v.minor}.${v.patch}`
  if (A.isReadonlyArrayNonEmpty(v.prerelease)) {
    s += `-${pipe(v.prerelease, A.map(String), A.join("."))}`
  }
  if (A.isReadonlyArrayNonEmpty(v.build)) {
    s += `+${A.join(v.build, ".")}`
  }
  return s
}

/**
 * Prints a comparator with its version, leaving the `=` operator implicit.
 *
 * **Example** (Print equality without an operator)
 *
 * ```ts
 * import { formatComparator } from "./grammar.ts"
 *
 * formatComparator({
 *   operator: "=",
 *   version: { major: 1, minor: 2, patch: 3, prerelease: [], build: [] }
 * })
 * // => "1.2.3"
 * ```
 *
 * @category formatting
 */
export const formatComparator = (c: ComparatorParts.Encoded): string => {
  const op = c.operator === "=" ? "" : c.operator
  return `${op}${formatVersion(c.version)}`
}

/**
 * Prints comparator sets as `a b || c d`.
 *
 * **Details**
 *
 * Comparators within a set are space-separated, and sets are separated by ` || `. An empty comparator set prints as an empty string.
 *
 * **Example** (Print a disjunction of comparator sets)
 *
 * ```ts
 * import { formatRange, parseRange } from "./grammar.ts"
 *
 * const parsed = parseRange(">=1.2.3 <2.0.0 || 3.0.0")
 * if (parsed.ok) {
 *   formatRange(parsed.value) // => ">=1.2.3 <2.0.0 || 3.0.0"
 * }
 * ```
 *
 * @category formatting
 */
export const formatRange: (sets: ReadonlyArray<ReadonlyArray<ComparatorParts.Encoded>>) => string = flow(
  A.map(flow(A.map(formatComparator), A.join(" "))),
  A.join(" || ")
)
