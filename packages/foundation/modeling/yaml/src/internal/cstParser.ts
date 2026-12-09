/**
 * Builds the concrete syntax tree from the lexer's token stream, a token at a time. The parser never loses a token: every token of the stream sits under exactly one CST node.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { CstNode } from "./cst.ts"
import { CstNodeType } from "./cst.ts"
import { $I } from "./identity.ts"
import { lexAll } from "./lexer.ts"
import { YamlToken, YamlTokenKind } from "./token.ts"

class ParserState extends S.Opaque<ParserState, { readonly brand: unique symbol }>()(
  S.Struct({
    tokens: S.Array(S.Struct(YamlToken.fields)).pipe(
      S.annotateKey({ description: "Dense lexer token stream being consumed." })
    ),
    text: S.String.pipe(S.annotateKey({ description: "Original YAML source used to preserve exact CST spans." })),
    pos: S.mutableKey(S.Finite).pipe(
      S.annotateKey({
        description: "Writable cursor pointing to the next token; callers check atEnd before reading it."
      })
    ),
    depth: S.mutableKey(S.Finite).pipe(
      S.annotateKey({ description: "Writable collection-nesting depth checked by nested." })
    )
  }).pipe(
    $I.annotate("ParserState", {
      description: "Structural parser state constructed directly without per-step validation."
    })
  )
) {}

const MAX_CST_DEPTH = 256 + 8

function depthErrorNode(state: ParserState): CstNode {
  const token = advance(state)
  return {
    type: "error",
    source: token.value,
    offset: token.offset,
    length: token.length
  }
}

const nested: {
  (state: ParserState, parse: () => CstNode): CstNode
  (parse: () => CstNode): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, parse: () => CstNode): CstNode => {
  if (state.depth >= MAX_CST_DEPTH) return depthErrorNode(state)
  state.depth++
  const parsed = parse()
  state.depth--
  return parsed
})

function atEnd(state: ParserState): boolean {
  return state.pos >= state.tokens.length
}

function peek(state: ParserState): YamlToken.Data {
  return A.getUnsafe(state.tokens, state.pos)
}

function advance(state: ParserState): YamlToken.Data {
  const token = peek(state)
  state.pos++
  return token
}

function isTrivia(token: YamlToken.Data): boolean {
  return (
    YamlTokenKind.is.whitespace(token.kind) ||
    YamlTokenKind.is.newline(token.kind) ||
    YamlTokenKind.is.comment(token.kind)
  )
}

function isDocumentBoundary(token: YamlToken.Data): boolean {
  return YamlTokenKind.is["document-start"](token.kind) || YamlTokenKind.is["document-end"](token.kind)
}

type ContainerNode = CstNode & { readonly children: ReadonlyArray<CstNode> }

const makeContainerNode: {
  (type: CstNodeType, children: CstNode[], text: string): ContainerNode
  (children: CstNode[], text: string): (type: CstNodeType) => ContainerNode
} = dual(3, (type: CstNodeType, children: CstNode[], text: string): ContainerNode => {
  if (A.isReadonlyArrayEmpty(children)) {
    return { type, source: "", offset: 0, length: 0, children }
  }
  const first = A.getUnsafe(children, 0)
  const last = A.getUnsafe(children, children.length - 1)
  const offset = first.offset
  const end = last.offset + last.length
  const source = Str.slice(offset, end)(text)
  return { type, source, offset, length: end - offset, children }
})

const makeLeafNode: {
  (type: CstNodeType, token: YamlToken.Data, text: string): CstNode
  (token: YamlToken.Data, text: string): (type: CstNodeType) => CstNode
} = dual(3, (type: CstNodeType, token: YamlToken.Data, text: string): CstNode => ({
  type,
  source: Str.slice(token.offset, token.offset + token.length)(text),
  offset: token.offset,
  length: token.length
}))

function consumeTrivia(state: ParserState): CstNode[] {
  const nodes: CstNode[] = []
  while (!atEnd(state)) {
    const token = peek(state)
    if (!isTrivia(token)) break
    advance(state)
    if (YamlTokenKind.is.comment(token.kind)) {
      nodes.push(makeLeafNode("comment", token, state.text))
    } else if (YamlTokenKind.is.newline(token.kind)) {
      nodes.push(makeLeafNode("newline", token, state.text))
    } else {
      nodes.push(makeLeafNode("whitespace", token, state.text))
    }
  }
  return nodes
}

// decision: punctuation-leaves-as-whitespace
const leafNodeTypes: Readonly<Record<YamlTokenKind, CstNodeType>> = {
  whitespace: "whitespace",
  newline: "newline",
  comment: "comment",
  scalar: "flow-scalar",
  anchor: "anchor",
  alias: "alias",
  tag: "tag",
  directive: "directive",
  "flow-separator": "whitespace",
  "block-map-value": "whitespace",
  "block-map-key": "whitespace",
  "block-seq-entry": "whitespace",
  "document-start": "whitespace",
  "document-end": "whitespace",
  "flow-map-start": "whitespace",
  "flow-map-end": "whitespace",
  "flow-seq-start": "whitespace",
  "flow-seq-end": "whitespace",
  "block-map-start": "whitespace",
  "block-seq-start": "whitespace",
  "byte-order-mark": "whitespace",
  error: "error"
}

function consumeLeafToken(state: ParserState): CstNode {
  const token = peek(state)
  advance(state)

  return makeLeafNode(leafNodeTypes[token.kind], token, state.text)
}

function parseFlowMapping(state: ParserState): CstNode {
  return parseFlowCollection(state, "flow-map-end", "flow-map")
}

function parseFlowSequence(state: ParserState): CstNode {
  return parseFlowCollection(state, "flow-seq-end", "flow-seq")
}

// decision: punctuation-leaves-as-whitespace
const parseFlowCollection: {
  (endKind: "flow-map-end" | "flow-seq-end", type: "flow-map" | "flow-seq"): (state: ParserState) => CstNode
  (state: ParserState, endKind: "flow-map-end" | "flow-seq-end", type: "flow-map" | "flow-seq"): CstNode
} = dual(3, (state: ParserState, endKind: "flow-map-end" | "flow-seq-end", type: "flow-map" | "flow-seq"): CstNode =>
  nested(state, () => {
    const children: CstNode[] = []
    const open = advance(state)
    children.push(makeLeafNode("whitespace", open, state.text))

    while (!atEnd(state)) {
      const token = peek(state)
      if (token.kind === endKind) {
        const close = advance(state)
        children.push(makeLeafNode("whitespace", close, state.text))
        break
      }
      children.push(parseFlowOrLeaf(state, token.kind))
    }

    return makeContainerNode(type, children, state.text)
  })
)

const parseFlowOrLeaf: {
  (kind: YamlTokenKind): (state: ParserState) => CstNode
  (state: ParserState, kind: YamlTokenKind): CstNode
} = dual(2, (state: ParserState, kind: YamlTokenKind): CstNode => {
  if (kind === "flow-map-start") return parseFlowMapping(state)
  if (kind === "flow-seq-start") return parseFlowSequence(state)
  return consumeLeafToken(state)
})

function parseBlockScalar(state: ParserState): CstNode {
  return makeLeafNode("block-scalar", advance(state), state.text)
}

function isBlockScalarToken(state: ParserState): boolean {
  return isBlockScalarAt(peek(state), state.text)
}

const isBlockScalarAt: {
  (token: YamlToken.Data | undefined, text: string): boolean
  (text: string): (token: YamlToken.Data | undefined) => boolean
} = dual(2, (token: YamlToken.Data | undefined, text: string): boolean => {
  if (!YamlTokenKind.is.scalar(token?.kind)) return false
  const ch = text[token.offset]
  return ch === "|" || ch === ">"
})

const contentKinds: HashSet.HashSet<YamlTokenKind> = HashSet.make<ReadonlyArray<YamlTokenKind>>(
  "scalar",
  "anchor",
  "alias",
  "tag"
)

const inlineValueKinds: HashSet.HashSet<YamlTokenKind> = HashSet.union(
  contentKinds,
  HashSet.make<ReadonlyArray<YamlTokenKind>>("whitespace")
)

const blockMapEntryKinds: HashSet.HashSet<YamlTokenKind> = HashSet.union(
  contentKinds,
  HashSet.make<ReadonlyArray<YamlTokenKind>>("block-map-key", "block-map-value")
)

const seqEntryIndentedKinds: HashSet.HashSet<YamlTokenKind> = HashSet.union(
  blockMapEntryKinds,
  HashSet.make<ReadonlyArray<YamlTokenKind>>("block-seq-entry", "block-seq-start")
)

const seqEntryAnyColumnKinds: HashSet.HashSet<YamlTokenKind> = HashSet.make<ReadonlyArray<YamlTokenKind>>(
  "whitespace",
  "newline",
  "comment",
  "block-map-start",
  "flow-map-start",
  "flow-seq-start"
)

const valueSepSkippedTypes: HashSet.HashSet<CstNodeType> = HashSet.make<ReadonlyArray<CstNodeType>>(
  "whitespace",
  "newline",
  "comment",
  "anchor",
  "tag"
)

const flowDepthDelta = (kind: YamlTokenKind): number => {
  if (kind === "flow-map-start" || kind === "flow-seq-start") return 1
  return kind === "flow-map-end" || kind === "flow-seq-end" ? -1 : 0
}

function isValueSepNode(c: CstNode): boolean {
  return CstNodeType.is.whitespace(c.type) && c.source === ":"
}

function isKeyIndicatorNode(c: CstNode): boolean {
  return CstNodeType.is.whitespace(c.type) && c.source === "?"
}

// decision: explicit-key-value-forms
function hasOpenExplicitKey(children: readonly CstNode[]): boolean {
  const last = A.findLast(children, (c) => isValueSepNode(c) || isKeyIndicatorNode(c))
  return O.isSome(last) && isKeyIndicatorNode(last.value)
}

// decision: block-collection-scopes
const isDeeperValueMarker: {
  (state: ParserState, token: YamlToken.Data, children: readonly CstNode[]): boolean
  (token: YamlToken.Data, children: readonly CstNode[]): (state: ParserState) => boolean
} = dual(3, (state: ParserState, token: YamlToken.Data, children: readonly CstNode[]): boolean => {
  if (
    !YamlTokenKind.is["block-map-start"](token.kind) ||
    !YamlTokenKind.is["block-map-value"](state.tokens[state.pos + 1]?.kind)
  )
    return false
  const last = A.findLast(children, (c) => isKeyIndicatorNode(c) || !HashSet.has(valueSepSkippedTypes, c.type))
  return hasOpenExplicitKey(children) && O.isSome(last) && !isKeyIndicatorNode(last.value)
})

// decision: column-decided-block-ends
function lastNonTriviaIsValueSep(children: readonly CstNode[]): boolean {
  const last = A.findLast(children, (c) => isValueSepNode(c) || !HashSet.has(valueSepSkippedTypes, c.type))
  return O.isSome(last) && isValueSepNode(last.value)
}

// decision: block-collection-scopes
function findFirstSeqEntryColumn(state: ParserState): number {
  const entryIndex = state.pos + (YamlTokenKind.is["block-seq-start"](peek(state).kind) ? 1 : 0)
  return A.getUnsafe(state.tokens, entryIndex).column
}

// decision: block-collection-scopes
function skipScopeMarker(state: ParserState): O.Option<CstNode> {
  advance(state)
  return O.none()
}

const parseBlockNode: {
  (state: ParserState, token: YamlToken.Data): CstNode
  (token: YamlToken.Data): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, token: YamlToken.Data): CstNode => {
  if (YamlTokenKind.is["block-map-start"](token.kind)) return parseBlockMapping(state, token.column)
  if (YamlTokenKind.is["block-seq-start"](token.kind)) return parseBlockSequence(state, token.column)
  return isBlockScalarToken(state) ? parseBlockScalar(state) : parseFlowOrLeaf(state, token.kind)
})

const parseBlockMapping: {
  (state: ParserState, indent: number): CstNode
  (indent: number): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, indent: number): CstNode => nested(state, () => parseBlockMappingInner(state, indent)))

// decision: column-decided-block-ends
const blockMapSeqStops: {
  (token: YamlToken.Data, indent: number, children: readonly CstNode[], sawExplicitKey: boolean): boolean
  (indent: number, children: readonly CstNode[], sawExplicitKey: boolean): (token: YamlToken.Data) => boolean
} = dual(4, (token: YamlToken.Data, indent: number, children: readonly CstNode[], sawExplicitKey: boolean): boolean => {
  if (YamlTokenKind.is["block-seq-start"](token.kind)) {
    return (
      token.column <= indent &&
      A.isReadonlyArrayNonEmpty(children) &&
      !lastNonTriviaIsValueSep(children) &&
      !sawExplicitKey
    )
  }
  if (!YamlTokenKind.is["block-seq-entry"](token.kind) || token.column > indent) return false
  return token.column < indent || !lastNonTriviaIsValueSep(children)
})

// decision: column-decided-block-ends
const blockMapStops: {
  (token: YamlToken.Data, indent: number, children: readonly CstNode[], sawExplicitKey: boolean): boolean
  (indent: number, children: readonly CstNode[], sawExplicitKey: boolean): (token: YamlToken.Data) => boolean
} = dual(4, (token: YamlToken.Data, indent: number, children: readonly CstNode[], sawExplicitKey: boolean): boolean => {
  if (isDocumentBoundary(token)) return true
  if (HashSet.has(blockMapEntryKinds, token.kind)) return token.column < indent && A.isReadonlyArrayNonEmpty(children)
  if (YamlTokenKind.is["block-map-start"](token.kind)) return token.column < indent
  return blockMapSeqStops(token, indent, children, sawExplicitKey)
})

// decision: column-decided-block-ends
const parseCompactSeqValue: {
  (state: ParserState, indent: number): CstNode
  (indent: number): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, indent: number): CstNode => {
  const seqChildren: CstNode[] = []
  while (!atEnd(state) && YamlTokenKind.is["block-seq-entry"](peek(state).kind) && peek(state).column === indent) {
    seqChildren.push(...consumeTrivia(state))
    seqChildren.push(consumeLeafToken(state))
    seqChildren.push(...parseSequenceEntryContent(state, indent))
  }
  return makeContainerNode("block-seq", seqChildren, state.text)
})

// decision: block-collection-scopes
// decision: explicit-key-value-forms
const parseBlockMapNode: {
  (state: ParserState, token: YamlToken.Data, indent: number, sawExplicitKey: boolean): O.Option<CstNode>
  (token: YamlToken.Data, indent: number, sawExplicitKey: boolean): (state: ParserState) => O.Option<CstNode>
} = dual(4, (state: ParserState, token: YamlToken.Data, indent: number, sawExplicitKey: boolean): O.Option<CstNode> => {
  if (YamlTokenKind.is["block-map-start"](token.kind) && token.column <= indent) return skipScopeMarker(state)
  if (YamlTokenKind.is["block-seq-start"](token.kind) && sawExplicitKey) {
    return O.some(parseBlockSequence(state, findFirstSeqEntryColumn(state)))
  }
  if (!YamlTokenKind.is["block-seq-entry"](token.kind)) return O.some(parseBlockNode(state, token))
  if (token.column === indent) return O.some(parseCompactSeqValue(state, indent))
  return O.some(sawExplicitKey ? parseBlockSequence(state, token.column) : consumeLeafToken(state))
})

function startsCompactMappingKey(state: ParserState): boolean {
  if (atEnd(state)) return false
  const { kind } = peek(state)
  if (kind === "block-map-value") return true
  const startsNode = HashSet.has(contentKinds, kind) || kind === "flow-map-start" || kind === "flow-seq-start"
  return startsNode && !isBlockScalarToken(state) && hasImplicitMapAhead(state)
}

// decision: explicit-key-value-forms
const parseExplicitKeyIndicator: {
  (state: ParserState, indent: number): CstNode[]
  (indent: number): (state: ParserState) => CstNode[]
} = dual(2, (state: ParserState, indent: number): CstNode[] => {
  const nodes = [consumeLeafToken(state)]
  while (!atEnd(state) && YamlTokenKind.is.whitespace(peek(state).kind)) nodes.push(consumeLeafToken(state))
  return startsCompactMappingKey(state) ? [...nodes, parseImplicitBlockMapping(state, indent)] : nodes
})

// decision: explicit-key-value-forms
const parseBlockMapToken: {
  (state: ParserState, token: YamlToken.Data, indent: number, children: CstNode[], sawExplicitKey: boolean): boolean
  (token: YamlToken.Data, indent: number, children: CstNode[], sawExplicitKey: boolean): (state: ParserState) => boolean
} = dual(
  5,
  (
    state: ParserState,
    token: YamlToken.Data,
    indent: number,
    children: CstNode[],
    sawExplicitKey: boolean
  ): boolean => {
    if (isTrivia(token)) {
      children.push(...consumeTrivia(state))
      return sawExplicitKey
    }
    if (YamlTokenKind.is["block-map-key"](token.kind)) {
      children.push(...parseExplicitKeyIndicator(state, indent))
      return true
    }
    if (YamlTokenKind.is["block-map-value"](token.kind)) {
      children.push(consumeLeafToken(state))
      children.push(...parseBlockValue(state, indent, sawExplicitKey))
      return false
    }
    if (isDeeperValueMarker(state, token, children)) {
      skipScopeMarker(state)
      return sawExplicitKey
    }
    O.map(parseBlockMapNode(state, token, indent, sawExplicitKey), (node) => children.push(node))
    return sawExplicitKey
  }
)

const parseBlockMappingInner: {
  (state: ParserState, indent: number): CstNode
  (indent: number): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, indent: number): CstNode => {
  const children: CstNode[] = []
  let sawExplicitKey = false

  advance(state)

  while (!atEnd(state) && !blockMapStops(peek(state), indent, children, sawExplicitKey)) {
    sawExplicitKey = parseBlockMapToken(state, peek(state), indent, children, sawExplicitKey)
  }

  return makeContainerNode("block-map", children, state.text)
})

// decision: explicit-key-value-forms
const parseBlockValueEnd: {
  (state: ParserState, token: YamlToken.Data, parentIndent: number, explicitKey: boolean): O.Option<CstNode>
  (token: YamlToken.Data, parentIndent: number, explicitKey: boolean): (state: ParserState) => O.Option<CstNode>
} = dual(
  4,
  (state: ParserState, token: YamlToken.Data, parentIndent: number, explicitKey: boolean): O.Option<CstNode> => {
    if (YamlTokenKind.is["flow-map-start"](token.kind) || YamlTokenKind.is["flow-seq-start"](token.kind)) {
      return O.some(parseFlowOrLeaf(state, token.kind))
    }
    if (isBlockScalarToken(state)) return O.some(parseBlockScalar(state))
    if (!explicitKey) return O.none()
    if (YamlTokenKind.is["block-seq-start"](token.kind) || YamlTokenKind.is["block-seq-entry"](token.kind)) {
      return O.some(parseBlockSequence(state, findFirstSeqEntryColumn(state)))
    }
    return YamlTokenKind.is.scalar(token.kind) && hasImplicitMapAhead(state)
      ? O.some(parseImplicitBlockMapping(state, parentIndent))
      : O.none()
  }
)

// decision: column-decided-block-ends
const parseBlockValue: {
  (parentIndent: number, explicitKey?: boolean): (state: ParserState) => CstNode[]
  (state: ParserState, parentIndent: number, explicitKey?: boolean): CstNode[]
} = dual(
  (args) => P.isObjectKeyword(args[0]),
  (state: ParserState, parentIndent: number, explicitKey?: boolean): CstNode[] => {
    const nodes: CstNode[] = []
    while (!atEnd(state)) {
      const token = peek(state)
      const end = parseBlockValueEnd(state, token, parentIndent, explicitKey === true)
      if (O.isSome(end)) {
        nodes.push(end.value)
        break
      }
      if (!HashSet.has(inlineValueKinds, token.kind)) break
      nodes.push(consumeLeafToken(state))
    }
    return nodes
  }
)

const parseBlockSequence: {
  (state: ParserState, indent: number): CstNode
  (indent: number): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, indent: number): CstNode =>
  nested(state, () => parseBlockSequenceInner(state, indent))
)

// decision: block-collection-scopes
// decision: column-decided-block-ends
const parseBlockSequenceInner: {
  (state: ParserState, indent: number): CstNode
  (indent: number): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, indent: number): CstNode => {
  const children: CstNode[] = []

  const startToken = peek(state)
  if (YamlTokenKind.is["block-seq-start"](startToken?.kind)) {
    advance(state)
  }

  while (!atEnd(state)) {
    const token = peek(state)
    if (YamlTokenKind.is["block-seq-start"](token.kind)) {
      advance(state)
      continue
    }
    if (!YamlTokenKind.is["block-seq-entry"](token.kind) || token.column !== indent) break
    children.push(consumeLeafToken(state))
    children.push(...parseSequenceEntryContent(state, indent))
  }

  return makeContainerNode("block-seq", children, state.text)
})

// decision: column-decided-block-ends
const implicitMapVerdict: {
  (t: YamlToken.Data, text: string): O.Option<boolean>
  (text: string): (t: YamlToken.Data) => O.Option<boolean>
} = dual(2, (t: YamlToken.Data, text: string): O.Option<boolean> => {
  if (YamlTokenKind.is.newline(t.kind) || isBlockScalarAt(t, text)) return O.some(false)
  return YamlTokenKind.is["block-map-value"](t.kind) ? O.some(true) : O.none()
})

// decision: column-decided-block-ends
function hasImplicitMapAhead(state: ParserState): boolean {
  let flowDepth = 0
  for (let i = state.pos; i < state.tokens.length; i++) {
    const t = A.getUnsafe(state.tokens, i)
    const delta = flowDepthDelta(t.kind)
    flowDepth += delta
    const verdict = delta === 0 && flowDepth <= 0 ? implicitMapVerdict(t, state.text) : O.none()
    if (O.isSome(verdict)) return verdict.value
  }
  return false
}

// decision: column-decided-block-ends
const seqEntryContentStops: {
  (state: ParserState, token: YamlToken.Data, seqIndent: number): boolean
  (token: YamlToken.Data, seqIndent: number): (state: ParserState) => boolean
} = dual(3, (state: ParserState, token: YamlToken.Data, seqIndent: number): boolean => {
  if (isDocumentBoundary(token)) return true
  if (HashSet.has(seqEntryIndentedKinds, token.kind)) return token.column <= seqIndent && !isBlockScalarToken(state)
  return !HashSet.has(seqEntryAnyColumnKinds, token.kind)
})

// decision: block-collection-scopes
const entryIsImplicitMap: {
  (state: ParserState, seqIndent: number): boolean
  (seqIndent: number): (state: ParserState) => boolean
} = dual(2, (state: ParserState, seqIndent: number): boolean => {
  const nextToken = findNextNonTrivia(state)
  const nestedSeqFirst = YamlTokenKind.is["block-seq-entry"](nextToken?.kind) && nextToken.column > seqIndent
  return !nestedSeqFirst && !YamlTokenKind.is["block-map-start"](nextToken?.kind) && hasImplicitMapAhead(state)
})

// decision: block-collection-scopes
const parseSequenceEntryContent: {
  (state: ParserState, seqIndent: number): CstNode[]
  (seqIndent: number): (state: ParserState) => CstNode[]
} = dual(2, (state: ParserState, seqIndent: number): CstNode[] => {
  if (entryIsImplicitMap(state, seqIndent)) return [parseImplicitBlockMapping(state, seqIndent)]

  const nodes: CstNode[] = []
  while (!atEnd(state) && !seqEntryContentStops(state, peek(state), seqIndent)) {
    const token = peek(state)
    if (isTrivia(token)) nodes.push(...consumeTrivia(state))
    else if (YamlTokenKind.is["block-seq-entry"](token.kind)) nodes.push(parseBlockSequence(state, token.column))
    else nodes.push(parseBlockNode(state, token))
  }
  return nodes
})

// decision: block-collection-scopes
const parseImplicitBlockMapping: {
  (state: ParserState, seqIndent: number): CstNode
  (seqIndent: number): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, seqIndent: number): CstNode =>
  nested(state, () => parseImplicitBlockMappingInner(state, seqIndent))
)

// decision: column-decided-block-ends
const implicitMapStops: {
  (state: ParserState, token: YamlToken.Data, seqIndent: number, hasChildren: boolean, entryIndent: number): boolean
  (token: YamlToken.Data, seqIndent: number, hasChildren: boolean, entryIndent: number): (state: ParserState) => boolean
} = dual(
  5,
  (
    state: ParserState,
    token: YamlToken.Data,
    seqIndent: number,
    hasChildren: boolean,
    entryIndent: number
  ): boolean => {
    if (isDocumentBoundary(token)) return true
    if (token.column > seqIndent) return false
    if (YamlTokenKind.is["block-seq-entry"](token.kind) || YamlTokenKind.is["block-map-key"](token.kind)) return true
    if (YamlTokenKind.is["block-map-value"](token.kind) || YamlTokenKind.is["block-seq-start"](token.kind))
      return hasChildren
    return entryIndent >= 0 && HashSet.has(contentKinds, token.kind) && !isBlockScalarToken(state)
  }
)

// decision: block-collection-scopes
const parseImplicitMapNode: {
  (state: ParserState, token: YamlToken.Data, entryIndent: number, children: readonly CstNode[]): O.Option<CstNode>
  (token: YamlToken.Data, entryIndent: number, children: readonly CstNode[]): (state: ParserState) => O.Option<CstNode>
} = dual(
  4,
  (state: ParserState, token: YamlToken.Data, entryIndent: number, children: readonly CstNode[]): O.Option<CstNode> => {
    if (YamlTokenKind.is["block-map-start"](token.kind) && entryIndent >= 0 && token.column <= entryIndent) {
      return skipScopeMarker(state)
    }
    if (
      YamlTokenKind.is["block-seq-entry"](token.kind) &&
      token.column === entryIndent &&
      lastNonTriviaIsValueSep(children)
    ) {
      return O.some(parseCompactSeqValue(state, entryIndent))
    }
    return O.some(parseBlockNode(state, token))
  }
)

// decision: explicit-key-value-forms
const parseImplicitMapIndicator: {
  (state: ParserState, token: YamlToken.Data, seqIndent: number, children: CstNode[], entryIndent: number): boolean
  (token: YamlToken.Data, seqIndent: number, children: CstNode[], entryIndent: number): (state: ParserState) => boolean
} = dual(
  5,
  (state: ParserState, token: YamlToken.Data, seqIndent: number, children: CstNode[], entryIndent: number): boolean => {
    if (YamlTokenKind.is["block-map-key"](token.kind)) {
      children.push(...parseExplicitKeyIndicator(state, entryIndent))
      return true
    }
    if (YamlTokenKind.is["block-map-value"](token.kind)) {
      const explicitKey = hasOpenExplicitKey(children)
      children.push(consumeLeafToken(state))
      children.push(...parseBlockValue(state, explicitKey ? entryIndent : seqIndent, explicitKey))
      return true
    }
    if (!isDeeperValueMarker(state, token, children)) return false
    skipScopeMarker(state)
    return true
  }
)

// decision: block-collection-scopes
const parseImplicitMapToken: {
  (state: ParserState, token: YamlToken.Data, seqIndent: number, children: CstNode[], entryIndent: number): number
  (token: YamlToken.Data, seqIndent: number, children: CstNode[], entryIndent: number): (state: ParserState) => number
} = dual(
  5,
  (state: ParserState, token: YamlToken.Data, seqIndent: number, children: CstNode[], entryIndent: number): number => {
    if (HashSet.has(contentKinds, token.kind) && !isBlockScalarToken(state)) {
      children.push(consumeLeafToken(state))
      return entryIndent < 0 ? token.column : entryIndent
    }
    if (isTrivia(token)) {
      children.push(...consumeTrivia(state))
      return entryIndent
    }
    if (parseImplicitMapIndicator(state, token, seqIndent, children, entryIndent)) return entryIndent
    O.map(parseImplicitMapNode(state, token, entryIndent, children), (node) => children.push(node))
    return entryIndent
  }
)

const parseImplicitBlockMappingInner: {
  (state: ParserState, seqIndent: number): CstNode
  (seqIndent: number): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, seqIndent: number): CstNode => {
  const children: CstNode[] = []
  let entryIndent = -1

  while (
    !atEnd(state) &&
    !implicitMapStops(state, peek(state), seqIndent, A.isReadonlyArrayNonEmpty(children), entryIndent)
  ) {
    entryIndent = parseImplicitMapToken(state, peek(state), seqIndent, children, entryIndent)
  }

  return makeContainerNode("block-map", children, state.text)
})

// decision: document-comment-scopes
const isPrologueTrivia: {
  (state: ParserState, token: YamlToken.Data): boolean
  (token: YamlToken.Data): (state: ParserState) => boolean
} = dual(2, (state: ParserState, token: YamlToken.Data): boolean => {
  if (!isTrivia(token)) return false
  if (!YamlTokenKind.is.comment(token.kind)) return true
  const nextNonTrivia = findNextNonTrivia(state)
  return YamlTokenKind.is.directive(nextNonTrivia?.kind) || YamlTokenKind.is["document-start"](nextNonTrivia?.kind)
})

const parseDocumentPrologue: {
  (state: ParserState, children: CstNode[]): void
  (children: CstNode[]): (state: ParserState) => void
} = dual(2, (state: ParserState, children: CstNode[]): void => {
  while (!atEnd(state)) {
    const token = peek(state)
    if (YamlTokenKind.is.directive(token.kind) || YamlTokenKind.is["byte-order-mark"](token.kind))
      children.push(consumeLeafToken(state))
    else if (isPrologueTrivia(state, token)) children.push(...consumeTrivia(state))
    else break
  }
  if (!atEnd(state) && YamlTokenKind.is["document-start"](peek(state).kind)) {
    children.push(consumeLeafToken(state))
  }
})

const parseDocumentEnd: {
  (state: ParserState, children: CstNode[]): void
  (children: CstNode[]): (state: ParserState) => void
} = dual(2, (state: ParserState, children: CstNode[]): void => {
  children.push(consumeLeafToken(state))
  while (!atEnd(state) && isTrivia(peek(state))) {
    children.push(...consumeTrivia(state))
  }
})

function parseDocument(state: ParserState): ContainerNode {
  const children: CstNode[] = []
  parseDocumentPrologue(state, children)

  while (!atEnd(state) && !YamlTokenKind.is["document-start"](peek(state).kind)) {
    const token = peek(state)
    if (YamlTokenKind.is["document-end"](token.kind)) {
      parseDocumentEnd(state, children)
      break
    }
    if (isTrivia(token)) children.push(...consumeTrivia(state))
    else children.push(parseBlockNode(state, token))
  }

  return makeContainerNode("document", children, state.text)
}

function findNextNonTrivia(state: ParserState): YamlToken.Data | undefined {
  for (let i = state.pos; i < state.tokens.length; i++) {
    const t = A.getUnsafe(state.tokens, i)
    if (!isTrivia(t)) return t
  }
  return undefined
}

const parseDocuments: {
  (tokens: ReadonlyArray<YamlToken.Data>, text: string): CstNode[]
  (text: string): (tokens: ReadonlyArray<YamlToken.Data>) => CstNode[]
} = dual(2, (tokens: ReadonlyArray<YamlToken.Data>, text: string): CstNode[] => {
  const state: ParserState = ParserState.make({ tokens, text, pos: 0, depth: 0 })
  const documents: CstNode[] = []

  if (atEnd(state)) {
    return [{ type: "document", source: "", offset: 0, length: 0, children: [] }]
  }

  while (!atEnd(state)) {
    const doc = parseDocument(state)

    const docChildren = doc.children
    const hasDocStart = A.some(docChildren, (c) => CstNodeType.is.whitespace(c.type) && c.source === "---")
    const hasContent = A.some(
      docChildren,
      (c) =>
        !CstNodeType.is.whitespace(c.type) &&
        !CstNodeType.is.newline(c.type) &&
        !CstNodeType.is.comment(c.type) &&
        !CstNodeType.is.error(c.type)
    )
    if (hasDocStart || hasContent || A.isReadonlyArrayEmpty(documents)) {
      documents.push(doc)
    }
  }

  return documents
})

/**
 * Parses YAML source text and collects all CST document nodes into an array.
 *
 * **Details**
 *
 * Each CST node preserves every character of the original input, including
 * whitespace, comments, and structural indicators. No value interpretation
 * occurs at this stage — `true` is still the string `"true"`.
 *
 * **Example** (Inspect an uninterpreted scalar)
 *
 * ```ts
 * import { parseCSTAll } from "./cstParser.ts"
 *
 * const documents = parseCSTAll("true")
 * console.log(documents.length) // 1
 * console.log(documents[0]?.children?.[0]?.type) // flow-scalar
 * console.log(documents[0]?.children?.[0]?.source) // true
 * ```
 *
 * @category parsing
 */
export function parseCSTAll(text: string): ReadonlyArray<CstNode> {
  return parseDocuments(lexAll(text), text)
}
