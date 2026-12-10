/**
 * Resolves tag handles and verbatim tags against the document's `%TAG` directives. A handle with no directive for it is a diagnostic, never a silent fallback to the default prefix.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity, pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { RawDiagnostic, RawDirective } from "../../YamlRawDocument.schema.ts"
import type { CstNode } from "../cst.ts"
import { childrenOf } from "../cst.ts"
import { CstNodeType } from "../cst.ts"
import { parseCSTAll } from "../cstParser.ts"
import { trimmed } from "../text.ts"
import type { ComposerState, NodeMeta } from "./state.ts"

/**
 * The non-empty prefix a `%TAG` directive maps `handle` to.
 *
 * **Example** (Look up a declared handle)
 *
 * ```ts
 * import * as MutableHashMap from "effect/MutableHashMap"
 * import * as O from "effect/Option"
 * import { tagPrefixFor } from "./tags.ts"
 *
 * const tagMap = MutableHashMap.make(["!e!", "tag:example.com,2000:"], ["!x!", ""])
 * const prefix = tagPrefixFor(tagMap, "!e!")
 * O.getOrNull(prefix) // => "tag:example.com,2000:"
 * tagMap.pipe(tagPrefixFor("!x!"), O.isNone) // => true
 * ```
 *
 * @category parsing
 */
export const tagPrefixFor: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Look up a declared handle in a pipe)
   *
   * ```ts
   * import * as MutableHashMap from "effect/MutableHashMap"
   * import * as O from "effect/Option"
   * import { tagPrefixFor } from "./tags.ts"
   * import { pipe } from "effect/Function"
   *
   * const tagMap = MutableHashMap.make(["!e!", "tag:example.com,2000:"], ["!x!", ""])
   * pipe(tagMap, tagPrefixFor("!e!"), O.getOrNull) // => "tag:example.com,2000:"
   * tagMap.pipe(tagPrefixFor("!x!"), O.isNone) // => true
   * ```
   */
  (handle: string): (tagMap: MutableHashMap.MutableHashMap<string, string>) => O.Option<string>
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Look up a declared handle)
   *
   * ```ts
   * import * as MutableHashMap from "effect/MutableHashMap"
   * import * as O from "effect/Option"
   * import { tagPrefixFor } from "./tags.ts"
   *
   * const tagMap = MutableHashMap.make(["!e!", "tag:example.com,2000:"], ["!x!", ""])
   * const prefix = tagPrefixFor(tagMap, "!e!")
   * O.getOrNull(prefix) // => "tag:example.com,2000:"
   * tagMap.pipe(tagPrefixFor("!x!"), O.isNone) // => true
   * ```
   */
  (tagMap: MutableHashMap.MutableHashMap<string, string>, handle: string): O.Option<string>
} = dual(2, (tagMap: MutableHashMap.MutableHashMap<string, string>, handle: string): O.Option<string> =>
  tagMap.pipe(
    MutableHashMap.get(handle),
    O.filter((prefix) => Str.isNonEmpty(prefix))
  )
)

/**
 * Split a named-handle tag (`!name!suffix`) into its handle and suffix.
 *
 * **Example** (Split a named handle)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { splitNamedHandle } from "./tags.ts"
 *
 * O.getOrNull(splitNamedHandle("!e!widget")) // => ["!e!", "widget"]
 * ```
 *
 * @category parsing
 */
export const splitNamedHandle = (tag: string): O.Option<readonly [handle: string, suffix: string]> =>
  O.map(
    Str.match(/^(![\w-]*!)(.*)$/)(tag),
    (namedMatch) => [A.getUnsafe(namedMatch, 1), A.getUnsafe(namedMatch, 2)] as const
  )

/**
 * True for a primary-handle tag: `!suffix` with a non-empty suffix (not `!!`).
 *
 * **Example** (Classify primary-handle tags)
 *
 * ```ts
 * import { isPrimaryHandleTag } from "./tags.ts"
 *
 * isPrimaryHandleTag("!local") // => true
 * isPrimaryHandleTag("!!str") // => false
 * isPrimaryHandleTag("!") // => false
 * ```
 *
 * @category predicates
 */
