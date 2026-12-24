/**
 * What a law that follows names may spend on one file, and what it refuses to read at all. Before the parser is handed
 * a file, a scan refuses one too large, or nested deeper than the parser survives (the parser dies on it, natively,
 * past any catch). While a law reads, it counts its steps (at most a multiple of the file's length plus a base, never
 * past a ceiling), the judgements it makes inside one another by following names, and its reads inside one another of
 * any kind, far below what overflows the stack. A file past any of these is refused with one finding in words that
 * say why, at the place the law was reading: never read without end, never thrown on, never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Regex from "effect/RegExp"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../../internal/identity.ts"

/**
 * Steps each law may take for each character of a file, up to `maxSteps`: at least thirty times what each file of this
 * repository it reads needs (the least, 31 times, the tags law on `effectImportsCode.ts`).
 *
 * @category constants
 */
export const refsStepsPerCharacter = 32
/**
 * Number of tag-analysis steps budgeted per input character.
 *
 * @category constants
 */
export const tagsStepsPerCharacter = 46

/**
 * Steps a law may take on any file, however short.
 *
 * @category constants
 */
export const baseSteps = 400_000

/**
 * Steps a law may take on any file, however long: what a file of any shape costs stops growing here, so a law ends on
 * it in about two seconds and well under a gigabyte. The heaviest file of this repository needs 109,846 (the tags
 * law on `Draft.state.test.ts`).
 *
 * @category constants
 */
export const maxSteps = 4_000_000

/**
 * How many judgements a law may make inside one another by following names: our deepest file needs 4.
 *
 * @category constants
 */
export const maxDepth = 200

/**
 * How many reads a law may make inside one another, of any kind (a value inside a value, a judgement inside a
 * judgement): about half of what node's stack holds on the read that takes the most of it (a pattern nested in
 * objects, 737 deep); our deepest file needs 25. A walk of the whole tree keeps its own list and is not counted.
 *
 * @category constants
 */
export const maxNesting = 400

/**
 * How deep brackets may nest (a template's `${` counted as one), outside strings, comments and regular expressions:
 * the parser dies on parentheses nested about 5,700 deep and on templates about 5,000 deep; our deepest file has 18.
 *
 * @category constants
 */
export const maxBrackets = 1000

/**
 * How many operators one expression or statement may chain before it ends (each character of `+`, `?:`, `=>`, `<>`,
 * `.` and their kin, a word such as `else`, `typeof` or `as`, and a bracket where it opens), counted along its
 * brackets from the outermost: a comma, a semicolon, or a line end between two words that neither joins ends one, and
 * an element once closed chains nothing after it. The parser dies first on types nested in each other's arguments,
 * about 5,700 deep (`A<A<…>>`, refused from 2,000); our longest chain is 195.
 *
 * @category constants
 */
export const maxChain = 4000

/**
 * The largest file a law reads, in characters: ten times our largest source file (98,433).
 *
 * @category constants
 */
export const maxFileSize = 1_000_000

/**
 * Why a law did not read a file
 *
 * **Details**
 *
 * `Names` is a file whose names lead into each other too far to follow, `Nested` is code nested too deep, `Large` is a file longer than `maxFileSize` characters, and `Unparsed` is a file that did not parse; `Unparsed` carries the parser's first error as `message`.
 *
 * @see {@link Unread.Encoded} for the cases tagged `Names` and `Nested` among others
 * @category models
 */
export const Unread = S.TaggedUnion({
  Names: {},
  Nested: {},
  Large: {},
  Unparsed: { message: S.String.pipe(S.annotateKey({ description: "The parser’s first error" })) }
}).pipe(
  $I.annotate("Unread", {
    description: "Why a law did not read a file"
  }),
  withStatics((schema) => ({
    /**
     * What a law says of a file it did not read, for each reason.
     *
     * **Example** (What a law says when a file is too long)
     *
     * ```ts
     * import { Unread } from "./budget.ts"
     *
     * Unread.unreadSentence(Unread.cases.Large.make({}))
     * // => "the file is longer than the 1000000 characters a law reads: split it"
     * ```
     */
    unreadSentence: schema.match({
      Names: () =>
        "the names here lead into each other too far for the law to read in the steps it allows a file this long: write it with fewer steps (one name for one value, given where it is used)",
      Nested: () =>
        "the code here is nested too deep to read: write it with fewer brackets, choices or operators inside one another (a name for a part, a list for many)",
      Large: () => `the file is longer than the ${maxFileSize} characters a law reads: split it`,
      Unparsed: ({ message }) => `the file could not be parsed (${message}): the law reads it once it parses`
    })
  }))
)

