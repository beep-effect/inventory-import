/**
 * How the package quality loop's four laws read a file (explorations/ideal-architecture, decision of 2026-12-01, "four
 * law candidates start as laws"). Each reads the syntax tree alone and gives the offset of each place that breaks its
 * rule: a test that narrows a `Result`, an `Exit` or an `Option` by hand; `O.match` with an identity `onSome`; a type
 * alias that is a union of string literals; and an arrow test body that returns `Effect.gen`. What each reads, and
 * what it leaves, is said beside it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Node } from "./tryCode.ts"
import { child, children, nameOf, nodes, nodesIn, syntaxNodeTypes } from "./tryCode.ts"

/** The node itself, or the expression a pair of brackets holds. */
const unwrapped = (node: Node): Node =>
  node.type === "ParenthesizedExpression"
    ? O.match(child(node, "expression"), { onNone: () => node, onSome: unwrapped })
    : node

/** `Owner.name` read plainly: the owner's and the member's names, when the node is that and not computed. */
const memberNames = (node: Node): O.Option<{ readonly owner: string; readonly name: string }> => {
  if (node.type !== "MemberExpression" || node["computed"] === true) return O.none()
  return O.flatMap(child(node, "object"), (object) =>
    O.map(child(node, "property"), (property) => ({ owner: nameOf(unwrapped(object)), name: nameOf(property) }))
  )
}

/** The callee and arguments of a call, unwrapped. */
const callOf = (node: Node): O.Option<{ readonly callee: Node; readonly args: ReadonlyArray<Node> }> =>
  node.type === "CallExpression"
    ? O.map(child(node, "callee"), (callee) => ({
        callee: unwrapped(callee),
        args: A.map(nodes(node["arguments"]), unwrapped)
      }))
    : O.none()

/** The modules whose `is…` guards a test narrows by hand, each under its one name (`docs/standards/effect-imports.md`). */
const narrowedModules: ReadonlyArray<string> = ["Result", "Exit", "O", "Option"]
/** The guards whose result a test asserts true or false by hand, of the modules above. */
const narrowingGuards: ReadonlyArray<string> = ["isSuccess", "isFailure", "isSome", "isNone"]
/** The modules whose `is…` guards a test passes to `expect(...).toBe(true)`: the narrowed ones and Schema's. */
const expectedModules: ReadonlyArray<string> = [...narrowedModules, "S", "Schema", "P", "Predicate"]

/** Whether a call is `Module.guard(…)` for one of `modules` and a guard `guarded` answers, or such a guard curried once. */
const isGuardCall = (input: {
  readonly node: Node
  readonly modules: ReadonlyArray<string>
  readonly guarded: (name: string) => boolean
}): boolean =>
  O.match(callOf(input.node), {
    onNone: () => false,
    onSome: ({ callee }) => {
      const direct = O.match(memberNames(callee), {
        onNone: () => false,
        onSome: ({ name, owner }) => A.contains(input.modules, owner) && input.guarded(name)
      })
      return direct || (callee.type === "CallExpression" && isGuardCall({ ...input, node: callee }))
    }
  })

/** Whether a node is the literal `true` or `false`. */
const isBooleanLiteral = (node: Node): boolean => node.type === syntaxNodeTypes.Literal && P.isBoolean(node["value"])

/**
 * The places of a test that narrows a `Result`, an `Exit` or an `Option` by hand, each as its offset:
 * `assertTrue(Result.isSuccess(x))` and `assertFalse(…)` of `isSuccess`, `isFailure`, `isSome` or `isNone`; and
 * `expect(Module.is…(x)).toBe(true)` (or `false`) for `Result`, `Exit`, `Option`, `Schema` and `Predicate`, Schema's
 * curried `S.is(X)(x)` among them. It reads the call only, not what the test does with the value after.
 *
 * **Example** (Locating an assertion on an Option guard)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { handNarrowings } from "./loopLawsCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "assertTrue(O.isSome(x))"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * handNarrowings(program) // => [0]
 * ```
 *
 * @category getters
 */
export const handNarrowings = (program: Node): ReadonlyArray<number> =>
  A.map(
    nodesIn({
      program,
      pick: (node): O.Option<true> =>
        O.flatMap(callOf(node), ({ args, callee }) => {
          const asserted =
            callee.type === syntaxNodeTypes.Identifier &&
            A.contains(["assertTrue", "assertFalse"], nameOf(callee)) &&
            O.match(A.head(args), {
              onNone: () => false,
              onSome: (first) =>
                isGuardCall({
                  node: first,
                  modules: narrowedModules,
                  guarded: (name) => A.contains(narrowingGuards, name)
                })
            })
          const expected =
            O.match(memberNames(callee), { onNone: () => false, onSome: ({ name }) => name === "toBe" }) &&
            A.match(args, { onEmpty: () => false, onNonEmpty: (all) => isBooleanLiteral(A.headNonEmpty(all)) }) &&
            child(callee, "object").pipe(
              O.flatMap((object) => callOf(unwrapped(object))),
              O.match({
                onNone: () => false,
                onSome: (inner) =>
                  inner.callee.type === syntaxNodeTypes.Identifier &&
                  nameOf(inner.callee) === "expect" &&
                  O.match(A.head(inner.args), {
                    onNone: () => false,
                    onSome: (first) =>
                      isGuardCall({ node: first, modules: expectedModules, guarded: Str.startsWith("is") })
                  })
              })
            )
          return asserted || expected ? O.some(true) : O.none()
        })
    }),
    ({ at }) => at
  )

