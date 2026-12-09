/**
 * The Promises of one file, read from its syntax tree: an `async` function, an `await`, a `new Promise`, a call of
 * `Promise.*`, a `Promise<…>` or `PromiseLike<…>` type, a `.then(`, `.catch(` or `.finally(` call, and an Effect run
 * as a Promise (`runPromise`). A `.then`, `.catch` or `.finally` called on a name an import binds (`Effect.catch`,
 * `Story.then`) is a module's member, not a promise's, and passes; on anything else it is taken for a promise's, which
 * errs on the side of the rule; a thenable imported from a module passes, which only the types could tell, and the
 * parser alone does not read them. `Promise` itself is caught however it is reached: by its name, through
 * `globalThis`, `self` or `window`, by a member written in brackets (`Promise["all"]`), and as a value handed to a
 * name (`const Q = Promise`), which is refused where it is taken. The file is read the way the `try` law reads one (`tryCode.ts`): refused at the place
 * being read when the scan before parsing or the parser cannot read it, never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../../internal/identity.ts"
import type { Stopped } from "./budget.ts"
import { Unread } from "./budget.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { identifierName, isNode, readProgram, syntaxNodeTypes } from "./tryCode.ts"

/**
 * What use of a Promise appeared
 *
 * **Details**
 *
 * What one use of a Promise is.
 *
 * @category models
 */
export const PromiseUse = LiteralKit(["Async", "Await", "New", "Static", "Type", "Chain", "Run", "Value"]).pipe(
  $I.annotate("PromiseUse", { description: "What use of a Promise appeared" }),
  withStatics((schema) => ({
    insteadOf: schema.match({
      Async: () =>
        "an async function: write an Effect.fn, with Effect.tryPromise at the edge where a platform hands a Promise",
      Await: () => "an await: yield* an Effect in an Effect.fn",
      New: () => "a new Promise: write Effect.callback or a Deferred",
      Static: () => "a call of Promise.*: write Effect.all, Effect.forEach, Effect.race or Effect.succeed",
      Type: () => "a Promise type: type the Effect, and let only an entry point hand a Promise to the platform",
      Chain: () => "a .then, .catch or .finally on a promise: write Effect.map, Effect.catch or Effect.ensuring",
      Run: () => "an Effect run as a Promise: run it at an entry point (promiseEntryPoints), or yield* it",
      Value: () =>
        "Promise taken as a value, to be called or made under another name: write the Effect that does the work"
    })
  }))
)
export type PromiseUse = typeof PromiseUse.Type
export declare namespace PromiseUse {
  /**
   * The encoded value of `PromiseUse`, written out.
   *
   * @category models
   */
  export type Encoded = "Async" | "Await" | "New" | "Static" | "Type" | "Chain" | "Run" | "Value"
}

/**
 * The scanner's use field carried into rule findings.
 *
 * @category getters
 */
export const useField = {
  use: PromiseUse.pipe(
    $I.annotate("Use", { description: "What the use of a Promise is" }),
    S.annotateKey({ description: "What the use of a Promise is" })
  )
}

/** One use of a Promise: its line, from 1, and what it is. */
class PromiseAt extends S.Opaque<PromiseAt, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Int.pipe(S.annotateKey({ description: "The line of the occurrence, starting at one" })),
    ...useField
  }).pipe($I.annotate("PromiseAt", { description: "One occurrence of a Promise use" }))
) {}
/**
 * One occurrence of a Promise use
 *
 * @category models
 */
export type { PromiseAt }

/** What reading one file gives: the uses, or where and why the law stopped. */
const PromiseRead = S.TaggedUnion({
  Read: { found: S.Array(PromiseAt).pipe(S.annotateKey({ description: "Promise uses ordered by line" })) },
  Unread: {
    line: S.Int.pipe(S.annotateKey({ description: "The line where the scan stopped" })),
    unread: Unread.pipe(S.annotateKey({ description: "Why the scan stopped" }))
  }
}).pipe($I.annotate("PromiseRead", { description: "The outcome of scanning a source file for Promise uses" }))
type PromiseRead = typeof PromiseRead.Type
/**
 * The outcome of scanning a source file for Promise uses
 *
 * @category models
 */
export type { PromiseRead }

/**
 * Identifies whether the scanner read the file or stopped early.
 *
 * @category predicates
 */
export const promiseReadIs = PromiseRead.guards

const promiseNames = ["Promise", "PromiseLike"]
const chained = ["then", "catch", "finally"]
/**
 * Whether a name runs an Effect as a Promise: any `runPromise…` (`runPromise`, `runPromiseExit`, `runPromiseWith`,
 * `runPromiseExitWith`, and any later one of the family), or a Fiber set's, map's or handle's `runtimePromise` and
 * `makeRuntimePromise`.
 */
const isPromiseRunner = (name: string): boolean =>
  /^runPromise\w*$/.test(name) || name === "runtimePromise" || name === "makeRuntimePromise"