export type Unread = typeof Unread.Type

export declare namespace Unread {
  /**
   * The encoded value of `Unread`, written out.
   *
   * @see {@link Unread} for the schema that checks the cases tagged `Names` and `Nested` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Names" }
    | { readonly _tag: "Nested" }
    | { readonly _tag: "Large" }
    | { readonly _tag: "Unparsed"; readonly message: string }
}

/**
 * The counters recorded when a scan finishes or reaches its step budget.
 *
 * @category constants
 */
export const scanSpent = {
  steps: S.Int.pipe(
    $I.annotate("Steps", { description: "The total reading steps across all passes" }),
    S.annotateKey({ description: "The total reading steps across all passes" })
  ),
  deepest: S.Int.pipe(
    $I.annotate("Deepest", { description: "The deepest chain of name resolution" }),
    S.annotateKey({ description: "The deepest chain of name resolution" })
  ),
  nestedMost: S.Int.pipe(
    $I.annotate("NestedMost", { description: "The deepest recursion of any kind" }),
    S.annotateKey({ description: "The deepest recursion of any kind" })
  )
}

/**
 * Where a scan subject to a step budget stopped reading, and why.
 *
 * @category constants
 */
export const scanStopped = {
  line: S.Int.pipe(
    $I.annotate("ScanLine", { description: "The line where reading stopped, from one" }),
    S.annotateKey({ description: "The line where reading stopped, from one" })
  ),
  unread: Unread.pipe(
    $I.annotate("ScanUnread", { description: "Why the scanner stopped" }),
    S.annotateKey({ description: "Why the scanner stopped" })
  )
}

/**
 * Where a law stopped reading a file, and why.
 *
 * @category models
 */
export interface Stopped {
  readonly at: number
  readonly unread: Unread
}

export type LawRead<A> = Data.TaggedEnum<{
  readonly Read: { readonly found: ReadonlyArray<A> }
  readonly Stopped: { readonly line: number; readonly unread: Unread }
}>

/** The generic definition behind `LawRead`, one type parameter: the place a law finds. */
interface LawReadDefinition extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: LawRead<this["A"]>
}

/**
 * The cases of `LawRead`, and its `$is` and `$match`.
 *
 * **Details**
 *
 * What reading one file gives a law: the places it found, by line, or the line where it stopped and why (then nothing
 * else of the file is said).
 *
 * @category constructors
 */
export const LawRead = Data.taggedEnum<LawReadDefinition>()

/**
 * The places a read found: none when the law stopped, which says so on its own.
 *
 * **Example** (The places a read found: none when the law stopped, which says so on its own)
 *
 * ```ts
 * import { LawRead } from "./budget.ts"
 * import { foundIn } from "./budget.ts"
 *
 * foundIn(LawRead.Read({ found: [3] })) // => [3]
 * ```
 *
 * @category getters
 */
export const foundIn = <A>(read: LawRead<A>): ReadonlyArray<A> =>
  LawRead.$match(read, { Read: ({ found }) => found, Stopped: () => A.empty<A>() })

/**
 * What a law has spent on one file, where it was reading, and the steps and depths it may still take.
 *
 * @category models
 */