export const isPrimaryHandleTag = (tag: string): boolean =>
  Str.startsWith("!")(tag) && tag.length > 1 && !Str.startsWith("!!")(tag)

/**
 * Resolves a tag shorthand using the document's `%TAG` directives.
 *
 * **Details**
 *
 * For example, with `%TAG !! tag:example.com,2000:app/`, the tag `!!int`
 * resolves to `tag:example.com,2000:app/int`.
 *
 * Returns the resolved tag URI, or the original tag if no directive matches.
 *
 * **Example** (Resolve a custom secondary tag)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import * as MutableHashMap from "effect/MutableHashMap"
 * import { resolveTagHandle } from "./tags.ts"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * MutableHashMap.set(state.tagMap, "!!", "tag:example.com,2000:app/")
 * resolveTagHandle("!!int", state) // => "tag:example.com,2000:app/int"
 * ```
 *
 * @category parsing
 */
export function resolveTagHandle(
  ...[tag, state, span]: [tag: string, state: ComposerState, span?: NodeMeta["tagSpan"]]
): string {
  const isVerbatimTag = Str.startsWith("!<")(tag) && Str.endsWith(">")(tag)
  if (isVerbatimTag) {
    return Str.slice(2, -1)(tag)
  }
  if (Str.startsWith("!!")(tag)) {
    const prefix = tagPrefixFor(state.tagMap, "!!")
    const decoded = decodeTagSuffix(Str.slice(2)(tag), tag, state, span)
    return O.match(prefix, {
      onNone: () => `${defaultSecondaryPrefix}${decoded}`,
      onSome: (declared) => `${declared}${decoded}`
    })
  }
  const named = splitNamedHandle(tag)
  if (O.isSome(named)) {
    const [handle, suffix] = named.value
    const prefix = tagPrefixFor(state.tagMap, handle)
    if (O.isSome(prefix)) return prefix.value + decodeTagSuffix(suffix, tag, state, span)
  }
  if (isPrimaryHandleTag(tag)) {
    const primaryPrefix = tagPrefixFor(state.tagMap, "!")
    const decoded = decodeTagSuffix(Str.slice(1)(tag), tag, state, span)
    return O.match(primaryPrefix, {
      onNone: () => `${localTagPrefix}${decoded}`,
      onSome: (declared) => `${declared}${decoded}`
    })
  }
  return tag
}

const tagNodesInDocumentOrder = (text: string): CstNode[] => {
  const tags: CstNode[] = []
  const stack = A.reverse(parseCSTAll(text))
  for (let node = stack.pop(); P.isNotUndefined(node); node = stack.pop()) {
    if (CstNodeType.is.Tag(node.type)) tags.push(node)
    for (const child of A.reverse(childrenOf(node))) stack.push(child)
  }
  return tags
}

const defaultSecondaryPrefix = "tag:yaml.org,2002:"
const localTagPrefix = "!"

const isUnflaggedTagOccurrence: {
  (node: CstNode, tag: string, state: ComposerState): boolean
  (tag: string, state: ComposerState): (node: CstNode) => boolean
} = dual(
  3,
  (node: CstNode, tag: string, state: ComposerState): boolean =>
    node.source === tag &&
    !A.some(state.errors.items(), (error) => error.code === "UnresolvedTag" && error.offset === node.offset)
)

const standaloneTagSpan: {
  (tag: string, state: ComposerState): O.Option<CstNode>
  (state: ComposerState): (tag: string) => O.Option<CstNode>
} = dual(2, (tag: string, state: ComposerState): O.Option<CstNode> => {
  const nodes = state.tagCstCache.pipe(
    MutableRef.get,
    O.match({
      onNone: () => {
        const found = tagNodesInDocumentOrder(state.text)
        MutableRef.set(state.tagCstCache, O.some(found))
        return found
      },
      onSome: identity
    })
  )
  return A.findFirst(nodes, (node) => isUnflaggedTagOccurrence(node, tag, state))
})

