/**
 * Plain inline parser input with source provenance for absolute positions.
 *
 * @packageDocumentation
 */

import type * as HashMap from "effect/HashMap"
import type * as HashSet from "effect/HashSet"
import * as MutableRef from "effect/MutableRef"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import type { Definition } from "../MarkdownNode.ts"
import { RawInlineSegment } from "./blockTypes.ts"
import { $I } from "./identity.ts"
import type { InlineNode } from "./inlineNode.ts"

/**
 * Plain inline parser input with source provenance for absolute positions.
 *
 * @see {@link InlineSource.Encoded} for fields such as `segments` and `startOffset`
 * @category models
 
 */
export class InlineSource extends S.Opaque<InlineSource, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.pipe(S.annotateKey({ description: "Raw inline text accumulated by a leaf block." })),
    startOffset: S.Finite.pipe(S.annotateKey({ description: "Absolute source offset where the raw text starts." })),
    segments: S.Array(RawInlineSegment).pipe(
      S.annotateKey({ description: "Contiguous source runs locating the accumulated text." })
    )
  }).pipe(
    $I.annotate("InlineSource", {
      description: "Plain inline parser input with source provenance for absolute positions."
    })
  )
) {}

export declare namespace InlineSource {
  /**
   * The plain encoded fields of {@link InlineSource}.
   *
   * @see {@link InlineSource} for the schema that checks fields such as `segments` and `startOffset`
   * @category models
   */
  export interface Encoded {
    readonly segments: ReadonlyArray<RawInlineSegment.Encoded>
    readonly startOffset: number
    readonly text: string
  }
}

/**
 * One entry of the delimiter stack: a run of `*`, `_` or `~` that might open
 * or close, and the text node holding those characters.
 *
 * **Example** (Push a delimiter onto an empty stack)
 *
 * ```ts
 * import { makeInlineNode } from "./inlineNode.ts";
 * import { Delimiter } from "./inlineTypes.ts";
 *
 * const delimiter = new Delimiter("*", makeInlineNode("text", 0, 2, "**"), 2, true, false, undefined);
 * void [delimiter.numdelims, delimiter.next]
 * ```
 *
 * @category models
 */
export class Delimiter {
  /**
   * Whether the run can close.
   *
   */
  readonly canClose: boolean
  /**
   * Whether the run can open.
   *
   */
  readonly canOpen: boolean
  /**
   * The delimiter character.
   *
   */
  readonly cc: string
  private readonly _next = MutableRef.make<Delimiter | undefined>(undefined)
  /**
   * The text node carrying the run; emphasis truncates it in place.
   *
   */
  readonly node: InlineNode
  private readonly _numdelims: MutableRef.MutableRef<number>
  /**
   * How many there were to begin with — the multiple-of-three rule reads this.
   *
   */
  readonly origdelims: number
  private readonly _previous: MutableRef.MutableRef<Delimiter | undefined>

  constructor(
    cc: string,
    node: InlineNode,
    numdelims: number,
    canOpen: boolean,
    canClose: boolean,
    previous: Delimiter | undefined
  ) {
    this.cc = cc
    this.node = node
    this._numdelims = MutableRef.make(numdelims)
    this.origdelims = numdelims
    this.canOpen = canOpen
    this.canClose = canClose
    this._previous = MutableRef.make(previous)
  }

  /**
   * The stack entry above this one.
   *
   */
  get next(): Delimiter | undefined {
    return MutableRef.get(this._next)
  }
  set next(value: Delimiter | undefined) {
    MutableRef.set(this._next, value)
  }

  /**
   * How many delimiters are still unused.
   *
   */
  get numdelims(): number {
    return MutableRef.get(this._numdelims)
  }
  set numdelims(value: number) {
    MutableRef.set(this._numdelims, value)
  }

  /**
   * The stack entry below this one.
   *
   */
  get previous(): Delimiter | undefined {
    return MutableRef.get(this._previous)
  }
  set previous(value: Delimiter | undefined) {
    MutableRef.set(this._previous, value)
  }
}