/** The names the global object goes by, through which `Promise` is reached too. */
const globalObjects = ["globalThis", "self", "window"]
/** Where a name stands as a name, not as a value it reads: a key, a binding, an import's or a label's. */
const naming = ["key", "id", "local", "imported", "exported", "label", "typeName"]

/** The name an import or export specifier gives: an identifier, or a string (`export { "runPromise" as go }`). */
const specifierName = (node: unknown): O.Option<string> =>
  isNode(node) && node.type === syntaxNodeTypes.Literal && P.isString(node["value"])
    ? O.some(node["value"])
    : identifierName(node)

/** A member's name: an identifier after a dot, or a string in brackets (`x["then"]`). */
const propertyOf = (member: Node): O.Option<string> => {
  const property = member["property"]
  if (member["computed"] !== true) return identifierName(property)
  return isNode(property) && property.type === syntaxNodeTypes.Literal && P.isString(property["value"])
    ? O.some(property["value"])
    : O.none()
}

/** Whether a node is `Promise` itself: its name, or a member of the global object that is it. */
const isPromise = (node: unknown): boolean =>
  O.exists(identifierName(node), (name) => name === "Promise") ||
  (isNode(node) &&
    node.type === "MemberExpression" &&
    O.exists(identifierName(node["object"]), (name) => A.contains(globalObjects, name)) &&
    O.exists(propertyOf(node), (name) => name === "Promise"))

/** The member a call is made on: `x.name(…)` or `x["name"](…)`, its object and its name; none for any other call. */
const memberCalled = (call: Node): O.Option<{ readonly object: unknown; readonly name: string }> => {
  const callee = call["callee"]
  if (!isNode(callee) || callee.type !== "MemberExpression") return O.none()
  return O.map(propertyOf(callee), (name) => ({ object: callee["object"], name }))
}

/** The nodes a field holds, when it holds a list. */
const nodesIn = (value: unknown): ReadonlyArray<Node> => (A.isArray(value) ? A.filter(value, isNode) : [])

/** The names the file's imports bind: a module's namespace, or one of its exports. */
const importedNames = (program: Node): ReadonlyArray<string> =>
  A.flatMap(
    A.filter(nodesIn(program["body"]), (node) => node.type === "ImportDeclaration"),
    (declaration: Node) =>
      A.filterMap(
        nodesIn(declaration["specifiers"]),
        Filter.fromPredicateOption((specifier) => identifierName(specifier["local"]))
      )
  )

/** One node of the walk, with the field of its parent it stands in, and that parent. */
interface Placed {
  readonly node: Node
  readonly within: O.Option<{ readonly parent: Node; readonly key: string }>
}

/** A node's children, each with the field it stands in. */
const placedUnder = (parent: Node): ReadonlyArray<Placed> =>
  A.flatMap(R.toEntries(parent), ([key, value]) =>
    key === "parent"
      ? []
      : A.map(A.isArray(value) ? A.filter(value, isNode) : isNode(value) ? [value] : [], (node) => ({
          node,
          within: O.some({ parent, key })
        }))
  )

/**
 * What a reference to `Promise` is, by where it stands: made (`new`), asked a member of (`Promise.all`, called or
 * not), or handed on as a value. A name in a type or a key is none of them.
 */
const referenceUse = (placed: Placed): O.Option<PromiseUse> =>
  O.match(placed.within, {
    onNone: () => O.some(PromiseUse.Enum.Value),
    onSome: (within): O.Option<PromiseUse> =>
      O.orElse(madeOrAsked(within), () => (onlyNames(within) ? O.none() : O.some(PromiseUse.Enum.Value)))
  })

/** A reference made (`new Promise`) or asked a member of (`Promise.all`), by the field it stands in. */
const madeOrAsked = ({ key, parent }: { readonly parent: Node; readonly key: string }): O.Option<PromiseUse> => {
  if (parent.type === "NewExpression" && key === "callee") return O.some(PromiseUse.Enum.New)
  if (parent.type === "MemberExpression" && key === "object") return O.some(PromiseUse.Enum.Static)
  return O.none()
}

/** Whether a reference only names something: a member's name, a key, or a name in a type. */
const onlyNames = ({ key, parent }: { readonly parent: Node; readonly key: string }): boolean =>
  // `x.Promise`: a member's name after a dot, unless the member is the global object's, read as a whole.
  (parent.type === "MemberExpression" && key === "property" && parent["computed"] !== true) ||
  A.contains(naming, key) ||
  parent.type === "TSTypeReference" ||
  parent.type === "TSQualifiedName"

