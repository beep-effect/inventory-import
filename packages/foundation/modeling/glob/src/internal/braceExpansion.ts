/**
 * Expands the `{a,b}` alternatives and `{1..3}` sequences of a glob into the patterns they stand for. Expansion stays within the expansion budget and the nesting cap.
 *
 * **Details**
 *
 * Ported from brace-expansion@5.0.7 (https://github.com/juliangruber/brace-expansion, MIT); its notice is in the package's LICENSE.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Random from "effect/Random"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { defect } from "@beep/utils/Defect"

import { EXPANSION_MAX } from "../GlobGuard.schema.ts"
import type { BalancedResult } from "./balancedMatch.ts"
import { balanced } from "./balancedMatch.ts"
import { $I } from "./identity.ts"
import { GuardExceeded, MAX_NESTING_DEPTH, assertCap } from "./limits.ts"

const random = Random.Random.defaultValue()
const escSlash = `\0SLASH${random.nextDoubleUnsafe()}\0`
const escOpen = `\0OPEN${random.nextDoubleUnsafe()}\0`
const escClose = `\0CLOSE${random.nextDoubleUnsafe()}\0`
const escComma = `\0COMMA${random.nextDoubleUnsafe()}\0`
const escPeriod = `\0PERIOD${random.nextDoubleUnsafe()}\0`
const escSlashPattern = new RegExp(escSlash, "g")
const escOpenPattern = new RegExp(escOpen, "g")
const escClosePattern = new RegExp(escClose, "g")
const escCommaPattern = new RegExp(escComma, "g")
const escPeriodPattern = new RegExp(escPeriod, "g")
const slashPattern = /\\\\/g
const openPattern = /\\{/g
const closePattern = /\\}/g
const commaPattern = /\\,/g
const periodPattern = /\\\./g

const numeric = (str: string): number =>
  O.match(Num.parse(str), {
    onNone: () => {
      const code = Str.charCodeAt(0)(str)
      return O.isSome(code) ? code.value : Number.NaN
    },
    onSome: () => Number.parseInt(str, 10)
  })

const escapeBraces = (str: string): string =>
  pipe(
    str,
    Str.replace(slashPattern, escSlash),
    Str.replace(openPattern, escOpen),
    Str.replace(closePattern, escClose),
    Str.replace(commaPattern, escComma),
    Str.replace(periodPattern, escPeriod)
  )

const unescapeBraces = (str: string): string =>
  pipe(
    str,
    Str.replace(escSlashPattern, "\\"),
    Str.replace(escOpenPattern, "{"),
    Str.replace(escClosePattern, "}"),
    Str.replace(escCommaPattern, ","),
    Str.replace(escPeriodPattern, ".")
  )

const escapeLeadingEmptyBracesAtTopLevelLikeBash43 = (str: string): string =>
  Str.slice(0, 2)(str) === "{}" ? `\\{\\}${Str.slice(2)(str)}` : str

const parseCommaParts: {
  (str: string, depth: number): Array<string>
  (depth: number): (str: string) => Array<string>
} = dual(2, (str: string, depth: number): Array<string> => {
  if (depth > MAX_NESTING_DEPTH) {
    return defect(GuardExceeded.fromReason("NestingDepthExceeded", MAX_NESTING_DEPTH, depth))
  }
  if (Str.isEmpty(str)) {
    return [""]
  }

  const parts: Array<string> = []
  const m = balanced("{", "}", str)

  if (m === false) {
    return Str.split(",")(str)
  }

  const { pre, body, post } = m
  const p = Str.split(",")(pre)

  p[p.length - 1] += `{${body}}`
  const postParts = parseCommaParts(post, depth + 1)
  if (Str.isNonEmpty(post)) {
    p[p.length - 1] += A.join(postParts.splice(0, 1), "")
    p.push(...postParts)
  }

  parts.push(...p)

  return parts
})

/**
 * Configures the maximum number of alternatives produced by brace expansion.
 *
 * **Gotchas**
 *
 * An invalid `max` raises a `TypeError`; exhausting a valid budget raises
 * {@link GuardExceeded} rather than silently truncating the alternatives.
 * {@link expand} takes the plain encoded bag, so a bad cap reaches assertCap
 * rather than failing schema construction.
 *
 * **Example** (Bound an expansion)
 *
 * ```ts
 * import { BraceExpansionOptions, expand } from "./braceExpansion.ts"
 *
 * const options = BraceExpansionOptions.make({ max: 2 })
 * expand("{a,b}", options) // => ["a", "b"]
 * ```
 *
 * @see {@link BraceExpansionOptions.Encoded} for the `max` field
 * @category models
 */
