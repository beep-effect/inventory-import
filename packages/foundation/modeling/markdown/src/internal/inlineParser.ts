/**
 * Ported from commonmark.js@0.31.2 (https://github.com/commonmark/commonmark.js)
 *
 * **Details**
 *
 * Copyright (c) 2014-2023 John MacFarlane
 * License: BSD-2-Clause
 *
 * The inline pass: upstream's `InlineParser`, including `processEmphasis` —
 * the delimiter-stack algorithm the whole design rests on, since it is what
 * makes emphasis linear-time instead of the quadratic blowup that is
 * markdown's DoS vector.
 *
 * Port notes, five changes from upstream:
 *
 * 1. Positions. Upstream's inline nodes inherit their leaf block's sourcepos
 * and have no offsets of their own. Every node built here is positioned
 * through the segment table (`segments.ts`), so an inline node inside a
 * twice-indented blockquote still points at the right characters in the
 * ORIGINAL source.
 * 2. Adjacent text nodes merge at materialization. Upstream emits one per run
 * and lets its renderer concatenate; mdast wants one node per contiguous
 * run, and merging late rather than eagerly keeps `processEmphasis` free to
 * truncate a delimiter's text node in place.
 * 3. Dispatch is a per-dialect trigger table rather than a `switch`
 * (`inlineRegistry.ts`).
 * 4. Smart punctuation is not ported at all, so `'` and `"` never reach the
 * delimiter stack and the two `openers_bottom` slots they use stay unused
 * (upstream's 14-slot layout is kept so the index arithmetic matches, with
 * six more appended for GFM strikethrough's `~`).
 * 5. A dialect may carry POSTPROCESS passes, run over the finished list before
 * materialization — cmark-gfm's extension hook of the same name. GFM's
 * email autolinks are the only one; `autolinkLiteral` says why
 * they cannot be a trigger-table construct.
 *
 * Recursion surfaces, for the hardening enumeration: the delimiter stack and
 * the bracket stack are ITERATIVE and deliberately unguarded — that is the
 * point of the algorithm. What recurses is `materialize`, over the node tree
 * those stacks build, and it shares the block pass's depth cap: emphasis can
 * nest as deeply as the input has balanced delimiters.
 *
 * Imports node classes from `MarkdownNode` (the sanctioned exception to
 * the cycle firewall) and nothing else public.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import type * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Str from "effect/String"

import { defect } from "@beep/utils/Defect"
import * as O from "@beep/utils/Option"

import type {
  Break,
  Definition,
  Delete,
  Emphasis,
  FootnoteReference,
  Html,
  Image,
  ImageReference,
  InlineCode,
  Link,
  LinkReference,
  PhrasingContent,
  Position,
  Strong,
  Text
} from "../MarkdownNode.ts"
import { GuardExceeded } from "./carriers.ts"
import type { InlineNode } from "./inlineNode.ts"
import {
  InlineNodeType,
  appendChild,
  childrenOf,
  insertAfter,
  makeInlineNode,
  moveSiblings,
  unlink
} from "./inlineNode.ts"
import type { InlineDialectName } from "./inlineRegistry.ts"
import { inlineDialect } from "./inlineRegistry.ts"
import type { Delimiter, InlineConstruct, InlineDialect, InlineScanner, InlineSource } from "./inlineTypes.ts"
import { Bracket } from "./inlineTypes.ts"
import { insertStrikethrough } from "./inlines/strikethrough.ts"
import { MAX_NESTING_DEPTH } from "./limits.ts"
import { trustedNode } from "./nodes.ts"
import { globalOf, matchFrom, unitAt } from "./patterns.ts"
import { sourceOffsetAt } from "./segments.ts"

const C_UNDERSCORE = "_"
const C_ASTERISK = "*"

const reTrailingSpaces = / +$/
const reBacktickRun = /`+/g

const NO_CONSTRUCTS: ReadonlyArray<InlineConstruct> = []

/**
 * Every backtick run in `subject`, as start offsets grouped by run length.
 *
 * **Details**
 *
 * One forward scan, so a code span's search for its closing run is a binary
 * search rather than a walk over every run in between. The scan is a global
 * regex walk, so it touches each run once and never reads a character
 * through a method call.
 */