/** Whether a function node gives back its one parameter unchanged: `(a) => a`, or `identity` itself. */
const isIdentity = (node: Node): boolean => {
  const value = unwrapped(node)
  if (value.type === syntaxNodeTypes.Identifier) return nameOf(value) === "identity"
  if (value.type === "MemberExpression") {
    return O.match(memberNames(value), { onNone: () => false, onSome: ({ name }) => name === "identity" })
  }
  if (value.type !== "ArrowFunctionExpression" || value["expression"] !== true) return false
  return A.match(nodes(value["params"]), {
    onEmpty: () => false,
    onNonEmpty: (params) =>
      A.length(params) === 1 &&
      A.headNonEmpty(params).type === syntaxNodeTypes.Identifier &&
      O.match(child(value, "body"), {
        onNone: () => false,
        onSome: (body) =>
          unwrapped(body).type === syntaxNodeTypes.Identifier &&
          nameOf(unwrapped(body)) === nameOf(A.headNonEmpty(params))
      })
  })
}

/** The `onSome` of an object literal of handlers, if it has one written as a plain key. */
const onSomeOf = (handlers: Node): O.Option<Node> =>
  handlers.type === "ObjectExpression"
    ? O.flatMap(
        A.findFirst(
          nodes(handlers["properties"]),
          (property) =>
            property.type === syntaxNodeTypes.Property &&
            property["computed"] !== true &&
            O.match(child(property, "key"), { onNone: () => false, onSome: (key) => nameOf(key) === "onSome" })
        ),
        (property) => child(property, "value")
      )
    : O.none()

/**
 * An `O.match` whose `onSome` gives its value back, in the parts its fix reads: the call, its callee, its arguments,
 * its handlers and its `onSome`.
 *
 * **Details**
 *
 * `callee` and each of `args` are read out of any brackets around them, as the law reads them; `handlers` is the last
 * argument, an object literal; `onSome` is the value of its `onSome`, out of any brackets: `identity`, `F.identity` or
 * `(a) => a`.
 *
 * @category models
 */
export interface IdentityMatch {
  /** The call, `O.match(…)`. */
  readonly call: Node
  /** Its callee, `O.match`. */
  readonly callee: Node
  /** Its arguments, the handlers last. */
  readonly args: ReadonlyArray<Node>
  /** The object literal of handlers. */
  readonly handlers: Node
  /** The value of its `onSome`, which gives its value back. */
  readonly onSome: Node
}

/**
 * The parts of `O.match(x, { onNone, onSome })`, or of its data-last `O.match({ onNone, onSome })`, whose `onSome`
 * gives its value back: `identity`, `F.identity` or `(a) => a`. That is `O.getOrElse(x, onNone)`, a fallback the
 * defaults law counts as one.
 *
 * **When to use**
 *
 * Where a place is rewritten as well as found: the law's offsets and its fix read the same match.
 *
 * **Example** (Reading the onSome of an identity match)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { identityMatchOf } from "./loopLawsCode.ts"
 * import { child, nodes, parsedAs } from "./tryCode.ts"
 *
 * const source = "O.match(x, { onNone: () => 0, onSome: (a) => a })"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * const statement = nodes(program["body"])[0]!
 * const call = O.getOrThrow(child(statement, "expression"))
 * O.map(identityMatchOf(call), (match) => match.onSome.type) // => O.some("ArrowFunctionExpression")
 * ```
 *
 * @category getters
 */
export const identityMatchOf = (node: Node): O.Option<IdentityMatch> =>
  O.flatMap(callOf(node), ({ args, callee }) =>
    pipe(
      A.last(args),
      O.filter(() => O.exists(memberNames(callee), ({ name, owner }) => owner === "O" && name === "match")),
      O.flatMap((handlers) =>
        pipe(
          onSomeOf(handlers),
          O.filter(isIdentity),
          O.map((onSome) => ({ call: node, callee, args, handlers, onSome: unwrapped(onSome) }))
        )
      )
    )
  )

