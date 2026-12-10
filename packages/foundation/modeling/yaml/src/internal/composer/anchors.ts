/**
 * Records anchors as the composer meets them and resolves aliases against them. An alias resolves only to an anchor defined before it in the same document.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { YamlNode } from "../../YamlNode.ts"
import { YamlAlias, YamlMap, YamlScalar, YamlSeq } from "../../YamlNode.ts"
import { RawDiagnostic } from "../../YamlRawDocument.schema.ts"
import type { CstNode } from "../cst.ts"
import type { ComposerState, NodeMeta } from "./state.ts"

const isScalar = S.is(YamlScalar)
const isMap = S.is(YamlMap)
const isSeq = S.is(YamlSeq)

/**
 * Reject pending node properties on an alias (YAML 1.2 §7.1).
 *
 * **Details**
 *
 * Aliases refer to existing nodes and cannot carry their own anchors or tags.
 * Tags record `UnexpectedToken` at their property span; recovery keeps the alias node.
 *
 * Uses `DuplicateAnchor` error code as a pragmatic reuse — semantically this is
 * "anchor on alias" rather than "same anchor name defined twice", but adding a
 * dedicated `AnchorOnAlias` code would be a public API change. The error message
 * distinguishes the two cases for consumers inspecting the message text.
 *
 * **Example** (Reject an anchor attached to an alias)
 *
 * ```ts
 * import { CstNode } from "../cst.ts"
 * import { ParseOptionsInput } from "../options.ts"
 * import { checkAnchorOnAlias } from "./anchors.ts"
 * import { createState, NodeMeta } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("*name", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * checkAnchorOnAlias(NodeMeta.make({ anchor: "other" }), CstNode.make({ type: "Alias", source: "*name", offset: 0, length: 5 }), state)
 * state.errors.items()[0]?.message // => "Anchor &other cannot be applied to alias *name"
 * ```
 *
 * @category predicates
 */
export function checkAnchorOnAlias(
  ...[pendingMeta, cst, state]: [pendingMeta: NodeMeta, cst: CstNode, state: ComposerState]
): void {
  if (P.isNotUndefined(pendingMeta.tag)) {
    state.errors.push(
      RawDiagnostic.make({
        code: "UnexpectedToken",
        message: `Tag ${pendingMeta.tag} cannot be applied to alias *${getAliasName(cst, state.text)}`,
        offset: P.isUndefined(pendingMeta.tagSpan) ? cst.offset : pendingMeta.tagSpan.offset,
        length: P.isUndefined(pendingMeta.tagSpan) ? cst.length : pendingMeta.tagSpan.length
      })
    )
  }
  if (P.isNotUndefined(pendingMeta.anchor)) {
    state.errors.push(
      RawDiagnostic.make({
        code: "DuplicateAnchor",
        message: `Anchor &${pendingMeta.anchor} cannot be applied to alias *${getAliasName(cst, state.text)}`,
        offset: cst.offset,
        length: cst.length
      })
    )
  }
}

/**
 * Constructs an alias node while recording undefined references or an exceeded alias limit.
 *
 * **Details**
 *
 * Only defined aliases count toward the limit. Existence is checked first so an
 * undefined reference produces the more specific diagnostic. A node is returned
 * even when a diagnostic is recorded.
 *
 * **Example** (Report an undefined alias)
 *
 * ```ts
 * import { CstNode } from "../cst.ts"
 * import { ParseOptionsInput } from "../options.ts"
 * import * as MutableRef from "effect/MutableRef"
 * import { makeAlias } from "./anchors.ts"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("*missing", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const alias = makeAlias(CstNode.make({ type: "Alias", source: "*missing", offset: 0, length: 8 }), state)
 * alias.name // => "missing"
 * state.errors.items()[0]?.code // => "UndefinedAlias"
 * MutableRef.get(state.aliasCount) // => 0
 * ```
 *
 * @category constructors
 */
export function makeAlias(...[cst, state]: [cst: CstNode, state: ComposerState]): YamlAlias {
  const name = getAliasName(cst, state.text)

  if (!MutableHashMap.has(state.anchors, name)) {
    state.errors.push(
      RawDiagnostic.make({
        code: "UndefinedAlias",
        message: `Undefined alias: *${name}`,
        offset: cst.offset,
        length: cst.length
      })
    )
  } else {
    if (MutableRef.incrementAndGet(state.aliasCount) > state.options.maxAliasCount) {
      state.errors.push(
        RawDiagnostic.make({
          code: "AliasCountExceeded",
          message: `Alias count exceeded maximum of ${state.options.maxAliasCount}`,
          offset: cst.offset,
          length: cst.length
        })
      )
    }
  }

  return YamlAlias.make({ name, offset: cst.offset, length: cst.length })
}