/** What a node is, as a use of a Promise, when it is one, given the names the file's imports bind. */
const useOf: {
  (imported: ReadonlyArray<string>): (placed: Placed) => O.Option<PromiseUse>
  (placed: Placed, imported: ReadonlyArray<string>): O.Option<PromiseUse>
} = dual(2, (placed: Placed, imported: ReadonlyArray<string>): O.Option<PromiseUse> => {
  const { node } = placed
  if (isPromise(node)) return referenceUse(placed)
  // `runPromise` itself, called or not: `pipe(effect, Effect.runPromise)`, `const run = Effect.runPromise`.
  if (node.type === "MemberExpression" && O.exists(propertyOf(node), (name) => isPromiseRunner(name))) {
    return O.some(PromiseUse.Enum.Run)
  }
  if (
    O.exists(identifierName(node), (name) => isPromiseRunner(name)) &&
    O.match(placed.within, {
      onNone: () => true,
      onSome: ({ key, parent }) =>
        !(parent.type === "MemberExpression" && key === "property") && !A.contains(naming, key)
    })
  ) {
    return O.some(PromiseUse.Enum.Run)
  }
  return Match.value(node.type).pipe(
    // A runner imported by name, under any name (`runPromise as go`): the name it is imported under does not matter.
    Match.when("ImportSpecifier", () =>
      O.exists(specifierName(node["imported"]), isPromiseRunner) ? O.some(PromiseUse.Enum.Run) : O.none()
    ),
    // `export { runPromise as runApp } from "effect/Effect"`: passed on to another module under any name.
    Match.when("ExportSpecifier", () =>
      O.exists(specifierName(node["local"]), isPromiseRunner) ? O.some(PromiseUse.Enum.Run) : O.none()
    ),
    // `const { runPromise: go } = Effect`, from a runtime too: taken out of an object under another name.
    Match.when("ObjectPattern", () =>
      A.some(nodesIn(node["properties"]), (property) => O.exists(identifierName(property["key"]), isPromiseRunner))
        ? O.some(PromiseUse.Enum.Run)
        : O.none()
    ),
    // `const { Promise: Q } = globalThis`: Promise taken out of the global object under another name.
    Match.when("VariableDeclarator", () =>
      isNode(node["id"]) &&
      node["id"].type === "ObjectPattern" &&
      O.exists(identifierName(node["init"]), (name) => A.contains(globalObjects, name)) &&
      A.some(nodesIn(node["id"]["properties"]), (property) =>
        O.exists(identifierName(property["key"]), (name) => name === "Promise")
      )
        ? O.some(PromiseUse.Enum.Value)
        : O.none()
    ),
    Match.whenOr("FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression", () =>
      node["async"] === true ? O.some(PromiseUse.Enum.Async) : O.none()
    ),
    Match.when("AwaitExpression", () => O.some(PromiseUse.Enum.Await)),
    Match.when("ForOfStatement", () => (node["await"] === true ? O.some(PromiseUse.Enum.Await) : O.none())),
    Match.when("TSTypeReference", () =>
      O.exists(identifierName(node["typeName"]), (name) => A.contains(promiseNames, name))
        ? O.some(PromiseUse.Enum.Type)
        : O.none()
    ),
    Match.when("CallExpression", () =>
      O.flatMap(memberCalled(node), ({ name, object }): O.Option<PromiseUse> => {
        // A member of `Promise` is said once, where `Promise` is read; `runPromise` where it is named.
        if (isPromise(object) || isPromiseRunner(name)) return O.none()
        if (!A.contains(chained, name)) return O.none()
        // A module's member (`Effect.catch`, `Story.then`) is no promise's.
        return O.exists(identifierName(object), (on) => A.contains(imported, on))
          ? O.none()
          : O.some(PromiseUse.Enum.Chain)
      })
    ),
    Match.orElse(() => O.none())
  )
})

const byLine: Order.Order<PromiseAt> = Order.mapInput(Order.Number, (found: PromiseAt) => found.line)

/**
 * Every use of a Promise in `source`, or where and why it was not read.
 *
 * **Details**
 *
 * For `export const f = async () => 1`, the read case holds one async occurrence on line 1.
 *
 * @category converting
 */
export const readPromises = (input: { readonly file: string; readonly source: string }): PromiseRead => {
  const { file, source } = input
  const lineAt = linesOf(source)
  const unreadAt = (stopped: Stopped): PromiseRead =>
    PromiseRead.cases.Unread.make({ line: lineAt(stopped.at), unread: stopped.unread })
  const whole = readProgram({ file, source })
  if (Result.isFailure(whole)) return unreadAt(whole.failure)
  const program = whole.success.program
  const imported = importedNames(program)
  const walk = function* (): IterableIterator<Placed> {
    const pending: Array<Placed> = [{ node: program, within: O.none() }]
    while (A.isArrayNonEmpty(pending)) {
      const placed = A.lastNonEmpty(pending)
      pending.pop()
      yield placed
      for (const next of A.reverse(placedUnder(placed.node))) pending.push(next)
    }
  }
  const found = Iterable.filterMap(
    walk(),
    Filter.fromPredicateOption((placed: Placed) =>
      O.map(useOf(placed, imported), (use) => PromiseAt.make({ line: lineAt(placed.node.start), use }))
    )
  )
  return PromiseRead.cases.Read.make({ found: A.sort(found, byLine) })
}
