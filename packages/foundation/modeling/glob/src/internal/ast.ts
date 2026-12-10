/**
 * The extglob syntax tree of a glob segment and its compilation to a regular-expression source. Parsing stays within the nesting cap, so no pattern can exhaust the stack.
 *
 * **Details**
 *
 * Ported from minimatch@10.2.5 (https://github.com/isaacs/minimatch, BlueOak-1.0.0); its notice is in the package's LICENSE.
 *
 * 1. #parseAST gains a STRUCTURAL depth backstop at MAX_NESTING_DEPTH,
 *    independent of maxExtglobRecursion. Upstream increments its extDepth
 *    counter only for non-coalescible nestings (depthAdd = 0 on adoption),
 *    so a long `@(@(@(...` chain recurses unboundedly at DEFAULT options —
 *    verified: real minimatch 10.2.5 dies with RangeError (stack overflow)
 *    on `"@(".repeat(20000) + "a" + ")".repeat(20000)`, which is under its own
 *    64KB cap. The backstop throws GuardExceeded("NestingDepthExceeded").
 *    The maxExtglobRecursion cap and its degrade-to-literal on-limit
 *    behavior are otherwise kept exactly.
 * 2. toRegExpSource / #partsToRegExp thread a depth counter through their
 *    mutual recursion, guarded at MAX_NESTING_DEPTH (defensive: reachable
 *    only if construction produced a deeper tree than the parse backstop
 *    permits, i.e. programmer error, but the guard keeps it typed).
 * 3. #flatten gains a tree-depth guard alongside the kept 10-pass width cap.
 * 4. clone/copyIn thread a depth counter (they run during #fillNegs for `!`
 *    extglobs), guarded at MAX_NESTING_DEPTH.
 * 5. maxExtglobRecursion is validated by assertCap at fromGlob — a NaN or
 *    non-integer cap is a wiring bug and dies as an InvalidCap defect.
 * The shared option types come from the extracted types leaf (upstream let
 * ast.ts and index.ts import each other circularly; noImportCycles forbids
 * it here). The debug/inspect id plumbing is kept for diffability.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { defect } from "@beep/utils/Defect"

import { parseClass } from "./braceExpressions.ts"
import type { Buffer } from "./buffer.ts"
import { makeBuffer } from "./buffer.ts"
import { $I } from "./identity.ts"
import { GuardExceeded, MAX_EXTGLOB_RECURSION, MAX_NESTING_DEPTH, assertCap } from "./limits.ts"
import type { EngineOptionsInput, MMRegExp } from "./types.ts"
import { unescape as unescapePattern } from "./unescape.ts"

/**
 * An internal syntax-tree operation encountered an invalid extglob structure.
 *
 * **Example** (Inspect an invariant violation)
 *
 * ```ts
 * import { AstError } from "./ast.ts"
 *
 * const error = AstError.make({ message: "Invalid extglob child" })
 * error.message // => "Invalid extglob child"
 * ```
 *
 * @category errors
 */