const indexBacktickRuns = (subject: string): MutableHashMap.MutableHashMap<number, number[]> => {
  const runs = MutableHashMap.empty<number, number[]>()
  reBacktickRun.lastIndex = 0
  for (let found = reBacktickRun.exec(subject); found !== null; found = reBacktickRun.exec(subject)) {
    const length = found[0].length
    const starts = runs.pipe(MutableHashMap.get(length), O.getOrUndefined)
    if (starts === undefined) {
      MutableHashMap.set(runs, length, [found.index])
    } else {
      starts.push(found.index)
    }
  }
  return runs
}

/**
 * `openers_bottom`'s base slot per closer character: upstream's 14-slot
 * layout for `*` and `_`, with GFM strikethrough's six appended at 14.
 */
const OPENERS_BOTTOM_BASE: R.ReadonlyRecord<string, number> = { _: 2, "~": 14 }

/**
 * One lower bound per (character, can-open, length mod 3) combination.
 * Slots 0 and 1 belong to upstream's smart quotes and stay unused; 14–19 are
 * GFM strikethrough's, which shares the loop exactly as cmark-gfm's extension
 * delimiters share `process_emphasis`.
 */
const openersBottomIndex = (closer: Delimiter): number =>
  (OPENERS_BOTTOM_BASE[closer.cc] ?? 8) + (closer.canOpen ? 3 : 0) + (closer.origdelims % 3)

/**
 * Whether `opener` may pair with `closer`.
 *
 * **Details**
 *
 * The multiple-of-three rule: a run that can both open and close cannot pair
 * when the two lengths sum to a multiple of three unless both are themselves
 * multiples of three.
 */
const canPair = (args: { readonly opener: Delimiter; readonly closer: Delimiter }): boolean => {
  const oddMatch =
    (args.closer.canOpen || args.opener.canClose) &&
    args.closer.origdelims % 3 !== 0 &&
    (args.opener.origdelims + args.closer.origdelims) % 3 === 0
  return args.opener.cc === args.closer.cc && args.opener.canOpen && !oddMatch
}

/**
 * The nearest opener below `closer` it can pair with, searching no further
 * than `stackBottom` or the slot's recorded `bottom`.
 */
const findOpener = (args: {
  readonly closer: Delimiter
  readonly stackBottom: Delimiter | undefined
  readonly bottom: Delimiter | undefined
}): Delimiter | undefined => {
  for (let opener = args.closer.previous; opener !== undefined; opener = opener.previous) {
    if (opener === args.stackBottom || opener === args.bottom) {
      return undefined
    }
    if (canPair({ opener, closer: args.closer })) {
      return opener
    }
  }
  return undefined
}

/**
 * Builds a {@link Position} from an absolute source range. The block pass owns
 * the line index, so it supplies this rather than the inline pass building a
 * second one.
 */
type PositionOf = {
  (startOffset: number, endOffset: number): Position
  (endOffset: number): (startOffset: number) => Position
}

type MaterializeChildren = (node: InlineNode) => ReadonlyArray<PhrasingContent>
interface MaterializableInlineNode {
  readonly node: InlineNode
  readonly type: Exclude<InlineNodeType, "text">
}
type InlineMaterializer = {
  (position: Position, materializeChildren: MaterializeChildren): PhrasingContent
  (materializeChildren: MaterializeChildren): (position: Position) => PhrasingContent
}