export interface Budget {
  /** The steps taken so far: never more than `limit`. */
  readonly steps: () => number
  /** The steps the file allows. */
  readonly limit: number
  /** The judgements made inside one another by following names, now and at most. */
  readonly depth: () => number
  readonly deepest: () => number
  /** The reads made inside one another, of any kind, now and at most. */
  readonly nesting: () => number
  readonly nestedMost: () => number
  /** Where and why the law stopped, once it has. */
  readonly stopped: () => Stopped | undefined
  /**
   * Counts `count` steps where the law is reading (at the offset `at`, when it says): false once the file's steps are
   * spent, and from then on.
   */
  readonly tick: (options: { readonly count?: number; readonly at?: number }) => boolean
  /**
   * `read()` as one read inside the one being made, at the offset `at` (where the last began, when it has none of its
   * own), a step; `fallback` when the steps or the nesting run out: what is answered then is never read, since the
   * whole file is refused.
   */
  readonly within: {
    <A>(fallback: A, read: () => A): (at: number | undefined) => A
    <A>(at: number | undefined, fallback: A, read: () => A): A
  }
  /** `within`, for a judgement that follows a name to what it stands for: one deeper by `depth` as well. */
  readonly following: {
    <A>(fallback: A, judge: () => A): (at: number | undefined) => A
    <A>(at: number | undefined, fallback: A, judge: () => A): A
  }
}

/**
 * The budget of one file of `length` characters, for a law that may take `perCharacter` steps on each.
 *
 * **Example** (Calculating the step limit from the input length)
 *
 * ```ts
 * import { budgetOf } from "./budget.ts"
 * import { refsStepsPerCharacter } from "./budget.ts"
 *
 * budgetOf({ length: 100, perCharacter: refsStepsPerCharacter }).limit // => 403200
 * ```
 *
 * @category constructors
 */
export const budgetOf = (input: { readonly length: number; readonly perCharacter: number }): Budget => {
  const { length, perCharacter } = input
  const limit = Math.min(perCharacter * length + baseSteps, maxSteps)
  let steps = 0
  let depth = 0
  let deepest = 0
  let nesting = 0
  let nestedMost = 0
  let at = 0
  let stopped: Stopped | undefined
  const stop = (unread: Unread): false => {
    if (stopped === undefined) stopped = { at, unread }
    return false
  }
  const tick = ({ count = 1, at: offset }: { readonly count?: number; readonly at?: number }): boolean => {
    if (stopped !== undefined) return false
    if (offset !== undefined) at = offset
    if (steps + count > limit) return stop(Unread.cases.Names.make({}))
    steps += count
    return true
  }
  const enter: {
    (follows: boolean): (offset: number | undefined) => boolean
    (offset: number | undefined, follows: boolean): boolean
  } = dual(2, (offset: number | undefined, follows: boolean): boolean => {
    if (!tick(offset === undefined ? {} : { at: offset })) return false
    if (follows && depth >= maxDepth) return stop(Unread.cases.Names.make({}))
    if (nesting >= maxNesting) return stop(Unread.cases.Nested.make({}))
    nesting += 1
    nestedMost = Math.max(nesting, nestedMost)
    if (follows) {
      depth += 1
      deepest = Math.max(depth, deepest)
    }
    return true
  })
  const read = (follows: boolean): Budget["within"] =>
    dual(3, <A>(offset: number | undefined, fallback: A, judge: () => A): A => {
      if (!enter(offset, follows)) return fallback
      const answer = judge()
      nesting -= 1
      if (follows) depth -= 1
      return answer
    })
  return {
    steps: () => steps,
    limit,
    depth: () => depth,
    deepest: () => deepest,
    nesting: () => nesting,
    nestedMost: () => nestedMost,
    stopped: () => stopped,
    tick,
    within: read(false),
    following: read(true)
  }
}

/**
 * Where and why a law stops when the parser read a file with errors: at the first, in its words. A law that read the
 * tree of such a file would judge what the parser guessed, and pass what it dropped.
 *
 * **Example** (Locating the first parser error)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { parseFailure } from "./budget.ts"
 *
 * const error = { message: "Unexpected token", labels: [{ start: 11 }] }
 * O.map(parseFailure([error]), (failure) => failure.at) // => O.some(11)
 * ```
 *
 * @category constructors
 */
