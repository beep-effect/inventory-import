/**
 * What the failure laws read in a file (goals/failures-said; Benjamin, 2026-11-29, "laws for the mechanical"). The one
 * thing a reader must not break: each reads syntax only, under the one name `imports:check` gives a module, so a place
 * it names is one a person reads once, and neither guesses at a type.
 *
 * **Details**
 *
 * - A squashed cause: `Cause.squash`, called or passed (`cause.pipe(Cause.squash)`), anywhere but a test. Squashing
 *   turns an interrupt into an error and drops a defect that stands beside a failure.
 * - A cause made text by `String`: `String(cause)` and `${cause}` in a template, where the value is a name `cause` or
 *   a member `.cause`, anywhere but a test. An object reads "[object Object]" and a nested cause is lost.
 * - A swallow with no log: `Effect.ignore` or `Effect.ignoreCause` that is not called with options naming `log`
 *   (`Effect.ignore({ log: "Warn" })`, `Effect.ignore(effect, { log: "Debug" })`), and a promise's `.catch` given a
 *   function that does nothing (`.catch(() => {})`, `.catch(() => undefined)`), anywhere but a test.
 * - A refusal that does not declare its reporting: a class whose annotations give a 4xx `httpApiStatus` and whose
 *   body does not declare `[ErrorReporter.severity]`, Warn for a 409 and a 429 and Info for the rest, anywhere but a
 *   test. Undeclared, the reporter writes it at Info, which a 409 is not.
 * - A defect that is a text: `Effect.die` given a string literal or a template, in any file, a test's too. It has no
 *   tag to search by.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"
import { bare, isNamed, isTest } from "./idiomsCode.ts"
import type { ListedSource } from "./listed.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { isNode, syntaxNodeTypes } from "./tryCode.ts"

/** A plain member (`x.name`, `x?.name`) whose property is one of `names`. */
const isMemberNamed: {
  (names: ReadonlyArray<string>): (node: unknown) => node is Node
  (node: unknown, names: ReadonlyArray<string>): node is Node
} = dual(
  2,
  (node: unknown, names: ReadonlyArray<string>): node is Node =>
    isNode(node) && node.type === "MemberExpression" && node["computed"] !== true && isNamed(node["property"], names)
)

/**
 * The offset of each `Cause.squash` in a file that is not a test.
 *
 * @category getters
 */
