/**
 * SAX-style AST visitor: a demand-driven `Stream` of typed events over a
 * parsed YAML document, enabling early termination (`Stream.take`) without
 * building a full in-memory result beyond the AST itself.
 *
 * **Details**
 *
 * The event union is a `Data.TaggedEnum` — serializable tagged values with
 * structural equality, consistent with the rest of the library; `_tag`
 * narrowing suffices, so there are no `is*` guards. There is no collecting
 * variant: `Stream.filter` + `Stream.runCollect` cover it.
 *
 * This is the AST-level visitor only — the CST layer stays internal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"

import * as O from "@beep/utils/Option"

import type { YamlParseOptions } from "./Yaml.ts"
import { YamlDiagnostic } from "./YamlDiagnostic.schema.ts"
import type { YamlPath } from "./YamlEdit.schema.ts"
import type { YamlNode, YamlPair, YamlSeq } from "./YamlNode.ts"
import { CollectionStyle, ScalarStyle, YamlAlias, YamlMap, YamlScalar } from "./YamlNode.ts"
import type { RawYamlDocument } from "./YamlRawDocument.schema.ts"
import { composeAllDocuments } from "./internal/composer/document.ts"
import { $I } from "./internal/identity.ts"
import { ParseOptionsInput } from "./internal/options.ts"

const isScalar = S.is(YamlScalar)
const isAlias = S.is(YamlAlias)
const isMap = S.is(YamlMap)
const isFiniteNumber = S.is(S.Finite)

const eventContext = {
  path: S.Array(S.Union([S.String, S.Finite])).pipe(
    S.annotateKey({
      description: "Ordered mapping keys and sequence indices from the document root."
    })
  ),
  depth: S.Finite.pipe(S.annotateKey({ description: "Zero-based nesting depth of the visited construct." }))
}
const eventProperties = {
  tag: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "Explicit YAML tag attached to the construct, when present." })
  ),
  anchor: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "Anchor name attached to the construct, when present." })
  )
}
const collectionContext = {
  ...eventContext,
  ...eventProperties,
  style: CollectionStyle.pipe(S.annotateKey({ description: "Block or flow presentation of the collection." }))
}
const VisitorEvent = S.TaggedUnion({
  DocumentStart: {
    ...eventContext,
    directives: S.Array(
      S.Struct({
        name: S.String.pipe(S.annotateKey({ description: "Directive name without its percent indicator." })),
        parameters: S.Array(S.String).pipe(S.annotateKey({ description: "Ordered directive parameters." }))
      }).pipe($I.annotate("VisitorDirective", { description: "A directive attached to a visited document." }))
    ).pipe(
      S.annotateKey({
        description: "Directives applying to the document in source order."
      })
    )
  },
  DocumentEnd: eventContext,
  MapStart: collectionContext,
  MapEnd: eventContext,
  SeqStart: collectionContext,
  SeqEnd: eventContext,
  Pair: {
    ...eventContext,
    key: S.Unknown.pipe(S.annotateKey({ description: "Resolved scalar key, or null for a complex key." })),
    value: S.Unknown.pipe(
      S.annotateKey({
        description: "Resolved scalar value, or null for a collection or omitted value."
      })
    )
  },
  Scalar: {
    ...eventContext,
    ...eventProperties,
    value: S.Unknown.pipe(S.annotateKey({ description: "Resolved YAML scalar value." })),
    style: ScalarStyle.pipe(S.annotateKey({ description: "Scalar presentation style in the source." }))
  },
  Alias: {
    ...eventContext,
    name: S.String.pipe(S.annotateKey({ description: "Referenced anchor name." }))
  },
  Comment: {
    ...eventContext,
    text: S.String.pipe(S.annotateKey({ description: "Comment text attached to the visited construct." })),
    placement: S.Literals(["Leading", "Trailing"]).pipe(
      S.annotateKey({
        description: "Own-line comment before the construct or same-line comment after it."
      })
    )
  },
  Directive: {
    ...eventContext,
    name: S.String.pipe(S.annotateKey({ description: "Directive name without its percent indicator." })),
    parameters: S.String.pipe(S.annotateKey({ description: "Directive parameters joined with spaces." }))
  },
  Error: {
    ...eventContext,
    diagnostic: YamlDiagnostic
  }
}).pipe(
  $I.annotate("VisitorEvent", {
    description: "Concrete YAML AST visitor events with shared path and nesting context."
  })
)
type VisitorEvent = typeof VisitorEvent.Type

/**
 * The discriminated union of YAML AST visitor events. Every variant carries
 * `path` (segments from the document root) and `depth` (zero-based nesting
 * level); collection/scalar begin events also carry `style` and the optional
 * `tag`/`anchor`. `Error` carries a materialized {@link YamlDiagnostic} for
 * every diagnostic recorded while composing the document — fatal or not.
 */