/**
 * Registers a node under an anchor name and warns when replacing an existing registration.
 *
 * **Details**
 *
 * The latest node replaces the previous registration even when a duplicate warning
 * is added. This updates the state map; it does not attach an anchor field to the node.
 *
 * **Example** (Warn when reusing an anchor name)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { registerAnchor } from "./anchors.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("&name hello", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const node = YamlScalar.make({ value: "hello", style: "plain", offset: 6, length: 5 })
 * registerAnchor(node, "name", state, 0)
 * registerAnchor(node, "name", state, 0)
 * state.warnings.items()[0]?.code // => "DuplicateAnchor"
 * ```
 *
 * @category getters
 */
export function registerAnchor(
  ...[node, anchor, state, offset]: [node: YamlNode, anchor: string, state: ComposerState, offset: number]
): void {
  if (MutableHashMap.has(state.anchors, anchor)) {
    state.warnings.push(
      RawDiagnostic.make({
        code: "DuplicateAnchor",
        message: `Duplicate anchor: &${anchor}`,
        offset,
        length: anchor.length + 1
      })
    )
  }
  MutableHashMap.set(state.anchors, anchor, node)
}

/**
 * Registers `node` under the pending metadata's anchor, when it carries a
 * non-empty one.
 *
 * **Example** (Register an anchored collection)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { registerMetaAnchor } from "./anchors.ts"
 * import { createState, NodeMeta } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 * import { YamlSeq } from "@beep/yaml/YamlNode"
 * import * as MutableHashMap from "effect/MutableHashMap"
 *
 * const state = createState("&s []", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const seq = YamlSeq.make({ items: [], style: "flow", offset: 3, length: 2 })
 * registerMetaAnchor(seq, NodeMeta.make({ anchor: "s" }), state, 0)
 * MutableHashMap.has(state.anchors, "s") // => true
 * ```
 *
 * @category getters
 */
export function registerMetaAnchor(
  ...[node, meta, state, offset]: [node: YamlNode, meta: NodeMeta | undefined, state: ComposerState, offset: number]
): void {
  if (P.isNotUndefined(meta?.anchor) && Str.isNonEmpty(meta.anchor)) registerAnchor(node, meta.anchor, state, offset)
}

/**
 * Reads the anchor name from source text after its sigil, falling back to the CST source.
 *
 * **Details**
 *
 * When the expected sigil is present at the CST offset, the name is scanned
 * independently of the CST length. Otherwise the CST source is returned unchanged.
 *
 * **Example** (Read an anchor name independently of span length)
 *
 * ```ts
 * import { CstNode } from "../cst.ts"
 * import { getAnchorName } from "./anchors.ts"
 *
 * getAnchorName(CstNode.make({ type: "Anchor", source: "&name", offset: 0, length: 1 }), "&name value") // => "name"
 * ```
 *
 * @category converting
 */
export function getAnchorName(...[cst, text]: [cst: CstNode, text: string]): string {
  const rawStart = text[cst.offset]
  if (rawStart === "&") {
    return scanName(text, cst.offset + 1)
  }
  return cst.source
}

/**
 * Reads the alias name from source text after its sigil, falling back to the CST source.
 *
 * **Details**
 *
 * When the expected sigil is present at the CST offset, the name is scanned
 * independently of the CST length. Otherwise the CST source is returned unchanged.
 *
 * **Example** (Read an alias name independently of span length)
 *
 * ```ts
 * import { CstNode } from "../cst.ts"
 * import { getAliasName } from "./anchors.ts"
 *
 * getAliasName(CstNode.make({ type: "Alias", source: "*name", offset: 0, length: 1 }), "*name value") // => "name"
 * ```
 *
 * @category converting
 */
export function getAliasName(...[cst, text]: [cst: CstNode, text: string]): string {
  const rawStart = text[cst.offset]
  if (rawStart === "*") {
    return scanName(text, cst.offset + 1)
  }
  return cst.source
}

