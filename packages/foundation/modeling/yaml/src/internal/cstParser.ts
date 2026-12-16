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
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CstNode, childrenOf } from "./cst.ts"
import { CstNodeType } from "./cst.ts"
import { $I } from "./identity.ts"
import { lexAll } from "./lexer.ts"
import { YamlToken, YamlTokenKind, flowDepthDelta } from "./token.ts"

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
  return CstNode.make({
    type: "Error",
    source: token.value,
    offset: token.offset,
    length: token.length
  })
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
    YamlTokenKind.is.Whitespace(token.kind) ||
    YamlTokenKind.is.Newline(token.kind) ||
    YamlTokenKind.is.Comment(token.kind)
  )
}

function isDocumentBoundary(token: YamlToken.Data): boolean {
  return YamlTokenKind.is.DocumentStart(token.kind) || YamlTokenKind.is.DocumentEnd(token.kind)
}

const makeContainerNode: {
  (type: CstNodeType, children: CstNode[], text: string): CstNode
  (children: CstNode[], text: string): (type: CstNodeType) => CstNode
} = dual(3, (type: CstNodeType, children: CstNode[], text: string): CstNode => {
  if (A.isReadonlyArrayEmpty(children)) {
    return CstNode.make({ type, source: "", offset: 0, length: 0, children })
  }
  const first = A.getUnsafe(children, 0)
  const last = A.getUnsafe(children, children.length - 1)
  const offset = first.offset
  const end = last.offset + last.length
  const source = Str.slice(offset, end)(text)
  return CstNode.make({ type, source, offset, length: end - offset, children })
})

const makeLeafNode: {
  (type: CstNodeType, token: YamlToken.Data, text: string): CstNode
  (token: YamlToken.Data, text: string): (type: CstNodeType) => CstNode
} = dual(3, (type: CstNodeType, token: YamlToken.Data, text: string): CstNode =>
  CstNode.make({
    type,
    source: Str.slice(token.offset, token.offset + token.length)(text),
    offset: token.offset,
    length: token.length
  })
)

