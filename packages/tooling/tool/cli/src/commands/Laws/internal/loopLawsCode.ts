/**
 * How the package quality loop's four laws read a file (explorations/ideal-architecture, decision of 2026-12-01, "four
 * law candidates start as laws"). Each reads the syntax tree alone and gives the offset of each place that breaks its
 * rule: a test that narrows a `Result`, an `Exit` or an `Option` by hand; `O.match` with an identity `onSome`; a type
 * alias that is a union of string literals; and an arrow test body that returns `Effect.gen`. What each reads, and
 * what it leaves, is said beside it. The first and second give the parts of a place (`handNarrowingOf`,
 * `identityMatchOf`) that their fixes rewrite. The last has a safe fix (`testBodyRewrites`), and the one thing not to
 * break is that it rewrites only places the law refuses, each one only where `Effect.fnUntraced` runs the body as it
 * ran.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { RewriteDraft, SpanEdit } from "../../Fix/Fix.schema.ts"
import type { WantedImport } from "./fixReads.ts"
import { declaredIn, importOf, plainArrow } from "./fixReads.ts"
import type { Node } from "./tryCode.ts"
import { child, children, nameOf, nodes, nodesIn, preorder, syntaxNodeTypes, typeIs } from "./tryCode.ts"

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

/** Whether a call is an `is…` guard of one of `expectedModules`, Schema's curried `S.is(X)(x)` among them. */
const isExpectedGuard = (node: Node): boolean =>
  isGuardCall({ node, modules: expectedModules, guarded: Str.startsWith("is") })

/** Whether a call is a guard of `narrowedModules` that a test narrows by hand. */
const isNarrowingGuard = (node: Node): boolean =>
  isGuardCall({ node, modules: narrowedModules, guarded: (name) => A.contains(narrowingGuards, name) })

/** Whether a callee is an identifier named one of `names`. */
const calledAs =
  (names: ReadonlyArray<string>) =>
  (callee: Node): boolean =>
    callee.type === syntaxNodeTypes.Identifier && A.contains(names, nameOf(callee))

/**
 * A place `handNarrowings` refuses, in the parts its fix reads.
 *
 * **Details**
 *
 * `call` is the whole call the law refuses: `assertTrue(G)` itself, or `expect(G).toBe(b)`. `assertCall` is the call
 * of the assert the test names, `assertTrue(G)` or `expect(G)`, and `assert` its callee, an identifier. `guard` is
 * `G`, its first argument out of any brackets. `expected` is the first argument of `.toBe(…)`, the literal `true` or
 * `false`, and none for `assertTrue` and `assertFalse`. `byHand` says whether `G` is a guard of `Result`, `Exit` or
 * `Option` that `assertTrue(G)` narrows by hand too: always for `assertTrue` and `assertFalse`.
 *
 * @category models
 */
export interface HandNarrowing {
  /** The call the law refuses. */
  readonly call: Node
  /** The call of the assert the test names. */
  readonly assertCall: Node
  /** Its callee: `assertTrue`, `assertFalse` or `expect`. */
  readonly assert: Node
  /** The guard asserted, out of any brackets. */
  readonly guard: Node
  /** The boolean `.toBe(…)` is given, for `expect`. */
  readonly expected: O.Option<Node>
  /** Whether `assertTrue(G)` would be refused as well. */
  readonly byHand: boolean
}

/** `assertTrue(G)` or `assertFalse(G)`, `G` a guard of `Result`, `Exit` or `Option`. */
const assertedOf = (node: Node): O.Option<HandNarrowing> =>
  O.flatMap(callOf(node), ({ args, callee }) =>
    calledAs(["assertTrue", "assertFalse"])(callee)
      ? A.head(args).pipe(
          O.filter(isNarrowingGuard),
          O.map((guard): HandNarrowing => ({
            call: node,
            assertCall: node,
            assert: callee,
            guard,
            expected: O.none(),
            byHand: true
          }))
        )
      : O.none()
  )

/** The parts of `expect(G)` when a node is that call and `G` an `is…` guard of `expectedModules`. */
const expectCallOf = (assertCall: Node): O.Option<{ readonly assert: Node; readonly guard: Node }> =>
  O.flatMap(callOf(assertCall), ({ args, callee }) =>
    calledAs(["expect"])(callee)
      ? A.head(args).pipe(
          O.filter(isExpectedGuard),
          O.map((guard) => ({ assert: callee, guard }))
        )
      : O.none()
  )