export class BraceExpansionOptions extends S.Opaque<BraceExpansionOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    max: S.optionalKey(S.Finite.check(S.isInt(), S.isGreaterThan(0))).pipe(
      S.annotateKey({
        description: "Maximum number of alternatives to produce (default and ceiling 100_000)."
      })
    )
  }).pipe(
    $I.annotate("BraceExpansionOptions", {
      description: "Configures the maximum number of alternatives produced by brace expansion."
    })
  )
) {}

export declare namespace BraceExpansionOptions {
  /**
   * `BraceExpansionOptions` as it is encoded.
   *
   * @see {@link BraceExpansionOptions} for the schema that checks the `max` field
   * @category models
   */
  export interface Encoded {
    readonly max?: number
  }
}

/**
 * Expand a brace pattern into its alternatives, Bash 4.3 style.
 *
 * **Gotchas**
 *
 * Guard behavior (see the port notes above): over-deep nesting and budget
 * exhaustion throw {@link GuardExceeded}; an invalid `max` dies as a
 * `TypeError` defect.
 *
 * **Example** (Expand alternatives and a padded sequence)
 *
 * ```ts
 * import { expand } from "./braceExpansion.ts"
 *
 * expand("file.{ts,js}") // => ["file.ts", "file.js"]
 * expand("part{01..03}") // => ["part01", "part02", "part03"]
 * ```
 *
 * @category converting
 */
export const expand: {
  /**
   * Data-last: the options first, for a pipe.
   *
   * **Example** (Expand alternatives in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { expand } from "./braceExpansion.ts"
   *
   * pipe("file.{ts,js}", expand({ max: 10 })) // => ["file.ts", "file.js"]
   * ```
   */
  (options?: BraceExpansionOptions.Encoded): (str: string) => Array<string>
  /**
   * Data-first: the pattern, then the options.
   *
   * **Example** (Expand a padded sequence)
   *
   * ```ts
   * import { expand } from "./braceExpansion.ts"
   *
   * expand("part{01..03}", { max: 10 }) // => ["part01", "part02", "part03"]
   * ```
   */
  (str: string, options?: BraceExpansionOptions.Encoded): Array<string>
} = dual(
  (args) => P.isString(args[0]),
  (str: string, options?: BraceExpansionOptions.Encoded): Array<string> => {
    if (Str.isEmpty(str)) {
      return []
    }

    const givenMax = O.flatMap(O.fromUndefinedOr(options), (given) => O.fromUndefinedOr(given.max))
    const max = assertCap("braceExpandMax", O.isSome(givenMax) ? givenMax.value : EXPANSION_MAX)

    const input = escapeLeadingEmptyBracesAtTopLevelLikeBash43(str)

    const result: Array<string> = []
    for (const member of expand_(escapeBraces(input), max, true, 0)) {
      if (result.length >= max) {
        return defect(GuardExceeded.fromReason("ExpansionBudgetExceeded", max, result.length + 1))
      }
      result.push(unescapeBraces(member))
    }
    return result
  }
)

const embrace = (str: string): string => `{${str}}`

const isPadded = (el: string): boolean => /^-?0\d/.test(el)

const lte: {
  (i: number, y: number): boolean
  (y: number): (i: number) => boolean
} = dual(2, (i: number, y: number): boolean => i <= y)

const gte: {
  (i: number, y: number): boolean
  (y: number): (i: number) => boolean
} = dual(2, (i: number, y: number): boolean => i >= y)

/** What a brace body is: a numeric sequence, an alphabetic sequence, or a list of options. */
const BraceKind = LiteralKit(["Numeric", "Alpha", "Options"])

type BraceKind = typeof BraceKind.Type

/** What one pass over a candidate does: keep it literal, expand a `${…}`, expand a set, or rewrite and look again. */
type BraceStep = Data.TaggedEnum<{
  readonly Literal: {}
  readonly Dollar: { readonly m: BalancedResult }
  readonly Expand: { readonly m: BalancedResult; readonly kind: BraceKind }
  readonly Rewrite: { readonly current: string }
}>

const BraceStep = Data.taggedEnum<BraceStep>()

const LITERAL_STEP: BraceStep = BraceStep.Literal()

const braceKind = (body: string): O.Option<BraceKind> => {
  if (/^-?\d+\.\.-?\d+(?:\.\.-?\d+)?$/.test(body)) return O.some(BraceKind.Enum.Numeric)
  if (/^[a-zA-Z]\.\.[a-zA-Z](?:\.\.-?\d+)?$/.test(body)) return O.some(BraceKind.Enum.Alpha)
  return Str.includes(",")(body) ? O.some(BraceKind.Enum.Options) : O.none()
}