const decodeTagSuffix: {
  (tag: string, state: ComposerState, span?: NodeMeta["tagSpan"]): (suffix: string) => string
  (suffix: string, tag: string, state: ComposerState, span?: NodeMeta["tagSpan"]): string
} = dual(
  (args) => P.isString(args[1]),
  (suffix: string, tag: string, state: ComposerState, span?: NodeMeta["tagSpan"]): string =>
    Result.match(
      Result.try(() => decodeURIComponent(suffix)),
      {
        onSuccess: identity,
        onFailure: () => {
          const foundProvenance = O.orElse(O.fromUndefinedOr(span), () => standaloneTagSpan(tag, state))
          if (O.isNone(foundProvenance)) return suffix
          const provenance = foundProvenance.value
          if (
            !A.some(
              state.errors.items(),
              (e) =>
                e.code === "UnresolvedTag" &&
                e.offset === provenance.offset &&
                e.length === provenance.length &&
                e.message === `Malformed percent encoding in tag ${tag}`
            )
          ) {
            state.errors.push(
              RawDiagnostic.make({
                code: "UnresolvedTag",
                message: `Malformed percent encoding in tag ${tag}`,
                offset: provenance.offset,
                length: provenance.length
              })
            )
          }
          return suffix
        }
      }
    )
)

/**
 * Extracts a directive name and parameters from source text beginning with `%`.
 *
 * **Details**
 *
 * Leading and trailing whitespace is trimmed, and parameters stop at a trailing
 * comment. Source without a directive marker or name returns `None`.
 *
 * **Example** (Read directive parameters before a comment)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { parseDirective } from "./tags.ts"
 * import * as O from "effect/Option"
 *
 * const directive = parseDirective("%YAML 1.2 # version").pipe(O.getOrThrow)
 * directive.name // => "YAML"
 * A.join(directive.parameters, ",") // => "1.2"
 * O.isNone(parseDirective("plain scalar")) // => true
 * ```
 *
 * @category parsing
 */
export function parseDirective(source: string): O.Option<RawDirective> {
  const directive = trimmed(source)
  if (!Str.startsWith("%")(directive)) return O.none()
  const parts = Str.split(/\s+/)(Str.slice(1)(directive))
  const name = parts[0]
  if (!(P.isNotUndefined(name) && Str.isNonEmpty(name))) return O.none()
  const parametersBeforeComment: string[] = []
  for (const p of A.drop(parts, 1)) {
    if (Str.startsWith("#")(p)) break
    parametersBeforeComment.push(p)
  }
  return RawDirective.makeOption({ name, parameters: parametersBeforeComment })
}

const declaredTagHandle = (child: CstNode): O.Option<string> =>
  !CstNodeType.is.Directive(child.type)
    ? O.none()
    : O.flatMap(parseDirective(child.source), (directive) =>
        directive.name === "TAG" && directive.parameters.length >= 2
          ? O.some(A.getUnsafe(directive.parameters, 0))
          : O.none()
      )

const collectLocalHandles = (children: ReadonlyArray<CstNode>): MutableHashSet.MutableHashSet<string> => {
  const localHandles = MutableHashSet.empty<string>()
  for (const child of children) {
    const handle = declaredTagHandle(child)
    if (O.isSome(handle)) MutableHashSet.add(localHandles, handle.value)
  }
  return localHandles
}

const namedTagPattern = /^(![\w-]*!)(.*)$/
const namedHandlePattern = /^(![\w-]*!)/

const percentEncodedSuffixOf = (src: string): string => {
  if (Str.startsWith("!!")(src)) return Str.slice(2)(src)
  return O.match(Str.match(namedTagPattern)(src), {
    onNone: () => Str.slice(1)(src),
    onSome: (named) => A.getUnsafe(named, 2)
  })
}

const isAlwaysDeclaredTag = (src: string): boolean =>
  Str.startsWith("!<")(src) || Str.startsWith("!!")(src) || src === "!"