// Compile the kind dispatch once; each selected builder receives its position
// and the current parser's depth-checked child materializer.
const materializeInlineNode = Match.type<MaterializableInlineNode>().pipe(
  Match.withReturnType<InlineMaterializer>(),
  Match.when({ type: "inlineCode" }, ({ node }) =>
    dual(2, (position: Position, _materializeChildren: MaterializeChildren): PhrasingContent =>
      trustedNode<InlineCode>({ type: "inlineCode", value: node.value, position })
    )
  ),
  Match.when({ type: "html" }, ({ node }) =>
    dual(2, (position: Position, _materializeChildren: MaterializeChildren): PhrasingContent =>
      trustedNode<Html>({ type: "html", value: node.value, position })
    )
  ),
  Match.when({ type: "break" }, ({ node }) =>
    dual(2, (position: Position, _materializeChildren: MaterializeChildren): PhrasingContent =>
      trustedNode<Break>({
        type: "break",
        position,
        ...O.getSomesStruct({ breakStyle: O.fromUndefinedOr(node.data.breakStyle) })
      })
    )
  ),
  Match.when({ type: "emphasis" }, ({ node }) =>
    dual(2, (position: Position, materializeChildren: MaterializeChildren): PhrasingContent =>
      trustedNode<Emphasis>({
        type: "emphasis",
        children: materializeChildren(node),
        position,
        ...O.getSomesStruct({ markerChar: O.fromUndefinedOr(node.data.markerChar) })
      })
    )
  ),
  Match.when({ type: "delete" }, ({ node }) =>
    dual(2, (position: Position, materializeChildren: MaterializeChildren): PhrasingContent =>
      trustedNode<Delete>({ type: "delete", children: materializeChildren(node), position })
    )
  ),
  Match.when({ type: "strong" }, ({ node }) =>
    dual(2, (position: Position, materializeChildren: MaterializeChildren): PhrasingContent =>
      trustedNode<Strong>({
        type: "strong",
        children: materializeChildren(node),
        position,
        ...O.getSomesStruct({ markerChar: O.fromUndefinedOr(node.data.markerChar) })
      })
    )
  ),
  Match.when({ type: "link" }, ({ node }) =>
    dual(2, (position: Position, materializeChildren: MaterializeChildren): PhrasingContent =>
      trustedNode<Link>({
        type: "link",
        url: node.data.url ?? "",
        children: materializeChildren(node),
        position,
        ...O.getSomesStruct({ title: O.fromUndefinedOr(node.data.title) })
      })
    )
  ),
  Match.when({ type: "image" }, ({ node }) =>
    dual(2, (position: Position, _materializeChildren: MaterializeChildren): PhrasingContent =>
      trustedNode<Image>({
        type: "image",
        url: node.data.url ?? "",
        position,
        ...O.getSomesStruct({ title: O.fromUndefinedOr(node.data.title) }),
        ...(Str.isEmpty(node.value) ? {} : { alt: node.value })
      })
    )
  ),
  Match.when({ type: "linkReference" }, ({ node }) =>
    dual(2, (position: Position, materializeChildren: MaterializeChildren): PhrasingContent =>
      trustedNode<LinkReference>({
        type: "linkReference",
        identifier: node.data.identifier ?? "",
        referenceType: node.data.referenceType ?? "shortcut",
        children: materializeChildren(node),
        position,
        ...O.getSomesStruct({ label: O.fromUndefinedOr(node.data.label) })
      })
    )
  ),
  Match.when({ type: "footnoteReference" }, ({ node }) =>
    dual(2, (position: Position, _materializeChildren: MaterializeChildren): PhrasingContent =>
      // The GFM counterpart of `linkReference`, and unresolved for the
      // same reason: which definition it points at is the consumer's
      // business, not the parser's.
      trustedNode<FootnoteReference>({
        type: "footnoteReference",
        identifier: node.data.identifier ?? "",
        position,
        ...O.getSomesStruct({ label: O.fromUndefinedOr(node.data.label) })
      })
    )
  ),
  Match.when({ type: "imageReference" }, ({ node }) =>
    dual(2, (position: Position, _materializeChildren: MaterializeChildren): PhrasingContent =>
      trustedNode<ImageReference>({
        type: "imageReference",
        identifier: node.data.identifier ?? "",
        referenceType: node.data.referenceType ?? "shortcut",
        position,
        ...O.getSomesStruct({ label: O.fromUndefinedOr(node.data.label) }),
        ...(Str.isEmpty(node.value) ? {} : { alt: node.value })
      })
    )
  ),
  Match.exhaustive
)

class InlineParser implements InlineScanner {
  readonly subject: string
  private readonly _pos = MutableRef.make(0)
  readonly refmap: HashMap.HashMap<string, Definition>
  readonly footnoteLabels: HashSet.HashSet<string>
  private readonly _delimiters = MutableRef.make<Delimiter | undefined>(undefined)
  private readonly _brackets = MutableRef.make<Bracket | undefined>(undefined)

  /**
   * How many link openers on the stack are still active (see `deactivateLinkOpeners`).
   */
  private readonly _activeLinkOpeners = MutableRef.make(0)
  /**
   * Per-needle memo of the offset from which it no longer occurs.
   */
  private readonly absentAfter = MutableHashMap.empty<string, number>()
  /**
   * Backtick run starts, by run length; built on first use.
   */
  private readonly _backtickRuns = MutableRef.make<ReturnType<typeof indexBacktickRuns> | undefined>(undefined)

  private readonly source: InlineSource.Encoded
  private readonly dialect: InlineDialect
  private readonly positionOf: PositionOf
  /**
   * The output list's root; only ever a container for the children.
   */
  private readonly root: InlineNode