export class AstError extends S.TaggedError<AstError, { readonly brand: unique symbol }>($I.id("AstError"))(
  "AstError",
  {
    message: S.String.pipe(S.annotateKey({ description: "The violated invariant in the extglob syntax tree." }))
  },
  {
    description: "An internal syntax-tree operation encountered an invalid extglob structure."
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace AstError {
  /**
   * `AstError` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AstError"
    readonly message: string
  }
}

/**
 * The negation, optional, one-or-more, zero-or-more and exactly-one extglob operators.
 *
 * **Details**
 *
 * The operators represent negation, optional matching, one-or-more repetitions,
 * zero-or-more repetitions, and exactly one alternative, respectively.
 *
 * **Example** (Recognize an extglob operator)
 *
 * ```ts
 * import { ExtglobType } from "./ast.ts"
 * import * as S from "effect/Schema"
 *
 * S.is(ExtglobType)("@") // => true
 * S.is(ExtglobType)("x") // => false
 * ```
 *
 * @category models
 */
// literal-case: the extglob operators of glob syntax, read as written
export const ExtglobType = LiteralKit(["!", "?", "+", "*", "@"]).pipe(
  $I.annotate("ExtglobType", {
    description: "The negation, optional, one-or-more, zero-or-more and exactly-one extglob operators."
  })
)
export type ExtglobType = typeof ExtglobType.Type

export declare namespace ExtglobType {
  /**
   * `ExtglobType` as it is encoded.
   *
   * @category models
   */
  export type Encoded = "@" | "!" | "?" | "+" | "*"
}
const isExtglobType = S.is(ExtglobType)
const isExtglobAST = (c: AST): c is AST & { readonly type: ExtglobType } => isExtglobType(c.type)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/glob/decisions/2026-11-23-ast-extglob-adoption-tables.md
const adoptionMap = HashMap.fromIterable<ExtglobType, ReadonlyArray<ExtglobType>>([
  ["!", ["@"]],
  ["?", ["?", "@"]],
  ["@", ["@"]],
  ["*", ["*", "+", "?", "@"]],
  ["+", ["+", "@"]]
])

const adoptionWithEmptyAlternativeMap = HashMap.fromIterable<ExtglobType, ReadonlyArray<ExtglobType>>([
  ["!", ["?"]],
  ["@", ["?"]],
  ["+", ["?", "*"]]
])

const adoptionOrAdoptionWithEmptyAlternativeMap = HashMap.fromIterable<ExtglobType, ReadonlyArray<ExtglobType>>([
  ["!", ["?", "@"]],
  ["?", ["?", "@"]],
  ["@", ["?", "@"]],
  ["*", ["*", "+", "?", "@"]],
  ["+", ["+", "@", "?", "*"]]
])

const usurpMap = HashMap.fromIterable<ExtglobType, HashMap.HashMap<ExtglobType, ExtglobType>>([
  ["!", HashMap.fromIterable<ExtglobType, ExtglobType>([["!", "@"]])],
  [
    "?",
    HashMap.fromIterable<ExtglobType, ExtglobType>([
      ["*", "*"],
      ["+", "*"]
    ])
  ],
  [
    "@",
    HashMap.fromIterable<ExtglobType, ExtglobType>([
      ["!", "!"],
      ["?", "?"],
      ["@", "@"],
      ["*", "*"],
      ["+", "+"]
    ])
  ],
  [
    "+",
    HashMap.fromIterable<ExtglobType, ExtglobType>([
      ["?", "*"],
      ["*", "*"]
    ])
  ]
])

const startNoTraversal = "(?!(?:^|/)\\.\\.?(?:$|/))"
const startNoDotUnanchoredSinceRootBindsTheStart = "(?!\\.)"

const dotGuardStartCharsParenLeftToChildExtglobs = HashSet.make("[", ".")
const dotSegmentsMatchOnlyExactly = HashSet.make("..", ".")
const reSpecials = HashSet.fromIterable("().*{}+?[]^$\\!")
const regExpEscape = Str.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&")

const qmark = "[^/]"

const star = `${qmark}*?`
const starNonEmptyWhenSoleInPortion = `${qmark}+?`

const guardDepth = (depth: number): void => {
  if (depth > MAX_NESTING_DEPTH) {
    return defect(GuardExceeded.fromReason("NestingDepthExceeded", MAX_NESTING_DEPTH, depth))
  }
}

const opensExtglob: {
  (c: string, str: string, pos: number, opt: EngineOptionsInput): c is ExtglobType
  (str: string, pos: number, opt: EngineOptionsInput): (c: string) => c is ExtglobType
} = dual(
  4,
  (c: string, str: string, pos: number, opt: EngineOptionsInput): c is ExtglobType =>
    opt.noext !== true && isExtglobType(c) && str[pos] === "("
)

const isSequenceChild = (child?: AST | string): child is AST =>
  child !== undefined &&
  !(P.isString(child) && Str.isEmpty(child)) &&
  P.isObjectKeyword(child) &&
  !P.isFunction(child) &&
  child.type === null

interface ParseFrame {
  readonly extDepth: number
  readonly maxDepth: number
  readonly opt: EngineOptionsInput
  readonly str: string
  readonly structDepth: number
}

interface ExtglobParse {
  readonly part: MutableRef.MutableRef<AST>
  readonly parts: Buffer<AST>
  readonly scan: LiteralScanner
}

class LiteralScanner {
  readonly #str: string
  readonly #escaping = MutableRef.make(false)
  readonly #inBrace = MutableRef.make(false)
  readonly #braceStart = MutableRef.make(-1)
  readonly #braceNeg = MutableRef.make(false)
  readonly #pos: MutableRef.MutableRef<number>
  readonly #acc = MutableRef.make("")

  constructor(str: string, pos: number) {
    this.#str = str
    this.#pos = MutableRef.make(pos)
  }

  *[Symbol.iterator](): Generator<string, void, undefined> {
    while (MutableRef.get(this.#pos) < this.#str.length) {
      const c = String(this.#str[MutableRef.getAndIncrement(this.#pos)])
      if (this.#accumulatesAsLiteralEscapesAndClassBodiesIncluded(c)) {
        this.accumulate(c)
      } else {
        yield c
      }
    }
  }

  position(): number {
    return MutableRef.get(this.#pos)
  }

  seek(pos: number): void {
    MutableRef.set(this.#pos, pos)
  }

  pending(): string {
    return MutableRef.get(this.#acc)
  }

  accumulate(c: string): void {
    MutableRef.update(this.#acc, (acc) => acc + c)
  }

  take(): string {
    return MutableRef.getAndSet(this.#acc, "")
  }

  #accumulatesAsLiteralEscapesAndClassBodiesIncluded(c: string): boolean {
    const i = MutableRef.get(this.#pos)
    if (MutableRef.get(this.#escaping) || c === "\\") {
      MutableRef.toggle(this.#escaping)
      return true
    }
    if (MutableRef.get(this.#inBrace)) {
      LiteralScanner.#scanBrace(this, c, i)
      return true
    }
    if (c === "[") {
      MutableRef.set(this.#inBrace, true)
      MutableRef.set(this.#braceStart, i)
      MutableRef.set(this.#braceNeg, false)
      return true
    }
    return false
  }

  static readonly #scanBrace: {
    (self: LiteralScanner, c: string, i: number): void
    (c: string, i: number): (self: LiteralScanner) => void
  } = dual(3, (self: LiteralScanner, c: string, i: number): void => {
    const braceStart = MutableRef.get(self.#braceStart)
    if (i === braceStart + 1) {
      if (c === "^" || c === "!") MutableRef.set(self.#braceNeg, true)
      return
    }
    if (c === "]" && !(i === braceStart + 2 && MutableRef.get(self.#braceNeg))) MutableRef.set(self.#inBrace, false)
  })
}

type RegExpSourceResult = readonly [re: string, body: string, hasMagic: boolean, uflag: boolean]

/** Where a source is compiled from: whether a leading dot may match, and how deep the node sits. */
interface RegExpSourceOptions {
  readonly allowDot?: boolean | undefined
  readonly depth?: number
}

/** How deep a copy or a clone sits below the node it started from. */
interface NestingDepth {
  readonly depth: number
}

type ResetByAssigningUndefinedSoNotOptional<A> = A | undefined

const caseFlags = (options: EngineOptionsInput): string => (options.nocase === true ? "i" : "")

const needsNoTraversal: {
  (src: string, dot: boolean): boolean
  (dot: boolean): (src: string) => boolean
} = dual(
  2,
  (src: string, dot: boolean): boolean =>
    (dot && HashSet.has(dotGuardStartCharsParenLeftToChildExtglobs, Str.slice(0, 1)(src))) ||
    (Str.startsWith("\\.")(src) && HashSet.has(dotGuardStartCharsParenLeftToChildExtglobs, Str.slice(2, 3)(src))) ||
    (Str.startsWith("\\.\\.")(src) && HashSet.has(dotGuardStartCharsParenLeftToChildExtglobs, Str.slice(4, 5)(src)))
)

const startGuard: {
  (src: string, dot: boolean, allowDot: boolean | undefined): string
  (dot: boolean, allowDot: boolean | undefined): (src: string) => string
} = dual(3, (src: string, dot: boolean, allowDot: boolean | undefined): string => {
  if (needsNoTraversal(src, dot)) return startNoTraversal
  return !dot && allowDot !== true && HashSet.has(dotGuardStartCharsParenLeftToChildExtglobs, Str.slice(0, 1)(src))
    ? startNoDotUnanchoredSinceRootBindsTheStart
    : ""
})

const extglobCloseFor: {
  (type: ExtglobType, bodyCarriesRepetition: boolean): string
  (bodyCarriesRepetition: boolean): (type: ExtglobType) => string
} = dual(2, (type: ExtglobType, bodyCarriesRepetition: boolean): string => {
  if (type === "@") return ")"
  if (type === "?") return ")?"
  if (type === "+" && bodyCarriesRepetition) return ")"
  if (type === "*" && bodyCarriesRepetition) return ")?"
  return `)${type}`
})

interface GlobPieceScan {
  readonly escaping: MutableRef.MutableRef<boolean>
  readonly glob: string
  readonly hasMagic: MutableRef.MutableRef<boolean | undefined>
  readonly i: MutableRef.MutableRef<number>
  readonly inStar: MutableRef.MutableRef<boolean>
  readonly noEmpty: boolean | undefined
  readonly re: MutableRef.MutableRef<string>
  readonly uflag: MutableRef.MutableRef<boolean>
}

const appendSource: {
  (scan: GlobPieceScan, source: string): void
  (source: string): (scan: GlobPieceScan) => void
} = dual(2, (scan: GlobPieceScan, source: string): void => {
  MutableRef.update(scan.re, (re) => re + source)
})

const globPieceStep: {
  (scan: GlobPieceScan, c: string): void
  (c: string): (scan: GlobPieceScan) => void
} = dual(2, (scan: GlobPieceScan, c: string): void => {
  if (MutableRef.get(scan.escaping)) {
    MutableRef.set(scan.escaping, false)
    appendSource(scan, escapedPieceChar(c))
    return
  }
  if (c === "*") {
    globPieceStar(scan)
    return
  }
  MutableRef.set(scan.inStar, false)
  if (c === "\\") {
    globPieceBackslash(scan)
    return
  }
  if (c === "[" && globPieceClass(scan)) return
  if (c === "?") {
    appendSource(scan, qmark)
    MutableRef.set(scan.hasMagic, true)
    return
  }
  appendSource(scan, regExpEscape(c))
})

const escapedPieceChar = (c: string): string => (HashSet.has(reSpecials, c) ? "\\" : "") + c

const globPieceStar = (scan: GlobPieceScan): void => {
  if (MutableRef.get(scan.inStar)) return
  MutableRef.set(scan.inStar, true)
  appendSource(scan, scan.noEmpty === true && /^[*]+$/.test(scan.glob) ? starNonEmptyWhenSoleInPortion : star)
  MutableRef.set(scan.hasMagic, true)
}

const globPieceBackslash = (scan: GlobPieceScan): void => {
  if (MutableRef.get(scan.i) === scan.glob.length - 1) {
    appendSource(scan, "\\\\")
  } else {
    MutableRef.set(scan.escaping, true)
  }
}

const globPieceClass = (scan: GlobPieceScan): boolean => {
  const [src, needUflag, consumed, magic] = parseClass(scan.glob, MutableRef.get(scan.i))
  if (consumed === 0 || Number.isNaN(consumed)) return false
  appendSource(scan, src)
  MutableRef.update(scan.uflag, (uflag) => uflag || needUflag)
  MutableRef.update(scan.i, (i) => i + consumed - 1)
  MutableRef.update(scan.hasMagic, (hasMagic) => hasMagic || magic)
  return true
}

type SegmentMemo = MutableHashMap.MutableHashMap<string, ReadonlyArray<number>>

interface SegmentStep {
  (candidate: string, start: number, allowDot: boolean, memo: SegmentMemo): ReadonlyArray<number>
  (start: number, allowDot: boolean, memo: SegmentMemo): (candidate: string) => ReadonlyArray<number>
}

interface SegmentIds {
  readonly next: MutableRef.MutableRef<number>
}

interface CompiledSegment {
  readonly branches: ReadonlyArray<readonly [AST, SegmentStep]>
  readonly children: ReadonlyArray<SegmentStep>
  readonly leaf: boolean
  readonly node: AST
  readonly regexps: readonly [RegExp, RegExp]
  readonly sources: readonly [RegExpSourceResult, RegExpSourceResult]
}

const segmentRegExp: {
  (options: EngineOptionsInput, compiled: RegExpSourceResult): RegExp
  (compiled: RegExpSourceResult): (options: EngineOptionsInput) => RegExp
} = dual(
  2,
  (options: EngineOptionsInput, [source, , , unicode]: RegExpSourceResult): RegExp =>
    new RegExp(
      `^(?:${Str.replace(startNoDotUnanchoredSinceRootBindsTheStart, "")(Str.replace(startNoTraversal, "")(source))})$`,
      caseFlags(options) + (unicode ? "u" : "")
    )
)

const startBlocked: {
  (source: string, candidate: string, start: number): boolean
  (candidate: string, start: number): (source: string) => boolean
} = dual(3, (source: string, candidate: string, start: number): boolean => {
  const tail = Str.slice(start)(candidate)
  return (
    (Str.startsWith(startNoDotUnanchoredSinceRootBindsTheStart)(source) && Str.startsWith(".")(tail)) ||
    (Str.startsWith(startNoTraversal)(source) && start === 0 && (tail === "." || tail === ".."))
  )
})

const scanEnds: {
  (regexp: RegExp, candidate: string, start: number): Array<number>
  (candidate: string, start: number): (regexp: RegExp) => Array<number>
} = dual(3, (regexp: RegExp, candidate: string, start: number): Array<number> => {
  const ends: Array<number> = []
  for (let end = start; end <= candidate.length; end++) {
    if (regexp.test(Str.slice(start, end)(candidate))) ends.push(end)
  }
  return ends
})

const scanEndSet: {
  (regexp: RegExp, candidate: string, start: number): HashSet.HashSet<number>
  (candidate: string, start: number): (regexp: RegExp) => HashSet.HashSet<number>
} = dual(3, (regexp: RegExp, candidate: string, start: number): HashSet.HashSet<number> => {
  let ends = HashSet.empty<number>()
  for (let end = start; end <= candidate.length; end++) {
    if (regexp.test(Str.slice(start, end)(candidate))) ends = HashSet.add(ends, end)
  }
  return ends
})

const fixedEndSet: {
  (regexp: RegExp, candidate: string, start: number, length: number): HashSet.HashSet<number>
  (candidate: string, start: number, length: number): (regexp: RegExp) => HashSet.HashSet<number>
} = dual(4, (regexp: RegExp, candidate: string, start: number, length: number): HashSet.HashSet<number> => {
  const end = start + length
  return end <= candidate.length && regexp.test(Str.slice(start, end)(candidate))
    ? HashSet.add(HashSet.empty<number>(), end)
    : HashSet.empty<number>()
})

const followChild: {
  (
    child: SegmentStep,
    ends: HashSet.HashSet<number>,
    candidate: string,
    allowDot: boolean,
    memo: SegmentMemo
  ): HashSet.HashSet<number>
  (
    ends: HashSet.HashSet<number>,
    candidate: string,
    allowDot: boolean,
    memo: SegmentMemo
  ): (child: SegmentStep) => HashSet.HashSet<number>
} = dual(
  5,
  (
    child: SegmentStep,
    ends: HashSet.HashSet<number>,
    candidate: string,
    allowDot: boolean,
    memo: SegmentMemo
  ): HashSet.HashSet<number> => {
    let following = HashSet.empty<number>()
    for (const offset of ends) {
      for (const end of child(candidate, offset, allowDot, memo)) following = HashSet.add(following, end)
    }
    return following
  }
)

const repeatedEnds: {
  (
    type: "*" | "+",
    initial: HashSet.HashSet<number>,
    start: number,
    alternatives: (offset: number, dot: boolean) => HashSet.HashSet<number>
  ): HashSet.HashSet<number>
  (
    initial: HashSet.HashSet<number>,
    start: number,
    alternatives: (offset: number, dot: boolean) => HashSet.HashSet<number>
  ): (type: "*" | "+") => HashSet.HashSet<number>
} = dual(
  4,
  (
    type: "*" | "+",
    initial: HashSet.HashSet<number>,
    start: number,
    alternatives: (offset: number, dot: boolean) => HashSet.HashSet<number>
  ): HashSet.HashSet<number> => {
    let ends = initial
    const queue = A.fromIterable(ends)
    for (const offset of queue) {
      for (const end of alternatives(offset, true)) {
        if (!HashSet.has(ends, end)) {
          ends = HashSet.add(ends, end)
          queue.push(end)
        }
      }
    }
    return type === "*" ? HashSet.add(ends, start) : ends
  }
)

let ID = 0
/**
 * Represents a glob path portion as literal pieces and nested extended-glob alternatives.
 *
 * **Details**
 *
 * Parsing builds a syntax tree before regular-expression generation.
 * Negative extglobs incorporate the following pieces of their enclosing patterns
 * so that regular-expression lookaheads preserve glob negation semantics.
 *
 * **Example** (Compile an extended glob)
 *
 * ```ts
 * import { AST } from "./ast.ts"
 *
 * const tree = AST.fromGlob("@(cat|dog)")
 * const pattern = tree.toMMPattern()
 * pattern instanceof RegExp && pattern.test("cat") // => true
 * ```
 *
 * @category models
 */
export class AST {
  readonly #type: MutableRef.MutableRef<ExtglobType | null>
  /**
   * Identifies the extglob operator, with `null` for a sequence of pattern pieces.
   *
   * **Example** (Inspect a sequence node)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * AST.fromGlob("cat").type // => null
   * ```
   *
   * @category getters
   */
  get type(): ExtglobType | null {
    return MutableRef.get(this.#type)
  }
  /**
   * Replaces the extglob operator, or makes the node a plain sequence with `null`.
   *
   * **Gotchas**
   *
   * The node's cached text and source are not cleared, so set it before the node is first compiled.
   *
   * **Example** (Turn a negation into a sequence)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const root = new AST(null)
   * const node = new AST("!", root)
   * node.type = null
   * node.type // => null
   * ```
   *
   * @category models
   */
  set type(value: ExtglobType | null) {
    MutableRef.set(this.#type, value)
  }
  /**
   * References the root that owns shared options and negation bookkeeping.
   *
   * **Example** (Read options inherited from the root)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const root = new AST(null, undefined, { dot: true })
   * const child = new AST("@", root)
   * child.options === root.options // => true
   * ```
   *
   * @category models
   */
  readonly #root: AST

  /**
   * Caches whether this node requires glob-aware regular-expression matching.
   *
   * **Example** (Resolve the cached magic state)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const tree = AST.fromGlob("*")
   * tree.toRegExpSource()
   * tree.hasMagic // => true
   * ```
   *
   * @category models
   */
  readonly #hasMagic = MutableRef.make<ResetByAssigningUndefinedSoNotOptional<boolean>>(undefined)
  /**
   * Tracks whether generated character-class source requires the Unicode flag.
   *
   * **Example** (Inspect the Unicode requirement of a literal)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * AST.fromGlob("cat").toRegExpSource()[3] // => false
   * ```
   *
   * @category models
   */
  readonly #uflag = MutableRef.make(false)
  /**
   * Stores literal sequence pieces or the alternative nodes of an extglob.
   *
   * **Example** (Append a sequence piece)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const tree = new AST(null)
   * tree.push("cat")
   * tree.toString() // => "cat"
   * ```
   *
   * @category models
   */
  readonly #parts = makeBuffer<string | AST>([])
  /**
   * References the enclosing node, or remains undefined for a root.
   *
   * **Example** (Measure distance to an enclosing root)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const root = new AST(null)
   * new AST("@", root).depth // => 1
   * ```
   *
   * @category models
   */
  readonly #parent: MutableRef.MutableRef<AST | undefined>
  /**
   * Records the insertion position within the enclosing node for boundary and negation handling.
   *
   * **Example** (Inspect a leading child boundary)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const root = new AST(null)
   * const child = new AST("@", root)
   * root.push(child)
   * child.isStart() // => true
   * ```
   *
   * @category models
   */
  readonly #parentIndex: number
  /**
   * Shares the root registry of negative extglobs awaiting tail completion.
   *
   * **Example** (Compile a registered negative extglob)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const pattern = AST.fromGlob("!(cat)").toMMPattern()
   * pattern instanceof RegExp && pattern.test("dog") // => true
   * ```
   *
   * @category models
   */
  readonly #negs: Buffer<AST>
  /**
   * Records whether the root has completed its negative-extglob tails.
   *
   * **Example** (Generate negation source twice)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const tree = AST.fromGlob("!(cat)")
   * const first = tree.toRegExpSource()[0]
   * tree.toRegExpSource()[0] === first // => true
   * ```
   *
   * @category models
   */
  readonly #filledNegs = MutableRef.make(false)
  /**
   * Stores the options object shared with the root and all sibling nodes.
   *
   * **Example** (Read root matching options)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * AST.fromGlob("*", { dot: true }).options.dot // => true
   * ```
   *
   * @category configuration
   */
  readonly #options: EngineOptionsInput
  /**
   * Caches the reconstructed pattern until a structural transformation clears it.
   *
   * **Example** (Read the reconstructed pattern twice)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const tree = AST.fromGlob("@(cat|dog)")
   * tree.toString() === tree.toString() // => true
   * ```
   *
   * @category models
   */
  readonly #toString = MutableRef.make<ResetByAssigningUndefinedSoNotOptional<string>>(undefined)
  /**
   * Marks an extglob with no children, representing one empty alternative.
   *
   * **Example** (Compile an empty negative extglob)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const pattern = AST.fromGlob("!()").toMMPattern()
   * pattern instanceof RegExp && pattern.test("x") // => true
   * ```
   *
   * @category models
   */
  readonly #emptyExt = MutableRef.make(false)
  /**
   * Identifies this node in the internal inspection output.
   *
   * **Details**
   *
   * Each constructed node receives the next identifier from the module counter.
   *
   * **Example** (Compare node identities)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const first = new AST(null)
   * const second = new AST(null)
   * second.id > first.id // => true
   * ```
   *
   * @category identifiers
   */
  readonly id = ++ID

  /**
   * Reports how many parent edges separate this node from its root.
   *
   * **Details**
   *
   * A root node has depth zero.
   *
   * **Example** (Measure a child depth)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const root = new AST(null)
   * const child = new AST("@", root)
   * child.depth // => 1
   * ```
   *
   * @category getters
   */
  get depth(): number {
    return (MutableRef.get(this.#parent)?.depth ?? -1) + 1
  }

  /**
   * Provides structural metadata for Node.js custom inspection of a syntax-tree node.
   *
   * **Example** (Inspect a root with Node utilities)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   * import { inspect } from "node:util"
   * import * as Str from "effect/String"
   *
   * const rendered = inspect(AST.fromGlob("cat"))
   * Str.includes("partsLength: 1")(rendered) // => true
   * ```
   *
   * @category diagnostics
   */
  [Symbol.for("nodejs.util.inspect.custom")]() {
    return {
      "@@type": "AST",
      id: this.id,
      type: this.type,
      root: this.#root.id,
      parent: MutableRef.get(this.#parent)?.id,
      depth: this.depth,
      partsLength: this.#parts.items().length,
      parts: this.#parts.items()
    }
  }

  /**
   * Creates an empty sequence or extglob node attached to an optional parent.
   *
   * **Details**
   *
   * Children share the root options and its registry of negative extglobs.
   * A non-null operator marks the node as magical immediately.
   *
   * **Example** (Construct a child operator)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const root = new AST(null, undefined, { dot: true })
   * const child = new AST("@", root)
   * child.options.dot // => true
   * ```
   *
   * @category constructors
   */
  constructor(type: ExtglobType | null, parent?: AST, options: EngineOptionsInput = {}) {
    this.#type = MutableRef.make(type)
    if (type !== null) MutableRef.set(this.#hasMagic, true)
    this.#parent = MutableRef.make(parent)
    this.#root = parent !== undefined ? parent.#root : this
    this.#options = this.#root === this ? options : this.#root.#options
    this.#negs = this.#root === this ? makeBuffer<AST>([]) : this.#root.#negs
    this.#registerNegation(type)
    this.#parentIndex = parent !== undefined ? parent.#parts.items().length : 0
  }

  #registerNegation(type: ExtglobType | null): void {
    if (type === "!" && !MutableRef.get(this.#root.#filledNegs)) this.#negs.push(this)
  }

  /**
   * Reports known glob magic in this node or its nested extglobs.
   *
   * **Gotchas**
   *
   * Literal-piece wildcard detection is deferred until regular-expression source
   * is generated, so the result can be undefined before that step.
   *
   * **Example** (Observe deferred wildcard detection)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const tree = AST.fromGlob("*")
   * tree.hasMagic // => undefined
   * tree.toRegExpSource()
   * tree.hasMagic // => true
   * ```
   *
   * @category getters
   */
  get hasMagic(): boolean | undefined {
    if (MutableRef.get(this.#hasMagic) !== undefined) return MutableRef.get(this.#hasMagic)
    for (const p of this.#parts.items()) {
      if (P.isString(p)) continue
      if (p.type !== null || p.hasMagic === true) {
        MutableRef.set(this.#hasMagic, true)
        return MutableRef.get(this.#hasMagic)
      }
    }
    return MutableRef.get(this.#hasMagic)
  }

  /**
   * Reconstructs the glob pattern represented by this node.
   *
   * **Details**
   *
   * Sequence pieces are concatenated; extglob alternatives are joined with a pipe
   * and enclosed by their operator and parentheses. The result is cached.
   *
   * **Example** (Reconstruct an alternative pattern)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * AST.fromGlob("@(cat|dog)").toString() // => "@(cat|dog)"
   * ```
   *
   * @category formatting
   */
  toString(): string {
    const cached = MutableRef.get(this.#toString)
    if (cached !== undefined) return cached
    const text =
      this.type === null
        ? pipe(
            this.#parts.items(),
            A.map((p) => String(p)),
            A.join("")
          )
        : `${this.type}(${pipe(
            this.#parts.items(),
            A.map((p) => String(p)),
            A.join("|")
          )})`
    MutableRef.set(this.#toString, text)
    return text
  }

  /**
   * Completes negative-extglob alternatives with the following pieces of enclosing sequences.
   *
   * **Details**
   *
   * Only the root may perform this step; calling it on a child throws AstError.
   * Completion is performed once, after caching the original pattern string.
   *
   * **Example** (Preserve a suffix after negation)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const pattern = AST.fromGlob("!(cat)z").toMMPattern()
   * pattern instanceof RegExp && pattern.test("dogz") // => true
   * ```
   *
   * @category utilities
   */
  #fillNegs() {
    if (MutableRef.get(this.#filledNegs)) return this

    this.toString()
    MutableRef.set(this.#filledNegs, true)
    let n: AST | undefined = this.#negs.pop()
    while (n !== undefined) {
      if (ExtglobType.is["!"](n.type)) n.#fillNegTail()
      n = this.#negs.pop()
    }
    return this
  }

  #fillNegTail(): void {
    let p: AST = this
    let pp = MutableRef.get(p.#parent)
    while (pp !== undefined) {
      if (pp.type === null) this.#copyTailIn(A.drop(pp.#parts.items(), p.#parentIndex + 1))
      p = pp
      pp = MutableRef.get(p.#parent)
    }
  }

  #copyTailIn(sources: ReadonlyArray<string | AST>): void {
    for (const source of sources) {
      for (const part of this.#parts.items()) {
        if (P.isString(part)) {
          return defect(AstError.make({ message: "string part in extglob AST??" }))
        }
        AST.copyIn(part, source, { depth: 0 })
      }
    }
  }

  /**
   * Appends non-empty literal pieces or children belonging to this node.
   *
   * **Gotchas**
   *
   * An AST child must have this node as its parent; otherwise an AstError is thrown.
   * Appending does not clear an already cached string representation, so append
   * before calling toString.
   *
   * **Example** (Append a literal piece)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const tree = new AST(null)
   * tree.push("cat", "")
   * tree.toString() // => "cat"
   * ```
   *
   * @category utilities
   */
  push(...parts: Array<string | AST>) {
    for (const p of parts) {
      if (P.isString(p) && Str.isEmpty(p)) continue
      if (!P.isString(p) && !(p instanceof AST && MutableRef.get(p.#parent) === this)) {
        return defect(AstError.make({ message: `invalid part: ${p}` }))
      }
      this.#parts.push(p)
    }
  }

  /**
   * Serializes node pieces and extglob operators into nested arrays with boundary markers.
   *
   * **Details**
   *
   * Sequence starts receive an empty-array marker. Pattern ends receive an
   * empty-object marker; negation tails also receive that marker after they are filled.
   * Extglob nodes begin their array with their operator.
   *
   * **Example** (Serialize a literal root)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * AST.fromGlob("cat").toJSON() // => [[],"cat",{}]
   * ```
   *
   * @category serialization
   */
  toJSON() {
    const ret = this.#jsonItems()
    if (this.isStart() && this.type === null) ret.unshift([])
    if (this.isEnd() && this.#takesEndMarker()) ret.push({})
    return ret
  }

  #jsonItems(): Array<unknown> {
    return this.type === null
      ? A.map(this.#parts.items(), (p) => (P.isString(p) ? p : p.toJSON()))
      : [
          this.type,
          ...A.map(this.#parts.items(), (p) => {
            if (P.isString(p)) return defect(AstError.make({ message: "p.toJSON is not a function" }))
            return p.toJSON()
          })
        ]
  }

  #takesEndMarker(): boolean {
    return (
      this === this.#root ||
      (MutableRef.get(this.#root.#filledNegs) && ExtglobType.is["!"](MutableRef.get(this.#parent)?.type))
    )
  }

  /**
   * Checks whether this node can occupy the beginning of its enclosing pattern.
   *
   * **Details**
   *
   * A root is always a start. A child can also be a start when all preceding
   * siblings are negative extglobs and its parent is a start.
   *
   * **Example** (Identify a root start)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * AST.fromGlob("cat").isStart() // => true
   * ```
   *
   * @category predicates
   */
  isStart(): boolean {
    if (this.#root === this) return true
    const p = MutableRef.get(this.#parent)
    if (p?.isStart() !== true) return false
    if (this.#parentIndex === 0) return true
    for (let i = 0; i < this.#parentIndex; i++) {
      const pp = p.#parts.items()[i]
      if (!(pp instanceof AST && ExtglobType.is["!"](pp.type))) {
        return false
      }
    }
    return true
  }

  /**
   * Checks whether this node reaches the end of its enclosing pattern.
   *
   * **Details**
   *
   * A root and a direct child of a negative extglob count as ends. Other nodes
   * depend on their parent boundary and, for extglobs, their position among siblings.
   *
   * **Example** (Identify a root end)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * AST.fromGlob("cat").isEnd() // => true
   * ```
   *
   * @category predicates
   */
  isEnd(): boolean {
    if (this.#root === this) return true
    const parent = MutableRef.get(this.#parent)
    if (ExtglobType.is["!"](parent?.type)) return true
    if (parent?.isEnd() !== true) return false
    if (this.type === null) return parent?.isEnd()
    const pl = parent.#parts.items().length
    return this.#parentIndex === pl - 1
  }

  /**
   * Copies a literal piece or clones a subtree into this node.
   *
   * **Details**
   *
   * Subtrees are cloned with this node as their parent. Recursive copying is
   * guarded by the structural nesting-depth limit.
   *
   * **Example** (Copy a subtree into a sequence)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const target = new AST(null)
   * AST.copyIn(target, AST.fromGlob("cat"), { depth: 0 })
   * target.toString() // => "cat"
   * ```
   *
   * @category utilities
   */
  static readonly copyIn: {
    /**
     * Data-first: the target node, the piece and the nesting depth.
     *
     * **Example** (Copy a literal into a node)
     *
     * ```ts
     * import { AST } from "./ast.ts"
     *
     * const target = new AST(null)
     * AST.copyIn(target, "cat", { depth: 0 })
     * target.toString() // => "cat"
     * ```
     */
    (self: AST, part: AST | string, at: NestingDepth): void
    /**
     * Data-last: the piece and the nesting depth, then the target node.
     *
     * **Example** (Copy a subtree in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { AST } from "./ast.ts"
     *
     * const target = new AST(null)
     * pipe(target, AST.copyIn(AST.fromGlob("cat"), { depth: 0 }))
     * target.toString() // => "cat"
     * ```
     */
    (part: AST | string, at: NestingDepth): (self: AST) => void
  } = dual(3, (self: AST, part: AST | string, at: NestingDepth): void => {
    guardDepth(at.depth)
    if (P.isString(part)) self.push(part)
    else self.push(AST.clone(part, self, { depth: at.depth + 1 }))
  })

  /**
   * Copies this node and its descendants under a supplied parent.
   *
   * **Details**
   *
   * The clone inherits its new root options. Recursive cloning and copying are
   * guarded by the structural nesting-depth limit.
   *
   * **Example** (Clone beneath a new root)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const parent = new AST(null)
   * const cloned = AST.clone(AST.fromGlob("cat"), parent, { depth: 0 })
   * parent.push(cloned)
   * parent.toString() // => "cat"
   * ```
   *
   * @category constructors
   */
  static readonly clone: {
    /**
     * Data-first: the node, its new parent and the nesting depth.
     *
     * **Example** (Clone beneath a new root)
     *
     * ```ts
     * import { AST } from "./ast.ts"
     *
     * AST.clone(AST.fromGlob("cat"), new AST(null), { depth: 0 }).toString() // => "cat"
     * ```
     */
    (self: AST, parent: AST, at: NestingDepth): AST
    /**
     * Data-last: the new parent and the nesting depth, then the node.
     *
     * **Example** (Clone in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { AST } from "./ast.ts"
     *
     * pipe(AST.fromGlob("cat"), AST.clone(new AST(null), { depth: 0 })).toString() // => "cat"
     * ```
     */
    (parent: AST, at: NestingDepth): (self: AST) => AST
  } = dual(3, (self: AST, parent: AST, at: NestingDepth): AST => {
    guardDepth(at.depth)
    const c = new AST(self.type, parent)
    for (const p of self.#parts.items()) {
      AST.copyIn(c, p, { depth: at.depth + 1 })
    }
    return c
  })

  /**
   * Accumulates literal pieces and nested extglobs while tracking structural and operator depth.
   *
   * **Example** (Parse nested alternatives)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * AST.fromGlob("@(cat|@(dog|fox))").toString() // => "@(cat|@(dog|fox))"
   * ```
   *
   * @category converting
   */
  static readonly #parseAST: {
    (str: string, ast: AST, pos: number, opt: EngineOptionsInput, extDepth: number, structDepth: number): number
    (ast: AST, pos: number, opt: EngineOptionsInput, extDepth: number, structDepth: number): (str: string) => number
  } = dual(
    6,
    (str: string, ast: AST, pos: number, opt: EngineOptionsInput, extDepth: number, structDepth: number): number => {
      guardDepth(structDepth)
      const frame: ParseFrame = {
        str,
        opt,
        extDepth,
        structDepth,
        maxDepth: opt.maxExtglobRecursion ?? MAX_EXTGLOB_RECURSION
      }
      return ast.type === null ? AST.#parseSequence(ast, pos, frame) : AST.#parseExtglob(ast, pos, frame)
    }
  )

  static readonly #parseSequence: {
    (self: AST, pos: number, frame: ParseFrame): number
    (pos: number, frame: ParseFrame): (self: AST) => number
  } = dual(3, (self: AST, pos: number, frame: ParseFrame): number => {
    const { str, opt, extDepth, structDepth, maxDepth } = frame
    const sequence = new LiteralScanner(str, pos)
    for (const c of sequence) {
      if (opensExtglob(c, str, sequence.position(), opt) && extDepth <= maxDepth) {
        self.push(sequence.take())
        const ext = new AST(c, self)
        sequence.seek(AST.#parseAST(str, ext, sequence.position(), opt, extDepth + 1, structDepth + 1))
        self.push(ext)
        continue
      }
      sequence.accumulate(c)
    }
    self.push(sequence.pending())
    return sequence.position()
  })

  static readonly #parseExtglob: {
    (self: AST, pos: number, frame: ParseFrame): number
    (pos: number, frame: ParseFrame): (self: AST) => number
  } = dual(3, (self: AST, pos: number, frame: ParseFrame): number => {
    const state: ExtglobParse = {
      scan: new LiteralScanner(frame.str, pos + 1),
      part: MutableRef.make(new AST(null, self)),
      parts: makeBuffer<AST>([])
    }
    for (const c of state.scan) {
      if (AST.#extglobStep(self, state, c, frame)) return state.scan.position()
    }

    self.#demoteUnclosedExtglobToLiteralText(Str.slice(pos - 1)(frame.str))
    return state.scan.position()
  })

  #demoteUnclosedExtglobToLiteralText(text: string): void {
    MutableRef.set(this.#type, null)
    MutableRef.set(this.#hasMagic, undefined)
    this.#parts.replace([text])
  }

  static readonly #extglobStep: {
    (self: AST, state: ExtglobParse, c: string, frame: ParseFrame): boolean
    (state: ExtglobParse, c: string, frame: ParseFrame): (self: AST) => boolean
  } = dual(4, (self: AST, state: ExtglobParse, c: string, frame: ParseFrame): boolean => {
    if (
      opensExtglob(c, frame.str, state.scan.position(), frame.opt) &&
      (frame.extDepth <= frame.maxDepth || AST.#canAdoptType(self, c, adoptionOrAdoptionWithEmptyAlternativeMap))
    ) {
      AST.#descendExtglob(self, state, c, frame)
      return false
    }
    if (c === "|") {
      MutableRef.get(state.part).push(state.scan.take())
      state.parts.push(MutableRef.get(state.part))
      MutableRef.set(state.part, new AST(null, self))
      return false
    }
    if (c === ")") {
      self.#closeExtglob(state)
      return true
    }
    state.scan.accumulate(c)
    return false
  })

  static readonly #descendExtglob: {
    (self: AST, state: ExtglobParse, c: ExtglobType, frame: ParseFrame): void
    (state: ExtglobParse, c: ExtglobType, frame: ParseFrame): (self: AST) => void
  } = dual(4, (self: AST, state: ExtglobParse, c: ExtglobType, frame: ParseFrame): void => {
    const depthAdd = AST.#canAdoptType(self, c, adoptionOrAdoptionWithEmptyAlternativeMap) ? 0 : 1
    const part = MutableRef.get(state.part)
    part.push(state.scan.take())
    const ext = new AST(c, part)
    part.push(ext)
    state.scan.seek(
      AST.#parseAST(frame.str, ext, state.scan.position(), frame.opt, frame.extDepth + depthAdd, frame.structDepth + 1)
    )
  })

  #closeExtglob(state: ExtglobParse): void {
    if (Str.isEmpty(state.scan.pending()) && A.isReadonlyArrayEmpty(this.#parts.items())) {
      MutableRef.set(this.#emptyExt, true)
    }
    const part = MutableRef.get(state.part)
    part.push(state.scan.take())
    this.push(...state.parts.items(), part)
  }

  /**
   * Checks whether a nested extglob can be flattened by adding an empty alternative.
   *
   * **Example** (Compile optional alternatives under repetition)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const pattern = AST.fromGlob("+(?(cat))").toMMPattern()
   * pattern instanceof RegExp && pattern.test("cat") // => true
   * ```
   *
   * @category predicates
   */
  #canAdoptWithSpace(child?: AST | string): O.Option<AST & { readonly type: ExtglobType }> {
    return AST.#canAdopt(this, child, adoptionWithEmptyAlternativeMap)
  }

  /**
   * Checks whether a sole nested extglob has an operator that this node can absorb.
   *
   * **Example** (Compile compatible nested operators)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const pattern = AST.fromGlob("+(+(cat|dog))").toMMPattern()
   * pattern instanceof RegExp && pattern.test("catdog") // => true
   * ```
   *
   * @category predicates
   */
  static readonly #canAdopt: {
    (
      self: AST,
      child: AST | string | undefined,
      map: HashMap.HashMap<ExtglobType, ReadonlyArray<ExtglobType>>
    ): O.Option<AST & { readonly type: ExtglobType }>
    (
      child: AST | string | undefined,
      map: HashMap.HashMap<ExtglobType, ReadonlyArray<ExtglobType>>
    ): (self: AST) => O.Option<AST & { readonly type: ExtglobType }>
  } = dual(
    3,
    (
      self: AST,
      child: AST | string | undefined,
      map: HashMap.HashMap<ExtglobType, ReadonlyArray<ExtglobType>>
    ): O.Option<AST & { readonly type: ExtglobType }> => {
      if (self.type === null) return O.none()
      return O.filter(AST.#soleExtglobGrandchild(child), (gc) => AST.#canAdoptType(self, gc.type, map))
    }
  )

  static #soleExtglobGrandchild(child?: AST | string): O.Option<AST & { readonly type: ExtglobType }> {
    if (!isSequenceChild(child) || child.#parts.items().length !== 1) return O.none()
    const gc = child.#parts.items()[0]
    return gc instanceof AST && isExtglobAST(gc) ? O.some(gc) : O.none()
  }

  /**
   * Checks whether an operator is compatible with this node under an adoption map.
   *
   * **Example** (Compile exactly-one alternatives under repetition)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const pattern = AST.fromGlob("+(@(cat|dog))").toMMPattern()
   * pattern instanceof RegExp && pattern.test("catdog") // => true
   * ```
   *
   * @category predicates
   */
  static readonly #canAdoptType: {
    (self: AST, c: string, map: HashMap.HashMap<ExtglobType, ReadonlyArray<ExtglobType>>): boolean
    (c: string, map: HashMap.HashMap<ExtglobType, ReadonlyArray<ExtglobType>>): (self: AST) => boolean
  } = dual(
    3,
    (self: AST, c: string, map: HashMap.HashMap<ExtglobType, ReadonlyArray<ExtglobType>>): boolean =>
      self.type !== null &&
      isExtglobType(c) &&
      HashMap.get(map, self.type).pipe(O.exists((types) => A.contains(types, c)))
  )

  /**
   * Adds an empty alternative to a nested operator before adopting its alternatives.
   *
   * **Example** (Retain optional alternatives during flattening)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const pattern = AST.fromGlob("@(?(cat)|dog)").toMMPattern()
   * pattern instanceof RegExp && pattern.test("dog") // => true
   * ```
   *
   * @category utilities
   */
  static readonly #adoptWithSpace: {
    (self: AST, gc: AST & { readonly type: ExtglobType }, index: number): void
    (gc: AST & { readonly type: ExtglobType }, index: number): (self: AST) => void
  } = dual(3, (self: AST, gc: AST & { readonly type: ExtglobType }, index: number): void => {
    const blank = new AST(null, gc, self.options)
    blank.#parts.push("")
    gc.push(blank)
    AST.#adopt(self, gc, index)
  })

  /**
   * Replaces a nested sequence wrapper with its extglob alternatives and reparents them.
   *
   * **Details**
   *
   * Adoption clears the cached string representation and updates child parents.
   *
   * **Example** (Flatten repeated nested alternatives)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const tree = AST.fromGlob("+(+(cat|dog)|fox)")
   * tree.toRegExpSource()
   * tree.toString() // => "+(cat|dog|fox)"
   * ```
   *
   * @category utilities
   */
  static readonly #adopt: {
    (self: AST, gc: AST & { readonly type: ExtglobType }, index: number): void
    (gc: AST & { readonly type: ExtglobType }, index: number): (self: AST) => void
  } = dual(3, (self: AST, gc: AST & { readonly type: ExtglobType }, index: number): void => {
    const parts = self.#parts.items()
    self.#parts.replace([...A.take(parts, index), ...gc.#parts.items(), ...A.drop(parts, index + 1)])
    for (const p of gc.#parts.items()) {
      if (P.isObjectKeyword(p) && !P.isFunction(p)) MutableRef.set(p.#parent, self)
    }
    MutableRef.set(self.#toString, undefined)
  })

  /**
   * Checks whether a sole nested operator can replace this node according to the usurp map.
   *
   * **Example** (Compile nested optional repetition)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const pattern = AST.fromGlob("?(+(cat))").toMMPattern()
   * pattern instanceof RegExp && pattern.test("catcat") // => true
   * ```
   *
   * @category predicates
   */
  static readonly #canUsurpType: {
    (c: ExtglobType, parentType: ExtglobType): O.Option<ExtglobType>
    (parentType: ExtglobType): (c: ExtglobType) => O.Option<ExtglobType>
  } = dual(2, (c: ExtglobType, parentType: ExtglobType): O.Option<ExtglobType> =>
    HashMap.get(usurpMap, parentType).pipe(O.flatMap((types) => HashMap.get(types, c)))
  )

  /**
   * Checks whether a sole sequence child wraps an operator that can replace this node.
   *
   * **Example** (Compile a sole nested alternative)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const pattern = AST.fromGlob("@(*(cat))").toMMPattern()
   * pattern instanceof RegExp && pattern.test("catcat") // => true
   * ```
   *
   * @category predicates
   */
  #canUsurp(child?: AST | string): O.Option<readonly [AST, ExtglobType]> {
    const parentType = this.type
    if (parentType === null || this.#parts.items().length !== 1) return O.none()
    return O.flatMap(AST.#soleExtglobGrandchild(child), (gc) =>
      O.map(AST.#canUsurpType(gc.type, parentType), (type): readonly [AST, ExtglobType] => [gc, type])
    )
  }

  /**
   * Replaces this node operator and alternatives with those of a compatible sole descendant.
   *
   * **Details**
   *
   * Replacement clears the cached string representation and empty-extglob marker.
   *
   * **Example** (Collapse optional repetition)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const tree = AST.fromGlob("?(+(cat))")
   * tree.toRegExpSource()
   * tree.toString() // => "*(cat)"
   * ```
   *
   * @category utilities
   */
  static readonly #usurp: {
    (self: AST, gc: AST, type: ExtglobType): void
    (gc: AST, type: ExtglobType): (self: AST) => void
  } = dual(3, (self: AST, gc: AST, type: ExtglobType): void => {
    self.#parts.replace(gc.#parts.items())
    for (const p of self.#parts.items()) {
      if (P.isObjectKeyword(p) && !P.isFunction(p)) {
        MutableRef.set(p.#parent, self)
      }
    }
    MutableRef.set(self.#type, type)
    MutableRef.set(self.#toString, undefined)
    MutableRef.set(self.#emptyExt, false)
  })

  /**
   * Parses a glob path portion into a root syntax tree.
   *
   * **Details**
   *
   * Compatible nested extglobs can be coalesced during parsing. An unfinished
   * extglob is retained as literal text.
   *
   * **Gotchas**
   *
   * A supplied maxExtglobRecursion must be a valid non-negative integer cap.
   * Exceeding that cap degrades further non-coalescible extglobs to literal text.
   * The independent structural nesting-depth guard throws GuardExceeded for
   * excessive nesting, including nesting that could otherwise be coalesced.
   *
   * **Example** (Parse an extended-glob alternative)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * AST.fromGlob("@(cat|dog)").toString() // => "@(cat|dog)"
   * ```
   *
   * @category converting
   */
  static readonly fromGlob: {
    /**
     * Data-first: the glob, then the options.
     *
     * **Example** (Parse an extglob)
     *
     * ```ts
     * import { AST } from "./ast.ts"
     *
     * AST.fromGlob("@(cat|dog)", {}).toString() // => "@(cat|dog)"
     * ```
     */
    (pattern: string, options?: EngineOptionsInput): AST
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Parse an extglob in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { AST } from "./ast.ts"
     *
     * pipe("@(cat|dog)", AST.fromGlob({})).toString() // => "@(cat|dog)"
     * ```
     */
    (options?: EngineOptionsInput): (pattern: string) => AST
  } = dual(
    (args) => P.isString(args[0]),
    (pattern: string, options: EngineOptionsInput = {}): AST => {
      if (options.maxExtglobRecursion !== undefined) {
        assertCap("maxExtglobRecursion", options.maxExtglobRecursion)
      }
      const ast = new AST(null, undefined, options)
      AST.#parseAST(pattern, ast, 0, options, 0, 0)
      return ast
    }
  )

  /**
   * Produces a regular expression for magic patterns or an unescaped literal for plain patterns.
   *
   * **Details**
   *
   * Calling this method on a child delegates to its root. Regular expressions are
   * anchored and carry the original glob and generated source in metadata.
   * Case-insensitive matching can require a regular expression even without glob
   * magic, unless nocaseMagicOnly restricts that behavior.
   *
   * **Example** (Compile both literal and wildcard patterns)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * AST.fromGlob("cat").toMMPattern() // => "cat"
   * const pattern = AST.fromGlob("c*").toMMPattern()
   * pattern instanceof RegExp && pattern.test("cat") // => true
   * ```
   *
   * @category converting
   */
  toMMPattern(): MMRegExp | string {
    if (this !== this.#root) return this.#root.toMMPattern()
    const glob = this.toString()
    const [re, body, hasMagic, uflag] = this.toRegExpSource()
    if (!(hasMagic || MutableRef.get(this.#hasMagic) || this.#needsCaseRegExp(glob))) {
      return body
    }
    return AST.#compileRoot(this, re, glob, uflag)
  }

  #needsCaseRegExp(glob: string): boolean {
    return (
      this.#options.nocase === true &&
      this.#options.nocaseMagicOnly !== true &&
      !Str.Equivalence(Str.toUpperCase(glob), Str.toLowerCase(glob))
    )
  }

  static readonly #compileRoot: {
    (self: AST, re: string, glob: string, uflag: boolean): MMRegExp
    (re: string, glob: string, uflag: boolean): (self: AST) => MMRegExp
  } = dual(4, (self: AST, re: string, glob: string, uflag: boolean): MMRegExp => {
    const flags = (self.#options.nocase === true ? "i" : "") + (uflag ? "u" : "")
    return Object.assign(new RegExp(`^${re}$`, flags), {
      _src: re,
      _glob: glob,
      ...(self.#hasRepeat() ? { _matchSegment: self.#makeSegmentMatcher() } : {})
    })
  })

  /**
   * Detects repeated extglobs that need a memoized segment matcher.
   *
   * **Details**
   *
   * Repetition nested inside an alternative also selects the matcher when
   * the root is compiled through toMMPattern.
   *
   * **Example** (Compile a nested repetition)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const pattern = AST.fromGlob("a*(b|bb)c").toMMPattern()
   * pattern instanceof RegExp // => true
   * ```
   *
   * @category predicates
   */
  #hasRepeat(): boolean {
    return (
      ExtglobType.is["*"](this.type) ||
      ExtglobType.is["+"](this.type) ||
      A.some(this.#parts.items(), (part) => part instanceof AST && part.#hasRepeat())
    )
  }

  /**
   * Compiles repeated alternatives into a memoized segment predicate.
   *
   * **Details**
   *
   * Each match caches reachable offsets by node and dot mode. Repetition
   * visits each reachable offset once, preserving contextual assertions and
   * normalized negative extglobs without exponential regexp backtracking.
   *
   * **Example** (Match overlapping repeated alternatives)
   *
   * ```ts
   * import { Minimatch } from "./minimatch.ts"
   *
   * const pattern = new Minimatch("*(a|aa)b")
   * pattern.match("aaaab") // => true
   * pattern.match("aaaac") // => false
   * ```
   *
   * @category converting
   */
  #makeSegmentMatcher(): (candidate: string) => boolean {
    const ids: SegmentIds = { next: MutableRef.make(0) }
    const step = AST.#compileSegment(this, ids)
    return (candidate) =>
      !Str.includes("/")(candidate) && A.contains(step(candidate, 0, false, MutableHashMap.empty()), candidate.length)
  }

  static readonly #compileSegment: {
    (node: AST, ids: SegmentIds): SegmentStep
    (ids: SegmentIds): (node: AST) => SegmentStep
  } = dual(2, (node: AST, ids: SegmentIds): SegmentStep => {
    const id = MutableRef.getAndIncrement(ids.next)
    const sources = [node.toRegExpSource(), node.toRegExpSource({ allowDot: true })] as const
    const leaf = node.type === null && A.every(node.#parts.items(), P.isString)
    const regexps = [segmentRegExp(node.#options, sources[0]), segmentRegExp(node.#options, sources[1])] as const
    const compiledParts = A.map(node.#parts.items(), (part): readonly [O.Option<AST>, SegmentStep] =>
      part instanceof AST
        ? [O.some(part), AST.#compileSegment(part, ids)]
        : [O.none(), AST.#literalSegmentStep(node, part)]
    )
    const children = A.map(compiledParts, ([, step]) => step)
    const branches = A.flatMap(compiledParts, ([part, step]) =>
      O.match(part, { onNone: A.empty<readonly [AST, SegmentStep]>, onSome: (ast) => A.of([ast, step] as const) })
    )
    const compiled: CompiledSegment = { node, sources, regexps, leaf, branches, children }
    return dual(4, (candidate: string, start: number, allowDot: boolean, memo: SegmentMemo): ReadonlyArray<number> => {
      const key = `${id}:${start}:${allowDot}`
      const cached = MutableHashMap.get(memo, key)
      if (O.isSome(cached)) return cached.value
      const result = A.fromIterable(AST.#segmentEnds(compiled, candidate, start, allowDot, memo))
      MutableHashMap.set(memo, key, result)
      return result
    })
  })

  static readonly #literalSegmentStep: {
    (node: AST, part: string): SegmentStep
    (part: string): (node: AST) => SegmentStep
  } = dual(2, (node: AST, part: string): SegmentStep => {
    const [source, body, magic, unicode] = AST.#parseGlob(part, undefined, undefined)
    const regexp = new RegExp(`^(?:${source})$`, caseFlags(node.#options) + (unicode ? "u" : ""))
    return dual(
      4,
      (candidate: string, start: number, _allowDot: boolean, _memo: SegmentMemo): ReadonlyArray<number> => {
        if (!magic) return regexp.test(Str.slice(start, start + body.length)(candidate)) ? [start + body.length] : []
        return scanEnds(regexp, candidate, start)
      }
    )
  })

  static readonly #segmentEnds: {
    (
      compiled: CompiledSegment,
      candidate: string,
      start: number,
      allowDot: boolean,
      memo: SegmentMemo
    ): HashSet.HashSet<number>
    (
      candidate: string,
      start: number,
      allowDot: boolean,
      memo: SegmentMemo
    ): (compiled: CompiledSegment) => HashSet.HashSet<number>
  } = dual(
    5,
    (
      compiled: CompiledSegment,
      candidate: string,
      start: number,
      allowDot: boolean,
      memo: SegmentMemo
    ): HashSet.HashSet<number> => {
      const mode = allowDot ? 1 : 0
      if (compiled.leaf) return AST.#leafEnds(compiled, mode, candidate, start)
      if (compiled.node.type === null) return AST.#sequenceEnds(compiled, mode, candidate, start, allowDot, memo)
      return AST.#extglobEnds(compiled.node, compiled, candidate, start, allowDot, memo)
    }
  )

  static readonly #leafEnds: {
    (compiled: CompiledSegment, mode: 0 | 1, candidate: string, start: number): HashSet.HashSet<number>
    (mode: 0 | 1, candidate: string, start: number): (compiled: CompiledSegment) => HashSet.HashSet<number>
  } = dual(4, (compiled: CompiledSegment, mode: 0 | 1, candidate: string, start: number): HashSet.HashSet<number> => {
    const metadata = compiled.sources[mode]
    const regexp = compiled.regexps[mode]
    if (startBlocked(metadata[0], candidate, start)) return HashSet.empty<number>()
    const [, body, magic] = metadata
    const ends = magic ? scanEndSet(regexp, candidate, start) : fixedEndSet(regexp, candidate, start, body.length)
    return AST.#negTailMustConsumeRest(compiled.node, ends, candidate)
  })

  static readonly #sequenceEnds: {
    (
      compiled: CompiledSegment,
      mode: 0 | 1,
      candidate: string,
      start: number,
      allowDot: boolean,
      memo: SegmentMemo
    ): HashSet.HashSet<number>
    (
      mode: 0 | 1,
      candidate: string,
      start: number,
      allowDot: boolean,
      memo: SegmentMemo
    ): (compiled: CompiledSegment) => HashSet.HashSet<number>
  } = dual(
    6,
    (
      compiled: CompiledSegment,
      mode: 0 | 1,
      candidate: string,
      start: number,
      allowDot: boolean,
      memo: SegmentMemo
    ): HashSet.HashSet<number> => {
      if (startBlocked(compiled.sources[mode][0], candidate, start)) return HashSet.empty<number>()
      let ends = HashSet.make(start)
      for (const child of compiled.children) ends = followChild(child, ends, candidate, allowDot, memo)
      return AST.#negTailMustConsumeRest(compiled.node, ends, candidate)
    }
  )

  static readonly #negTailMustConsumeRest: {
    (node: AST, ends: HashSet.HashSet<number>, candidate: string): HashSet.HashSet<number>
    (ends: HashSet.HashSet<number>, candidate: string): (node: AST) => HashSet.HashSet<number>
  } = dual(3, (node: AST, ends: HashSet.HashSet<number>, candidate: string): HashSet.HashSet<number> =>
    node.isEnd() && ExtglobType.is["!"](MutableRef.get(node.#parent)?.type)
      ? HashSet.filter(ends, (end) => end === candidate.length)
      : ends
  )

  static readonly #extglobEnds: {
    (
      self: AST,
      compiled: CompiledSegment,
      text: string,
      from: number,
      dotOk: boolean,
      memo: SegmentMemo
    ): HashSet.HashSet<number>
    (
      compiled: CompiledSegment,
      text: string,
      from: number,
      dotOk: boolean,
      memo: SegmentMemo
    ): (self: AST) => HashSet.HashSet<number>
  } = dual(
    6,
    (
      self: AST,
      compiled: CompiledSegment,
      text: string,
      from: number,
      dotOk: boolean,
      memo: SegmentMemo
    ): HashSet.HashSet<number> => {
      const alternatives: {
        (offset: number, dot: boolean): HashSet.HashSet<number>
        (dot: boolean): (offset: number) => HashSet.HashSet<number>
      } = dual(2, (offset: number, dot: boolean): HashSet.HashSet<number> =>
        AST.#alternativeEnds(compiled, text, offset, dot, memo)
      )
      const ends = alternatives(from, dotOk)
      if (ExtglobType.is["!"](self.type)) return AST.#negatedEnds(self, ends, text, from, dotOk)
      if (ExtglobType.is["*"](self.type) || ExtglobType.is["+"](self.type))
        return repeatedEnds(self.type, ends, from, alternatives)
      return ExtglobType.is["?"](self.type) ? HashSet.add(ends, from) : ends
    }
  )

  static readonly #alternativeEnds: {
    (
      compiled: CompiledSegment,
      candidate: string,
      offset: number,
      dot: boolean,
      memo: SegmentMemo
    ): HashSet.HashSet<number>
    (
      candidate: string,
      offset: number,
      dot: boolean,
      memo: SegmentMemo
    ): (compiled: CompiledSegment) => HashSet.HashSet<number>
  } = dual(
    5,
    (
      compiled: CompiledSegment,
      candidate: string,
      offset: number,
      dot: boolean,
      memo: SegmentMemo
    ): HashSet.HashSet<number> => {
      const node = compiled.node
      let result = HashSet.empty<number>()
      for (const [part, child] of compiled.branches) {
        if (node.isStart() && node.isEnd() && Str.isEmpty(part.toRegExpSource({ allowDot: dot })[0])) continue
        for (const end of child(candidate, offset, dot, memo)) result = HashSet.add(result, end)
      }
      return result
    }
  )

  static readonly #negatedEnds: {
    (
      self: AST,
      ends: HashSet.HashSet<number>,
      candidate: string,
      start: number,
      allowDot: boolean
    ): HashSet.HashSet<number>
    (
      ends: HashSet.HashSet<number>,
      candidate: string,
      start: number,
      allowDot: boolean
    ): (self: AST) => HashSet.HashSet<number>
  } = dual(
    5,
    (
      self: AST,
      ends: HashSet.HashSet<number>,
      candidate: string,
      start: number,
      allowDot: boolean
    ): HashSet.HashSet<number> => {
      const forbidden = AST.#negationForbidden(self, ends, candidate)
      const blocked = AST.#negationBlocked(self, candidate, start, allowDot)
      let result = HashSet.empty<number>()
      if (forbidden || blocked) return result
      for (let end = start + (MutableRef.get(self.#emptyExt) ? 1 : 0); end <= candidate.length; end++)
        result = HashSet.add(result, end)
      return result
    }
  )

  static readonly #negationForbidden: {
    (self: AST, ends: HashSet.HashSet<number>, candidate: string): boolean
    (ends: HashSet.HashSet<number>, candidate: string): (self: AST) => boolean
  } = dual(3, (self: AST, ends: HashSet.HashSet<number>, candidate: string): boolean => {
    return MutableRef.get(self.#emptyExt) === false && HashSet.has(ends, candidate.length)
  })

  static readonly #negationBlocked: {
    (self: AST, candidate: string, start: number, allowDot: boolean): boolean
    (candidate: string, start: number, allowDot: boolean): (self: AST) => boolean
  } = dual(4, (self: AST, candidate: string, start: number, allowDot: boolean): boolean => {
    return self.isStart() && self.#options.dot !== true && !allowDot && candidate[start] === "."
  })

  /**
   * Exposes the root options shared by every node in this tree.
   *
   * **Details**
   *
   * The returned options object is the same object supplied to the root; it is
   * not copied.
   *
   * **Example** (Read shared dot matching options)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const tree = AST.fromGlob("*", { dot: true })
   * tree.options.dot // => true
   * ```
   *
   * @category getters
   */
  get options(): EngineOptionsInput {
    return this.#options
  }

  /**
   * Generates regular-expression source and matching metadata for this node.
   *
   * **Details**
   *
   * The tuple contains regular-expression source, the unescaped body, whether
   * glob magic requires a regular expression, and whether POSIX character classes
   * require the Unicode flag. allowDot overrides the root dot option.
   * Root generation flattens compatible extglobs and fills negative-extglob tails
   * before assembling source.
   *
   * **Gotchas**
   *
   * Source generation can mutate the tree through flattening and negation-tail
   * completion. Recursive generation is guarded by the structural nesting-depth limit.
   *
   * **Example** (Inspect literal source metadata)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * AST.fromGlob("cat").toRegExpSource() // => ["cat", "cat", false, false]
   * ```
   *
   * @category converting
   */
  toRegExpSource(options: RegExpSourceOptions = {}): RegExpSourceResult {
    const allowDot = options.allowDot
    const depth = options.depth ?? 0
    guardDepth(depth)
    const dot = allowDot ?? this.#options.dot === true
    if (this.#root === this) {
      this.#flatten(0)
      this.#fillNegs()
    }
    return this.type === null
      ? AST.#sequenceRegExpSource(this, dot, allowDot, depth)
      : AST.#extglobRegExpSource(this, this.type, dot, allowDot, depth)
  }

  static readonly #sequenceRegExpSource: {
    (self: AST, dot: boolean, allowDot: boolean | undefined, depth: number): RegExpSourceResult
    (dot: boolean, allowDot: boolean | undefined, depth: number): (self: AST) => RegExpSourceResult
  } = dual(4, (self: AST, dot: boolean, allowDot: boolean | undefined, depth: number): RegExpSourceResult => {
    const noEmpty = self.isStart() && self.isEnd() && A.every(self.#parts.items(), P.isString)
    const src = pipe(
      self.#parts.items(),
      A.map((p) => AST.#partSource(self, p, noEmpty, allowDot, depth)),
      A.join("")
    )
    const final = AST.#sequenceStart(self, src, dot, allowDot) + src + self.#negTailEnd()
    const hasMagic = MutableRef.get(self.#hasMagic) === true
    MutableRef.set(self.#hasMagic, hasMagic)
    return [final, unescapePattern(src), hasMagic, MutableRef.get(self.#uflag)]
  })

  static readonly #partSource: {
    (self: AST, p: string | AST, noEmpty: boolean, allowDot: boolean | undefined, depth: number): string
    (p: string | AST, noEmpty: boolean, allowDot: boolean | undefined, depth: number): (self: AST) => string
  } = dual(5, (self: AST, p: string | AST, noEmpty: boolean, allowDot: boolean | undefined, depth: number): string => {
    const [re, _, hasMagic, uflag] = P.isString(p)
      ? AST.#parseGlob(p, MutableRef.get(self.#hasMagic), noEmpty)
      : p.toRegExpSource({ allowDot, depth: depth + 1 })
    MutableRef.set(self.#hasMagic, MutableRef.get(self.#hasMagic) || hasMagic)
    MutableRef.set(self.#uflag, MutableRef.get(self.#uflag) || uflag)
    return re
  })

  static readonly #sequenceStart: {
    (self: AST, src: string, dot: boolean, allowDot: boolean | undefined): string
    (src: string, dot: boolean, allowDot: boolean | undefined): (self: AST) => string
  } = dual(4, (self: AST, src: string, dot: boolean, allowDot: boolean | undefined): string => {
    if (!self.isStart()) return ""
    const firstPart = self.#parts.items()[0]
    if (!P.isString(firstPart)) return ""
    if (self.#parts.items().length === 1 && HashSet.has(dotSegmentsMatchOnlyExactly, firstPart)) return ""
    return startGuard(src, dot, allowDot)
  })

  #negTailEnd(): string {
    return this.isEnd() &&
      MutableRef.get(this.#root.#filledNegs) &&
      ExtglobType.is["!"](MutableRef.get(this.#parent)?.type)
      ? "(?:$|\\/)"
      : ""
  }

  static readonly #extglobRegExpSource: {
    (self: AST, type: ExtglobType, dot: boolean, allowDot: boolean | undefined, depth: number): RegExpSourceResult
    (type: ExtglobType, dot: boolean, allowDot: boolean | undefined, depth: number): (self: AST) => RegExpSourceResult
  } = dual(
    5,
    (self: AST, type: ExtglobType, dot: boolean, allowDot: boolean | undefined, depth: number): RegExpSourceResult => {
      let body = AST.#partsToRegExp(self, dot, depth)

      const emptyNonNegatedExtglobSpanningWholePathPortion =
        self.isStart() && self.isEnd() && Str.isEmpty(body) && type !== "!"
      if (emptyNonNegatedExtglobSpanningWholePathPortion) {
        return self.#degradeToLiteral()
      }

      const bodyDotAllowed = AST.#repeatBodyRecompiledInDotMode(self, type, body, dot, allowDot, depth)
      if (Str.isNonEmpty(bodyDotAllowed)) {
        body = `(?:${body})(?:${bodyDotAllowed})*?`
      }

      const start = type === "!" ? "(?:(?!(?:" : "(?:"
      const final = AST.#extglobFinal(self, type, start + body, dot, allowDot, Str.isNonEmpty(bodyDotAllowed))
      const hasMagic = MutableRef.get(self.#hasMagic) === true
      MutableRef.set(self.#hasMagic, hasMagic)
      return [final, unescapePattern(body), hasMagic, MutableRef.get(self.#uflag)]
    }
  )

  static readonly #extglobFinal: {
    (
      self: AST,
      type: ExtglobType,
      opened: string,
      dot: boolean,
      allowDot: boolean | undefined,
      bodyCarriesRepetition: boolean
    ): string
    (
      type: ExtglobType,
      opened: string,
      dot: boolean,
      allowDot: boolean | undefined,
      bodyCarriesRepetition: boolean
    ): (self: AST) => string
  } = dual(
    6,
    (
      self: AST,
      type: ExtglobType,
      opened: string,
      dot: boolean,
      allowDot: boolean | undefined,
      bodyCarriesRepetition: boolean
    ): string => {
      if (type === "!" && MutableRef.get(self.#emptyExt))
        return (
          (self.isStart() && !dot ? startNoDotUnanchoredSinceRootBindsTheStart : "") + starNonEmptyWhenSoleInPortion
        )
      return opened + AST.#extglobClose(self, type, dot, allowDot, bodyCarriesRepetition)
    }
  )

  #degradeToLiteral(): RegExpSourceResult {
    const s = this.toString()
    this.#parts.replace([s])
    MutableRef.set(this.#type, null)
    MutableRef.set(this.#hasMagic, undefined)
    return [s, unescapePattern(this.toString()), false, false]
  }

  static readonly #repeatBodyRecompiledInDotMode: {
    (self: AST, type: ExtglobType, body: string, dot: boolean, allowDot: boolean | undefined, depth: number): string
    (type: ExtglobType, body: string, dot: boolean, allowDot: boolean | undefined, depth: number): (self: AST) => string
  } = dual(
    6,
    (
      self: AST,
      type: ExtglobType,
      body: string,
      dot: boolean,
      allowDot: boolean | undefined,
      depth: number
    ): string => {
      const repeated = type === "*" || type === "+"
      if (!repeated || allowDot === true || dot) return ""
      const bodyDotAllowed = AST.#partsToRegExp(self, true, depth)
      return bodyDotAllowed === body ? "" : bodyDotAllowed
    }
  )

  static readonly #extglobClose: {
    (self: AST, type: ExtglobType, dot: boolean, allowDot: boolean | undefined, bodyCarriesRepetition: boolean): string
    (
      type: ExtglobType,
      dot: boolean,
      allowDot: boolean | undefined,
      bodyCarriesRepetition: boolean
    ): (self: AST) => string
  } = dual(
    5,
    (
      self: AST,
      type: ExtglobType,
      dot: boolean,
      allowDot: boolean | undefined,
      bodyCarriesRepetition: boolean
    ): string => {
      if (type === "!")
        return `))${self.isStart() && !dot && allowDot !== true ? startNoDotUnanchoredSinceRootBindsTheStart : ""}${star})`
      return extglobCloseFor(type, bodyCarriesRepetition)
    }
  )

  /**
   * Flattens compatible nested operators through adoption and replacement passes.
   *
   * **Details**
   *
   * Each operator is flattened for at most ten passes. Recursive traversal
   * is guarded by the structural nesting-depth limit.
   *
   * **Example** (Flatten nested exactly-one alternatives)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const tree = AST.fromGlob("@(cat|@(dog|fox))")
   * tree.toRegExpSource()
   * tree.toString() // => "@(cat|dog|fox)"
   * ```
   *
   * @category utilities
   */
  #flatten(depth: number) {
    guardDepth(depth)
    if (this.type === null) this.#flattenChildren(depth)
    else this.#flattenExtglob(depth)
    MutableRef.set(this.#toString, undefined)
  }

  #flattenChildren(depth: number): void {
    for (const p of this.#parts.items()) {
      if (P.isObjectKeyword(p) && !P.isFunction(p)) {
        p.#flatten(depth + 1)
      }
    }
  }

  #flattenExtglob(depth: number): void {
    let iterations = 0
    let done = false
    do {
      done = this.#flattenPass(depth)
    } while (!done && ++iterations < 10)
  }

  #flattenPass(depth: number): boolean {
    let done = true
    for (let i = 0; i < this.#parts.items().length; i++) {
      const c = this.#parts.items()[i]
      if (P.isObjectKeyword(c) && !P.isFunction(c) && AST.#coalesceChild(this, c, i, depth)) done = false
    }
    return done
  }

  static readonly #coalesceChild: {
    (self: AST, c: AST, i: number, depth: number): boolean
    (c: AST, i: number, depth: number): (self: AST) => boolean
  } = dual(4, (self: AST, c: AST, i: number, depth: number): boolean => {
    c.#flatten(depth + 1)
    const adopt = AST.#canAdopt(self, c, adoptionMap)
    if (O.isSome(adopt)) {
      AST.#adopt(self, adopt.value, i)
      return true
    }
    const adoptWithSpace = self.#canAdoptWithSpace(c)
    if (O.isSome(adoptWithSpace)) {
      AST.#adoptWithSpace(self, adoptWithSpace.value, i)
      return true
    }
    const usurp = self.#canUsurp(c)
    if (O.isSome(usurp)) {
      AST.#usurp(self, ...usurp.value)
      return true
    }
    return false
  })

  /**
   * Joins extglob alternatives into regular-expression source while collecting Unicode requirements.
   *
   * **Details**
   *
   * Alternatives must be AST nodes; a string alternative throws AstError.
   * Empty alternatives are filtered when this node spans the entire pattern.
   *
   * **Example** (Match an extglob alternative)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const pattern = AST.fromGlob("@(cat|dog)").toMMPattern()
   * pattern instanceof RegExp && pattern.test("dog") // => true
   * ```
   *
   * @category converting
   */
  static readonly #partsToRegExp: {
    (self: AST, dot: boolean, depth: number): string
    (dot: boolean, depth: number): (self: AST) => string
  } = dual(3, (self: AST, dot: boolean, depth: number): string =>
    pipe(
      self.#parts.items(),
      A.map((p) => {
        if (P.isString(p)) {
          return defect(AstError.make({ message: "string type in extglob ast??" }))
        }
        const [re, _, _alwaysMagicAsAnExtglob, uflag] = p.toRegExpSource({ allowDot: dot, depth: depth + 1 })
        MutableRef.set(self.#uflag, MutableRef.get(self.#uflag) || uflag)
        return re
      }),
      A.filter((p) => !(self.isStart() && self.isEnd()) || Str.isNonEmpty(p)),
      A.join("|")
    )
  )

  /**
   * Converts literal glob pieces, wildcards and character classes into regular-expression source.
   *
   * **Details**
   *
   * Consecutive stars coalesce into one wildcard. A wildcard covering an entire
   * path portion can be required to match at least one character. Escapes and
   * POSIX character classes are handled while the magic and Unicode flags are collected.
   *
   * **Example** (Compile a wildcard piece)
   *
   * ```ts
   * import { AST } from "./ast.ts"
   *
   * const pattern = AST.fromGlob("c?t").toMMPattern()
   * pattern instanceof RegExp && pattern.test("cat") // => true
   * ```
   *
   * @category converting
   */
  static readonly #parseGlob: {
    (glob: string, hasMagicInput: boolean | undefined, noEmpty: boolean | undefined): RegExpSourceResult
    (hasMagicInput: boolean | undefined, noEmpty: boolean | undefined): (glob: string) => RegExpSourceResult
  } = dual(3, (glob: string, hasMagicInput: boolean | undefined, noEmpty: boolean | undefined): RegExpSourceResult => {
    const scan: GlobPieceScan = {
      glob,
      noEmpty,
      i: MutableRef.make(0),
      re: MutableRef.make(""),
      hasMagic: MutableRef.make(hasMagicInput),
      uflag: MutableRef.make(false),
      escaping: MutableRef.make(false),
      inStar: MutableRef.make(false)
    }
    for (; MutableRef.get(scan.i) < glob.length; MutableRef.increment(scan.i))
      globPieceStep(scan, String(glob[MutableRef.get(scan.i)]))
    return [
      MutableRef.get(scan.re),
      unescapePattern(glob),
      MutableRef.get(scan.hasMagic) === true,
      MutableRef.get(scan.uflag)
    ]
  })
}