/** `expect(G).toBe(b)`, `b` the literal `true` or `false` and `G` an `is…` guard of `expectedModules`. */
const expectedOf = (node: Node): O.Option<HandNarrowing> =>
  O.flatMap(callOf(node), ({ args, callee }) =>
    pipe(
      A.head(args),
      O.filter(isBooleanLiteral),
      O.filter(() => O.exists(memberNames(callee), ({ name }) => name === "toBe")),
      O.flatMap((literal) =>
        child(callee, "object").pipe(
          O.map(unwrapped),
          O.flatMap((assertCall) =>
            O.map(expectCallOf(assertCall), ({ assert, guard }): HandNarrowing => ({
              call: node,
              assertCall,
              assert,
              guard,
              expected: O.some(literal),
              byHand: isNarrowingGuard(guard)
            }))
          )
        )
      )
    )
  )

/**
 * The parts of a place `handNarrowings` refuses, when a node is one: `assertTrue(G)` or `assertFalse(G)` of a guard of
 * `Result`, `Exit` or `Option`, or `expect(G).toBe(true)` (or `false`) of an `is…` guard of `Result`, `Exit`,
 * `Option`, `Schema` or `Predicate`.
 *
 * **When to use**
 *
 * Where a place is rewritten as well as found: the law's offsets and its fix read the same parts.
 *
 * **Example** (Reading the guard of an expect)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { handNarrowingOf } from "./loopLawsCode.ts"
 * import { child, nameOf, nodes, parsedAs } from "./tryCode.ts"
 *
 * const source = "expect(O.isNone(x)).toBe(true)"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * const call = O.getOrThrow(child(nodes(program["body"])[0]!, "expression"))
 * O.map(handNarrowingOf(call), (place) => nameOf(place.assert)) // => O.some("expect")
 * ```
 *
 * @category getters
 */
export const handNarrowingOf = (node: Node): O.Option<HandNarrowing> =>
  O.orElse(assertedOf(node), () => expectedOf(node))

/**
 * The places of a test that narrows a `Result`, an `Exit` or an `Option` by hand, each as its offset:
 * `assertTrue(Result.isSuccess(x))` and `assertFalse(…)` of `isSuccess`, `isFailure`, `isSome` or `isNone`; and
 * `expect(Module.is…(x)).toBe(true)` (or `false`) for `Result`, `Exit`, `Option`, `Schema` and `Predicate`, Schema's
 * curried `S.is(X)(x)` among them. It reads the call only, not what the test does with the value after
 * (`handNarrowingOf`).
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
  A.map(nodesIn({ program, pick: handNarrowingOf }), ({ at }) => at)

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

/** Whether an argument of a test's call is an arrow whose expression body is `Effect.gen(…)`, scoped or not. */
const isThunkedGenerator = (arg: Node): boolean =>
  arg.type === "ArrowFunctionExpression" && arg["expression"] === true && O.exists(child(arg, "body"), isGenerator)

/** The arrows `thunkedGenerators` refuses, each the argument of a call that starts from `it` or `test`. */
const thunkedArrows = (program: Node): ReadonlyArray<Node> =>
  A.flatMap(
    nodesIn({
      program,
      pick: (node): O.Option<ReadonlyArray<Node>> =>
        O.flatMap(callOf(node), ({ args, callee }) =>
          A.contains(["it", "test"], calleeRoot(callee)) ? O.some(args) : O.none()
        )
    }),
    ({ form }) => A.filter(form, isThunkedGenerator)
  )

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
  A.map(thunkedArrows(program), (arrow) => arrow.start)

/**
 * The one argument of `Effect.<name>(…)` when the node is that call, given that one argument and no type argument: a
 * type argument the rewrite cannot carry.
 */
const onlyArgumentOf = (call: { readonly node: Node; readonly name: string }): O.Option<Node> =>
  O.flatMap(
    O.liftPredicate(unwrapped(call.node), (node) => O.isNone(child(node, "typeArguments"))),
    (node) =>
      O.flatMap(callOf(node), ({ args, callee }) =>
        O.exists(memberNames(callee), ({ name, owner }) => owner === "Effect" && name === call.name) &&
        A.length(args) === 1
          ? A.head(args)
          : O.none()
      )
  )