  constructor(
    source: InlineSource.Encoded,
    dialect: InlineDialect,
    positionOf: PositionOf,
    refmap: HashMap.HashMap<string, Definition>,
    footnoteLabels: HashSet.HashSet<string>
  ) {
    this.source = source
    this.subject = source.text
    this.dialect = dialect
    this.positionOf = positionOf
    this.refmap = refmap
    this.footnoteLabels = footnoteLabels
    this.root = makeInlineNode("text", 0, source.text.length)
  }

  get pos(): number {
    return MutableRef.get(this._pos)
  }
  set pos(value: number) {
    MutableRef.set(this._pos, value)
  }

  get delimiters(): Delimiter | undefined {
    return MutableRef.get(this._delimiters)
  }
  set delimiters(value: Delimiter | undefined) {
    MutableRef.set(this._delimiters, value)
  }

  get brackets(): Bracket | undefined {
    return MutableRef.get(this._brackets)
  }
  set brackets(value: Bracket | undefined) {
    MutableRef.set(this._brackets, value)
  }

  private get activeLinkOpeners(): number {
    return MutableRef.get(this._activeLinkOpeners)
  }
  private set activeLinkOpeners(value: number) {
    MutableRef.set(this._activeLinkOpeners, value)
  }

  private get backtickRuns(): ReturnType<typeof indexBacktickRuns> | undefined {
    return MutableRef.get(this._backtickRuns)
  }
  private set backtickRuns(value: ReturnType<typeof indexBacktickRuns> | undefined) {
    MutableRef.set(this._backtickRuns, value)
  }

  // --- cursor -------------------------------------------------------------

  peek(): string {
    return unitAt(this.subject, this.pos)
  }

  /**
   * Match `pattern` AT the cursor, advancing past it on success.
   *
   * **Details**
   *
   * A match that starts later is not a match: every construct here asks
   * "does this begin at the cursor". Upstream adds `m.index` to its position
   * instead, which is safe only because its dispatch guarantees index zero —
   * a guarantee the trigger table does not make (see `text`).
   *
   * **Example** (Match an inline code opener)
   *
   * ```ts
   * import * as HashMap from "effect/HashMap";
   * import { dual } from "effect/Function";
   * import { Point, Position } from "@beep/markdown/MarkdownNode";
   * import { parseInlines } from "./inlineParser.ts";
   *
   * const position = dual(2, (start: number, end: number): Position => Position.make({
   *   start: Point.make({ line: 1, column: start + 1, offset: start }),
   *   end: Point.make({ line: 1, column: end + 1, offset: end }),
   * }));
   * const text = "`code`";
   * const nodes = parseInlines({ text, startOffset: 0, segments: [{ textOffset: 0, sourceOffset: 0, length: text.length }] }, HashMap.empty(), position);
   * void (nodes[0]?.type)
   * ```
   */
  match(pattern: RegExp): string | undefined {
    return matchFrom(this, pattern)
  }

  matchAhead(pattern: RegExp): string | undefined {
    const forward = globalOf(pattern)
    forward.lastIndex = this.pos
    const found = forward.exec(this.subject)
    if (found === null) {
      return undefined
    }
    this.pos = found.index + found[0].length
    return found[0]
  }

  hasAhead(needle: string): boolean {
    const known = this.absentAfter.pipe(MutableHashMap.get(needle), O.getOrUndefined)
    if (known !== undefined && this.pos >= known) {
      return false
    }
    if (Str.includes(needle, this.pos)(this.subject)) {
      return true
    }
    MutableHashMap.set(this.absentAfter, needle, Math.min(known ?? this.pos, this.pos))
    return false
  }

  readonly closingBacktickRun: InlineScanner["closingBacktickRun"] = dual(
    2,
    (from: number, length: number): number | undefined => {
      let runs = this.backtickRuns
      if (runs === undefined) {
        runs = indexBacktickRuns(this.subject)
        this.backtickRuns = runs
      }
      const starts = runs.pipe(MutableHashMap.get(length), O.getOrUndefined)
      if (starts === undefined) {
        return undefined
      }

      // Binary search for the first run starting at or after `from`.
      let low = 0
      let high = starts.length
      while (low < high) {
        const mid = (low + high) >> 1
        if (A.getUnsafe(starts, mid) < from) {
          low = mid + 1
        } else {
          high = mid
        }
      }
      return starts[low]
    }
  )

  // --- output list --------------------------------------------------------

  append(node: InlineNode): void {
    appendChild(this.root, node)
  }