export const parseFailure = (
  errors: ReadonlyArray<{ readonly message: string; readonly labels: ReadonlyArray<{ readonly start: number }> }>
): O.Option<Stopped> =>
  O.map(A.head(errors), (first) => ({
    at: A.head(first.labels).pipe(
      O.map((label) => label.start),
      O.getOrElse(() => 0)
    ),
    unread: Unread.cases.Unparsed.make({ message: first.message })
  }))

/** Whether a text is one of `words`, by a lookup: the scan asks it of each word and each sign of a file. */
const among = (words: ReadonlyArray<string>): ((word: string) => boolean) => {
  const kept = MutableHashSet.fromIterable(words)
  return (word) => MutableHashSet.has(kept, word)
}

// What the scan tells apart.
const operators = A.fromIterable("+-*/%&|^!~<>=?:.")
const isOperator = among(operators)
const isAsciiLetter = (char: string): boolean => (char >= "A" && char <= "Z") || (char >= "a" && char <= "z")
const isWordChar = (char: string): boolean =>
  (char >= "0" && char <= "9") || isAsciiLetter(char) || char === "_" || char === "$" || char > "\x7f"
const isSpace = (char: string): boolean =>
  char === " " || char === "\t" || char === "\r" || char === "\n" || char === "﻿"
/** The words that join what is before them to what is after: a line end beside one ends nothing. */
const joiningWords = ["else", "as", "in", "instanceof", "extends", "satisfies", "is"]
const isJoiningWord = among(joiningWords)
/** The words that join what follows them only: a line end after one ends nothing. */
const leadingWords = [
  "typeof",
  "void",
  "await",
  "new",
  "delete",
  "yield",
  "keyof",
  "readonly",
  "unique",
  "infer",
  "asserts",
  "do"
]
const isLeadingWord = among(leadingWords)
/**
 * The words that open a statement's head: once its parentheses close, they join the statement it governs to them, so
 * heads nested without braces (`if (a)` on each line, as the parser reads them, one inside another) chain as one.
 */
const isHeadWord = among(["if", "while", "for", "with"])
/** The words after which a `/` starts a regular expression. */
const isBeforeRegex = among([
  "return",
  "case",
  "do",
  "else",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "yield",
  "await",
  "typeof",
  "instanceof"
])

const anyOf = (marks: ReadonlyArray<string>): string => A.join(A.map(marks, Regex.escape), "|")
const timesIn =
  (pattern: RegExp) =>
  (source: string): number =>
    O.match(Str.match(pattern)(source), { onNone: () => 0, onSome: A.length })

const openingBrackets = ["(", "[", "{"]
/** How many brackets a text could open: the scan opens one at each of these characters at most, and nowhere else. */
const bracketsIn = timesIn(new RegExp(anyOf(openingBrackets), "g"))
/**
 * How many links a text could chain. The scan counts one at an operator, at an opening bracket (a template's `${` at
 * its brace) and at a word of the two lists, once each and nowhere else, and it reads a word only where no letter,
 * digit or underscore touches it. So it never counts more than this. What it skips or ends only makes this larger.
 */
const linksIn = timesIn(
  new RegExp(
    `\\b(?:${anyOf(A.appendAll(joiningWords, leadingWords))})\\b|${anyOf(A.appendAll(operators, openingBrackets))}`,
    "g"
  )
)

/**
 * Where a law refuses `source` before parsing it, and why, if it does: longer than `maxFileSize`, brackets deeper than
 * `maxBrackets`, or one expression or statement chaining more than `maxChain` operators (statements' heads nested
 * without braces, `if (a)` on each line, chain as one). Strings, comments, a template's text and
 * regular expressions are skipped, so a bracket in them neither opens nor closes; a closing bracket with none open is
 * passed over. A quote straight after a letter is a letter (JSX text: `Don't`).
 *
 * **Example** (Recognizing a readable nested call)
 *
 * ```ts
 * import { unreadable } from "./budget.ts"
 *
 * unreadable("f([x])") // => undefined
 * ```
 *
 * @category getters
 */