/** Whether a node opens a receiver of its own: a function that is not an arrow binds its own `this` and `arguments`. */
const ownsReceiver = (node: Node): boolean => typeIs(node, ["FunctionDeclaration", "FunctionExpression"])

/** Whether a node is `this` or `arguments`. */
const isReceiver = (node: Node): boolean =>
  node.type === "ThisExpression" || (node.type === syntaxNodeTypes.Identifier && nameOf(node) === "arguments")

/**
 * Whether a generator reads its own `this` or `arguments`: anywhere in it but inside a nested function that is not an
 * arrow. `Effect.gen` calls it with neither; `Effect.fnUntraced` passes its caller's.
 */
const readsReceiver = (generator: Node): boolean =>
  Iterable.some(
    preorder(children(generator), (node) => (ownsReceiver(node) ? [] : children(node))),
    isReceiver
  )

/**
 * Whether `Effect.fnUntraced` runs a generator as `Effect.gen` does: a `function*` that is not `async`, with no
 * parameter and no type parameter, that reads neither its `this` nor its `arguments`.
 */
const isMovable = (generator: Node): boolean =>
  generator.type === "FunctionExpression" &&
  generator["generator"] === true &&
  generator["async"] !== true &&
  A.isReadonlyArrayEmpty(nodes(generator["params"])) &&
  O.isNone(child(generator, "typeParameters")) &&
  !readsReceiver(generator)

/** The generator of `Effect.gen(G)` when `G` is its one argument and `Effect.fnUntraced` runs it the same way. */
const movableGeneratorOf = (node: Node): O.Option<Node> => O.filter(onlyArgumentOf({ node, name: "gen" }), isMovable)

/** The generator an arrow's body runs, and whether the body is `Effect.scoped(Effect.gen(G))`, not `Effect.gen(G)`. */
interface GeneratorBody {
  readonly generator: Node
  readonly scoped: boolean
}

/** What an arrow's body runs, when it is `Effect.gen(G)` or `Effect.scoped(Effect.gen(G))` and nothing more. */
const bodyShapeOf = (body: Node): O.Option<GeneratorBody> =>
  movableGeneratorOf(body).pipe(
    O.map((generator): GeneratorBody => ({ generator, scoped: false })),
    O.orElse(() =>
      onlyArgumentOf({ node: body, name: "scoped" }).pipe(
        O.flatMap(movableGeneratorOf),
        O.map((generator): GeneratorBody => ({ generator, scoped: true }))
      )
    )
  )

/** Whether a parameter is one plain name: not destructured, defaulted or rest, and with no decorator. */
const isNameParameter = (parameter: Node): boolean =>
  parameter.type === syntaxNodeTypes.Identifier && A.isReadonlyArrayEmpty(nodes(parameter["decorators"]))

/**
 * Whether an arrow can become `Effect.fnUntraced`: written plainly (`plainArrow`), with at most one parameter, a
 * plain name.
 */
const isPlainArrow = (arrow: Node): boolean => {
  const params = nodes(arrow["params"])
  return plainArrow(arrow) && A.length(params) < 2 && A.every(params, isNameParameter)
}

/** Whether a text holds a comment, or a `/` that might open one: the text outside the generator holds no other. */
const mayHoldComment = Str.includes("/")

/** Whether the arrow's text outside its generator holds a comment, which the rewrite would drop. */
const commentOutside = (at: { readonly source: string; readonly arrow: Node; readonly generator: Node }): boolean =>
  pipe(at.source, Str.slice(at.arrow.start, at.generator.start), mayHoldComment) ||
  pipe(at.source, Str.slice(at.generator.end, at.arrow.end), mayHoldComment)

/**
 * The generator's text with `name` as its one parameter, written after its opening parenthesis; none when a comment
 * may stand before that parenthesis, which could hold one of its own.
 */
const withParameter = (at: { readonly text: string; readonly name: string }): O.Option<string> =>
  O.flatMap(Str.indexOf("(")(at.text), (open) =>
    pipe(at.text, Str.slice(0, open), mayHoldComment)
      ? O.none()
      : O.some(`${Str.slice(0, open + 1)(at.text)}${at.name}${Str.slice(open + 1)(at.text)}`)
  )

/** The generator's text as `Effect.fnUntraced` takes it: whole, with the arrow's one parameter, if any, as its own. */
const generatorText = (at: {
  readonly source: string
  readonly generator: Node
  readonly parameter: O.Option<Node>
}): O.Option<string> => {
  const text = Str.slice(at.generator.start, at.generator.end)(at.source)
  return O.match(at.parameter, {
    onNone: () => O.some(text),
    onSome: (parameter) => withParameter({ text, name: nameOf(parameter) })
  })
}