  readonly appendText: InlineScanner["appendText"] = dual(3, (value: string, from: number, to: number): InlineNode => {
    const node = makeInlineNode("text", from, to, value)
    appendChild(this.root, node)
    return node
  })

  lastChild(): InlineNode | undefined {
    return this.root.lastChild
  }

  unputText(count: number): boolean {
    // Check before mutating: a partial unput would leave the output list
    // short of the characters the caller is about to re-emit.
    if (this.trailingTextLength(count) < count) {
      return false
    }

    let remaining = count
    while (remaining > 0) {
      // The availability check above guarantees a tail until remaining reaches zero.
      const last = O.getOrThrow(O.fromUndefinedOr(this.root.lastChild))
      if (last.value.length > remaining) {
        last.value = Str.slice(0, last.value.length - remaining)(last.value)
        last.end -= remaining
        return true
      }
      remaining -= last.value.length
      unlink(last)
    }
    return true
  }

  /**
   * How many characters the trailing run of text nodes holds, counting no
   * further than `limit`.
   */
  private trailingTextLength(limit: number): number {
    let available = 0
    for (
      let node = this.root.lastChild;
      node !== undefined && InlineNodeType.is.text(node.type) && available < limit;
      node = node.prev
    ) {
      available += node.value.length
    }
    return available
  }

  trimTrailingSpaces(): number {
    const last = this.root.lastChild
    if (last === undefined || !InlineNodeType.is.text(last.type)) {
      return 0
    }

    const trimmed = Str.replace(reTrailingSpaces, "")(last.value)
    const removed = last.value.length - trimmed.length
    if (removed === 0) {
      return 0
    }

    if (Str.isEmpty(trimmed)) {
      unlink(last)
      return removed
    }

    last.value = trimmed
    last.end = Math.max(last.end - removed, last.start)
    return removed
  }

  // --- stacks -------------------------------------------------------------

  removeDelimiter(delimiter: Delimiter): void {
    if (delimiter.previous !== undefined) {
      delimiter.previous.next = delimiter.next
    }
    if (delimiter.next === undefined) {
      this.delimiters = delimiter.previous
    } else {
      delimiter.next.previous = delimiter.previous
    }
  }

  private removeDelimitersBetween(args: { readonly bottom: Delimiter; readonly top: Delimiter }): void {
    if (args.bottom.next !== args.top) {
      args.bottom.next = args.top
      args.top.previous = args.bottom
    }
  }

  readonly addBracket: InlineScanner["addBracket"] = dual(
    3,
    (node: InlineNode, index: number, image: boolean): void => {
      if (this.brackets !== undefined) {
        this.brackets.bracketAfter = true
      }
      this.brackets = new Bracket(node, index, image, this.brackets, this.delimiters)
      if (!image) {
        this.activeLinkOpeners += 1
      }
    }
  )

  removeBracket(): void {
    const popped = this.brackets
    if (popped !== undefined && !popped.image && popped.active) {
      this.activeLinkOpeners -= 1
    }
    this.brackets = popped?.previous
  }

  deactivateLinkOpeners(): void {
    // The fast path is the point. Upstream walks the whole bracket stack
    // here on every link close; image openers are never popped, so a
    // document like `![[]()` repeated accumulates them and the walk turns
    // quadratic — 160k repetitions of that shape did not terminate. The
    // counter makes the common case (nothing left to deactivate) O(1)
    // and stops the walk as soon as its last active link is cleared.
    if (this.activeLinkOpeners === 0) {
      return
    }
    for (let opener = this.brackets; opener !== undefined && this.activeLinkOpeners > 0; opener = opener.previous) {
      if (!opener.image && opener.active) {
        opener.active = false
        this.activeLinkOpeners -= 1
      }
    }
  }