/**
 * One entry of the bracket stack: an unmatched `[` or `![`.
 *
 * **Example** (Open a link bracket)
 *
 * ```ts
 * import { makeInlineNode } from "./inlineNode.ts";
 * import { Bracket } from "./inlineTypes.ts";
 *
 * const bracket = new Bracket(makeInlineNode("text", 0, 1, "["), 0, false, undefined, undefined);
 * void [bracket.active, bracket.bracketAfter]
 * ```
 *
 * @category models
 */
export class Bracket {
  private readonly _active = MutableRef.make(true)
  private readonly _bracketAfter = MutableRef.make(false)
  /**
   * Whether this opener was `![`.
   *
   */
  readonly image: boolean
  /**
   * Where the bracket's content starts.
   *
   */
  readonly index: number
  /**
   * The text node carrying the bracket.
   *
   */
  readonly node: InlineNode
  /**
   * The stack entry below this one.
   *
   */
  readonly previous: Bracket | undefined
  /**
   * The delimiter stack top when this bracket opened.
   *
   */
  readonly previousDelimiter: Delimiter | undefined

  constructor(
    node: InlineNode,
    index: number,
    image: boolean,
    previous: Bracket | undefined,
    previousDelimiter: Delimiter | undefined
  ) {
    this.node = node
    this.index = index
    this.image = image
    this.previous = previous
    this.previousDelimiter = previousDelimiter
  }

  /**
   * Cleared when an enclosing link forms — links do not nest.
   *
   */
  get active(): boolean {
    return MutableRef.get(this._active)
  }
  set active(value: boolean) {
    MutableRef.set(this._active, value)
  }

  /**
   * Whether another bracket opened after this one.
   *
   */
  get bracketAfter(): boolean {
    return MutableRef.get(this._bracketAfter)
  }
  set bracketAfter(value: boolean) {
    MutableRef.set(this._bracketAfter, value)
  }
}

/**
 * The cursor, output list and stacks an inline construct drives — upstream's
 * `InlineParser` object, as the contract its constructs see.
 *
 * **Details**
 *
 * Positions are the reason the source is here: every local index maps back
 * through the segment table to an absolute source offset, so a node built
 * here is positioned in the ORIGINAL document rather than in the stripped,
 * tab-expanded content the block pass accumulated.
 *
 * Abstract engine state (D-42): the parser is the one implementation, and a
 * test may stand in for it with any value of the same shape.
 *
 * @category models
 */