/** `Effect.fnUntraced(G)`, with `Effect.scoped` after `G` for a body that was scoped. */
const untracedText = (at: { readonly generator: string; readonly scoped: boolean }): string =>
  `Effect.fnUntraced(${at.generator}${at.scoped ? ", Effect.scoped" : ""})`

/** The rewrite of one refused arrow, when it is in the safe set: its whole span written as `Effect.fnUntraced`. */
const rewriteOf = (at: { readonly source: string; readonly arrow: Node }): O.Option<RewriteDraft> =>
  pipe(
    O.liftPredicate(at.arrow, isPlainArrow),
    O.flatMap((arrow: Node) => child(arrow, "body")),
    O.flatMap(bodyShapeOf),
    O.filter(
      (shape: GeneratorBody) => !commentOutside({ source: at.source, arrow: at.arrow, generator: shape.generator })
    ),
    O.flatMap((shape: GeneratorBody) =>
      O.map(
        generatorText({ source: at.source, generator: shape.generator, parameter: A.head(nodes(at.arrow["params"])) }),
        (generator) =>
          RewriteDraft.make({
            at: at.arrow.start,
            what: "Effect.fnUntraced for an arrow that gives back Effect.gen",
            edits: [
              SpanEdit.make({
                start: at.arrow.start,
                end: at.arrow.end,
                text: untracedText({ generator, scoped: shape.scoped })
              })
            ]
          })
      )
    )
  )

/** The `Effect` a rewritten body reads: Effect's own module, imported whole and declared nowhere else. */
const effectImport: WantedImport = { name: "Effect", source: "effect/Effect", kind: "ImportNamespaceSpecifier" }

/** Whether `Effect` in a file can only be the module: imported whole from `effect/Effect` and declared nowhere else. */
const effectIsModule = (program: Node): boolean =>
  O.isSome(importOf({ program, declared: declaredIn(program) })(effectImport))

/**
 * The safe fix of `thunkedGenerators`: each refused arrow written as `Effect.fnUntraced`, its generator's text copied
 * whole, so a comment inside it is kept.
 *
 * **Details**
 *
 * `() => Effect.gen(G)` becomes `Effect.fnUntraced(G)`, `() => Effect.scoped(Effect.gen(G))` becomes
 * `Effect.fnUntraced(G, Effect.scoped)`, and an arrow with one plain parameter gives it to `G`. The arrow's span is
 * the one edit, and its offset is the place `thunkedGenerators` gives.
 *
 * A place is left as it is, still refused, unless all of these hold: the arrow is not `async`, has no type on it and at
 * most one parameter, a plain name; the body is exactly `Effect.gen(G)` or `Effect.scoped(Effect.gen(G))`, with one
 * argument to each and no type argument; `G` is a `function*` that is not `async`, has no parameter or type parameter,
 * and reads neither its `this` nor its `arguments`; no comment stands in the arrow outside `G`; and the file declares
 * `Effect` once, by `import * as Effect from "effect/Effect"`, and nowhere else in any scope. In each case left, `Effect.fnUntraced` would bind something
 * differently, lose a type or drop a comment.
 *
 * **Example** (Rewriting a scoped test body)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { testBodyRewrites } from "./loopLawsCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = 'import * as Effect from "effect/Effect"\nit.effect("a", () => Effect.scoped(Effect.gen(function* () {})))'
 * const program = O.getOrThrow(parsedAs({ file: "a.test.ts", source }).program)
 * A.map(testBodyRewrites({ program, source }), (draft) => A.headNonEmpty(draft.edits).text) // => ["Effect.fnUntraced(function* () {}, Effect.scoped)"]
 * ```
 *
 * @category getters
 */
export const testBodyRewrites = (file: {
  readonly program: Node
  readonly source: string
}): ReadonlyArray<RewriteDraft> => {
  const arrows = thunkedArrows(file.program)
  return A.isReadonlyArrayNonEmpty(arrows) && effectIsModule(file.program)
    ? A.filterMap(
        arrows,
        Filter.fromPredicateOption((arrow: Node) => rewriteOf({ source: file.source, arrow }))
      )
    : A.empty()
}