  /**
   * Pair up the delimiter stack above `stackBottom` into emphasis and strong
   * nodes — upstream's `processEmphasis`, including the two rules that make
   * the algorithm terminate in linear time: `openers_bottom`, which records
   * how far back a failed search already looked, and the multiple-of-three
   * rule for runs that can both open and close.
   *
   * **Example** (Pair emphasis delimiters)
   *
   * ```ts
   * import * as HashMap from "effect/HashMap";
   * import { dual } from "effect/Function";
   * import { Point, Position } from "@beep/markdown/MarkdownNode";
   * import { parseInlines } from "./inlineParser.ts";
   *
   * const position = dual(2, (start: number, end: number): Position => Position.make({
   *   start: Point.make({ line: 1, column: start + 1, offset: start }),
   *   end: Point.make({ line: 1, column: end + 1, offset: end }),
   * }));
   * const text = "*word*";
   * const nodes = parseInlines({ text, startOffset: 0, segments: [{ textOffset: 0, sourceOffset: 0, length: text.length }] }, HashMap.empty(), position);
   * void (nodes[0]?.type)
   * ```
   */
  processEmphasis(stackBottom: Delimiter | undefined): void {
    const openersBottom = MutableHashMap.empty<number, Delimiter | undefined>()

    let closer = this.delimiters
    while (closer !== undefined && closer.previous !== stackBottom) {
      closer = closer.previous
    }

    while (closer !== undefined) {
      closer = closer.canClose ? this.processCloser({ closer, stackBottom, openersBottom }) : closer.next
    }

    while (this.delimiters !== undefined && this.delimiters !== stackBottom) {
      this.removeDelimiter(this.delimiters)
    }
  }

  /**
   * Pair `closer` with the nearest opener it can, and return the delimiter
   * the walk continues from.
   */
  private processCloser(args: {
    readonly closer: Delimiter
    readonly stackBottom: Delimiter | undefined
    readonly openersBottom: MutableHashMap.MutableHashMap<number, Delimiter | undefined>
  }): Delimiter | undefined {
    const slot = openersBottomIndex(args.closer)
    const bottom = args.openersBottom.pipe(
      MutableHashMap.get(slot),
      O.getOrElse(() => args.stackBottom)
    )
    const opener = findOpener({ closer: args.closer, stackBottom: args.stackBottom, bottom })
    if (opener !== undefined) {
      // GFM strikethrough rides the same stack; the pairing rules that
      // differ from emphasis live in the construct module.
      return args.closer.cc === C_ASTERISK || args.closer.cc === C_UNDERSCORE
        ? this.insertEmphasis({ opener, closer: args.closer })
        : insertStrikethrough(this, opener, args.closer)
    }

    // Nothing above this point can ever match this closer, so future
    // searches stop here.
    const next = args.closer.next
    MutableHashMap.set(args.openersBottom, slot, args.closer.previous)
    if (!args.closer.canOpen) {
      this.removeDelimiter(args.closer)
    }
    return next
  }

  /**
   * Spend one or two delimiters from each side of a matched pair on an
   * emphasis or strong node, and return the delimiter the walk continues
   * from — the closer itself while it still has delimiters to spend.
   */
  private insertEmphasis(args: { readonly opener: Delimiter; readonly closer: Delimiter }): Delimiter | undefined {
    const { opener, closer } = args
    // Two delimiters make strong emphasis, one makes emphasis.
    const useDelims = closer.numdelims >= 2 && opener.numdelims >= 2 ? 2 : 1
    const openerNode = opener.node
    const closerNode = closer.node

    opener.numdelims -= useDelims
    closer.numdelims -= useDelims
    openerNode.value = Str.slice(0, openerNode.value.length - useDelims)(openerNode.value)
    openerNode.end -= useDelims
    closerNode.value = Str.slice(0, closerNode.value.length - useDelims)(closerNode.value)
    closerNode.start += useDelims

    const emphasis = makeInlineNode(useDelims === 1 ? "emphasis" : "strong", openerNode.end, closerNode.start)
    emphasis.data.markerChar = closer.cc === C_UNDERSCORE ? "_" : "*"
    moveSiblings(emphasis, openerNode.next, closerNode)
    insertAfter(openerNode, emphasis)
    this.removeDelimitersBetween({ bottom: opener, top: closer })

    if (opener.numdelims === 0) {
      unlink(openerNode)
      this.removeDelimiter(opener)
    }
    if (closer.numdelims > 0) {
      return closer
    }
    unlink(closerNode)
    const next = closer.next
    this.removeDelimiter(closer)
    return next
  }

  // --- positions and materialization --------------------------------------

  private offsetAt(index: number): number {
    return sourceOffsetAt(this.source.segments, index, this.source.startOffset)
  }

  private position(args: { readonly from: number; readonly to: number }): Position {
    const start = this.offsetAt(args.from)
    // `to` is exclusive, so it binds to one past the last included
    // character's source — not to the next segment's start. The two
    // disagree only where the subject dropped source text at a segment
    // boundary (stripped continuation indentation after a line ending):
    // there the node must end just past the line ending it consumed, the
    // shape mdast-util emits, pinned by the interop corpus.
    const end = args.to > args.from ? this.offsetAt(args.to - 1) + 1 : this.offsetAt(args.to)
    return this.positionOf(start, Math.max(end, start))
  }