const reportUndeclaredHandle: {
  (node: CstNode, state: ComposerState, localHandles: MutableHashSet.MutableHashSet<string>): void
  (state: ComposerState, localHandles: MutableHashSet.MutableHashSet<string>): (node: CstNode) => void
} = dual(3, (node: CstNode, state: ComposerState, localHandles: MutableHashSet.MutableHashSet<string>): void => {
  if (isAlwaysDeclaredTag(node.source)) return
  const foundHandle = pipe(
    Str.match(namedHandlePattern)(node.source),
    O.flatMap((match) => A.get(match, 1)),
    O.filter(Str.isNonEmpty)
  )
  if (O.isNone(foundHandle) || MutableHashSet.has(localHandles, foundHandle.value)) return
  const handle = foundHandle.value
  state.errors.push(
    RawDiagnostic.make({
      code: "UnresolvedTag",
      message: `Tag handle ${handle} is not declared in this document`,
      offset: node.offset,
      length: node.length
    })
  )
})

const isOutsideValidationScope: {
  (node: CstNode, state: ComposerState, mode: "all" | "handles" | "percent" | "properties"): boolean
  (state: ComposerState, mode: "all" | "handles" | "percent" | "properties"): (node: CstNode) => boolean
} = dual(
  3,
  (node: CstNode, state: ComposerState, mode: "all" | "handles" | "percent" | "properties"): boolean =>
    (mode === "percent" || mode === "properties") && !MutableHashSet.has(state.tagOffsets, node.offset)
)

const validateTagNode: {
  (
    node: CstNode,
    state: ComposerState,
    mode: "all" | "handles" | "percent" | "properties",
    localHandles: MutableHashSet.MutableHashSet<string>
  ): void
  (
    state: ComposerState,
    mode: "all" | "handles" | "percent" | "properties",
    localHandles: MutableHashSet.MutableHashSet<string>
  ): (node: CstNode) => void
} = dual(
  4,
  (
    node: CstNode,
    state: ComposerState,
    mode: "all" | "handles" | "percent" | "properties",
    localHandles: MutableHashSet.MutableHashSet<string>
  ): void => {
    if (isOutsideValidationScope(node, state, mode)) return
    const src = node.source
    if (mode !== "handles" && !Str.startsWith("!<")(src)) decodeTagSuffix(percentEncodedSuffixOf(src), src, state, node)
    if (mode !== "percent") reportUndeclaredHandle(node, state, localHandles)
  }
)

/**
 * Validates that each `!handle!suffix` tag reference in this document is
 * declared by a `%TAG` directive in the same document (QLJ7).
 *
 * **Details**
 *
 * `%TAG` directives are local to a single document and do not leak across `---`
 * boundaries. The `!!` shorthand and the primary `!` handle are always available.
 * Undeclared handles and malformed percent encoding append diagnostics to `state.errors`.
 *
 * **Example** (Report an undeclared document tag)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { validateTagHandlesInDocument } from "./tags.ts"
 * import { createState } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 * import { parseCSTAll } from "../cstParser.ts"
 *
 * const text = "!app!value hello"
 * const state = createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * for (const document of parseCSTAll(text)) {
 *   validateTagHandlesInDocument(document, state, "all")
 * }
 * state.errors.items()[0]?.code // => "UnresolvedTag"
 * ```
 *
 * @category validation
 */
export function validateTagHandlesInDocument(
  ...[docCst, state, mode]: [docCst: CstNode, state: ComposerState, mode: "all" | "handles" | "percent" | "properties"]
): void {
  const localHandles = collectLocalHandles(childrenOf(docCst))
  const stack: CstNode[] = [docCst]
  for (let node = stack.pop(); P.isNotUndefined(node); node = stack.pop()) {
    if (CstNodeType.is.Tag(node.type)) validateTagNode(node, state, mode, localHandles)
    for (const c of childrenOf(node)) stack.push(c)
  }
}