const NAME_STOP_CHARS = " \t\n\r{}[],"

const isOutsideNsAnchorChar = (ch: string | undefined): boolean =>
  P.isUndefined(ch) || Str.includes(NAME_STOP_CHARS, ch)

/**
 * Scans an anchor or alias name from a source offset until whitespace or a flow indicator.
 *
 * **Details**
 *
 * The scan stops at spaces, tabs, line feeds, carriage returns, braces, brackets,
 * commas, or the end of the text. Start after the sigil to exclude it from the result.
 *
 * **Example** (Stop an anchor name at a flow delimiter)
 *
 * ```ts
 * import { scanName } from "./anchors.ts"
 *
 * scanName("&name, next", 1) // => "name"
 * ```
 *
 * @category converting
 */
export function scanName(...[text, start]: [text: string, start: number]): string {
  let end = start
  while (end < text.length) {
    if (isOutsideNsAnchorChar(text[end])) {
      break
    }
    end++
  }
  return Str.slice(start, end)(text)
}

/**
 * Build an anchor map by walking the AST, collecting nodes that have anchors.
 *
 * **Details**
 *
 * Used to resolve aliases when extracting plain JavaScript values from
 * parsed YAML documents.
 *
 * **Example** (Collect a scalar anchor for alias lookup)
 *
 * ```ts
 * import * as MutableHashMap from "effect/MutableHashMap"
 * import { buildAnchorMap } from "./anchors.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const node = YamlScalar.make({ value: "hello", style: "plain", anchor: "name", offset: 0, length: 5 })
 * const anchors = buildAnchorMap(node)
 * MutableHashMap.has(anchors, "name") // => true
 * ```
 *
 * @category getters
 */
export function buildAnchorMap(node: YamlNode | null): MutableHashMap.MutableHashMap<string, YamlNode> {
  const anchors = MutableHashMap.empty<string, YamlNode>()
  collectAnchors(node, anchors)
  return anchors
}

const collectAnchors: {
  (node: YamlNode | null, anchors: MutableHashMap.MutableHashMap<string, YamlNode>): void
  (anchors: MutableHashMap.MutableHashMap<string, YamlNode>): (node: YamlNode | null) => void
} = dual(2, (node: YamlNode | null, anchors: MutableHashMap.MutableHashMap<string, YamlNode>): void => {
  if (P.isNull(node) || !(isScalar(node) || isMap(node) || isSeq(node))) return
  if (P.isNotUndefined(node.anchor)) MutableHashMap.set(anchors, node.anchor, node)
  collectChildAnchors(node, anchors)
})

const collectChildAnchors: {
  (node: YamlNode, anchors: MutableHashMap.MutableHashMap<string, YamlNode>): void
  (anchors: MutableHashMap.MutableHashMap<string, YamlNode>): (node: YamlNode) => void
} = dual(2, (node: YamlNode, anchors: MutableHashMap.MutableHashMap<string, YamlNode>): void => {
  if (isMap(node)) {
    for (const pair of node.items) {
      collectAnchors(pair.key, anchors)
      collectAnchors(pair.value, anchors)
    }
  } else if (isSeq(node)) {
    for (const item of node.items) collectAnchors(item, anchors)
  }
})

/**
 * Extract a plain JavaScript value from a YAML AST node.
 *
 * **Details**
 *
 * Delegates to the
 * single implementation on the public node classes (`YamlNode.toValue`),
 * which resolves aliases through the optional anchor map with incremental
 * registration and handles `__proto__` keys as own data properties.
 *
 * **Example** (Resolve an alias through collected anchors)
 *
 * ```ts
 * import { buildAnchorMap, getNodeValue } from "./anchors.ts"
 * import { YamlAlias, YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const node = YamlScalar.make({ value: "hello", style: "plain", anchor: "name", offset: 0, length: 5 })
 * const alias = YamlAlias.make({ name: "name", offset: 6, length: 5 })
 * getNodeValue(alias, buildAnchorMap(node)) // => "hello"
 * getNodeValue(null) // => null
 * ```
 *
 * @category converting
 */
export function getNodeValue(
  ...[node, anchors]: [node: YamlNode | null, anchors?: MutableHashMap.MutableHashMap<string, YamlNode>]
): unknown {
  return P.isNull(node) ? null : node.toValue(anchors)
}