export type YamlVisitorEvent = VisitorEvent

/**
 * Constructors and matchers for the `YamlVisitorEvent` union (e.g.
 * `YamlVisitorEvent.Scalar({ path, depth, value, style })`,
 * `YamlVisitorEvent.$is("MapStart")`).
 *
 * **Example** (Construct and identify a scalar event)
 *
 * ```ts
 * import { YamlVisitorEvent } from "@beep/yaml/YamlVisitor";
 *
 * const event = YamlVisitorEvent.Scalar({ path: [], depth: 0, value: "hello", style: "plain" });
 * console.log(YamlVisitorEvent.$is("Scalar")(event)) // true
 * ```
 *
 * @category constructors
 */
export const YamlVisitorEvent = Data.taggedEnum<YamlVisitorEvent>()

/**
 * Walks YAML text as a lazy `Stream` of typed events — documents, collections,
 * pairs, scalars, aliases, comments, directives and recovered errors — in
 * document order. Not instantiable.
 *
 * **Example** (Collect YAML mapping keys and scalar values)
 *
 * ```ts
 * import { YamlVisitor, YamlVisitorEvent } from "@beep/yaml/YamlVisitor";
 * import * as Effect from "effect/Effect";
 * import * as Stream from "effect/Stream";
 *
 * // Mapping keys are scalar events too, so keys and values interleave.
 * const scalars = YamlVisitor.visit("a: 1\nb:\n  - x\n").pipe(
 *   Stream.filter(YamlVisitorEvent.$is("Scalar")),
 *   Stream.map((event) => event.value),
 *   Stream.runCollect,
 * );
 * console.log(JSON.stringify(await Effect.runPromise(scalars))) // ["a",1,"b","x"]
 * ```
 *
 * @category converting
 */
export class YamlVisitor {
  private constructor() {}

  /**
   * Create a lazy `Stream` of `YamlVisitorEvent` from YAML text, in document
   * order.
   *
   * **Details**
   *
   * Multi-document streams (separated by `---`) produce a separate
   * `DocumentStart`/`DocumentEnd` pair per document. Events are produced on
   * demand, so combining with `Stream.take` allows efficient partial scans
   * of large documents without materializing the whole event sequence.
   *
   * Infallible at the type level: diagnostics recorded while composing
   * (fatal or not, including an exceeded `maxAliasCount`, recorded as
   * `AliasCountExceeded`) surface as `Error` events inside the stream rather
   * than failing it.
   *
   * - `text`: The YAML source to visit.
   * - `options`: Optional {@link YamlParseOptions} controlling composition.
   *
   * Returns A lazy `Stream` of `YamlVisitorEvent`, infallible at the type level.
   *
   * **Example** (Visit the first document event)
   *
   * ```ts
   * import { YamlVisitor } from "@beep/yaml/YamlVisitor";
   * import * as A from "effect/Array";
   * import * as Effect from "effect/Effect";
   * import * as Stream from "effect/Stream";
   *
   * const events = await Effect.runPromise(
   *   YamlVisitor.visit("a: 1\n").pipe(Stream.take(1), Stream.runCollect),
   * );
   * console.log(JSON.stringify(A.map(events, (event) => event._tag))) // ["DocumentStart"]
   * ```
   *
   * @category streams
   */
  static readonly visit: {
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Read the first event in a pipe)
     *
     * ```ts
     * import { YamlParseOptions } from "@beep/yaml/Yaml"
     * import { YamlVisitor } from "@beep/yaml/YamlVisitor"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import * as Stream from "effect/Stream"
     *
     * const events = await Effect.runPromise(pipe("a: 1\n", YamlVisitor.visit(YamlParseOptions.make({})), Stream.take(1), Stream.runCollect))
     * console.log(events[0]?._tag) // DocumentStart
     * ```
     */
    (options?: YamlParseOptions): (text: string) => Stream.Stream<YamlVisitorEvent>
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Read the first event with options)
     *
     * ```ts
     * import { YamlParseOptions } from "@beep/yaml/Yaml"
     * import { YamlVisitor } from "@beep/yaml/YamlVisitor"
     * import * as Effect from "effect/Effect"
     * import * as Stream from "effect/Stream"
     *
     * const events = await Effect.runPromise(YamlVisitor.visit("a: 1\n", YamlParseOptions.make({})).pipe(Stream.take(1), Stream.runCollect))
     * console.log(events[0]?._tag) // DocumentStart
     * ```
     */
    (text: string, options?: YamlParseOptions): Stream.Stream<YamlVisitorEvent>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, options?: YamlParseOptions): Stream.Stream<YamlVisitorEvent> =>
      Stream.suspend(() => Stream.fromIterable(visitGen(text, ParseOptionsInput.fromOptions(options))))
  )
}