export interface InlineScanner {
  /**
   * Push a bracket opener.
   *
   */
  readonly addBracket: {
    /**
     * Data-first: push a bracket node with its index and image flag.
     *
     * **Example** (Push a link bracket opener)
     *
     * ```ts
     * import { makeInlineNode } from "./inlineNode.ts"
     * import type { InlineScanner } from "./inlineTypes.ts"
     *
     * const push = (scanner: InlineScanner) => scanner.addBracket(makeInlineNode("text", 0, 1, "["), 0, false)
     * void push
     * ```
     */
    (node: InlineNode, index: number, image: boolean): void
    /**
     * Data-last: bind the index and image flag for a pipe.
     *
     * **Example** (Pipe a bracket node into addBracket)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { makeInlineNode } from "./inlineNode.ts"
     * import type { InlineScanner } from "./inlineTypes.ts"
     *
     * const push = (scanner: InlineScanner) => pipe(makeInlineNode("text", 0, 1, "["), scanner.addBracket(0, false))
     * void push
     * ```
     */
    (index: number, image: boolean): (node: InlineNode) => void
  }
  /**
   * Append a literal text node spanning local `[from, to)`.
   *
   */
  readonly appendText: {
    /**
     * Data-first: append a text node with its literal value and local span.
     *
     * **Example** (Append a literal text run)
     *
     * ```ts
     * import type { InlineScanner } from "./inlineTypes.ts"
     *
     * const emit = (scanner: InlineScanner) => scanner.appendText("hello", 0, 5)
     * void emit
     * ```
     */
    (value: string, from: number, to: number): InlineNode
    /**
     * Data-last: bind the local span for a pipe over the literal value.
     *
     * **Example** (Pipe a literal string into appendText)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { InlineScanner } from "./inlineTypes.ts"
     *
     * const emit = (scanner: InlineScanner) => pipe("hello", scanner.appendText(0, 5))
     * void emit
     * ```
     */
    (from: number, to: number): (value: string) => InlineNode
  }
  /**
   * The bracket stack top.
   *
   */
  get brackets(): Bracket | undefined
  set brackets(value: Bracket | undefined)
  /**
   * The start of the next backtick run of exactly `length`, at or after
   * `from`, or `undefined` when there is none.
   *
   * **Details**
   *
   * Backed by an index built once per subject. Walking run by run is
   * quadratic on a document of thousands of distinct-length runs, which is
   * precisely the vendored "backticks" pathological case.
   *
   */
  readonly closingBacktickRun: {
    /**
     * Data-first: find the next closing backtick run from an offset and length.
     *
     * **Example** (Locate a closing double-backtick run)
     *
     * ```ts
     * import type { InlineScanner } from "./inlineTypes.ts"
     *
     * const find = (scanner: InlineScanner) => scanner.closingBacktickRun(2, 2)
     * void find
     * ```
     */
    (from: number, length: number): number | undefined
    /**
     * Data-last: bind the run length for a pipe over the start offset.
     *
     * **Example** (Pipe an offset into closingBacktickRun)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import type { InlineScanner } from "./inlineTypes.ts"
     *
     * const find = (scanner: InlineScanner) => pipe(2, scanner.closingBacktickRun(2))
     * void find
     * ```
     */
    (length: number): (from: number) => number | undefined
  }
  /**
   * The delimiter stack top.
   *
   */
  get delimiters(): Delimiter | undefined
  set delimiters(value: Delimiter | undefined)
  /**
   * The case-folded labels a GFM footnote reference may form against.
   *
   * **Details**
   *
   * A set rather than a map to the definitions: a footnote definition's own
   * children are inline-parsed, so an index holding materialized nodes could
   * not exist yet (`blockParser.collectReferences` carries the full reason).
   * Empty under `commonmark`, which never forms a footnote reference.
   *
   */
  readonly footnoteLabels: HashSet.HashSet<string>
  /**
   * The cursor.
   *
   */
  get pos(): number
  set pos(value: number)
  /**
   * The definitions a reference may resolve against.
   *
   */
  readonly refmap: HashMap.HashMap<string, Definition>
  /**
   * The content being parsed — a leaf block's trimmed text.
   *
   */
  readonly subject: string

  /**
   * Append a node to the output list.
   *
   */
  append(node: InlineNode): void
  /**
   * Spend every link opener still on the stack — links do not nest.
   *
   * **Details**
   *
   * A method rather than a loop at the call site because it keeps an O(1)
   * fast path: image openers accumulate without ever being closed, and
   * walking past them on every link close is quadratic.
   *
   */
  deactivateLinkOpeners(): void
  /**
   * Whether `needle` occurs at or after the cursor.
   *
   * **Details**
   *
   * Memoized per needle: once a search from some position finds nothing,
   * nothing later can either, so a construct whose closing sequence is
   * missing entirely fails in constant time after the first look. Without
   * it, a document of 300k unclosed `<!--` costs one full scan per opener.
   *
   */
  hasAhead(needle: string): boolean
  /**
   * The last node appended, if any.
   *
   */
  lastChild(): InlineNode | undefined
  /**
   * Match `pattern` AT the cursor, advancing past it on success.
   *
   */
  match(pattern: RegExp): string | undefined
  /**
   * Scan forward for `pattern`, advancing past it on success.
   *
   * **Details**
   *
   * Almost nothing wants this — a construct asks whether it begins at the
   * cursor, and a match found further along is not one.
   *
   */
  matchAhead(pattern: RegExp): string | undefined
  /**
   * The UTF-16 unit at the cursor as a one-character string, or `""` at the
   * end.
   *
   * **Details**
   *
   * A string rather than a char code: an index read allocates nothing, where
   * a code needs an `Option`-returning `effect/String` call per character.
   * Constructs compare it against their trigger characters directly.
   *
   */
  peek(): string
  /**
   * Run the emphasis algorithm down to `stackBottom`.
   *
   */
  processEmphasis(stackBottom: Delimiter | undefined): void
  /**
   * Pop the top bracket opener.
   *
   */
  removeBracket(): void
  /**
   * Drop `delimiter` from the stack.
   *
   */
  removeDelimiter(delimiter: Delimiter): void
  /**
   * Strip trailing spaces from the trailing text node, pulling its end back,
   * and report how many were removed. Removes the node if nothing survives.
   *
   */
  trimTrailingSpaces(): number
  /**
   * Take `count` characters back off the end of the output — cmark-gfm's
   * `cmark_node_unput`, which its `url_match` uses to reclaim the scheme it
   * already emitted as text before the `:` triggered.
   *
   * **Details**
   *
   * Refuses (leaving the output untouched) unless those characters are all
   * literal text: a run that came out of an entity or an escape is not the
   * source it looks like, and a construct that cannot reclaim it must not
   * pretend it did.
   *
   */
  unputText(count: number): boolean
}