const closesEarlyLikeACloseCommaB = /,(?!,).*}/

const classifyBrace = (current: string): BraceStep => {
  const m = balanced("{", "}", current)
  if (m === false) return LITERAL_STEP
  if (Str.endsWith("$")(m.pre)) return BraceStep.Dollar({ m })
  return O.match(braceKind(m.body), {
    onNone: () =>
      closesEarlyLikeACloseCommaB.test(m.post)
        ? BraceStep.Rewrite({ current: `${m.pre}{${m.body}${escClose}${m.post}` })
        : LITERAL_STEP,
    onSome: (kind) => BraceStep.Expand({ m, kind })
  })
}

const expand_: {
  (str: string, max: number, isTopInput: boolean, depth: number): Generator<string>
  (max: number, isTopInput: boolean, depth: number): (str: string) => Generator<string>
} = dual(4, function* (str: string, max: number, isTopInput: boolean, depth: number): Generator<string> {
  if (depth > MAX_NESTING_DEPTH) {
    return defect(GuardExceeded.fromReason("NestingDepthExceeded", MAX_NESTING_DEPTH, depth))
  }

  let current = str
  let isTop = isTopInput

  let step = classifyBrace(current)
  while (BraceStep.$is("Rewrite")(step)) {
    current = step.current
    isTop = true
    step = classifyBrace(current)
  }
  yield* runBraceStep(step, current, max, isTop, depth)
})

const runBraceStep: {
  (step: BraceStep, current: string, max: number, isTop: boolean, depth: number): Iterable<string>
  (current: string, max: number, isTop: boolean, depth: number): (step: BraceStep) => Iterable<string>
} = dual(5, (step: BraceStep, current: string, max: number, isTop: boolean, depth: number): Iterable<string> =>
  BraceStep.$match(step, {
    Literal: (): Iterable<string> => [current],
    Rewrite: (): Iterable<string> => [current],
    Dollar: ({ m }) => expandDollarBrace(m, max, depth),
    Expand: ({ m, kind }) => expandBraceSet(m, kind, max, isTop, depth)
  })
)

const expandDollarBrace: {
  (m: BalancedResult, max: number, depth: number): Generator<string>
  (max: number, depth: number): (m: BalancedResult) => Generator<string>
} = dual(3, function* (m: BalancedResult, max: number, depth: number): Generator<string> {
  const preLeftOfLeftmostSetIsFreeOfBraceSets = m.pre
  for (const p of lazyPostOf(m, max, depth)()) yield `${preLeftOfLeftmostSetIsFreeOfBraceSets}{${m.body}}${p}`
})

const lazyPostOf: {
  (m: BalancedResult, max: number, depth: number): () => Iterable<string>
  (max: number, depth: number): (m: BalancedResult) => () => Iterable<string>
} = dual(
  3,
  (m: BalancedResult, max: number, depth: number): (() => Iterable<string>) =>
    (): Iterable<string> =>
      Str.isNonEmpty(m.post) ? expand_(m.post, max, false, depth + 1) : [""]
)

interface BraceSet {
  readonly depth: number
  readonly isSequence: boolean
  readonly isTop: boolean
  readonly max: number
  readonly post: () => Iterable<string>
  readonly pre: string
}

const emitMembers: {
  (set: BraceSet, members: Iterable<string>): Generator<string>
  (members: Iterable<string>): (set: BraceSet) => Generator<string>
} = dual(2, function* (set: BraceSet, members: Iterable<string>): Generator<string> {
  for (const member of members) {
    for (const suffix of set.post()) {
      const expansion = set.pre + member + suffix
      if (!set.isTop || set.isSequence || Str.isNonEmpty(expansion)) yield expansion
    }
  }
})

const expandBraceSet: {
  (m: BalancedResult, kind: BraceKind, max: number, isTop: boolean, depth: number): Generator<string>
  (kind: BraceKind, max: number, isTop: boolean, depth: number): (m: BalancedResult) => Generator<string>
} = dual(
  5,
  function* (m: BalancedResult, kind: BraceKind, max: number, isTop: boolean, depth: number): Generator<string> {
    const isSequence = !BraceKind.is.Options(kind)
    const set: BraceSet = { pre: m.pre, post: lazyPostOf(m, max, depth), isTop, isSequence, max, depth }
    const n = isSequence ? Str.split(/\.\./)(m.body) : parseCommaParts(m.body, depth + 1)
    const ends = O.flatMap(A.get(n, 0), (n0) => O.map(A.get(n, 1), (n1): readonly [string, string] => [n0, n1]))
    const sole = A.head(n)
    if (isSequence && O.isSome(ends)) {
      yield* expandSequence(set, n, ends.value[0], ends.value[1], BraceKind.is.Alpha(kind))
    } else if (n.length === 1 && O.isSome(sole)) {
      yield* expandDoubled(set, sole.value)
    } else {
      for (const part of n) yield* emitMembers(set, expand_(part, max, false, depth + 1))
    }
  }
)