const visitGen: {
  (options: ParseOptionsInput): (text: string) => Generator<YamlVisitorEvent>
  (text: string, options: ParseOptionsInput): Generator<YamlVisitorEvent>
} = dual(2, function* (text: string, options: ParseOptionsInput): Generator<YamlVisitorEvent> {
  const index = YamlDiagnostic.positionIndex(text)
  const { documents, streamErrors } = composeAllDocuments(text, options)

  for (const diagnostic of YamlDiagnostic.fromRawBatch(streamErrors, text, index)) {
    yield YamlVisitorEvent.Error({ path: [], depth: 0, diagnostic })
  }

  for (const doc of documents) {
    yield* walkDocument(doc, text, index)
  }
})

const walkDocument: {
  (
    text: string,
    index: ReturnType<typeof YamlDiagnostic.positionIndex>
  ): (doc: RawYamlDocument) => Generator<YamlVisitorEvent>
  (
    doc: RawYamlDocument,
    text: string,
    index: ReturnType<typeof YamlDiagnostic.positionIndex>
  ): Generator<YamlVisitorEvent>
} = dual(
  3,
  function* (
    doc: RawYamlDocument,
    text: string,
    index: ReturnType<typeof YamlDiagnostic.positionIndex>
  ): Generator<YamlVisitorEvent> {
    const path: YamlPath = []
    const depth = 0

    for (const dir of doc.directives) {
      yield YamlVisitorEvent.Directive({ path, depth, name: dir.name, parameters: A.join(dir.parameters, " ") })
    }

    yield YamlVisitorEvent.DocumentStart({
      path,
      depth,
      directives: A.map(doc.directives, (d) => ({ name: d.name, parameters: d.parameters }))
    })

    for (const diagnostic of YamlDiagnostic.fromRawBatch(doc.errors, text, index)) {
      yield YamlVisitorEvent.Error({ path, depth, diagnostic })
    }
    for (const diagnostic of YamlDiagnostic.fromRawBatch(doc.warnings, text, index)) {
      yield YamlVisitorEvent.Error({ path, depth, diagnostic })
    }

    if (P.isNotUndefined(doc.commentBefore)) {
      yield YamlVisitorEvent.Comment({ path, depth, text: doc.commentBefore, placement: "Leading" })
    }

    if (P.isNotNull(doc.contents)) {
      yield* walkNode(doc.contents, path, depth)
    }

    if (P.isNotUndefined(doc.comment)) {
      yield YamlVisitorEvent.Comment({ path, depth, text: doc.comment, placement: "Trailing" })
    }

    yield YamlVisitorEvent.DocumentEnd({ path, depth })
  }
)

const nodeProperties = (node: YamlScalar | YamlMap | YamlSeq) =>
  O.getSomesStruct({ tag: O.fromUndefinedOr(node.tag), anchor: O.fromUndefinedOr(node.anchor) })