/**
 * One inline construct: upstream's `parse*` methods, one per module.
 *
 * **Example** (Declare a construct on a trigger character)
 *
 * ```ts
 * import { InlineConstruct } from "./inlineTypes.ts";
 *
 * const never = new InlineConstruct("never", ["?"], () => false);
 * void [never.name, never.triggers]
 * ```
 *
 * @category models
 */
export class InlineConstruct {
  /**
   * The construct's name, for diagnostics and precedence tests.
   *
   */
  readonly name: string
  /**
   * Try to parse at the cursor; `false` leaves the cursor untouched.
   *
   */
  readonly parse: (scanner: InlineScanner) => boolean
  /**
   * The characters that give this construct a chance. A construct with no
   * triggers is the fallback that consumes ordinary text.
   *
   */
  readonly triggers: ReadonlyArray<string>

  constructor(name: string, triggers: ReadonlyArray<string>, parse: (scanner: InlineScanner) => boolean) {
    this.name = name
    this.triggers = triggers
    this.parse = parse
  }
}

/**
 * A dialect: a trigger table, the text fallback, and its postprocess passes.
 *
 * **Details**
 *
 * The trigger table is a read-only record keyed by character, built once per
 * dialect, so the per-character dispatch is a direct property read — no
 * `Option` and no hashing per character.
 *
 * **Example** (Declare a dialect with no triggers)
 *
 * ```ts
 * import { InlineConstruct, InlineDialect } from "./inlineTypes.ts";
 *
 * const text = new InlineConstruct("text", [], () => false);
 * const dialect = new InlineDialect({}, text, []);
 * void (dialect.byTrigger["*"])
 * ```
 *
 * @category models
 */
export class InlineDialect {
  /**
   * The constructs each trigger character tries, in precedence order.
   *
   */
  readonly byTrigger: R.ReadonlyRecord<string, ReadonlyArray<InlineConstruct>>
  /**
   * Passes run over the finished node list, before it is materialized —
   * cmark-gfm's `postprocess` extension hook.
   *
   * **Details**
   *
   * A construct belongs here rather than in the trigger table when it has to
   * see text the cursor has already gone past: GFM's email autolinks scan
   * backwards from an `@`, which is only safe once the delimiter stack that
   * text may be pinned to has been spent.
   *
   */
  readonly postprocess: ReadonlyArray<(root: InlineNode) => void>
  /**
   * The fallback that consumes a run of ordinary characters.
   *
   */
  readonly text: InlineConstruct

  constructor(
    byTrigger: R.ReadonlyRecord<string, ReadonlyArray<InlineConstruct>>,
    text: InlineConstruct,
    postprocess: ReadonlyArray<(root: InlineNode) => void>
  ) {
    this.byTrigger = byTrigger
    this.text = text
    this.postprocess = postprocess
  }
}