/**
 * Whether a node is `O.match(x, { onNone, onSome })`, or its data-last `O.match({ onNone, onSome })`, whose `onSome`
 * gives its value back (`identityMatchOf`).
 *
 * **Example** (Recognizing an identity handler for Some)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { isIdentityMatch } from "./loopLawsCode.ts"
 * import { child, nodes, parsedAs } from "./tryCode.ts"
 *
 * const source = "O.match(x, { onNone: () => 0, onSome: identity })"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * const statement = nodes(program["body"])[0]!
 * const call = O.getOrThrow(child(statement, "expression"))
 * isIdentityMatch(call) // => true
 * ```
 *
 * @category predicates
 */
export const isIdentityMatch = (node: Node): boolean => O.isSome(identityMatchOf(node))

/**
 * The places of an `O.match` whose `onSome` gives its value back (`identityMatchOf`).
 *
 * **Example** (Locating an Option match with an identity handler)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { identityMatches } from "./loopLawsCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "O.match(x, { onNone: () => 0, onSome: identity })"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * identityMatches(program) // => [0]
 * ```
 *
 * @category getters
 */
export const identityMatches = (program: Node): ReadonlyArray<number> =>
  A.map(nodesIn({ program, pick: identityMatchOf }), ({ at }) => at)

/** Whether a type is a string literal type. */
const isStringLiteralType = (node: Node): boolean =>
  node.type === "TSLiteralType" &&
  O.match(child(node, "literal"), { onNone: () => false, onSome: (literal) => P.isString(literal["value"]) })

/**
 * The places of a type alias that is a union of string literals (`type Outcome = "ready" | "left-out"`), each at the
 * alias. An alias inside a `declare namespace` is not read: that is where a schema's encoded side is written out.
 *
 * **Example** (Locating a union of two string literals)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { literalUnionAliases } from "./loopLawsCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "type K = \"a\" | \"b\""
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * literalUnionAliases(program) // => [0]
 * ```
 *
 * @category getters
 */
export const literalUnionAliases = (program: Node): ReadonlyArray<number> =>
  A.unfold(A.make(program), (left) => {
    for (let node = left.pop(); node !== undefined; node = left.pop()) {
      if (node.type === "TSModuleDeclaration" && node["declare"] === true) continue
      const matches =
        node.type === "TSTypeAliasDeclaration" &&
        O.exists(child(node, "typeAnnotation"), (type) => {
          if (type.type !== "TSUnionType") return false
          const members = nodes(type["types"])
          return A.length(members) > 1 && A.every(members, isStringLiteralType)
        })
      for (const next of A.reverse(children(node))) left.push(next)
      if (matches) return O.some([node.start, left])
    }
    return O.none()
  })

/** The name a call's callee starts from: `it` for `it.effect.each(…)`, through members and calls. */
const calleeRoot = (node: Node): string => {
  const at = unwrapped(node)
  if (at.type === syntaxNodeTypes.Identifier) return nameOf(at)
  const next =
    at.type === "MemberExpression" ? child(at, "object") : at.type === "CallExpression" ? child(at, "callee") : O.none()
  return O.match(next, { onNone: () => "", onSome: calleeRoot })
}

/** Whether an expression is `Effect.gen(…)`, or `Effect.scoped(Effect.gen(…))`. */
const isGenerator = (node: Node): boolean =>
  O.match(callOf(unwrapped(node)), {
    onNone: () => false,
    onSome: ({ args, callee }) =>
      O.match(memberNames(callee), {
        onNone: () => false,
        onSome: ({ name, owner }) =>
          owner === "Effect" &&
          (name === "gen" ||
            (name === "scoped" &&
              A.match(args, { onEmpty: () => false, onNonEmpty: (all) => isGenerator(A.headNonEmpty(all)) })))
      })
  })

/**
 * The places of a test body that is an arrow giving back `Effect.gen(…)` or `Effect.scoped(Effect.gen(…))`, each at
 * the arrow: an argument of a call that starts from `it` or `test` (`it.effect`, `it.scoped`, `it.effect.each(…)`).
 * The global rule is that a function giving back an effect's generator is `Effect.fn` or `Effect.fnUntraced`.
 *
 * **Example** (Locating the arrow that wraps an effect test body)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { thunkedGenerators } from "./loopLawsCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "it.effect(\"a\", () => Effect.gen(function* () {}))"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * thunkedGenerators(program) // => [15]
 * ```
 *
 * @category getters
 */
export const thunkedGenerators = (program: Node): ReadonlyArray<number> =>
  A.flatMap(
    nodesIn({
      program,
      pick: (node): O.Option<ReadonlyArray<Node>> =>
        O.flatMap(callOf(node), ({ args, callee }) =>
          A.contains(["it", "test"], calleeRoot(callee)) ? O.some(args) : O.none()
        )
    }),
    ({ form }) =>
      A.filterMap(form, (arg) =>
        arg.type === "ArrowFunctionExpression" &&
        arg["expression"] === true &&
        O.match(child(arg, "body"), { onNone: () => false, onSome: isGenerator })
          ? Result.succeed(arg.start)
          : Result.failVoid
      )
  )