function consumeTrivia(state: ParserState): CstNode[] {
  const nodes: CstNode[] = []
  while (!atEnd(state)) {
    const token = peek(state)
    if (!isTrivia(token)) break
    advance(state)
    if (YamlTokenKind.is.Comment(token.kind)) {
      nodes.push(makeLeafNode("Comment", token, state.text))
    } else if (YamlTokenKind.is.Newline(token.kind)) {
      nodes.push(makeLeafNode("Newline", token, state.text))
    } else {
      nodes.push(makeLeafNode("Whitespace", token, state.text))
    }
  }
  return nodes
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-punctuation-leaves-as-whitespace.md
const leafNodeTypes: R.ReadonlyRecord<YamlTokenKind, CstNodeType> = {
  Whitespace: "Whitespace",
  Newline: "Newline",
  Comment: "Comment",
  Scalar: "FlowScalar",
  Anchor: "Anchor",
  Alias: "Alias",
  Tag: "Tag",
  Directive: "Directive",
  FlowSeparator: "Whitespace",
  BlockMapValue: "Whitespace",
  BlockMapKey: "Whitespace",
  BlockSeqEntry: "Whitespace",
  DocumentStart: "Whitespace",
  DocumentEnd: "Whitespace",
  FlowMapStart: "Whitespace",
  FlowMapEnd: "Whitespace",
  FlowSeqStart: "Whitespace",
  FlowSeqEnd: "Whitespace",
  BlockMapStart: "Whitespace",
  BlockSeqStart: "Whitespace",
  ByteOrderMark: "Whitespace",
  Error: "Error"
}

function consumeLeafToken(state: ParserState): CstNode {
  const token = peek(state)
  advance(state)

  return makeLeafNode(leafNodeTypes[token.kind], token, state.text)
}

function parseFlowMapping(state: ParserState): CstNode {
  return parseFlowCollection(state, "FlowMapEnd", "FlowMap")
}

function parseFlowSequence(state: ParserState): CstNode {
  return parseFlowCollection(state, "FlowSeqEnd", "FlowSeq")
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-punctuation-leaves-as-whitespace.md
const parseFlowCollection: {
  (endKind: "FlowMapEnd" | "FlowSeqEnd", type: "FlowMap" | "FlowSeq"): (state: ParserState) => CstNode
  (state: ParserState, endKind: "FlowMapEnd" | "FlowSeqEnd", type: "FlowMap" | "FlowSeq"): CstNode
} = dual(3, (state: ParserState, endKind: "FlowMapEnd" | "FlowSeqEnd", type: "FlowMap" | "FlowSeq"): CstNode =>
  nested(state, () => {
    const children: CstNode[] = []
    const open = advance(state)
    children.push(makeLeafNode("Whitespace", open, state.text))

    while (!atEnd(state)) {
      const token = peek(state)
      if (token.kind === endKind) {
        const close = advance(state)
        children.push(makeLeafNode("Whitespace", close, state.text))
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
  if (kind === "FlowMapStart") return parseFlowMapping(state)
  if (kind === "FlowSeqStart") return parseFlowSequence(state)
  return consumeLeafToken(state)
})

function parseBlockScalar(state: ParserState): CstNode {
  return makeLeafNode("BlockScalar", advance(state), state.text)
}

function isBlockScalarToken(state: ParserState): boolean {
  return isBlockScalarAt(peek(state), state.text)
}

const isBlockScalarAt: {
  (token: YamlToken.Data | undefined, text: string): boolean
  (text: string): (token: YamlToken.Data | undefined) => boolean
} = dual(2, (token: YamlToken.Data | undefined, text: string): boolean => {
  if (!YamlTokenKind.is.Scalar(token?.kind)) return false
  const ch = text[token.offset]
  return ch === "|" || ch === ">"
})

const contentKinds: HashSet.HashSet<YamlTokenKind> = HashSet.make<ReadonlyArray<YamlTokenKind>>(
  "Scalar",
  "Anchor",
  "Alias",
  "Tag"
)

const inlineValueKinds: HashSet.HashSet<YamlTokenKind> = HashSet.union(
  contentKinds,
  HashSet.make<ReadonlyArray<YamlTokenKind>>("Whitespace")
)

const blockMapEntryKinds: HashSet.HashSet<YamlTokenKind> = HashSet.union(
  contentKinds,
  HashSet.make<ReadonlyArray<YamlTokenKind>>("BlockMapKey", "BlockMapValue")
)

const seqEntryIndentedKinds: HashSet.HashSet<YamlTokenKind> = HashSet.union(
  blockMapEntryKinds,
  HashSet.make<ReadonlyArray<YamlTokenKind>>("BlockSeqEntry", "BlockSeqStart", "BlockMapStart")
)

const seqEntryAnyColumnKinds: HashSet.HashSet<YamlTokenKind> = HashSet.make<ReadonlyArray<YamlTokenKind>>(
  "Whitespace",
  "Newline",
  "Comment",
  "FlowMapStart",
  "FlowSeqStart"
)

const valueSepSkippedTypes: HashSet.HashSet<CstNodeType> = HashSet.make<ReadonlyArray<CstNodeType>>(
  "Whitespace",
  "Newline",
  "Comment",
  "Anchor",
  "Tag"
)

function isValueSepNode(c: CstNode): boolean {
  return CstNodeType.is.Whitespace(c.type) && c.source === ":"
}

function isKeyIndicatorNode(c: CstNode): boolean {
  return CstNodeType.is.Whitespace(c.type) && c.source === "?"
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-explicit-key-value-forms.md
function hasOpenExplicitKey(children: readonly CstNode[]): boolean {
  const last = A.findLast(children, (c) => isValueSepNode(c) || isKeyIndicatorNode(c))
  return O.isSome(last) && isKeyIndicatorNode(last.value)
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-block-collection-scopes.md
const isDeeperValueMarker: {
  (state: ParserState, token: YamlToken.Data, children: readonly CstNode[]): boolean
  (token: YamlToken.Data, children: readonly CstNode[]): (state: ParserState) => boolean
} = dual(3, (state: ParserState, token: YamlToken.Data, children: readonly CstNode[]): boolean => {
  if (!YamlTokenKind.is.BlockMapStart(token.kind) || !YamlTokenKind.is.BlockMapValue(state.tokens[state.pos + 1]?.kind))
    return false
  const last = A.findLast(children, (c) => isKeyIndicatorNode(c) || !HashSet.has(valueSepSkippedTypes, c.type))
  return hasOpenExplicitKey(children) && O.isSome(last) && !isKeyIndicatorNode(last.value)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-column-decided-block-ends.md
function lastNonTriviaIsValueSep(children: readonly CstNode[]): boolean {
  const last = A.findLast(children, (c) => isValueSepNode(c) || !HashSet.has(valueSepSkippedTypes, c.type))
  return O.isSome(last) && isValueSepNode(last.value)
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-block-collection-scopes.md
function findFirstSeqEntryColumn(state: ParserState): number {
  const entryIndex = state.pos + (YamlTokenKind.is.BlockSeqStart(peek(state).kind) ? 1 : 0)
  return A.getUnsafe(state.tokens, entryIndex).column
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-block-collection-scopes.md
function skipScopeMarker(state: ParserState): O.Option<CstNode> {
  advance(state)
  return O.none()
}

const parseBlockNode: {
  (state: ParserState, token: YamlToken.Data): CstNode
  (token: YamlToken.Data): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, token: YamlToken.Data): CstNode => {
  if (YamlTokenKind.is.BlockMapStart(token.kind)) return parseBlockMapping(state, token.column)
  if (YamlTokenKind.is.BlockSeqStart(token.kind)) return parseBlockSequence(state, token.column)
  return isBlockScalarToken(state) ? parseBlockScalar(state) : parseFlowOrLeaf(state, token.kind)
})

const parseBlockMapping: {
  (state: ParserState, indent: number): CstNode
  (indent: number): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, indent: number): CstNode => nested(state, () => parseBlockMappingInner(state, indent)))

type BlockMapStopRule = {
  (token: YamlToken.Data, indent: number, children: readonly CstNode[], sawExplicitKey: boolean): boolean
  (indent: number, children: readonly CstNode[], sawExplicitKey: boolean): (token: YamlToken.Data) => boolean
}

const blockMapStopRule = (
  body: (token: YamlToken.Data, indent: number, children: readonly CstNode[], sawExplicitKey: boolean) => boolean
): BlockMapStopRule => dual(4, body)

const seqStartStopsBlockMap: BlockMapStopRule = blockMapStopRule(
  (token, indent, children, sawExplicitKey) =>
    token.column <= indent &&
    A.isReadonlyArrayNonEmpty(children) &&
    !lastNonTriviaIsValueSep(children) &&
    !sawExplicitKey
)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-column-decided-block-ends.md
const blockMapSeqStops: BlockMapStopRule = blockMapStopRule((token, indent, children, sawExplicitKey) => {
  if (YamlTokenKind.is.BlockSeqStart(token.kind)) return seqStartStopsBlockMap(token, indent, children, sawExplicitKey)
  if (!YamlTokenKind.is.BlockSeqEntry(token.kind) || token.column > indent) return false
  return token.column < indent || !lastNonTriviaIsValueSep(children)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-column-decided-block-ends.md
const blockMapStops: BlockMapStopRule = blockMapStopRule((token, indent, children, sawExplicitKey) => {
  if (isDocumentBoundary(token)) return true
  if (HashSet.has(blockMapEntryKinds, token.kind)) return token.column < indent && A.isReadonlyArrayNonEmpty(children)
  if (YamlTokenKind.is.BlockMapStart(token.kind)) return token.column < indent
  return blockMapSeqStops(token, indent, children, sawExplicitKey)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-column-decided-block-ends.md
const parseCompactSeqValue: {
  (state: ParserState, indent: number): CstNode
  (indent: number): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, indent: number): CstNode => {
  const seqChildren: CstNode[] = []
  while (!atEnd(state) && YamlTokenKind.is.BlockSeqEntry(peek(state).kind) && peek(state).column === indent) {
    seqChildren.push(...consumeTrivia(state))
    seqChildren.push(consumeLeafToken(state))
    seqChildren.push(...parseSequenceEntryContent(state, indent))
  }
  return makeContainerNode("BlockSeq", seqChildren, state.text)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-block-collection-scopes.md
// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-explicit-key-value-forms.md
const parseBlockMapNode: {
  (state: ParserState, token: YamlToken.Data, indent: number, sawExplicitKey: boolean): O.Option<CstNode>
  (token: YamlToken.Data, indent: number, sawExplicitKey: boolean): (state: ParserState) => O.Option<CstNode>
} = dual(4, (state: ParserState, token: YamlToken.Data, indent: number, sawExplicitKey: boolean): O.Option<CstNode> => {
  if (YamlTokenKind.is.BlockMapStart(token.kind) && token.column <= indent) return skipScopeMarker(state)
  if (YamlTokenKind.is.BlockSeqStart(token.kind) && sawExplicitKey) {
    return O.some(parseBlockSequence(state, findFirstSeqEntryColumn(state)))
  }
  if (!YamlTokenKind.is.BlockSeqEntry(token.kind)) return O.some(parseBlockNode(state, token))
  return O.some(parseSeqEntryInBlockMap({ state, token, indent, sawExplicitKey }))
})

const parseSeqEntryInBlockMap = ({
  state,
  token,
  indent,
  sawExplicitKey
}: {
  readonly state: ParserState
  readonly token: YamlToken.Data
  readonly indent: number
  readonly sawExplicitKey: boolean
}): CstNode => {
  if (token.column === indent) return parseCompactSeqValue(state, indent)
  return sawExplicitKey ? parseBlockSequence(state, token.column) : consumeLeafToken(state)
}

function startsCompactMappingKey(state: ParserState): boolean {
  if (atEnd(state)) return false
  const { kind } = peek(state)
  if (kind === "BlockMapValue") return true
  const startsNode = HashSet.has(contentKinds, kind) || kind === "FlowMapStart" || kind === "FlowSeqStart"
  return startsNode && !isBlockScalarToken(state) && hasImplicitMapAhead(state)
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-explicit-key-value-forms.md
const parseExplicitKeyIndicator: {
  (state: ParserState, indent: number): CstNode[]
  (indent: number): (state: ParserState) => CstNode[]
} = dual(2, (state: ParserState, indent: number): CstNode[] => {
  const nodes = [consumeLeafToken(state)]
  while (!atEnd(state) && YamlTokenKind.is.Whitespace(peek(state).kind)) nodes.push(consumeLeafToken(state))
  return startsCompactMappingKey(state) ? [...nodes, parseImplicitBlockMapping(state, indent)] : nodes
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-explicit-key-value-forms.md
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
    if (YamlTokenKind.is.BlockMapKey(token.kind)) {
      children.push(...parseExplicitKeyIndicator(state, indent))
      return true
    }
    if (YamlTokenKind.is.BlockMapValue(token.kind)) {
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

  return makeContainerNode("BlockMap", children, state.text)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-explicit-key-value-forms.md
const parseBlockValueEnd: {
  (state: ParserState, token: YamlToken.Data, parentIndent: number, explicitKey: boolean): O.Option<CstNode>
  (token: YamlToken.Data, parentIndent: number, explicitKey: boolean): (state: ParserState) => O.Option<CstNode>
} = dual(
  4,
  (state: ParserState, token: YamlToken.Data, parentIndent: number, explicitKey: boolean): O.Option<CstNode> => {
    if (YamlTokenKind.is.FlowMapStart(token.kind) || YamlTokenKind.is.FlowSeqStart(token.kind)) {
      return O.some(parseFlowOrLeaf(state, token.kind))
    }
    if (isBlockScalarToken(state)) return O.some(parseBlockScalar(state))
    if (!explicitKey) return O.none()
    return parseExplicitKeyValueEnd({ state, token, parentIndent })
  }
)

const parseExplicitKeyValueEnd = ({
  state,
  token,
  parentIndent
}: {
  readonly state: ParserState
  readonly token: YamlToken.Data
  readonly parentIndent: number
}): O.Option<CstNode> => {
  if (YamlTokenKind.is.BlockSeqStart(token.kind) || YamlTokenKind.is.BlockSeqEntry(token.kind)) {
    return O.some(parseBlockSequence(state, findFirstSeqEntryColumn(state)))
  }
  return YamlTokenKind.is.Scalar(token.kind) && hasImplicitMapAhead(state)
    ? O.some(parseImplicitBlockMapping(state, parentIndent))
    : O.none()
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-column-decided-block-ends.md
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

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-block-collection-scopes.md
// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-column-decided-block-ends.md
const parseBlockSequenceInner: {
  (state: ParserState, indent: number): CstNode
  (indent: number): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, indent: number): CstNode => {
  const children: CstNode[] = []

  const startToken = peek(state)
  if (YamlTokenKind.is.BlockSeqStart(startToken?.kind)) {
    advance(state)
  }

  while (!atEnd(state)) {
    const token = peek(state)
    if (YamlTokenKind.is.BlockSeqStart(token.kind)) {
      advance(state)
      continue
    }
    if (!YamlTokenKind.is.BlockSeqEntry(token.kind) || token.column !== indent) break
    children.push(consumeLeafToken(state))
    children.push(...parseSequenceEntryContent(state, indent))
  }

  return makeContainerNode("BlockSeq", children, state.text)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-column-decided-block-ends.md
const implicitMapVerdict: {
  (t: YamlToken.Data, text: string): O.Option<boolean>
  (text: string): (t: YamlToken.Data) => O.Option<boolean>
} = dual(2, (t: YamlToken.Data, text: string): O.Option<boolean> => {
  if (YamlTokenKind.is.Newline(t.kind) || isBlockScalarAt(t, text)) return O.some(false)
  return YamlTokenKind.is.BlockMapValue(t.kind) ? O.some(true) : O.none()
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-column-decided-block-ends.md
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

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-column-decided-block-ends.md
const seqEntryContentStops: {
  (state: ParserState, token: YamlToken.Data, seqIndent: number): boolean
  (token: YamlToken.Data, seqIndent: number): (state: ParserState) => boolean
} = dual(3, (state: ParserState, token: YamlToken.Data, seqIndent: number): boolean => {
  if (isDocumentBoundary(token)) return true
  if (HashSet.has(seqEntryIndentedKinds, token.kind)) return token.column <= seqIndent && !isBlockScalarToken(state)
  return !HashSet.has(seqEntryAnyColumnKinds, token.kind)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-block-collection-scopes.md
const entryIsImplicitMap: {
  (state: ParserState, seqIndent: number): boolean
  (seqIndent: number): (state: ParserState) => boolean
} = dual(2, (state: ParserState, seqIndent: number): boolean => {
  const nextToken = findNextNonTrivia(state)
  const nestedSeqFirst = YamlTokenKind.is.BlockSeqEntry(nextToken?.kind) && nextToken.column > seqIndent
  return !nestedSeqFirst && !YamlTokenKind.is.BlockMapStart(nextToken?.kind) && hasImplicitMapAhead(state)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-block-collection-scopes.md
const parseSequenceEntryContent: {
  (state: ParserState, seqIndent: number): CstNode[]
  (seqIndent: number): (state: ParserState) => CstNode[]
} = dual(2, (state: ParserState, seqIndent: number): CstNode[] => {
  if (entryIsImplicitMap(state, seqIndent)) return [parseImplicitBlockMapping(state, seqIndent)]

  const nodes: CstNode[] = []
  while (!atEnd(state) && !seqEntryContentStops(state, peek(state), seqIndent)) {
    const token = peek(state)
    if (isTrivia(token)) nodes.push(...consumeTrivia(state))
    else if (YamlTokenKind.is.BlockSeqEntry(token.kind)) nodes.push(parseBlockSequence(state, token.column))
    else nodes.push(parseBlockNode(state, token))
  }
  return nodes
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-block-collection-scopes.md
const parseImplicitBlockMapping: {
  (state: ParserState, seqIndent: number): CstNode
  (seqIndent: number): (state: ParserState) => CstNode
} = dual(2, (state: ParserState, seqIndent: number): CstNode =>
  nested(state, () => parseImplicitBlockMappingInner(state, seqIndent))
)

const implicitMapEntryKinds: HashSet.HashSet<YamlTokenKind> = HashSet.make<ReadonlyArray<YamlTokenKind>>(
  "BlockSeqEntry",
  "BlockMapKey"
)

const implicitMapValueKinds: HashSet.HashSet<YamlTokenKind> = HashSet.make<ReadonlyArray<YamlTokenKind>>(
  "BlockMapValue",
  "BlockSeqStart"
)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-column-decided-block-ends.md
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
    if (HashSet.has(implicitMapEntryKinds, token.kind)) return true
    if (HashSet.has(implicitMapValueKinds, token.kind)) return hasChildren
    return entryIndent >= 0 && HashSet.has(contentKinds, token.kind) && !isBlockScalarToken(state)
  }
)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-block-collection-scopes.md
const parseImplicitMapNode: {
  (state: ParserState, token: YamlToken.Data, entryIndent: number, children: readonly CstNode[]): O.Option<CstNode>
  (token: YamlToken.Data, entryIndent: number, children: readonly CstNode[]): (state: ParserState) => O.Option<CstNode>
} = dual(
  4,
  (state: ParserState, token: YamlToken.Data, entryIndent: number, children: readonly CstNode[]): O.Option<CstNode> => {
    if (YamlTokenKind.is.BlockMapStart(token.kind) && entryIndent >= 0 && token.column <= entryIndent) {
      return skipScopeMarker(state)
    }
    if (
      YamlTokenKind.is.BlockSeqEntry(token.kind) &&
      token.column === entryIndent &&
      lastNonTriviaIsValueSep(children)
    ) {
      return O.some(parseCompactSeqValue(state, entryIndent))
    }
    return O.some(parseBlockNode(state, token))
  }
)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-explicit-key-value-forms.md
const parseImplicitMapIndicator: {
  (state: ParserState, token: YamlToken.Data, seqIndent: number, children: CstNode[], entryIndent: number): boolean
  (token: YamlToken.Data, seqIndent: number, children: CstNode[], entryIndent: number): (state: ParserState) => boolean
} = dual(
  5,
  (state: ParserState, token: YamlToken.Data, seqIndent: number, children: CstNode[], entryIndent: number): boolean => {
    if (YamlTokenKind.is.BlockMapKey(token.kind)) {
      children.push(...parseExplicitKeyIndicator(state, entryIndent))
      return true
    }
    if (YamlTokenKind.is.BlockMapValue(token.kind)) {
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

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-block-collection-scopes.md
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

  return makeContainerNode("BlockMap", children, state.text)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-document-comment-scopes.md
const isPrologueTrivia: {
  (state: ParserState, token: YamlToken.Data): boolean
  (token: YamlToken.Data): (state: ParserState) => boolean
} = dual(2, (state: ParserState, token: YamlToken.Data): boolean => {
  if (!isTrivia(token)) return false
  if (!YamlTokenKind.is.Comment(token.kind)) return true
  const nextNonTrivia = findNextNonTrivia(state)
  return YamlTokenKind.is.Directive(nextNonTrivia?.kind) || YamlTokenKind.is.DocumentStart(nextNonTrivia?.kind)
})

const parseDocumentPrologue: {
  (state: ParserState, children: CstNode[]): void
  (children: CstNode[]): (state: ParserState) => void
} = dual(2, (state: ParserState, children: CstNode[]): void => {
  while (!atEnd(state)) {
    const token = peek(state)
    if (YamlTokenKind.is.Directive(token.kind) || YamlTokenKind.is.ByteOrderMark(token.kind))
      children.push(consumeLeafToken(state))
    else if (isPrologueTrivia(state, token)) children.push(...consumeTrivia(state))
    else break
  }
  if (!atEnd(state) && YamlTokenKind.is.DocumentStart(peek(state).kind)) {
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

function parseDocument(state: ParserState): CstNode {
  const children: CstNode[] = []
  parseDocumentPrologue(state, children)

  while (!atEnd(state) && !YamlTokenKind.is.DocumentStart(peek(state).kind)) {
    const token = peek(state)
    if (YamlTokenKind.is.DocumentEnd(token.kind)) {
      parseDocumentEnd(state, children)
      break
    }
    if (isTrivia(token)) children.push(...consumeTrivia(state))
    else children.push(parseBlockNode(state, token))
  }

  return makeContainerNode("Document", children, state.text)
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
    return [CstNode.make({ type: "Document", source: "", offset: 0, length: 0, children: [] })]
  }

  while (!atEnd(state)) {
    const doc = parseDocument(state)

    const docChildren = childrenOf(doc)
    const hasDocStart = A.some(docChildren, (c) => CstNodeType.is.Whitespace(c.type) && c.source === "---")
    const hasContent = A.some(
      docChildren,
      (c) =>
        !CstNodeType.is.Whitespace(c.type) &&
        !CstNodeType.is.Newline(c.type) &&
        !CstNodeType.is.Comment(c.type) &&
        !CstNodeType.is.Error(c.type)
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
 * documents.length // => 1
 * documents[0]?.children?.[0]?.type // => "FlowScalar"
 * documents[0]?.children?.[0]?.source // => "true"
 * ```
 *
 * @category converting
 */
export function parseCSTAll(text: string): ReadonlyArray<CstNode> {
  return parseDocuments(lexAll(text), text)
}