export const unreadable = (source: string): Stopped | undefined => {
  const length = source.length
  if (length > maxFileSize) return { at: 0, unread: Unread.cases.Large.make({}) }
  // The scan refuses only past one of these limits, so a text that could reach neither is not scanned.
  return bracketsIn(source) <= maxBrackets && linksIn(source) <= maxChain ? undefined : scanNesting(source)
}

const scanNesting = (source: string): Stopped | undefined => {
  const length = source.length
  const charAt = (offset: number): string => source[offset] ?? ""
  const nested = (offset: number): Stopped => ({ at: offset, unread: Unread.cases.Nested.make({}) })
  // For each bracket open, whether it is a template's `${`, and whether it is a statement's head (`if (`); what each
  // has chained since it last ended; and for each element written in it and not yet closed (`<p`, or a type's `<T`,
  // which never is), what it had chained before.
  const opened: Array<boolean> = []
  const heads: Array<boolean> = []
  const chained: Array<number> = [0]
  const elements: Array<Array<number>> = [[]]
  let total = 0
  // Whether what came last joins what follows to it, whether a line ended since, whether a `/` starts a regex.
  let joins = true
  let lineEnded = false
  let regexNext = true
  let inTemplate = false
  // Whether the next `(` opens a statement's head, and whether a `;` ended a statement an `else` may still continue.
  let headNext = false
  let endPending = false
  let at = 0
  const count = (): boolean => {
    total += 1
    chained[chained.length - 1] = (chained[chained.length - 1] ?? 0) + 1
    return total <= maxChain
  }
  const end = (): void => {
    total -= chained[chained.length - 1] ?? 0
    chained[chained.length - 1] = 0
  }
  // An element closed (`</p>`, `/>`) chains nothing after it: its siblings are beside it, not inside it.
  const closeElement = (): void => {
    const before = elements[elements.length - 1]?.pop()
    const now = chained[chained.length - 1] ?? 0
    if (before !== undefined && now > before) {
      total -= now - before
      chained[chained.length - 1] = before
    }
  }
  const open: {
    (head: boolean): (template: boolean) => boolean
    (template: boolean, head: boolean): boolean
  } = dual(2, (template: boolean, head: boolean): boolean => {
    opened.push(template)
    heads.push(head)
    chained.push(0)
    elements.push([])
    return opened.length <= maxBrackets
  })
  const joinNext = (joinsNext: boolean): void => {
    joins = joinsNext
    regexNext = joinsNext
  }

  const templateText = (char: string): Stopped | undefined => {
    if (char === "\\") at += 2
    else if (char === "`") {
      at += 1
      inTemplate = false
      joinNext(false)
    } else if (char === "$" && charAt(at + 1) === "{") {
      if (!count() || !open(true, false)) return nested(at)
      at += 2
      inTemplate = false
      joinNext(true)
    } else at += 1
    return undefined
  }

  const skipBlockComment = (): void => {
    at += 2
    while (at < length && !(charAt(at) === "*" && charAt(at + 1) === "/")) {
      if (charAt(at) === "\n") lineEnded = true
      at += 1
    }
    at += 2
  }

  const skipLineComment = (): void => {
    while (at < length && charAt(at) !== "\n") at += 1
  }

  const skipTrivia = (char: string): boolean => {
    if (isSpace(char)) {
      if (char === "\n") lineEnded = true
      at += 1
      return true
    }
    if (char !== "/") return false
    const next = charAt(at + 1)
    if (next === "*") skipBlockComment()
    else if (next === "/") skipLineComment()
    else return false
    return true
  }

  const startToken = (word: string): void => {
    // An else continues the statement ended by a semicolon. A newline between two non-joining words ends a chain.
    if (endPending && word !== "else") end()
    endPending = false
    if (lineEnded && !joins && !isOperator(charAt(at)) && !isJoiningWord(word)) end()
    lineEnded = false
  }

  const isQuote = (char: string): boolean => char === "'" || char === '"'
  const wordToken = (word: string): Stopped | undefined => {
    at += word.length
    const chains = isJoiningWord(word) || isLeadingWord(word)
    if (chains && !count()) return nested(at)
    joins = chains
    regexNext = isBeforeRegex(word)
    headNext = isHeadWord(word) || (headNext && word === "await")
    // A quote straight after a letter is part of the text it is in.
    while (isQuote(charAt(at))) at += 1
    return undefined
  }

  const takeLiteralChar = (): string => {
    const inner = charAt(at)
    at += inner === "\\" ? 2 : 1
    return inner
  }

  const quotedText = (quote: string): void => {
    while (at < length && charAt(at) !== "\n") {
      if (takeLiteralChar() === quote) break
    }
    joinNext(false)
  }

  const regexText = (): void => {
    let inClass = false
    while (at < length && charAt(at) !== "\n") {
      const inner = takeLiteralChar()
      if (inner === "/" && !inClass) break
      if (inner === "[") inClass = true
      if (inner === "]") inClass = false
    }
    joinNext(false)
  }

  const closeBracket = (): void => {
    const template = opened.pop()
    const closedHead = heads.pop() === true
    if (template !== undefined) {
      // What a bracket chained is chained by what holds it.
      const inner = chained.pop() ?? 0
      elements.pop()
      chained[chained.length - 1] = (chained[chained.length - 1] ?? 0) + inner
    }
    inTemplate = template === true
    joinNext(closedHead)
  }

  const closeTag = (): void => {
    while (at < length && charAt(at) !== ">" && charAt(at) !== "\n") at += 1
    at += 1
    closeElement()
    joinNext(false)
  }

  const slash = (): Stopped | undefined => {
    if (charAt(at) === ">" && A.isReadonlyArrayNonEmpty(elements[elements.length - 1] ?? [])) {
      at += 1
      closeElement()
      joinNext(false)
    } else if (regexNext) regexText()
    else return operator("/")
    return undefined
  }

  const rememberElement = (): void => {
    if (isWordChar(charAt(at)) || charAt(at) === ">") {
      elements[elements.length - 1]?.push(chained[chained.length - 1] ?? 0)
    }
  }

  const operator = (char: string): Stopped | undefined => {
    if (char === "<" && charAt(at) === "/") {
      closeTag()
      return undefined
    }
    if (char === "<") rememberElement()
    if (!count()) return nested(at - 1)
    joinNext(true)
    return undefined
  }

  const openBracket = (head: boolean): Stopped | undefined => {
    if (!count() || !open(false, head)) return nested(at - 1)
    joinNext(true)
    return undefined
  }

  const separator = (char: string): void => {
    if (char === ",") end()
    else endPending = true
    joinNext(true)
  }

  const otherToken = (char: string): Stopped | undefined => {
    if (char === "/") return slash()
    if (isOperator(char)) return operator(char)
    if (char === "," || char === ";") separator(char)
    else joinNext(false)
    return undefined
  }

  const isOpeningBracket = (char: string): boolean => char === "(" || char === "[" || char === "{"
  const isClosingBracket = (char: string): boolean => char === ")" || char === "]" || char === "}"
  const punctuation = (char: string): Stopped | undefined => {
    at += 1
    const head = headNext && char === "("
    headNext = false
    if (isOpeningBracket(char)) return openBracket(head)
    if (isClosingBracket(char)) closeBracket()
    else if (isQuote(char)) quotedText(char)
    else if (char === "`") inTemplate = true
    else return otherToken(char)
    return undefined
  }

  const token = (char: string): Stopped | undefined => {
    if (inTemplate) return templateText(char)
    if (skipTrivia(char)) return undefined
    let after = at
    while (after < length && isWordChar(charAt(after))) after += 1
    const word = Str.slice(at, after)(source)
    startToken(word)
    return Str.isNonEmpty(word) ? wordToken(word) : punctuation(char)
  }

  while (at < length) {
    const stopped = token(charAt(at))
    if (stopped !== undefined) return stopped
  }
  return undefined
}