interface SequencePlan {
  readonly incr: number
  readonly pad: boolean
  readonly test: {
    (i: number, y: number): boolean
    (y: number): (i: number) => boolean
  }
  readonly total: number
  readonly width: number
  readonly x: number
  readonly y: number
}

const sequencePlan: {
  (n: ReadonlyArray<string>, n0: string, n1: string, max: number): SequencePlan
  (n0: string, n1: string, max: number): (n: ReadonlyArray<string>) => SequencePlan
} = dual(4, (n: ReadonlyArray<string>, n0: string, n1: string, max: number): SequencePlan => {
  const x = numeric(n0)
  const y = numeric(n1)
  const width = Math.max(n0.length, n1.length)
  const step =
    n.length === 3 ? O.match(A.get(n, 2), { onNone: () => 1, onSome: (n2) => Math.max(Math.abs(numeric(n2)), 1) }) : 1
  const reverse = y < x
  const incr = reverse ? step * -1 : step
  const pad = A.some(n, isPadded)

  const count = Math.floor(Math.abs(y - x) / Math.abs(incr)) + 1
  const countWithNaNOrOverflowMeasuredAsInfinity = S.is(S.Finite)(count) ? count : Number.POSITIVE_INFINITY
  if (countWithNaNOrOverflowMeasuredAsInfinity > max) {
    return defect(GuardExceeded.fromReason("ExpansionBudgetExceeded", max, countWithNaNOrOverflowMeasuredAsInfinity))
  }
  return { x, y, incr, test: reverse ? gte : lte, width, pad, total: countWithNaNOrOverflowMeasuredAsInfinity }
})

const alphaMember = (i: number): string => {
  const c = String.fromCharCode(i)
  return c === "\\" ? "" : c
}

const numericMember: {
  (i: number, plan: SequencePlan): string
  (plan: SequencePlan): (i: number) => string
} = dual(2, (i: number, plan: SequencePlan): string => {
  const c = String(i)
  const need = plan.pad ? plan.width - c.length : 0
  if (need <= 0) return c
  const z = Str.repeat(need)("0")
  return i < 0 ? `-${z}${Str.slice(1)(c)}` : `${z}${c}`
})

const expandSequence: {
  (set: BraceSet, n: ReadonlyArray<string>, n0: string, n1: string, isAlphaSequence: boolean): Generator<string>
  (n: ReadonlyArray<string>, n0: string, n1: string, isAlphaSequence: boolean): (set: BraceSet) => Generator<string>
} = dual(
  5,
  function* (
    set: BraceSet,
    n: ReadonlyArray<string>,
    n0: string,
    n1: string,
    isAlphaSequence: boolean
  ): Generator<string> {
    const plan = sequencePlan(n, n0, n1, set.max)
    for (let i = plan.x, member = 0; plan.test(i, plan.y); member++) {
      yield* emitMembers(set, [isAlphaSequence ? alphaMember(i) : numericMember(i, plan)])
      const next = i + plan.incr
      const stalledAdditionStopsAtPlannedCount = next === i && member + 1 >= plan.total
      if (stalledAdditionStopsAtPlannedCount) break
      i = next
    }
  }
)

const expandDoubled: {
  (set: BraceSet, inner: string): Generator<string>
  (inner: string): (set: BraceSet) => Generator<string>
} = dual(2, function* (set: BraceSet, inner: string): Generator<string> {
  let first = ""
  let count = 0
  for (const member of expand_(inner, set.max, false, set.depth + 1)) {
    if (count === 0) first = member
    else yield* emitDoubledMember(set, first, member, count)
    count++
  }
  const singletonBypassesTopLevelEmptyMemberFilter = count === 1
  if (singletonBypassesTopLevelEmptyMemberFilter) {
    for (const suffix of set.post()) yield set.pre + embrace(first) + suffix
  }
})

const emitDoubledMember: {
  (set: BraceSet, first: string, member: string, count: number): Generator<string>
  (first: string, member: string, count: number): (set: BraceSet) => Generator<string>
} = dual(4, function* (set: BraceSet, first: string, member: string, count: number): Generator<string> {
  if (count === 1) yield* emitMembers(set, [embrace(first)])
  yield* emitMembers(set, [embrace(member)])
})