const walkNode: {
  (path: YamlPath, depth: number): (node: YamlNode) => Generator<YamlVisitorEvent>
  (node: YamlNode, path: YamlPath, depth: number): Generator<YamlVisitorEvent>
} = dual(3, function* (node: YamlNode, path: YamlPath, depth: number): Generator<YamlVisitorEvent> {
  yield* walkCommentsBeforeNodeEvent(node, path, depth)
  if (isScalar(node)) {
    yield YamlVisitorEvent.Scalar({
      path,
      depth,
      value: node.value,
      style: node.style,
      ...nodeProperties(node)
    })
  } else if (isAlias(node)) {
    yield YamlVisitorEvent.Alias({ path, depth, name: node.name })
  } else if (isMap(node)) {
    yield* walkMapNode(node, path, depth)
  } else {
    yield* walkSeqNode(node, path, depth)
  }
})

const walkCommentsBeforeNodeEvent: {
  (path: YamlPath, depth: number): (node: YamlNode) => Generator<YamlVisitorEvent>
  (node: YamlNode, path: YamlPath, depth: number): Generator<YamlVisitorEvent>
} = dual(3, function* (node: YamlNode, path: YamlPath, depth: number): Generator<YamlVisitorEvent> {
  if (P.isNotUndefined(node.commentBefore)) {
    yield YamlVisitorEvent.Comment({ path, depth, text: node.commentBefore, placement: "Leading" })
  }
  if (P.isNotUndefined(node.comment)) {
    yield YamlVisitorEvent.Comment({ path, depth, text: node.comment, placement: "Trailing" })
  }
})

const walkMapNode: {
  (path: YamlPath, depth: number): (node: YamlMap) => Generator<YamlVisitorEvent>
  (node: YamlMap, path: YamlPath, depth: number): Generator<YamlVisitorEvent>
} = dual(3, function* (node: YamlMap, path: YamlPath, depth: number): Generator<YamlVisitorEvent> {
  yield YamlVisitorEvent.MapStart({
    path,
    depth,
    style: node.style,
    ...nodeProperties(node)
  })
  for (const pair of node.items) {
    yield* walkPair(pair, path, depth + 1)
  }
  yield YamlVisitorEvent.MapEnd({ path, depth })
})

const walkSeqNode: {
  (path: YamlPath, depth: number): (node: YamlSeq) => Generator<YamlVisitorEvent>
  (node: YamlSeq, path: YamlPath, depth: number): Generator<YamlVisitorEvent>
} = dual(3, function* (node: YamlSeq, path: YamlPath, depth: number): Generator<YamlVisitorEvent> {
  yield YamlVisitorEvent.SeqStart({
    path,
    depth,
    style: node.style,
    ...nodeProperties(node)
  })
  for (const [i, item] of node.items.entries()) {
    yield* walkNode(item, [...path, i], depth + 1)
  }
  yield YamlVisitorEvent.SeqEnd({ path, depth })
})

const walkPair: {
  (parentPath: YamlPath, depth: number): (pair: YamlPair) => Generator<YamlVisitorEvent>
  (pair: YamlPair, parentPath: YamlPath, depth: number): Generator<YamlVisitorEvent>
} = dual(3, function* (pair: YamlPair, parentPath: YamlPath, depth: number): Generator<YamlVisitorEvent> {
  const resolvedKey = isScalar(pair.key) ? pair.key.value : null
  const resolvedValue = isScalar(pair.value) ? pair.value.value : null

  const keySegment: string | number = P.isString(resolvedKey)
    ? resolvedKey
    : isFiniteNumber(resolvedKey)
      ? resolvedKey
      : String(resolvedKey)

  const pairPath: YamlPath = [...parentPath, keySegment]

  yield YamlVisitorEvent.Pair({ path: pairPath, depth, key: resolvedKey, value: resolvedValue })

  yield* walkNode(pair.key, pairPath, depth + 1)

  if (P.isNotNull(pair.value)) {
    yield* walkNode(pair.value, pairPath, depth + 1)
  }
})