  /**
   * Turn the mutable list into mdast nodes, coalescing adjacent text runs.
   *
   * **Details**
   *
   * Depth is emphasis nesting, which the input controls, so the same cap the
   * block pass applies to containers applies here.
   *
   * **Example** (Coalesce adjacent text runs)
   *
   * ```ts
   * import * as HashMap from "effect/HashMap";
   * import { dual } from "effect/Function";
   * import { Point, Position } from "@beep/markdown/MarkdownNode";
   * import { parseInlines } from "./inlineParser.ts";
   *
   * const position = dual(2, (start: number, end: number): Position => Position.make({
   *   start: Point.make({ line: 1, column: start + 1, offset: start }),
   *   end: Point.make({ line: 1, column: end + 1, offset: end }),
   * }));
   * const text = "hello &amp; world";
   * const nodes = parseInlines({ text, startOffset: 0, segments: [{ textOffset: 0, sourceOffset: 0, length: text.length }] }, HashMap.empty(), position);
   * void (nodes.length)
   * ```
   */
  private appendPendingText(args: {
    readonly pendingText: InlineNode | undefined
    readonly node: InlineNode
  }): InlineNode {
    if (args.pendingText === undefined) {
      return makeInlineNode("text", args.node.start, args.node.end, args.node.value)
    }
    args.pendingText.value += args.node.value
    args.pendingText.end = args.node.end
    return args.pendingText
  }

  private materialize(args: { readonly parent: InlineNode; readonly depth: number }): ReadonlyArray<PhrasingContent> {
    if (args.depth > MAX_NESTING_DEPTH) {
      return defect(
        GuardExceeded.new("NestingDepthExceeded", MAX_NESTING_DEPTH, args.depth, this.offsetAt(args.parent.start))
      )
    }

    const children: PhrasingContent[] = []
    let pendingText: InlineNode | undefined

    const flushText = (): void => {
      if (pendingText === undefined) {
        return
      }
      if (Str.isNonEmpty(pendingText.value)) {
        children.push(
          trustedNode<Text>({
            type: "text",
            value: pendingText.value,
            position: this.position({ from: pendingText.start, to: pendingText.end })
          })
        )
      }
      pendingText = undefined
    }

    for (const node of childrenOf(args.parent)) {
      const nodeType = node.type
      if (InlineNodeType.is.text(nodeType)) {
        // Merge the run rather than emitting a node per construct: two
        // text nodes side by side are one mdast text node.
        pendingText = this.appendPendingText({ pendingText, node })
        continue
      }

      flushText()
      children.push(this.materializeNode({ node, type: nodeType, depth: args.depth }))
    }

    flushText()
    return children
  }

  private materializeNode(args: {
    readonly node: InlineNode
    readonly type: Exclude<InlineNodeType, "text">
    readonly depth: number
  }): PhrasingContent {
    return materializeInlineNode({ node: args.node, type: args.type })(
      this.position({ from: args.node.start, to: args.node.end }),
      (child: InlineNode) => this.materialize({ parent: child, depth: args.depth + 1 })
    )
  }

  // --- the loop -----------------------------------------------------------

  /**
   * One construct at the cursor. Upstream's `parseInline`: try the
   * constructs this character triggers, then ordinary text, and failing both
   * take the character literally.
   *
   * **Example** (Preserve an unclaimed bracket))
   *
   * ```ts
   * import * as HashMap from "effect/HashMap";
   * import { dual } from "effect/Function";
   * import { Point, Position } from "@beep/markdown/MarkdownNode";
   * import { parseInlines } from "./inlineParser.ts";
   *
   * const position = dual(2, (start: number, end: number): Position => Position.make({
   *   start: Point.make({ line: 1, column: start + 1, offset: start }),
   *   end: Point.make({ line: 1, column: end + 1, offset: end }),
   * }));
   * const text = "]";
   * const nodes = parseInlines({ text, startOffset: 0, segments: [{ textOffset: 0, sourceOffset: 0, length: text.length }] }, HashMap.empty(), position);
   * void (nodes[0]?.type)
   * ```
   */
  private parseOne(): boolean {
    const code = this.peek()
    if (Str.isEmpty(code)) {
      return false
    }

    for (const construct of this.dialect.byTrigger[code] ?? NO_CONSTRUCTS) {
      if (construct.parse(this)) {
        return true
      }
    }

    if (this.dialect.text.parse(this)) {
      return true
    }

    // A character no construct claimed — a stray quote, a `]` with nothing
    // open — is literal text.
    const from = this.pos
    this.pos += 1
    this.appendText(code, from, this.pos)
    return true
  }