export const squashes: {
  /**
   * Data-last: bind the source information before scanning its tree.
   *
   * **Example** (Leaving a formatted cause alone)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { squashes } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "Cause.pretty(cause)"
   * const { program, comments } = parsedAs({ file, source })
   * const tree = O.getOrThrow(program)
   * squashes({ file, source, comments })(tree)
   * // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first: scan the supplied tree with its source information.
   *
   * **Example** (Finding a squashed cause)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { squashes } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "Cause.squash(cause)"
   * const { program, comments } = parsedAs({ file, source })
   * squashes(O.getOrThrow(program), { file, source, comments })
   * // => [0]
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (isTest(read.file)) return []
  return A.flatMap(nodesOf(program), (node): ReadonlyArray<number> =>
    isMemberNamed(node, ["squash"]) && isNamed(bare(node["object"]), ["Cause"]) ? [node.start] : []
  )
})

/**
 * The folders whose code runs in the browser: the app's page, the web packages, the packages every page uses, and the
 * foundation packages of the kind browser (`packages/foundation/browser/<name>`, where `@beep/browser` keeps the page's
 * one runtime).
 */
const browserFolders: ReadonlyArray<RegExp> = [
  /^apps\/[^/]+\/src\/web\//,
  /^packages\/foundation\/browser\/[^/]+\/src\//,
  /^packages\/[^/]+\/web\/src\//,
  /^packages\/client\/src\//,
  /^packages\/review\/src\//,
  /^packages\/foundation\/ui-system\/ui\/src\//
]

/**
 * A file whose code runs in the browser, by its folder
 *
 * **Details**
 *
 * A file whose code runs in the browser, by its folder (`browserFolders`).
 *
 * @category models
 */
export const BrowserCode = S.String.check(
  S.makeFilter((file: string) => A.some(browserFolders, (folder) => folder.test(file)), {
    expected: "a file whose code runs in the browser"
  })
).pipe($I.annotate("BrowserCode", { description: "A file whose code runs in the browser, by its folder" }))

export type BrowserCode = typeof BrowserCode.Type

export declare namespace BrowserCode {
  /**
   * The encoded value of `BrowserCode`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * True for a file whose code runs in the browser, by its folder.
 *
 * **Example** (True for a file whose code runs in the browser, by its folder)
 *
 * ```ts
 * import { isBrowserCode } from "./failuresCode.ts"
 *
 * isBrowserCode("packages/client/src/Api.atoms.ts") // => true
 * ```
 *
 * @category predicates
 */
export const isBrowserCode = (file: string): boolean => S.is(BrowserCode)(file)

/** Effect's runners on the default runtime: the page's own runtime, its loggers and its reporter, are not behind them. */
const globalRunners: ReadonlyArray<string> = [
  "runFork",
  "runPromise",
  "runPromiseExit",
  "runSync",
  "runSyncExit",
  "runCallback"
]

/**
 * The offset of each `Effect.run*` on the default runtime in browser code that is not a test. The forms that take the
 * services to run on (`Effect.runForkWith(services)`) are not places: they run where the caller already runs.
 *
 * @category getters
 */
export const globalRuns: {
  /**
   * Data-last: bind the source information before scanning its tree.
   *
   * **Example** (Allowing the page runtime to start work)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { globalRuns } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "apps/store/src/web/page.ts"
   * const source = "pageRuntime().runFork(work)"
   * const { program, comments } = parsedAs({ file, source })
   * const tree = O.getOrThrow(program)
   * globalRuns({ file, source, comments })(tree)
   * // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first: scan the supplied tree with its source information.
   *
   * **Example** (Finding a global browser fiber)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { globalRuns } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "apps/store/src/web/page.ts"
   * const source = "Effect.runFork(work)"
   * const { program, comments } = parsedAs({ file, source })
   * globalRuns(O.getOrThrow(program), { file, source, comments })
   * // => [0]
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (isTest(read.file) || !isBrowserCode(read.file)) return []
  return A.flatMap(nodesOf(program), (node): ReadonlyArray<number> =>
    isMemberNamed(node, globalRunners) && isNamed(bare(node["object"]), ["Effect"]) ? [node.start] : []
  )
})

/** A value that is a cause by its name: `cause`, or a member `.cause`. */
const isCauseByName = (value: unknown): boolean => {
  const node = bare(value)
  return isNamed(node, ["cause"]) || isMemberNamed(node, ["cause"])
}

/** The nodes a field of a node holds, when it holds a list: a call's arguments, a template's expressions. */
const listIn: {
  (key: string): (node: Node) => ReadonlyArray<unknown>
  (node: Node, key: string): ReadonlyArray<unknown>
} = dual(2, (node: Node, key: string): ReadonlyArray<unknown> => {
  const value = node[key]
  return A.isArray(value) ? value : []
})

/** True for `Logger.tracerLogger`, the logger that keeps each line as an event on its span. */
const isTracerLogger = (value: unknown): boolean => {
  const node = bare(value)
  return isMemberNamed(node, ["tracerLogger"]) && isNode(node) && isNamed(bare(node["object"]), ["Logger"])
}

/** True for an options object that says `mergeWithExisting: true`, so the loggers already there are kept. */
const mergesWithExisting = (value: unknown): boolean => {
  const node = bare(value)
  return (
    isNode(node) &&
    node.type === "ObjectExpression" &&
    A.some(listIn(node, "properties"), (property) => {
      if (!isNode(property) || !isNamed(property["key"], ["mergeWithExisting"])) return false
      const written = bare(property["value"])
      return isNode(written) && written.type === syntaxNodeTypes.Literal && written["value"] === true
    })
  )
}

/**
 * The offset of each `Logger.layer([...])` outside the browser and outside a test that replaces the loggers and
 * drops the tracer's: one whose list does not name `Logger.tracerLogger` and whose options do not say
 * `mergeWithExisting: true`. The browser's two are its own design (it plugs its exporters in later).
 *
 * @category getters
 */
export const replacedLoggers: {
  /**
   * Data-last: bind the source information before scanning its tree.
   *
   * **Example** (Keeping existing loggers)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { replacedLoggers } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "Logger.layer([], { mergeWithExisting: true })"
   * const { program, comments } = parsedAs({ file, source })
   * const tree = O.getOrThrow(program)
   * replacedLoggers({ file, source, comments })(tree)
   * // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first: scan the supplied tree with its source information.
   *
   * **Example** (Finding a replacement logger)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { replacedLoggers } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "Logger.layer([])"
   * const { program, comments } = parsedAs({ file, source })
   * replacedLoggers(O.getOrThrow(program), { file, source, comments })
   * // => [0]
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (isTest(read.file) || isBrowserCode(read.file)) return []
  return A.flatMap(nodesOf(program), (node): ReadonlyArray<number> => {
    if (node.type !== "CallExpression") return []
    const callee = bare(node["callee"])
    if (!isMemberNamed(callee, ["layer"]) || !isNode(callee) || !isNamed(bare(callee["object"]), ["Logger"])) return []
    const [list, options] = listIn(node, "arguments")
    const listed = bare(list)
    const keepsTracer =
      isNode(listed) && listed.type === "ArrayExpression" && A.some(listIn(listed, "elements"), isTracerLogger)
    return keepsTracer || mergesWithExisting(options) ? [] : [node.start]
  })
})

/** Where the span helpers live: the one place that calls Effect's own annotators, under the registry's types. */
const SpanHelpers = S.String.check(
  S.isPattern(/^packages\/foundation\/primitive\/observability\/src\//, { expected: "a file of the span helpers" })
).pipe($I.annotate("SpanHelpers", { description: "A file of @beep/observability, where the span helpers live" }))

/** Effect's calls that write attributes on a span from a plain record, which no registry holds to its keys. */
const spanAnnotators: ReadonlyArray<string> = ["annotateCurrentSpan", "annotateSpans"]

/** Effect's calls that open a span and take its options, where `attributes` can be written by hand. */
const spanOpeners: ReadonlyArray<string> = [
  "fn",
  "withSpan",
  "withSpanScoped",
  "makeSpan",
  "makeSpanScoped",
  "useSpan",
  "span"
]

/** True for an object literal with a key `key`: the options of a call that name it. */
const namesKey =
  (key: string) =>
  (value: unknown): boolean => {
    const node = bare(value)
    return (
      isNode(node) &&
      node.type === "ObjectExpression" &&
      A.some(listIn(node, "properties"), (property) => isNode(property) && isNamed(property["key"], [key]))
    )
  }

/** A span's options that write `attributes` by hand. */
const namesAttributes = namesKey("attributes")

/**
 * The offset of each span attribute written by hand, outside a test and outside the span helpers' own package: an
 * `Effect.annotateCurrentSpan` or `Effect.annotateSpans`, and an `attributes` among the options of `Effect.fn`,
 * `Effect.withSpan` and the other calls that open a span (on `Effect` or `Layer`). The helpers of
 * `@beep/observability/Span` take the registry's keys alone, so the type then holds the keys.
 *
 * @category getters
 */
export const handWrittenAttributes: {
  /**
   * Data-last: bind the source information before scanning its tree.
   *
   * **Example** (Allowing a typed span helper)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { handWrittenAttributes } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "Span.answer(1)"
   * const { program, comments } = parsedAs({ file, source })
   * const tree = O.getOrThrow(program)
   * handWrittenAttributes({ file, source, comments })(tree)
   * // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first: scan the supplied tree with its source information.
   *
   * **Example** (Finding an unregistered span attribute)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { handWrittenAttributes } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "Effect.annotateCurrentSpan(\"answer\", 1)"
   * const { program, comments } = parsedAs({ file, source })
   * handWrittenAttributes(O.getOrThrow(program), { file, source, comments })
   * // => [0]
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (isTest(read.file) || S.is(SpanHelpers)(read.file)) return []
  return A.flatMap(nodesOf(program), (node): ReadonlyArray<number> => {
    if (node.type !== "CallExpression") return []
    const callee = bare(node["callee"])
    if (!isNode(callee) || callee.type !== "MemberExpression") return []
    const owner = bare(callee["object"])
    if (isMemberNamed(callee, spanAnnotators) && isNamed(owner, ["Effect"])) return [node.start]
    const opens = isMemberNamed(callee, spanOpeners) && isNamed(owner, ["Effect", "Layer"])
    return opens && A.some(listIn(node, "arguments"), namesAttributes) ? [node.start] : []
  })
})

/** Effect's calls that make a metric instrument. */
const metricMakers: ReadonlyArray<string> = [
  "counter",
  "gauge",
  "frequency",
  "histogram",
  "summary",
  "summaryWithTimestamp",
  "timer"
]

/** A file of the kind that declares instruments. */
const MetricsFile = S.String.check(S.isPattern(/\.metrics\.ts$/, { expected: "a .metrics.ts file" })).pipe(
  $I.annotate("MetricsFile", { description: "A file of the kind that declares instruments" })
)

/** The one module that labels a metric, under the allowed subset's type. */
// literal-case: a path in the repository, compared with the paths git lists
const MeterHelpers = S.Literal("packages/foundation/primitive/observability/src/Meter.rules.ts").pipe(
  $I.annotate("MeterHelpers", { description: "The one module that labels a metric" })
)

/**
 * The offset of each metric made or labelled out of place, outside a test: a `Metric.counter`, `Metric.histogram`
 * or another of Effect's makers in a file that is not a `.metrics.ts`, and a `Metric.withAttributes` outside
 * `@beep/observability/Meter`, whose `put` and `read` take the allowed labels alone.
 *
 * @category getters
 */
export const strayMetrics: {
  /**
   * Data-last: bind the source information before scanning its tree.
   *
   * **Example** (Reading a registered counter)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { strayMetrics } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "meter.rows"
   * const { program, comments } = parsedAs({ file, source })
   * const tree = O.getOrThrow(program)
   * strayMetrics({ file, source, comments })(tree)
   * // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first: scan the supplied tree with its source information.
   *
   * **Example** (Finding a counter created outside its metrics module)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { strayMetrics } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "Metric.counter(\"rows\")"
   * const { program, comments } = parsedAs({ file, source })
   * strayMetrics(O.getOrThrow(program), { file, source, comments })
   * // => [0]
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (isTest(read.file)) return []
  return A.flatMap(nodesOf(program), (node): ReadonlyArray<number> => {
    if (node.type !== "CallExpression") return []
    const callee = bare(node["callee"])
    if (!isNode(callee) || callee.type !== "MemberExpression" || !isNamed(bare(callee["object"]), ["Metric"])) return []
    const made = isMemberNamed(callee, metricMakers) && !S.is(MetricsFile)(read.file)
    const labelled = isMemberNamed(callee, ["withAttributes"]) && !S.is(MeterHelpers)(read.file)
    return made || labelled ? [node.start] : []
  })
})

/** The calls that run a finalizer when their effect ends: where a scope opened by hand is closed. */
const guards = ["onError", "onExit", "ensuring", "acquireRelease", "acquireUseRelease"]

/** Whether a node is a call of `object.member(...)`, for one of the members named. */
const callOf =
  (named: { readonly object: string; readonly members: ReadonlyArray<string> }) =>
  (node: Node): boolean => {
    if (node.type !== "CallExpression") return false
    const callee = bare(node["callee"])
    return isNode(callee) && isMemberNamed(callee, named.members) && isNamed(bare(callee["object"]), [named.object])
  }

const isGuard = callOf({ object: "Effect", members: guards })
const isScopeClose = callOf({ object: "Scope", members: ["close"] })
const isScopeMake = callOf({ object: "Scope", members: ["make"] })

/** Whether the file takes `Scope` from Effect: other modules have a `Scope` of their own (a store's key). */
const importsEffectScope = (program: Node): boolean =>
  A.some(
    nodesOf(program),
    (node) => node.type === "ImportDeclaration" && isNode(node["source"]) && node["source"]["value"] === "effect/Scope"
  )

/**
 * The offset of each `Scope.make(…)` of `effect/Scope` in a file that is not a test and holds no guard: a call of
 * `Effect.onError`, `onExit`, `ensuring`, `acquireRelease` or `acquireUseRelease` with a `Scope.close` inside it.
 *
 * @category getters
 */
export const openScopes: {
  /**
   * Data-last: bind the source information before scanning its tree.
   *
   * **Example** (Using a managed scope)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { openScopes } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "import * as Scope from \"effect/Scope\"; Effect.scoped(work)"
   * const { program, comments } = parsedAs({ file, source })
   * const tree = O.getOrThrow(program)
   * openScopes({ file, source, comments })(tree)
   * // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first: scan the supplied tree with its source information.
   *
   * **Example** (Finding an unguarded scope)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { openScopes } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "import * as Scope from \"effect/Scope\"; Scope.make()"
   * const { program, comments } = parsedAs({ file, source })
   * openScopes(O.getOrThrow(program), { file, source, comments })
   * // => [39]
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (isTest(read.file) || !importsEffectScope(program)) return []
  const all = nodesOf(program)
  const guarded = A.some(all, (node) => isGuard(node) && A.some(nodesOf(node), isScopeClose))
  return guarded ? [] : A.flatMap(all, (node) => (isScopeMake(node) ? [node.start] : []))
})

/**
 * The offset of each cause made text by `String(…)` or in a template, in a file that is not a test.
 *
 * @category getters
 */
export const causeStrings: {
  /**
   * Data-last: bind the source information before scanning its tree.
   *
   * **Example** (Leaving a numeric conversion alone)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { causeStrings } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "String(count)"
   * const { program, comments } = parsedAs({ file, source })
   * const tree = O.getOrThrow(program)
   * causeStrings({ file, source, comments })(tree)
   * // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first: scan the supplied tree with its source information.
   *
   * **Example** (Finding a cause converted to plain text)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { causeStrings } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "String(cause)"
   * const { program, comments } = parsedAs({ file, source })
   * causeStrings(O.getOrThrow(program), { file, source, comments })
   * // => [0]
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (isTest(read.file)) return []
  return A.flatMap(nodesOf(program), (node): ReadonlyArray<number> => {
    if (node.type === "CallExpression" && isNamed(bare(node["callee"]), ["String"])) {
      return A.some(listIn(node, "arguments"), isCauseByName) ? [node.start] : []
    }
    if (node.type === "TemplateLiteral") {
      return A.flatMap(listIn(node, "expressions"), (expression) =>
        isCauseByName(expression) && isNode(expression) ? [expression.start] : []
      )
    }
    return []
  })
})

/** The options that name a swallow's log level, `log`. */
const namesLog = namesKey("log")

/** `Effect.ignore` or `Effect.ignoreCause`, as a plain member. */
const isIgnore = (value: unknown): boolean => {
  const node = bare(value)
  return isMemberNamed(node, ["ignore", "ignoreCause"]) && isNamed(bare(node["object"]), ["Effect"])
}

/** A function that does nothing: an empty block, or an arrow that answers `undefined` or `void 0`. */
const doesNothing = (value: unknown): boolean => {
  const node = bare(value)
  if (!isNode(node) || (node.type !== "ArrowFunctionExpression" && node.type !== "FunctionExpression")) return false
  const body = bare(node["body"])
  if (!isNode(body)) return false
  if (body.type === "BlockStatement") return A.isReadonlyArrayEmpty(listIn(body, "body"))
  return isNamed(body, ["undefined"]) || body.type === "UnaryExpression"
}

/**
 * The offset of each swallow that names no log level, in a file that is not a test.
 *
 * @category getters
 */
export const swallows: {
  /**
   * Data-last: bind the source information before scanning its tree.
   *
   * **Example** (Allowing an ignored failure that is logged)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { swallows } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "Effect.ignore(work, { log: \"Debug\" })"
   * const { program, comments } = parsedAs({ file, source })
   * const tree = O.getOrThrow(program)
   * swallows({ file, source, comments })(tree)
   * // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first: scan the supplied tree with its source information.
   *
   * **Example** (Finding an ignored failure)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { swallows } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "Effect.ignore(work)"
   * const { program, comments } = parsedAs({ file, source })
   * swallows(O.getOrThrow(program), { file, source, comments })
   * // => [0]
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (isTest(read.file)) return []
  const nodes = nodesOf(program)
  // Each `Effect.ignore` that is called with options naming `log`, by where it starts.
  const logged = A.flatMap(nodes, (node): ReadonlyArray<number> => {
    const callee = bare(node["callee"])
    return node.type === "CallExpression" &&
      isNode(callee) &&
      isIgnore(callee) &&
      A.some(listIn(node, "arguments"), namesLog)
      ? [callee.start]
      : []
  })
  return A.flatMap(nodes, (node): ReadonlyArray<number> => {
    if (isIgnore(node)) return A.contains(logged, node.start) ? [] : [node.start]
    if (node.type !== "CallExpression") return []
    const callee = bare(node["callee"])
    return isMemberNamed(callee, ["catch"]) &&
      !isNamed(bare(callee["object"]), ["Effect"]) &&
      A.some(listIn(node, "arguments"), doesNothing)
      ? [node.start]
      : []
  })
})

/** A literal's value, when the node is a literal. */
const literalOf = (value: unknown): O.Option<unknown> => {
  const node = bare(value)
  return isNode(node) && node.type === syntaxNodeTypes.Literal ? O.some(node["value"]) : O.none()
}

/** A refusal's status: a whole number from 400 to 499. */
const RefusalStatus = S.Int.check(S.isBetween({ minimum: 400, maximum: 499 })).pipe(
  $I.annotate("RefusalStatus", { description: "An HTTP status that refuses a request: 400 to 499" })
)

/** The 4xx status a class's heritage declares, as an `httpApiStatus` with a number, anywhere in its annotations. */
const refusalStatus = (heritage: unknown): O.Option<number> =>
  isNode(heritage)
    ? A.findFirst(nodesOf(heritage), (node) =>
        node.type === syntaxNodeTypes.Property && isNamed(node["key"], ["httpApiStatus"])
          ? O.flatMap(literalOf(node["value"]), S.decodeUnknownOption(RefusalStatus))
          : O.none()
      )
    : O.none()

/** The key `[ErrorReporter.severity]`, as a member of a class's body writes it. */
const isSeverityKey = (key: unknown): boolean => {
  const node = bare(key)
  return isMemberNamed(node, ["severity"]) && isNamed(bare(node["object"]), ["ErrorReporter"])
}

/**
 * The level a class's body declares under `[ErrorReporter.severity]`: the first text in that member, a getter that
 * returns it or a field that holds it. None when no member declares one.
 */
const declaredLevel = (body: unknown): O.Option<string> =>
  isNode(body)
    ? A.findFirst(listIn(body, "body"), (member) =>
        isNode(member) && member["computed"] === true && isSeverityKey(member["key"]) && isNode(member["value"])
          ? A.findFirst(nodesOf(member["value"]), (node) => O.filter(literalOf(node), P.isString))
          : O.none()
      )
    : O.none()

/** The levels a refusal may declare under `[ErrorReporter.severity]`. */
const ReportLevel = LiteralKit(["Warn", "Info"]).pipe(
  $I.annotate("ReportLevel", { description: "The level a refusal's status asks it to declare" })
)
type ReportLevel = typeof ReportLevel.Type

/**
 * The level a refusal of `status` declares (Benjamin, 2026-11-29, "a routine refusal is one log line with no stack"):
 * Warn for a 409 and a 429, Info for the rest.
 *
 * **Example** (Logging a conflict at warning level)
 *
 * ```ts
 * import { levelFor } from "./failuresCode.ts"
 *
 * levelFor(409) // => "Warn"
 * ```
 *
 * @category getters
 */
export const levelFor = (status: number): ReportLevel => (status === 409 || status === 429 ? "Warn" : "Info")

/**
 * The offset of each class whose annotations give a 4xx `httpApiStatus` and whose body does not declare
 * `[ErrorReporter.severity]` at the level its status asks for, in a file that is not a test.
 *
 * @category getters
 */
export const undeclaredRefusals: {
  /**
   * Data-last: bind the source information before scanning its tree.
   *
   * **Example** (Leaving an ordinary class alone)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { undeclaredRefusals } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "class Value {}"
   * const { program, comments } = parsedAs({ file, source })
   * const tree = O.getOrThrow(program)
   * undeclaredRefusals({ file, source, comments })(tree)
   * // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first: scan the supplied tree with its source information.
   *
   * **Example** (Finding a conflict without a reporting level)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { undeclaredRefusals } from "./failuresCode.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "reader.ts"
   * const source = "class Busy extends S.TaggedError()(\"Busy\", {}, { httpApiStatus: 409 }) {}"
   * const { program, comments } = parsedAs({ file, source })
   * undeclaredRefusals(O.getOrThrow(program), { file, source, comments })
   * // => [0]
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (isTest(read.file)) return []
  return A.flatMap(nodesOf(program), (node): ReadonlyArray<number> => {
    if (node.type !== "ClassDeclaration" && node.type !== "ClassExpression") return []
    return O.match(refusalStatus(node["superClass"]), {
      onNone: () => [],
      onSome: (status) => (O.contains(declaredLevel(node["body"]), levelFor(status)) ? [] : [node.start])
    })
  })
})

/** A text written in the code: a string literal or a template. */
const isText = (value: unknown): boolean => {
  const node = bare(value)
  return O.exists(literalOf(node), P.isString) || (isNode(node) && node.type === "TemplateLiteral")
}

/**
 * The offset of each `Effect.die` given a text (a string literal or a template), in any file, a test's too: a defect
 * is a tagged error, `Invariant` or one named for what broke, so its line has a tag to search by and a stack.
 *
 * **Example** (Locating a text-only defect)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { stringDies } from "./failuresCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "Effect.die(\"bad data\")"
 * const { program } = parsedAs({ file: "reader.ts", source })
 * const tree = O.getOrThrow(program)
 * stringDies(tree)
 * // => [0]
 * ```
 *
 * @category getters
 */
export const stringDies = (program: Node): ReadonlyArray<number> =>
  A.flatMap(nodesOf(program), (node): ReadonlyArray<number> => {
    if (node.type !== "CallExpression") return []
    const callee = bare(node["callee"])
    return isNode(callee) &&
      isMemberNamed(callee, ["die"]) &&
      isNamed(bare(callee["object"]), ["Effect"]) &&
      A.some(listIn(node, "arguments"), isText)
      ? [node.start]
      : []
  })