  parse(): ReadonlyArray<PhrasingContent> {
    // Iterative by construction: the cursor only ever moves forward, and
    // every branch of `parseOne` advances it, so this loop needs no depth
    // guard (the toml lesson — know what NOT to guard).
    while (this.parseOne()) {
      // each call consumes at least one character
    }
    this.processEmphasis(undefined)
    for (const pass of this.dialect.postprocess) {
      pass(this.root)
    }
    return this.materialize({ parent: this.root, depth: 0 })
  }
}

/**
 * Parse a leaf block's raw text into phrasing content.
 *
 * **Details**
 *
 * A reference only forms when `refmap` holds its normalized label — a
 * dangling `[foo]` is literal text, per the spec — and when one does form it
 * is emitted as a `linkReference` carrying the identifier rather than an
 * eagerly resolved link. `position` comes from the block pass, which owns the
 * line index.
 *
 * @category converting
 */
export const parseInlines: {
  /**
   * Data-first: pass the inline source together with the reference map and position builder.
   *
   * **Example** (Keep an unresolved reference literal)
   *
   * ```ts
   * import { dual } from "effect/Function"
   * import * as HashMap from "effect/HashMap"
   * import * as HashSet from "effect/HashSet"
   *
   * import { Point, Position } from "@beep/markdown/MarkdownNode"
   *
   * import { parseInlines } from "./inlineParser.ts"
   *
   * const position = dual(2, (start: number, end: number): Position =>
   *   Position.make({
   *     start: Point.make({ line: 1, column: start + 1, offset: start }),
   *     end: Point.make({ line: 1, column: end + 1, offset: end })
   *   })
   * )
   * const text = "[foo]"
   * const nodes = parseInlines(
   *   { text, startOffset: 0, segments: [{ textOffset: 0, sourceOffset: 0, length: text.length }] },
   *   HashMap.empty(),
   *   position,
   *   "commonmark",
   *   HashSet.empty()
   * )
   * void (nodes[0]?.type)
   * ```
   */
  (
    source: InlineSource.Encoded,
    refmap: HashMap.HashMap<string, Definition>,
    position: PositionOf,
    dialect?: InlineDialectName,
    footnoteLabels?: HashSet.HashSet<string>
  ): ReadonlyArray<PhrasingContent>
  /**
   * Data-last: bind the reference map and position builder for a pipe over an inline source.
   *
   * **Example** (Pipe an inline source into parseInlines)
   *
   * ```ts
   * import { dual, pipe } from "effect/Function"
   * import * as HashMap from "effect/HashMap"
   * import * as HashSet from "effect/HashSet"
   *
   * import { Point, Position } from "@beep/markdown/MarkdownNode"
   *
   * import { parseInlines } from "./inlineParser.ts"
   *
   * const position = dual(2, (start: number, end: number): Position =>
   *   Position.make({
   *     start: Point.make({ line: 1, column: start + 1, offset: start }),
   *     end: Point.make({ line: 1, column: end + 1, offset: end })
   *   })
   * )
   * const text = "[foo]"
   * const nodes = pipe(
   *   { text, startOffset: 0, segments: [{ textOffset: 0, sourceOffset: 0, length: text.length }] },
   *   parseInlines(HashMap.empty(), position, "commonmark", HashSet.empty())
   * )
   * void (nodes[0]?.type)
   * ```
   */
  (
    refmap: HashMap.HashMap<string, Definition>,
    position: PositionOf,
    dialect?: InlineDialectName,
    footnoteLabels?: HashSet.HashSet<string>
  ): (source: InlineSource.Encoded) => ReadonlyArray<PhrasingContent>
} = dual(
  (args) => !P.isFunction(args[1]),
  (
    source: InlineSource.Encoded,
    refmap: HashMap.HashMap<string, Definition>,
    position: PositionOf,
    dialect: InlineDialectName = "commonmark",
    footnoteLabels: HashSet.HashSet<string> = HashSet.empty()
  ): ReadonlyArray<PhrasingContent> =>
    new InlineParser(source, inlineDialect(dialect), position, refmap, footnoteLabels).parse()
)
