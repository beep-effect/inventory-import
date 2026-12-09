/**
 * What the dual-helper and readonly laws read in a file's tree.
 *
 * **Details**
 *
 * A helper is a function of ours given a name where it is declared: `function f(a, b) {}`, `const f = (a, b) => …`
 * with no type of its own on `f`, or `const f = Effect.fn("f")(function* (a, b) {…})`. What a library's type sets the
 * order of is not read outside service contracts and layer implementations: a function handed to a call, a method or a callback in an object (a call's options, a
 * reducer, an interface's method), a class's method, and a `const` typed by a library (`const f: Reducer = …`). The law covers the clear case and no more: a helper of two
 * values or more (a TypeScript `this` parameter is not one) that names one `cause`, `error`, `self` or `input` is
 * written `dual`, that one first; one written `dual(…)` that names it after another is refused too. A helper with
 * none of those names is left to R3 and its widening below, which read it whatever its values are called.
 *
 * A property is a signature of an object type or an interface, an index signature, a class's field (`abstract` ones
 * included), a constructor's parameter property, or the properties a mapped type makes. An `accessor` field is not
 * read: TypeScript allows no `readonly` on one, so there is nothing to write. A mutable
 * array type (`T[]`, `Array<T>`, `globalThis.Array<T>`) or a mutable tuple is one too when it stands in a property's
 * own type or in a type alias, which a property names (`readonly rows: Rows` with `type Rows = Row[]`). One inside
 * `declare global` or `declare module "…"` belongs to a type another library declared, whose shape is not ours to
 * make readonly; a `declare namespace` of our own is read.
 *
 * What the shape-rules laws read in a file's tree (goals/shape-rules, R1 to R6; Benjamin, 2026-11-29).
 *
 * - R1, a service's shape: `class X extends Context.Service<X, XShape>()(…)` names an interface `XShape` declared in
 *   the same file; a layer that builds `X` (`Layer.effect`, `Layer.succeed`, `Layer.sync`) ends `return X.of({ … })`
 *   with shorthand properties only, each a `const member: XShape["member"] = …` of the layer's own.
 * - R2, a generator's return type: every `Effect.fn` and `Effect.fnUntraced` generator states
 *   `Effect.fn.Return<A, E, R>`.
 * - R3, a named generator of two values or more is dual: `const f = Effect.fn(…)(function* (a, b) …)`, typed or not,
 *   whatever its values are called. A generator handed to a call (`dual(2, Effect.fn(…))`, a callback) is not read
 *   here: `dual` sets its order, and the call sets a callback's.
 * - R3 widened ("dual, widened", Benjamin, 2026-11-29): a plain function given a name at module scope
 *   (`function f(a, b)`, `const f = (a, b) => …` with no type of its own on `f`) of two values or more is dual,
 *   whatever its values are called, but a React hook (`use` and a capital). One declared inside another function's
 *   body is not read.
 * - R4 and R5, a schema's types under its own name: an exported schema that is not a class has
 *   `export type X = typeof X.Type` and `export declare namespace X { export type Encoded = … }`, its `Encoded`
 *   written out; an exported `S.Opaque`, `S.Class`, `S.TaggedClass` or `S.TaggedError` class has the namespace with
 *   `export interface Encoded { … }`. No code writes `typeof X.Type` or `typeof X.Encoded` (or a case's,
 *   `typeof X.cases.Model.Type`) but R4's own line.
 * - R6, every named struct schema is an `S.Opaque` class: no `const X = S.Struct(…)` or `S.TaggedStruct(…)`, with or
 *   without a `.pipe(…)` after it.
 *
 * Effect's Schema module is the one imported whole from "effect/Schema" (`import * as S`), under whatever name it has
 * in the file; a library's blocks (`Domain.Command`, `Model.Class`) are its own and not read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Node } from "./tryCode.ts"
import { children, isNode, syntaxNodeTypes } from "./tryCode.ts"

/**
 * The names a helper's parameter takes when it is the value the helper acts on.
 *
 * @category constants
 */
export const subjectNames: ReadonlyArray<string> = ["cause", "error", "self", "input"]

const nodesIn = (value: unknown): ReadonlyArray<Node> => (A.isArray(value) ? A.filter(value, isNode) : [])

/** A parameter's name: a plain one, or one with a default. */
const parameterName = (parameter: Node): O.Option<string> => {
  const named = parameter.type === "AssignmentPattern" ? parameter["left"] : parameter
  return isNode(named) && named.type === syntaxNodeTypes.Identifier && P.isString(named["name"])
    ? O.some(named["name"])
    : O.none()
}

const isFunction = (node: unknown): node is Node =>
  isNode(node) &&
  (node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression" || node.type === "FunctionDeclaration")

/** A function's values: its parameters, but a TypeScript `this` parameter, which no caller passes. */
const valuesOf = (fn: Node): ReadonlyArray<Node> =>
  A.filter(nodesIn(fn["params"]), (parameter) => !O.exists(parameterName(parameter), (name) => name === "this"))

const isSubject = (parameter: Node): boolean =>
  O.exists(parameterName(parameter), (name) => A.contains(subjectNames, name))

/** Whether a function takes two values or more and names one of them as the value it acts on. */
const namesSubject = (fn: Node): boolean => {
  const values = valuesOf(fn)
  return values.length >= 2 && A.some(values, isSubject)
}

/** Whether a function names the value it acts on after another value. */
const subjectAfterFirst = (fn: Node): boolean => A.some(A.drop(valuesOf(fn), 1), isSubject)

const calleeName = (call: Node): O.Option<string> => {
  const callee = call["callee"]
  if (!isNode(callee)) return O.none()
  if (callee.type === syntaxNodeTypes.Identifier && P.isString(callee["name"])) return O.some(callee["name"])
  if (callee.type === "MemberExpression" && isNode(callee["property"]) && P.isString(callee["property"]["name"])) {
    return O.some(callee["property"]["name"])
  }
  return O.none()
}

/** Whether a call is `Effect.<one of names>(…)`, on the module imported as `Effect`. */
const effectMember: {
  (names: ReadonlyArray<string>): (call: Node) => boolean
  (call: Node, names: ReadonlyArray<string>): boolean
} = dual(2, (call: Node, names: ReadonlyArray<string>): boolean => {
  const callee = call["callee"]
  return (
    isNode(callee) &&
    callee.type === "MemberExpression" &&
    isNode(callee["object"]) &&
    callee["object"]["name"] === "Effect" &&
    O.exists(calleeName(call), (name) => A.contains(names, name))
  )
})

/** The function `Effect.fn("f")(function* …)` or `Effect.fnUntraced(function* …)` makes a helper of, when it is one. */
const effectFnBody = (call: Node): O.Option<Node> => {
  const callee = call["callee"]
  // `Effect.fn("f")(function* …)`, `Effect.fn(function* …)` unnamed, or `Effect.fnUntraced(function* …)`: Effect's
  // own, by the module's name. A `fn` of another object (`Atom.fn`, `vi.fn`) is a library's callback.
  const named =
    effectMember(call, ["fn", "fnUntraced"]) ||
    (isNode(callee) && callee.type === "CallExpression" && effectMember(callee, ["fn"]))
  return named ? A.findFirst(nodesIn(call["arguments"]), isFunction) : O.none()
}

/** What a value is under `satisfies`, `as` or parentheses. */
const unwrapped = (node: unknown): unknown =>
  isNode(node) &&
  (node.type === "TSSatisfiesExpression" || node.type === "TSAsExpression" || node.type === "ParenthesizedExpression")
    ? unwrapped(node["expression"])
    : node

/** Walk a syntax tree in last-child-first order with an explicit stack. */
const walkDepthFirst = <T>(roots: ReadonlyArray<T>) =>
  function* (childrenOf: (value: T) => Iterable<T>): IterableIterator<T> {
    const pending = A.copy(roots)
    while (A.isArrayNonEmpty(pending)) {
      const value = A.lastNonEmpty(pending)
      pending.pop()
      yield value
      for (const next of childrenOf(value)) pending.push(next)
    }
  }

/**
 * Every node of a tree once, with the last child visited first.
 *
 * @category getters
 */
export const nodesOf = (program: Node): ReadonlyArray<Node> => A.fromIterable(walkDepthFirst([program])(children))

/** A named module member; unrelated libraries' similarly named helpers do not qualify. */
const moduleMember: {
  (module: string, member: string): (call: Node) => boolean
  (call: Node, module: string, member: string): boolean
} = dual(3, (call: Node, module: string, member: string): boolean => {
  const callee = call["callee"]
  return (
    isNode(callee) &&
    callee.type === "MemberExpression" &&
    isNode(callee["object"]) &&
    callee["object"]["name"] === module &&
    isNode(callee["property"]) &&
    callee["property"]["name"] === member
  )
})

/** A local declaration, resolved only in the containing scope, with cycles left unread. */
const localValue: {
  (all: ReadonlyArray<Node>, seen: ReadonlyArray<number>): (value: unknown) => O.Option<Node>
  (value: unknown, all: ReadonlyArray<Node>, seen: ReadonlyArray<number>): O.Option<Node>
} = dual(3, (value: unknown, all: ReadonlyArray<Node>, seen: ReadonlyArray<number>): O.Option<Node> => {
  const node = unwrapped(value)
  if (!isNode(node) || A.contains(seen, node.start)) return O.none()
  if (node.type !== syntaxNodeTypes.Identifier) return O.some(node)
  const declarations = A.filter(
    all,
    (candidate) =>
      candidate.type === "VariableDeclarator" &&
      candidate.start < node.start &&
      A.every(
        all,
        (scope) =>
          scope.type !== "BlockStatement" ||
          !(scope.start < candidate.start && candidate.end < scope.end) ||
          (scope.start < node.start && node.end < scope.end)
      ) &&
      isNode(candidate["id"]) &&
      candidate["id"]["name"] === node["name"]
  )
  return O.flatMap(
    A.head(
      A.sort(
        declarations,
        Order.mapInput(Order.Number, (declaration: Node) => -declaration.start)
      )
    ),
    (declaration) => localValue(declaration["init"], all, [...seen, node.start])
  )
})

/** Resolve a local interface or alias, without following imported library types. */
const localType: {
  (all: ReadonlyArray<Node>, seen: ReadonlyArray<string>): (value: unknown) => O.Option<Node>
  (value: unknown, all: ReadonlyArray<Node>, seen: ReadonlyArray<string>): O.Option<Node>
} = dual(3, (value: unknown, all: ReadonlyArray<Node>, seen: ReadonlyArray<string>): O.Option<Node> => {
  if (!isNode(value)) return O.none()
  if (value.type === "TSTypeAnnotation") return localType(value["typeAnnotation"], all, seen)
  if (value.type !== "TSTypeReference") return O.some(value)
  const name = value["typeName"]
  if (!isNode(name) || !P.isString(name["name"]) || A.contains(seen, name["name"])) return O.none()
  const key = name["name"]
  return O.flatMap(
    A.findFirst(
      all,
      (node) =>
        (node.type === "TSInterfaceDeclaration" || node.type === "TSTypeAliasDeclaration") &&
        isNode(node["id"]) &&
        node["id"]["name"] === key
    ),
    (node) =>
      localType(node.type === "TSInterfaceDeclaration" ? node["body"] : node["typeAnnotation"], all, [...seen, key])
  )
})

const typeMembers = (node: Node): ReadonlyArray<Node> =>
  nodesIn(node.type === "TSInterfaceBody" ? node["body"] : node["members"])

/** Call signatures of a service property, including an object alias's overloads. */
const signaturesOf: {
  (all: ReadonlyArray<Node>): (member: Node) => ReadonlyArray<Node>
  (member: Node, all: ReadonlyArray<Node>): ReadonlyArray<Node>
} = dual(2, (member: Node, all: ReadonlyArray<Node>): ReadonlyArray<Node> => {
  if (member.type === "TSMethodSignature") return [member]
  return O.match(localType(member["typeAnnotation"], all, []), {
    onNone: () => [],
    onSome: (type) =>
      type.type === "TSFunctionType"
        ? [type]
        : A.filter(typeMembers(type), (node) => node.type === "TSCallSignatureDeclaration")
  })
})

/** Two lists of syntax of one length, the same place by place. */
const sameArrays = ({
  left,
  right
}: {
  readonly left: ReadonlyArray<unknown>
  readonly right: ReadonlyArray<unknown>
}): boolean => left.length === right.length && A.every(left, (value, index) => sameSyntax(value, right[index]))

/** A node's fields, less its place in the file and its literal spelling. */
const syntaxFields = (value: object) =>
  A.filter(R.toEntries(value), ([key]) => !A.contains(["start", "end", "raw"], key))

/** Two nodes with the same fields, each the same syntax. */
const sameObjects = ({ left, right }: { readonly left: object; readonly right: object }): boolean => {
  const entries = syntaxFields(left)
  return (
    entries.length === syntaxFields(right).length &&
    A.every(entries, ([key, value]) => O.exists(R.get(right, key), (other) => sameSyntax(value, other)))
  )
}

/** Compare syntax, excluding parser locations and literal spelling. Imported types remain opaque names. */
const sameSyntax: {
  (right: unknown): (left: unknown) => boolean
  (left: unknown, right: unknown): boolean
} = dual(2, (left: unknown, right: unknown): boolean => {
  if (left === right) return true
  if (A.isArray(left) && A.isArray(right)) return sameArrays({ left, right })
  if (!P.isObject(left) || !P.isObject(right)) return false
  return sameObjects({ left, right })
})

const sameParameter: {
  (right: Node): (left: Node) => boolean
  (left: Node, right: Node): boolean
} = dual(
  2,
  (left: Node, right: Node): boolean =>
    left["optional"] === right["optional"] && sameSyntax(left["typeAnnotation"], right["typeAnnotation"])
)

/** Match the subject, remaining parameter types and result type across the two call forms. */
const hasDataLast: {
  (signatures: ReadonlyArray<Node>, all: ReadonlyArray<Node>): (first: Node) => boolean
  (first: Node, signatures: ReadonlyArray<Node>, all: ReadonlyArray<Node>): boolean
} = dual(3, (first: Node, signatures: ReadonlyArray<Node>, all: ReadonlyArray<Node>): boolean => {
  const direct = valuesOf(first)
  const subject = A.head(direct)
  if (!O.exists(subject, (parameter) => O.contains(parameterName(parameter), "self"))) return false
  return A.some(signatures, (last) => {
    const rest = valuesOf(last)
    if (
      rest.length !== direct.length - 1 ||
      !A.every(rest, (parameter, index) =>
        O.exists(A.get(direct, index + 1), (other) => sameParameter(parameter, other))
      )
    )
      return false
    return O.exists(
      localType(last["returnType"], all, []),
      (result) =>
        result.type === "TSFunctionType" &&
        valuesOf(result).length === 1 &&
        O.exists(
          A.head(valuesOf(result)),
          (parameter) =>
            O.contains(parameterName(parameter), "self") &&
            O.exists(subject, (other) => sameParameter(parameter, other))
        ) &&
        sameSyntax(first["returnType"], result["returnType"])
    )
  })
})

/** Only the installed Effect Function module supplies the service implementation combinator. */
const effectDual: {
  (all: ReadonlyArray<Node>): (call: Node) => boolean
  (call: Node, all: ReadonlyArray<Node>): boolean
} = dual(2, (call: Node, all: ReadonlyArray<Node>): boolean => {
  const callee = call["callee"]
  if (!isNode(callee)) return false
  const binding = callee.type === "MemberExpression" ? callee["object"] : callee
  if (O.isSome(localValue(binding, all, []))) return false
  return A.some(all, (node) => {
    if (node.type !== "ImportDeclaration" || !isNode(node["source"]) || node["source"]["value"] !== "effect/Function")
      return false
    return A.some(nodesIn(node["specifiers"]), (specifier) => {
      const local = specifier["local"]
      if (!isNode(local)) return false
      if (specifier.type === "ImportNamespaceSpecifier")
        return P.isString(local["name"]) && moduleMember(call, local["name"], "dual")
      const imported = specifier["imported"]
      return (
        isNode(imported) &&
        imported["name"] === "dual" &&
        callee.type === syntaxNodeTypes.Identifier &&
        callee["name"] === local["name"]
      )
    })
  })
})

/** A function body's own `return` statements: a function's inside it returns for that function, and is not walked. */
const returnStatements = (body: Node): ReadonlyArray<Node> =>
  A.fromIterable(
    Iterable.filter(
      walkDepthFirst([body])((node) => (node.type === "ReturnStatement" || isFunction(node) ? [] : children(node))),
      (node) => node.type === "ReturnStatement"
    )
  )

/** Only the layer factory's own returns construct its service; callback return values belong to the callback. */
const layerReturns = (effect: Node): ReadonlyArray<Node> => {
  const factory = A.findFirst(
    nodesOf(effect),
    (node) => node.type === "CallExpression" && effectMember(node, ["gen", "sync"])
  )
  if (O.isNone(factory)) return []
  const body = A.findFirst(nodesIn(factory.value["arguments"]), isFunction)
  if (O.isNone(body) || !isNode(body.value["body"])) return []
  return returnStatements(body.value["body"])
}

const serviceConstructor = (node: Node): O.Option<Node> => {
  if (node.type !== "ClassDeclaration" || !isNode(node["superClass"])) return O.none()
  const call = node["superClass"]["callee"]
  return O.liftPredicate(
    call,
    (value): value is Node =>
      isNode(value) && value.type === "CallExpression" && moduleMember(value, "Context", "Service")
  )
}

/** Contract members that need a data-last signature. */
const contractDualBreaks =
  (all: ReadonlyArray<Node>) =>
  (node: Node): ReadonlyArray<number> => {
    const call = serviceConstructor(node)
    if (O.isNone(call)) return []
    const args = call.value["typeArguments"]
    const shape = isNode(args) ? A.get(nodesIn(args["params"]), 1) : O.none()
    return shape.pipe(
      O.flatMap((value) => localType(value, all, [])),
      O.match({
        onNone: () => [],
        onSome: (type) =>
          A.flatMap(typeMembers(type), (member) => {
            const signatures = signaturesOf(member, all)
            const missingDual = A.some(signatures, (signature) => {
              const returned = localType(signature["returnType"], all, [])
              if (O.exists(returned, (result) => result.type === "TSFunctionType")) {
                return (
                  valuesOf(signature).length >= 2 &&
                  !A.some(signatures, (direct) => valuesOf(direct).length >= 2 && hasDataLast(direct, [signature], all))
                )
              }
              return valuesOf(signature).length >= 2 && !hasDataLast(signature, signatures, all)
            })
            return missingDual ? [member.start] : []
          })
      })
    )
  }

/** The objects supplied to a service layer, with or without its own constructor. */
const dualLayerObjects =
  (all: ReadonlyArray<Node>) =>
  (node: Node): ReadonlyArray<Node> => {
    if (
      node.type !== "CallExpression" ||
      !(moduleMember(node, "Layer", "effect") || moduleMember(node, "Layer", "succeed"))
    )
      return []
    const args = nodesIn(node["arguments"])
    const service = A.head(args)
    const supplied = A.get(args, 1)
    if (O.isNone(service) || O.isNone(supplied)) return []
    const values = moduleMember(node, "Layer", "succeed")
      ? [supplied.value]
      : A.flatMap(layerReturns(supplied.value), (returned) =>
          returned.type === "ReturnStatement" ? [returned["argument"]] : []
        )
    return A.flatMap(values, (value) => {
      const candidate = localValue(value, all, [])
      return O.exists(
        candidate,
        (object) =>
          object.type === "ObjectExpression" ||
          (object.type === "CallExpression" &&
            P.isString(service.value["name"]) &&
            moduleMember(object, service.value["name"], "of"))
      )
        ? O.toArray(candidate)
        : []
    })
  }

const dualBodyMissingSubject = (body: Node): boolean => {
  const parameters = valuesOf(body)
  return (
    parameters.length >= 2 &&
    !O.exists(A.head(parameters), (parameter) =>
      O.exists(parameterName(parameter), (name) => name === "self" || name === "_self")
    )
  )
}

const implementationNeedsDual =
  (all: ReadonlyArray<Node>) =>
  (implementation: Node): boolean => {
    if (implementation.type !== "CallExpression") {
      return isFunction(implementation) && valuesOf(implementation).length >= 2
    }
    if (effectDual(implementation, all)) {
      const bodies = A.flatMap(nodesIn(implementation["arguments"]), (argument) =>
        isFunction(argument) ? [argument] : A.fromOption(effectFnBody(argument))
      )
      return A.some(bodies, dualBodyMissingSubject)
    }
    return (
      O.exists(effectFnBody(implementation), (fn) => valuesOf(fn).length >= 2) ||
      O.exists(calleeName(implementation), (name) => name === "dual")
    )
  }

/** Service implementations that need a data-last form or a correctly named subject. */
const implementationDualBreaks =
  (all: ReadonlyArray<Node>) =>
  (object: Node): ReadonlyArray<number> => {
    const made = object.type === "CallExpression" ? A.head(nodesIn(object["arguments"])) : O.some(object)
    if (O.isNone(made)) return []
    const resolved = localValue(made.value, all, [])
    if (O.isNone(resolved) || resolved.value.type !== "ObjectExpression") return []
    const needsDual = implementationNeedsDual(all)
    return A.flatMap(nodesIn(resolved.value["properties"]), (property) =>
      O.exists(localValue(property["value"], all, []), needsDual) ? [property.start] : []
    )
  }

/** Service contracts and the exact objects supplied to service layers. */
const servicesNotDual = (all: ReadonlyArray<Node>): ReadonlyArray<number> => {
  const contracts = contractDualBreaks(all)
  const objects = dualLayerObjects(all)
  const implementations = implementationDualBreaks(all)
  return A.dedupe(
    Iterable.flatMap(all, (node) =>
      node.type === "ClassDeclaration" ? contracts(node) : Iterable.flatMap(objects(node), implementations)
    )
  )
}

/** Whether a value is a call of `dual`. */
const isDualCall = (init: unknown): init is Node =>
  isNode(init) && init.type === "CallExpression" && O.exists(calleeName(init), (name) => name === "dual")

/** Whether a `dual`'s body takes its subject after its first value. */
const dualSubjectAfterFirst = (init: Node): boolean => {
  // Its body is a function, or one an `Effect.fn` makes (`dual(2, Effect.fn("f")(function* (self, n) …))`).
  const bodies = A.flatMap(nodesIn(init["arguments"]), (argument): ReadonlyArray<Node> =>
    argument.type === "CallExpression" ? A.fromOption(effectFnBody(argument)) : isFunction(argument) ? [argument] : []
  )
  return A.some(bodies, subjectAfterFirst)
}

/** Whether a declaration's name has a type of its own: `const f: T = …`. */
const hasOwnType = (node: Node): boolean => isNode(node["id"]) && isNode(node["id"]["typeAnnotation"])

/** Whether a `const`'s function names its subject after its first value, read by what makes it. */
const declaratorNotDual = (node: Node): boolean => {
  const init = unwrapped(node["init"])
  // `dual(2, (self, that) => …)`: dual, so it is read only for the order of its values, typed or not (the house
  // style writes a dual's two signatures on the const).
  if (isDualCall(init)) return dualSubjectAfterFirst(init)
  // Any other `const` with a type of its own is typed by that type, which sets its order. Without the checker the
  // law cannot tell a type of ours from a library's, so neither is read.
  if (hasOwnType(node)) return false
  if (isFunction(init)) return namesSubject(init)
  if (!isNode(init) || init.type !== "CallExpression") return false
  return O.exists(effectFnBody(init), namesSubject)
}

/**
 * Where a declared helper of two values or more names the value it acts on and is not `dual`.
 *
 * **Example** (Finding a helper whose subject is the last parameter)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { helpersNotDual } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "const refusal = (method, key, cause) => 1"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * helpersNotDual(program).length // => 1
 * ```
 *
 * @category getters
 */
export const helpersNotDual = (program: Node): ReadonlyArray<number> => {
  const all = nodesOf(program)
  return A.dedupe([
    ...servicesNotDual(all),
    ...A.flatMap(all, (node) => {
      if (node.type === "FunctionDeclaration" && namesSubject(node)) return [node.start]
      if (node.type !== "VariableDeclarator") return []
      return declaratorNotDual(node) ? [node.start] : []
    })
  ])
}

/** Whether a module declaration augments another's types: `declare global`, or `declare module "…"` named by a string. */
const augments = (node: Node): boolean =>
  node.type === "TSModuleDeclaration" &&
  (node["kind"] === "global" || (isNode(node["id"]) && node["id"].type === syntaxNodeTypes.Literal))

/** A property of any kind: a signature, an index signature, a class's field of any kind, a parameter property. */
const isProperty = (node: Node): boolean =>
  node.type === "TSPropertySignature" ||
  node.type === "TSIndexSignature" ||
  node.type === "PropertyDefinition" ||
  node.type === "TSAbstractPropertyDefinition" ||
  node.type === "TSParameterProperty"

/** Whether a mapped type makes its properties readonly (`readonly [K in …]` or `+readonly`). */
const readonlyMapped = (node: Node): boolean => node["readonly"] === true || node["readonly"] === "+"

/** Whether a type reference names `Array`, or `globalThis.Array`. */
const namesArray = (node: Node): boolean => {
  const name = node["typeName"]
  if (!isNode(name)) return false
  if (name.type === syntaxNodeTypes.Identifier) return name["name"] === "Array"
  return name.type === "TSQualifiedName" && isNode(name["right"]) && name["right"]["name"] === "Array"
}

/** A mutable array or tuple type: `T[]` or `[A, B]` not under `readonly`, `Array<T>` or `globalThis.Array<T>`. */
const mutableArray: {
  (parent: O.Option<Node>): (node: Node) => boolean
  (node: Node, parent: O.Option<Node>): boolean
} = dual(
  2,
  (node: Node, parent: O.Option<Node>): boolean =>
    ((node.type === "TSArrayType" || node.type === "TSTupleType") &&
      !O.exists(parent, (above) => above.type === "TSTypeOperator" && above["operator"] === "readonly")) ||
    (node.type === "TSTypeReference" && namesArray(node))
)

/** One node of the walk: its parent, whether it stands inside a property's own type or a type alias, and whether
 * it stands in a conditional type's test (`[T] extends [never]`), a type-level position where a tuple holds no value. */
interface Step {
  readonly node: Node
  readonly parent: O.Option<Node>
  readonly inProperty: boolean
  readonly inTest: boolean
}

/** A node's children, each with the field of it they stand in. */
const keyedChildren = (node: Node): ReadonlyArray<readonly [string, Node]> =>
  A.flatMap(R.toEntries(node), ([key, value]) =>
    key === "parent"
      ? []
      : A.map(
          A.isArray(value) ? A.filter(value, isNode) : isNode(value) ? [value] : [],
          (child) => [key, child] as const
        )
  )

/**
 * Where a property is not `readonly`: a signature, an index signature, a class's field of any kind, a parameter
 * property, a mapped type's properties, or a mutable array or tuple type in a property's own type or a type alias;
 * outside another library's augmented types.
 *
 * **Example** (Finding a writable property on a type alias)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { mutableProperties } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "type A = { a: number }"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * mutableProperties(program).length // => 1
 * ```
 *
 * @category getters
 */
export const mutableProperties = (program: Node): ReadonlyArray<number> => {
  const steps = walkDepthFirst<Step>([{ node: program, parent: O.none(), inProperty: false, inTest: false }])(({
    node,
    inProperty,
    inTest
  }) => {
    if (augments(node)) return []
    const within = inProperty || isProperty(node) || node.type === "TSTypeAliasDeclaration"
    return Iterable.map(keyedChildren(node), ([key, next]) => ({
      node: next,
      parent: O.some(node),
      inProperty: within,
      inTest: inTest || (node.type === "TSConditionalType" && (key === "checkType" || key === "extendsType"))
    }))
  })
  return A.fromIterable(
    Iterable.flatMap(steps, ({ node, parent, inProperty, inTest }) => {
      if (augments(node)) return []
      // Independent checks can report the same offset.
      const mutable = [
        isProperty(node) && node["readonly"] !== true,
        node.type === "TSMappedType" && !readonlyMapped(node),
        inProperty && !inTest && mutableArray(node, parent)
      ]
      return A.flatMap(mutable, (found) => (found ? [node.start] : []))
    })
  )
}

/** The names a file gives Effect's Schema module, imported whole from "effect/Schema". */
const schemaModules = (all: ReadonlyArray<Node>): ReadonlyArray<string> =>
  A.flatMap(all, (node) => {
    if (node.type !== "ImportDeclaration" || !isNode(node["source"]) || node["source"]["value"] !== "effect/Schema")
      return []
    return A.flatMap(nodesIn(node["specifiers"]), (specifier) =>
      specifier.type === "ImportNamespaceSpecifier" &&
      isNode(specifier["local"]) &&
      P.isString(specifier["local"]["name"])
        ? [specifier["local"]["name"]]
        : []
    )
  })

const nameOf = (node: unknown): O.Option<string> =>
  isNode(node) && node.type === syntaxNodeTypes.Identifier && P.isString(node["name"]) ? O.some(node["name"]) : O.none()

/** What only gives an expression a type, looked through to the expression. */
const typeWrappers: ReadonlyArray<string> = ["TSInstantiationExpression", "TSAsExpression", "TSSatisfiesExpression"]

/** The member a chain starts from, `S.Struct` in `S.Struct({…}).pipe(…)`: its object's name and its own. */
const chainRoot = (node: unknown): O.Option<{ readonly module: string; readonly member: string }> => {
  if (!isNode(node)) return O.none()
  if (node.type === "CallExpression") return chainRoot(node["callee"])
  if (A.contains(typeWrappers, node.type)) return chainRoot(node["expression"])
  if (node.type !== "MemberExpression") return O.none()
  return memberRoot(node)
}

/** A member's root: its object's name and its own when the object is a name, else the root of its object's chain. */
const memberRoot = (node: Node): O.Option<{ readonly module: string; readonly member: string }> => {
  const object = node["object"]
  if (isNode(object) && object.type === syntaxNodeTypes.Identifier) {
    return O.flatMap(nameOf(object), (module) => O.map(nameOf(node["property"]), (member) => ({ module, member })))
  }
  return chainRoot(object)
}

/** Every call along a chain, the outermost first: `.pipe(…)` and the call it is made on. */
const chainCalls = (node: unknown): ReadonlyArray<Node> => {
  if (!isNode(node)) return []
  if (node.type === "CallExpression") return [node, ...chainCalls(node["callee"])]
  if (node.type === "MemberExpression") return chainCalls(node["object"])
  return []
}

/** Whether a chain is annotated as a schema: `$I.annotate(…)` among a `.pipe(…)`'s values, or `.annotate(…)`. */
const annotatedAsSchema = (node: unknown): boolean =>
  A.some(
    chainCalls(node),
    (call) =>
      O.contains(calleeName(call), "annotate") ||
      A.some(
        nodesIn(call["arguments"]),
        (argument) => argument.type === "CallExpression" && moduleMember(argument, "$I", "annotate")
      )
  )

const capitalised = (name: string): boolean => /^[A-Z]/.test(name)

/** Whether a value is a schema that is not a class: a chain from a schema of Effect's, or one annotated as a schema. */
const isSchemaValue: {
  (modules: ReadonlyArray<string>): (value: unknown) => boolean
  (value: unknown, modules: ReadonlyArray<string>): boolean
} = dual(
  2,
  (value: unknown, modules: ReadonlyArray<string>): boolean =>
    O.exists(
      chainRoot(value),
      ({ member, module }) => A.contains(modules, module) && (capitalised(member) || member === "suspend")
    ) || annotatedAsSchema(value)
)

/** The schema class a class declaration extends: `S.Opaque<…>()(…)`, `S.Class<…>(…)(…)` and the like. */
const schemaClassKinds: ReadonlyArray<string> = ["Opaque", "Class", "TaggedClass", "TaggedError"]

const isSchemaClass: {
  (modules: ReadonlyArray<string>): (node: Node) => boolean
  (node: Node, modules: ReadonlyArray<string>): boolean
} = dual(
  2,
  (node: Node, modules: ReadonlyArray<string>): boolean =>
    node.type === "ClassDeclaration" &&
    O.exists(
      chainRoot(node["superClass"]),
      ({ member, module }) => A.contains(modules, module) && A.contains(schemaClassKinds, member)
    )
)

/** What each top-level statement declares, under an `export` or not, with whether it is exported. */
interface Declared {
  readonly node: Node
  readonly exported: boolean
}

const declaredAtTop = (program: Node): ReadonlyArray<Declared> =>
  A.flatMap(nodesIn(program["body"]), (statement): ReadonlyArray<Declared> => {
    if (statement.type === "ExportNamedDeclaration" && isNode(statement["declaration"]))
      return [{ node: statement["declaration"], exported: true }]
    return [{ node: statement, exported: false }]
  })

/** A `declare namespace X { … }`'s exported declarations, by the namespace's name. */
const namespaceMembers: {
  (name: string): (declared: ReadonlyArray<Declared>) => ReadonlyArray<Node>
  (declared: ReadonlyArray<Declared>, name: string): ReadonlyArray<Node>
} = dual(2, (declared: ReadonlyArray<Declared>, name: string): ReadonlyArray<Node> =>
  A.flatMap(declared, ({ node }) => {
    if (node.type !== "TSModuleDeclaration" || !O.contains(nameOf(node["id"]), name) || !isNode(node["body"])) return []
    return A.flatMap(nodesIn(node["body"]["body"]), (inner) =>
      inner.type === "ExportNamedDeclaration" && isNode(inner["declaration"]) ? [inner["declaration"]] : []
    )
  })
)

/** Whether a type is a `typeof` query: `typeof X.Encoded`, which says nothing written out. */
const isTypeQuery = (node: unknown): boolean => isNode(node) && node.type === "TSTypeQuery"

/** Whether `X`'s namespace declares `Encoded` written out: an interface, or (for a non-class) a type that is no query. */
const encodedWrittenOut: {
  (interfaceOnly: boolean): (members: ReadonlyArray<Node>) => boolean
  (members: ReadonlyArray<Node>, interfaceOnly: boolean): boolean
} = dual(2, (members: ReadonlyArray<Node>, interfaceOnly: boolean): boolean =>
  A.some(
    members,
    (member) =>
      O.contains(nameOf(member["id"]), "Encoded") &&
      (member.type === "TSInterfaceDeclaration" ||
        (!interfaceOnly && member.type === "TSTypeAliasDeclaration" && !isTypeQuery(member["typeAnnotation"])))
  )
)

/** A `typeof` query's path, `["X", "Type"]` for `typeof X.Type`. */
const queryPath = (name: unknown): ReadonlyArray<string> => {
  if (!isNode(name)) return []
  if (name.type === syntaxNodeTypes.Identifier) return A.fromOption(nameOf(name))
  if (name.type === "TSQualifiedName") return [...queryPath(name["left"]), ...A.fromOption(nameOf(name["right"]))]
  return []
}

/** Whether a type alias is R4's own line: `type X = typeof X.Type`. */
const isOwnTypeLine = (node: Node): boolean => {
  if (node.type !== "TSTypeAliasDeclaration") return false
  const annotation = node["typeAnnotation"]
  if (!isNode(annotation) || annotation.type !== "TSTypeQuery") return false
  const path = queryPath(annotation["exprName"])
  return (
    path.length === 2 &&
    O.exists(nameOf(node["id"]), (name) => A.get(path, 0).pipe(O.contains(name))) &&
    O.contains(A.get(path, 1), "Type")
  )
}

/** A call's first type argument. */
const firstTypeArgument = (call: Node): O.Option<Node> => {
  const args = call["typeArguments"]
  return isNode(args) ? A.head(nodesIn(args["params"])) : O.none()
}

/** The `expectTypeOf<…>()` call a matcher is called on. */
const expectedSubject = (node: Node): O.Option<Node> => {
  const callee = node["callee"]
  if (!isNode(callee) || callee.type !== "MemberExpression" || !isNode(callee["object"])) return O.none()
  const subject = callee["object"]
  return subject.type === "CallExpression" && O.contains(calleeName(subject), "expectTypeOf")
    ? O.some(subject)
    : O.none()
}

/**
 * The `typeof X.Encoded` of the drift test's own comparison, `expectTypeOf<X.Encoded>().toEqualTypeOf<typeof
 * X.Encoded>()` (`laws encoded`), the one place it is the point: the written-out type against the schema's.
 */
const driftComparison = (node: Node): ReadonlyArray<Node> => {
  if (node.type !== "CallExpression" || !O.contains(calleeName(node), "toEqualTypeOf")) return []
  const expectation = expectedSubject(node)
  if (O.isNone(expectation)) return []
  const subject = expectation.value
  return A.flatMap(A.fromOption(firstTypeArgument(node)), (query) =>
    A.flatMap(A.fromOption(firstTypeArgument(subject)), (written) => {
      const path = queryPath(query["exprName"])
      return query.type === "TSTypeQuery" &&
        written.type === "TSTypeReference" &&
        O.contains(A.last(path), "Encoded") &&
        A.join(queryPath(written["typeName"]), ".") === A.join(path, ".")
        ? [query]
        : []
    })
  )
}

/**
 * The names of the exported schemas whose `Encoded` a file writes out, in `export declare namespace X`, for the drift
 * test `laws encoded` writes.
 *
 * **Example** (Listing schemas with a declared wire type)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { writtenEncodeds } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "import * as S from \"effect/Schema\"\nexport const A = S.String; export declare namespace A { export type Encoded = string }"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * writtenEncodeds(program) // => ["A"]
 * ```
 *
 * @category getters
 */
export const writtenEncodeds = (program: Node): ReadonlyArray<string> => {
  const all = nodesOf(program)
  const modules = schemaModules(all)
  const declared = declaredAtTop(program)
  return A.dedupe(
    A.flatMap(declared, ({ exported, node }): ReadonlyArray<string> => {
      if (!exported) return []
      const names = isSchemaClass(node, modules)
        ? A.fromOption(nameOf(node["id"]))
        : node.type === "VariableDeclaration"
          ? A.flatMap(nodesIn(node["declarations"]), (declarator) =>
              isSchemaValue(declarator["init"], modules) ? A.fromOption(nameOf(declarator["id"])) : []
            )
          : []
      return A.filter(names, (name) => encodedWrittenOut(namespaceMembers(declared, name), false))
    })
  )
}

/**
 * R4 and R5: where an exported schema does not export its types under its own name, and where code writes
 * `typeof X.Type` or `typeof X.Encoded` outside R4's own line.
 *
 * **Example** (Finding a schema with no matching exported type)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { schemaTypesBroken } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "import * as S from \"effect/Schema\"\nexport const Sku = S.String"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * schemaTypesBroken(program).length // => 1
 * ```
 *
 * @category getters
 */
export const schemaTypesBroken = (program: Node): ReadonlyArray<number> => {
  const all = nodesOf(program)
  const modules = schemaModules(all)
  const declared = declaredAtTop(program)
  const declarations = A.flatMap(declared, ({ exported, node }) => {
    if (!exported) return []
    if (isSchemaClass(node, modules)) {
      return O.exists(nameOf(node["id"]), (name) => !encodedWrittenOut(namespaceMembers(declared, name), true))
        ? [node.start]
        : []
    }
    if (node.type !== "VariableDeclaration") return []
    return A.flatMap(nodesIn(node["declarations"]), (declarator) => {
      if (!isSchemaValue(declarator["init"], modules)) return []
      return O.exists(nameOf(declarator["id"]), (name) => {
        const typed = A.some(
          declared,
          (other) => isOwnTypeLine(other.node) && O.contains(nameOf(other.node["id"]), name)
        )
        return !typed || !encodedWrittenOut(namespaceMembers(declared, name), false)
      })
        ? [declarator.start]
        : []
    })
  })
  const ownLines = A.filter(all, isOwnTypeLine)
  const compared = A.flatMap(all, driftComparison)
  const queries = Iterable.flatMap(all, (node) => {
    if (node.type !== "TSTypeQuery") return []
    const last = A.last(queryPath(node["exprName"]))
    return O.exists(last, (name) => name === "Type" || name === "Encoded") &&
      !A.some(ownLines, (line) => line["typeAnnotation"] === node) &&
      !A.contains(compared, node)
      ? [node.start]
      : []
  })
  return A.dedupe(Iterable.appendAll(declarations, queries))
}

/**
 * R6: where a struct schema is given a name: `const X = S.Struct(…)` or `S.TaggedStruct(…)`, with a chain after it or
 * not.
 *
 * **Example** (Finding a named struct schema)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { namedStructs } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "import * as S from \"effect/Schema\"\nconst Row = S.Struct({})"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * namedStructs(program).length // => 1
 * ```
 *
 * @category getters
 */
export const namedStructs = (program: Node): ReadonlyArray<number> => {
  const all = nodesOf(program)
  const modules = schemaModules(all)
  return A.flatMap(all, (node) =>
    node.type === "VariableDeclarator" &&
    O.exists(
      chainRoot(node["init"]),
      ({ member, module }) => A.contains(modules, module) && (member === "Struct" || member === "TaggedStruct")
    )
      ? [node.start]
      : []
  )
}

/** Whether a function's return type is `Effect.fn.Return<…>`. */
const returnsFnReturn = (fn: Node): boolean => {
  const annotation = fn["returnType"]
  if (!isNode(annotation) || !isNode(annotation["typeAnnotation"])) return false
  const type = annotation["typeAnnotation"]
  if (type.type !== "TSTypeReference") return false
  const path = queryPath(type["typeName"])
  return path.length === 3 && A.join(path, ".") === "Effect.fn.Return"
}

/**
 * R2: where an `Effect.fn` or `Effect.fnUntraced` generator does not state `Effect.fn.Return<A, E, R>`.
 *
 * **Example** (Finding a generator without a return annotation)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { generatorsUntyped } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "Effect.fn(function* () {})"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * generatorsUntyped(program).length // => 1
 * ```
 *
 * @category getters
 */
export const generatorsUntyped = (program: Node): ReadonlyArray<number> =>
  A.dedupe(
    A.flatMap(nodesOf(program), (node) => {
      if (node.type !== "CallExpression") return []
      return A.flatMap(A.fromOption(effectFnBody(node)), (fn) =>
        fn["generator"] === true && !returnsFnReturn(fn) ? [fn.start] : []
      )
    })
  )

/** Whether a value is `Effect.gen(…)`, with a chain after it or not: `Effect.gen(function* …).pipe(Effect.orDie)`. */
const isEffectGen = (node: unknown): boolean =>
  O.exists(chainRoot(unwrapped(node)), ({ member, module }) => module === "Effect" && member === "gen")

/**
 * R2's other half: where a function that is not a generator returns `Effect.gen(…)`, `(x) => Effect.gen(function* …)`.
 * It is a generator in a wrapper Effect.fn already is, so it is written `Effect.fn` or `Effect.fnUntraced`, and
 * `generatorsUntyped` then reads its return type. The functions inside it are their own places.
 *
 * **Example** (Finding a function that wraps Effect.gen)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { generatorsWrapped } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "const f = (x) => Effect.gen(function* () {})"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * generatorsWrapped(program).length // => 1
 * ```
 *
 * @category getters
 */
export const generatorsWrapped = (program: Node): ReadonlyArray<number> =>
  A.flatMap(nodesOf(program), (node) =>
    isFunction(node) && node["generator"] !== true && A.some(ownReturns(node), isEffectGen) ? [node.start] : []
  )

/** The service a layer builds and the values it is built from: `Layer.effect(X, …)`, `Layer.succeed`, `Layer.sync`. */
/** How a layer is made, by the `Layer` constructor it calls. */
// literal-case: the names of Effect's Layer constructors (`Layer.effect`, `.succeed`, `.sync`), matched in source
const LayerKind = LiteralKit(["effect", "succeed", "sync"])
type LayerKind = typeof LayerKind.Type

const layerParts = (
  call: Node
): O.Option<{ readonly service: string; readonly supplied: Node; readonly kind: LayerKind }> => {
  const kind = A.findFirst(LayerKind.literals, (name) => moduleMember(call, "Layer", name))
  const args = nodesIn(call["arguments"])
  return O.flatMap(kind, (kind) =>
    O.flatMap(A.head(args), (service) =>
      O.flatMap(nameOf(service), (name) => O.map(A.get(args, 1), (supplied) => ({ service: name, supplied, kind })))
    )
  )
}

/** What a function's body returns, not looking into the functions inside it. */
const ownReturns = (fn: Node): ReadonlyArray<Node> => {
  const body = fn["body"]
  if (!isNode(body)) return []
  if (body.type !== "BlockStatement") return [body]
  return A.flatMap(returnStatements(body), (statement) =>
    isNode(statement["argument"]) ? [statement["argument"]] : []
  )
}

/** The values a layer's service is made of: what `X.of(…)` is given, or the object written in its place. */
const suppliedValues = (parts: { readonly supplied: Node; readonly kind: LayerKind }): ReadonlyArray<Node> =>
  LayerKind.match(parts.kind, {
    succeed: (): ReadonlyArray<Node> => [parts.supplied],
    sync: (): ReadonlyArray<Node> => {
      const fn = parts.supplied
      return fn.type === "ArrowFunctionExpression" || fn.type === "FunctionExpression" ? ownReturns(fn) : []
    },
    effect: (): ReadonlyArray<Node> =>
      A.flatMap(layerReturns(parts.supplied), (returned) =>
        isNode(returned["argument"]) ? [returned["argument"]] : []
      )
  })

/** The indexed access type a declarator is typed with, `X["member"]`. */
const indexedTypeOf = (declarator: Node): O.Option<Node> => {
  const id = declarator["id"]
  if (!isNode(id) || !isNode(id["typeAnnotation"]) || !isNode(id["typeAnnotation"]["typeAnnotation"])) return O.none()
  const type = id["typeAnnotation"]["typeAnnotation"]
  return type.type === "TSIndexedAccessType" ? O.some(type) : O.none()
}

/** Whether a type is a reference to the shape by its name. */
const isShapeReference = ({ object, shape }: { readonly object: unknown; readonly shape: string }): boolean =>
  isNode(object) && object.type === "TSTypeReference" && O.contains(nameOf(object["typeName"]), shape)

/** Whether an index is the member's name as a literal type. */
const isLiteralIndex = ({ index, member }: { readonly index: unknown; readonly member: string }): boolean =>
  isNode(index) && index.type === "TSLiteralType" && isNode(index["literal"]) && index["literal"]["value"] === member

/** Whether a declarator is typed `XShape["member"]`. */
const typedAsMember: {
  (shape: string, member: string): (declarator: Node) => boolean
  (declarator: Node, shape: string, member: string): boolean
} = dual(3, (declarator: Node, shape: string, member: string): boolean =>
  O.exists(
    indexedTypeOf(declarator),
    (type) =>
      isShapeReference({ object: type["objectType"], shape }) && isLiteralIndex({ index: type["indexType"], member })
  )
)

/** The nearest declarator before `at` with the name `name`, in a block that holds `at`, by where it stands. */
const declaratorBefore: {
  (name: string, at: number): (all: ReadonlyArray<Node>) => O.Option<Node>
  (all: ReadonlyArray<Node>, name: string, at: number): O.Option<Node>
} = dual(3, (all: ReadonlyArray<Node>, name: string, at: number): O.Option<Node> =>
  A.last(
    A.sort(
      A.filter(
        all,
        (node) =>
          node.type === "VariableDeclarator" &&
          node.start < at &&
          O.contains(nameOf(node["id"]), name) &&
          A.every(
            all,
            (scope) =>
              scope.type !== "BlockStatement" ||
              !(scope.start < node.start && node.end < scope.end) ||
              (scope.start < at && at < scope.end)
          )
      ),
      Order.mapInput(Order.Number, (node: Node) => node.start)
    )
  )
)

/** The shape a function's return type names: `XShape`, or `Pick<XShape, …>`. */
const shapeReturned = (fn: Node): O.Option<string> => {
  const annotation = fn["returnType"]
  if (!isNode(annotation) || !isNode(annotation["typeAnnotation"])) return O.none()
  const type = annotation["typeAnnotation"]
  if (type.type !== "TSTypeReference") return O.none()
  const named = O.filter(nameOf(type["typeName"]), Str.endsWith("Shape"))
  if (O.isSome(named)) return named
  if (!O.contains(nameOf(type["typeName"]), "Pick")) return O.none()
  const args = type["typeArguments"]
  const first = isNode(args) ? A.head(nodesIn(args["params"])) : O.none()
  return O.flatMap(first, (picked) =>
    picked.type === "TSTypeReference" ? O.filter(nameOf(picked["typeName"]), Str.endsWith("Shape")) : O.none()
  )
}

/**
 * Where a helper that builds some of a service's members (its return type `XShape` or a `Pick` of it) does not end
 * `return { m, … }` with shorthand properties only, each a `const m: XShape["m"]` (rounds eight and nine).
 */
const helpersUnnamed = (all: ReadonlyArray<Node>): ReadonlyArray<number> =>
  A.flatMap(all, (fn) => {
    if (!isFunction(fn)) return []
    // A service's shape is an interface (SH-1): a `type X…Shape = …` of the file is a data type, not one.
    const shape = O.filter(
      shapeReturned(fn),
      (name) => !A.some(all, (node) => node.type === "TSTypeAliasDeclaration" && O.contains(nameOf(node["id"]), name))
    )
    if (O.isNone(shape)) return []
    return A.flatMap(ownReturns(fn), (returned) => {
      const object = unwrapped(returned)
      if (!isNode(object) || object.type !== "ObjectExpression") return [returned.start]
      return A.flatMap(nodesIn(object["properties"]), (property) => {
        const shorthand = property.type === syntaxNodeTypes.Property && property["shorthand"] === true
        const typed = O.exists(nameOf(property["key"]), (member) =>
          O.exists(declaratorBefore(all, member, property.start), (declarator) =>
            typedAsMember(declarator, shape.value, member)
          )
        )
        return shorthand && typed ? [] : [property.start]
      })
    })
  })

/** What a `const …Endpoints = Effect.gen(…)` returns. */
const endpointsReturned = (node: Node): ReadonlyArray<unknown> => {
  const init = unwrapped(node["init"])
  if (!isNode(init) || init.type !== "CallExpression" || !effectMember(init, ["gen"])) return []
  const body = A.findFirst(nodesIn(init["arguments"]), isFunction)
  return O.match(body, { onNone: () => [], onSome: ownReturns })
}

/**
 * Where an endpoint group writes an endpoint inline: an `Effect.fn` or `Effect.fnUntraced` as a property's value in
 * the object a `const …Endpoints = Effect.gen(…)` returns, or in the one handed to `handleAll` (round nine). Each is a
 * `const` of its own, named in a shorthand property.
 */
const endpointsInline = (all: ReadonlyArray<Node>): ReadonlyArray<number> => {
  const objects = A.flatMap(all, (node): ReadonlyArray<unknown> => {
    if (node.type === "VariableDeclarator" && O.exists(nameOf(node["id"]), Str.endsWith("Endpoints")))
      return endpointsReturned(node)
    return node.type === "CallExpression" && O.contains(calleeName(node), "handleAll") ? nodesIn(node["arguments"]) : []
  })
  return A.flatMap(objects, (value) => {
    const object = unwrapped(value)
    if (!isNode(object) || object.type !== "ObjectExpression") return []
    return A.flatMap(nodesIn(object["properties"]), (property) => {
      const inner = unwrapped(property["value"])
      return property.type === syntaxNodeTypes.Property &&
        isNode(inner) &&
        inner.type === "CallExpression" &&
        O.isSome(effectFnBody(inner))
        ? [property.start]
        : []
    })
  })
}

/**
 * R1: where a service's shape is not a named `XShape` interface of its file, and where a layer does not build its
 * service from `X.of({ member, … })` with each member a `const member: XShape["member"]` of its own; and, the same rule
 * for objects that are not a layer's, where a member-building helper or an endpoint group writes a member inline.
 *
 * **Example** (Finding a service with an inline shape)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { servicesUnshaped } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "class X extends Context.Service<X, { readonly a: 1 }>()(\"X\") {}"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * servicesUnshaped(program).length // => 1
 * ```
 *
 * @category getters
 */
export const servicesUnshaped = (program: Node): ReadonlyArray<number> => {
  const all = nodesOf(program)
  const classBreaks = (node: Node): ReadonlyArray<number> => {
    const call = serviceConstructor(node)
    if (O.isNone(call)) return []
    const shape = O.map(nameOf(node["id"]), (name) => `${name}Shape`)
    const args = call.value["typeArguments"]
    const given = isNode(args) ? A.get(nodesIn(args["params"]), 1) : O.none()
    const named = O.exists(
      given,
      (type) =>
        type.type === "TSTypeReference" &&
        O.exists(shape, (name) => O.contains(nameOf(type["typeName"]), name)) &&
        A.some(
          all,
          (other) =>
            other.type === "TSInterfaceDeclaration" && O.exists(shape, (name) => O.contains(nameOf(other["id"]), name))
        )
    )
    return named ? [] : [node.start]
  }
  const found = A.flatMap(all, (node) => {
    if (node.type === "ClassDeclaration") return classBreaks(node)
    if (node.type !== "CallExpression") return []
    return O.match(layerParts(node), {
      onNone: () => [],
      onSome: (parts) => {
        const shape = `${parts.service}Shape`
        return A.flatMap(suppliedValues(parts), (value) => {
          const made = localValue(value, all, [])
          if (O.isNone(made)) return []
          const service = made.value
          if (service.type !== "CallExpression" || !moduleMember(service, parts.service, "of")) return [service.start]
          const object = A.head(nodesIn(service["arguments"]))
          if (O.isNone(object) || object.value.type !== "ObjectExpression") return [service.start]
          return A.flatMap(nodesIn(object.value["properties"]), (property) => {
            const key = nameOf(property["key"])
            const shorthand = property.type === syntaxNodeTypes.Property && property["shorthand"] === true
            const typed = O.exists(key, (member) =>
              O.exists(declaratorBefore(all, member, property.start), (declarator) =>
                typedAsMember(declarator, shape, member)
              )
            )
            return shorthand && typed ? [] : [property.start]
          })
        })
      }
    })
  })
  return A.dedupe([...found, ...helpersUnnamed(all), ...endpointsInline(all)])
}

/**
 * R3: where a generator given a name (`const f = Effect.fn(…)(function* (a, b) …)`, typed or not) takes two values or
 * more and is not written `dual(…)`, whatever its values are called; what the older dual reader counts is left to it.
 *
 * **Example** (Finding a two-argument Effect function)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { generatorsNotDual } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "const f = Effect.fn(function* (a, b) {})"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * generatorsNotDual(program).length // => 1
 * ```
 *
 * @category getters
 */
export const generatorsNotDual = (program: Node): ReadonlyArray<number> => {
  const older = helpersNotDual(program)
  return A.flatMap(nodesOf(program), (node) => {
    if (node.type !== "VariableDeclarator" || A.contains(older, node.start)) return []
    const init = unwrapped(node["init"])
    if (!isNode(init) || init.type !== "CallExpression") return []
    return O.exists(effectFnBody(init), (fn) => valuesOf(fn).length >= 2) ? [node.start] : []
  })
}

/** A React hook's name, `use` and a capital: a data-last hook would be called from the function it returns. */
const isHookName = (name: string): boolean => /^use[A-Z0-9]/.test(name)

/** The declarations a module's own statement makes, through `export` and `export default`. */
const declaredAt = (statement: Node): ReadonlyArray<Node> => {
  const declared =
    statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
      ? statement["declaration"]
      : statement
  if (!isNode(declared)) return []
  if (declared.type === "FunctionDeclaration") return [declared]
  return declared.type === "VariableDeclaration" ? nodesIn(declared["declarations"]) : []
}

/**
 * Where a plain function given a name at module scope takes two values or more and is not `dual`, whatever its values
 * are called (Benjamin, 2026-11-29, "dual, widened"): `function f(a, b) {}`, or `const f = (a, b) => …` and
 * `const f = function (a, b) {…}` with no type of their own on `f`. A function declared inside another function, a
 * React hook, and what the older reader or R3 counts are not read here.
 *
 * **Example** (Finding a two-argument module helper)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { plainHelpersNotDual } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "const servedIn = (edge, answer) => 1"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * plainHelpersNotDual(program).length // => 1
 * ```
 *
 * @category getters
 */
export const plainHelpersNotDual = (program: Node): ReadonlyArray<number> => {
  const counted = [...helpersNotDual(program), ...generatorsNotDual(program)]
  const declared: ReadonlyArray<Node> = A.flatMap(nodesIn(program["body"]), declaredAt)
  return A.flatMap(declared, (node: Node): ReadonlyArray<number> => {
    if (A.contains(counted, node.start)) return []
    const fn = node.type === "FunctionDeclaration" ? node : unwrapped(node["init"])
    const name = nameOf(node["id"])
    if (!isFunction(fn) || O.exists(name, isHookName) || typedDeclarator(node)) return []
    return valuesOf(fn).length >= 2 ? [node.start] : []
  })
}

/** Whether a node is a declarator that states its own type, which a helper's shape then answers to. */
const typedDeclarator = (node: Node): boolean => node.type === "VariableDeclarator" && hasOwnType(node)

const namespaceOf = (input: { readonly all: ReadonlyArray<Node>; readonly module: string }): ReadonlyArray<string> =>
  A.flatMap(input.all, (node) =>
    node.type === "ImportDeclaration" && isNode(node["source"]) && node["source"]["value"] === input.module
      ? A.flatMap(nodesIn(node["specifiers"]), (specifier) =>
          specifier.type === "ImportNamespaceSpecifier" ? O.toArray(nameOf(specifier["local"])) : []
        )
      : []
  )

const qualifiedType = (annotation: unknown): ReadonlyArray<string> =>
  isNode(annotation) && isNode(annotation["typeAnnotation"]) && annotation["typeAnnotation"].type === "TSTypeReference"
    ? queryPath(annotation["typeAnnotation"]["typeName"])
    : []

/**
 * The plain named functions which take Effect UI's HTML builder first and return rendered view content.
 *
 * @category getters
 */
export const htmlViewHelperOffsets = (program: Node): ReadonlyArray<number> => {
  const all = nodesOf(program)
  const html = namespaceOf({ all, module: "effect/ui/html/Html" })
  const view = namespaceOf({ all, module: "effect/ui/View" })
  if (A.isReadonlyArrayEmpty(html) || A.isReadonlyArrayEmpty(view)) return []
  return A.flatMap(all, (node) => {
    const fn =
      node.type === "FunctionDeclaration"
        ? node
        : node.type === "VariableDeclarator"
          ? unwrapped(node["init"])
          : O.none()
    if (!isFunction(fn)) return []
    return O.match(A.head(valuesOf(fn)), {
      onNone: () => [],
      onSome: (first) => {
        const [inputNamespace, inputType] = qualifiedType(first["typeAnnotation"])
        const [outputNamespace, outputType] = qualifiedType(fn["returnType"])
        return inputType === "H" &&
          A.contains(html, inputNamespace) &&
          outputType === "Content" &&
          A.contains(view, outputNamespace)
          ? [node.start]
          : []
      }
    })
  })
}

/** The classes a module's own statement declares: `class X {}`, exported or not, and `const X = class {}`. */
const classesAt = (statement: Node): ReadonlyArray<Node> => {
  const declared =
    statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
      ? statement["declaration"]
      : statement
  if (!isNode(declared)) return []
  if (declared.type === "ClassDeclaration") return [declared]
  if (declared.type !== "VariableDeclaration") return []
  return A.flatMap(nodesIn(declared["declarations"]), (declarator: Node): ReadonlyArray<Node> => {
    const init = unwrapped(declarator["init"])
    return isNode(init) && init.type === "ClassExpression" ? [init] : []
  })
}

/** A method's own function. */
const methodFunction = (member: Node): O.Option<Node> =>
  member["kind"] === "method" && isFunction(member["value"]) ? O.some(member["value"]) : O.none()

/** The function a value is: a plain function, or one `Effect.fn` and `Effect.fnUntraced` make. */
const valueFunction = (raw: unknown): O.Option<Node> => {
  const value = unwrapped(raw)
  if (isFunction(value)) return O.some(value)
  return isNode(value) && value.type === "CallExpression" ? effectFnBody(value) : O.none()
}

/**
 * The function a static member is: a static method's own, or what an untyped static field holds, a plain function or
 * one `Effect.fn` and `Effect.fnUntraced` make. A field with a type of its own is typed by it, as a `const` is.
 */
const staticFunction = (member: Node): O.Option<Node> => {
  if (member["static"] !== true) return O.none()
  if (member.type === "MethodDefinition") return methodFunction(member)
  if (member.type !== "PropertyDefinition" || isNode(member["typeAnnotation"])) return O.none()
  return valueFunction(member["value"])
}

/**
 * Where a class declared at module scope has a static method, or a static field holding a function, of two values or
 * more that is not `dual` (Benjamin, 2026-11-30, "dual covers class statics"): `static f(a, b) {}`,
 * `static readonly f = (a, b) => …` or `static readonly f = Effect.fn("f")((a, b) => …)`, with no type of its own on
 * `f`. An instance method acts on `this`, and a React hook's name is left out.
 *
 * **Example** (Finding a static parser with one calling form)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { staticsNotDual } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "class Csv { static parse(text, options) {} }"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * staticsNotDual(program).length // => 1
 * ```
 *
 * @category getters
 */
export const staticsNotDual = (program: Node): ReadonlyArray<number> =>
  A.flatMap(A.flatMap(nodesIn(program["body"]), classesAt), (declared: Node): ReadonlyArray<number> => {
    const body = declared["body"]
    const members = isNode(body) ? nodesIn(body["body"]) : []
    return A.flatMap(members, (member): ReadonlyArray<number> => {
      if (O.exists(nameOf(member["key"]), isHookName)) return []
      return O.exists(staticFunction(member), (fn) => valuesOf(fn).length >= 2) ? [member.start] : []
    })
  })

/** Where a node stands for the widest dual readers: its parent, and how many function bodies hold it. */
interface Standing {
  readonly node: Node
  readonly parent: O.Option<Node>
  readonly depth: number
}

/** Every node of a tree with where it stands, another library's augmented types left out. */
const standingsOf = (program: Node): ReadonlyArray<Standing> => {
  const standings = walkDepthFirst<Standing>([{ node: program, parent: O.none(), depth: 0 }])((standing) => {
    if (augments(standing.node)) return []
    const depth = isFunction(standing.node) ? standing.depth + 1 : standing.depth
    return Iterable.map(children(standing.node), (node) => ({ node, parent: O.some(standing.node), depth }))
  })
  return A.fromIterable(Iterable.filter(standings, ({ node }) => !augments(node)))
}

/** A member's name: an identifier's, or a string key's. */
const keyOf = (key: unknown): O.Option<string> =>
  isNode(key) && key.type === syntaxNodeTypes.Literal && P.isString(key["value"]) ? O.some(key["value"]) : nameOf(key)

/** Whether a member is named as a React hook, `use` and a capital. */
const hookKeyed = (member: Node): boolean => O.exists(keyOf(member["key"]), isHookName)

/** Whether a function, or a signature, takes two values or more. */
const takesTwo = (fn: Node): boolean => valuesOf(fn).length >= 2

/** What a parameter list's parentheses or an annotation hold: the type itself. */
const typeIn = (type: unknown): unknown =>
  isNode(type) && (type.type === "TSTypeAnnotation" || type.type === "TSParenthesizedType")
    ? typeIn(type["typeAnnotation"])
    : type

/** Whether a type is one function type of two values or more: written so, it has no data-last form. */
const oneFunctionOfTwo = (type: unknown): boolean => {
  const inner = typeIn(type)
  return isNode(inner) && inner.type === "TSFunctionType" && takesTwo(inner)
}

/** An interface's or a type literal's lone signatures of two values or more: a call signature, a method of its name. */
const lonesOf = (body: Node): ReadonlyArray<Node> => {
  const members = typeMembers(body)
  const calls = A.filter(members, (member) => member.type === "TSCallSignatureDeclaration")
  const methods = A.filter(members, (member) => member.type === "TSMethodSignature" && member["kind"] === "method")
  const named = (method: Node): number =>
    A.filter(methods, (other) => O.exists(keyOf(other["key"]), (name) => O.contains(keyOf(method["key"]), name))).length
  return [
    ...(calls.length === 1 ? A.filter(calls, takesTwo) : []),
    ...A.filter(methods, (method) => takesTwo(method) && !hookKeyed(method) && named(method) === 1)
  ]
}

/** A property typed as one function of two values or more, unless a hook's name keys it. */
const propertyNotDual = (node: Node): ReadonlyArray<number> =>
  !hookKeyed(node) && oneFunctionOfTwo(node["typeAnnotation"]) ? [node.start] : []

/** Where a declaration's own type is one function of two values or more, by the declaration's type. */
const typedNotDual: Readonly<Record<string, (node: Node) => ReadonlyArray<number>>> = {
  TSTypeAliasDeclaration: (node) => (oneFunctionOfTwo(node["typeAnnotation"]) ? [node.start] : []),
  VariableDeclarator: (node) =>
    isNode(node["id"]) && oneFunctionOfTwo(node["id"]["typeAnnotation"]) ? [node.start] : [],
  PropertyDefinition: propertyNotDual,
  TSPropertySignature: propertyNotDual,
  TSInterfaceBody: (node) => A.map(lonesOf(node), (lone) => lone.start),
  TSTypeLiteral: (node) => A.map(lonesOf(node), (lone) => lone.start)
}

/**
 * Where a function type we declare takes two values or more and has one signature, so what implements it cannot be
 * dual (Benjamin, 2026-11-30, "dual covers every function but a hook"): an interface's or a type literal's member that
 * is a function type, a method signature with no other of its name, a lone call signature, a type alias of a function
 * type, and a `const` or a class's field typed by one. A function type a parameter takes is a callback's, ordered by
 * the call, and is not read; nor is a member named as a React hook.
 *
 * **Example** (Finding a function property with one signature)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { typesNotDual } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "interface Holds { left: (registry: R, member: string) => void }"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * typesNotDual(program).length // => 1
 * ```
 *
 * @category getters
 */
export const typesNotDual = (program: Node): ReadonlyArray<number> =>
  A.flatMap(standingsOf(program), ({ node }): ReadonlyArray<number> =>
    A.flatMap(O.toArray(R.get(typedNotDual, node.type)), (read) => read(node))
  )

/** The values a function returns, its own `return`s and an arrow's expression, not a function's inside it. */
const returnsOf = (fn: Node): ReadonlyArray<unknown> => {
  const body = fn["body"]
  if (!isNode(body)) return []
  return body.type === "BlockStatement" ? A.map(returnStatements(body), (statement) => statement["argument"]) : [body]
}

/** What a value is under parentheses only: `satisfies` and `as` give it a type, so they are not looked through. */
const bare = (node: unknown): unknown =>
  isNode(node) && node.type === "ParenthesizedExpression" ? bare(node["expression"]) : node

/** The function an object's member or a class's member is: a method's own, or what a property holds. */
const memberFunction = (member: Node): O.Option<Node> => {
  if (A.some(["get", "set", "constructor"], (kind) => member["kind"] === kind)) return O.none()
  const value = unwrapped(member["value"])
  if (isNode(value) && value.type === "TSEmptyBodyFunctionExpression") return O.some(value)
  return valueFunction(member["value"])
}

/** Whether a declaration gives a name with no type of its own: `const f = …`, not `const f: T = …`. */
const untypedConst = (node: Node): boolean =>
  node.type === "VariableDeclarator" && isNode(node["id"]) && !isNode(node["id"]["typeAnnotation"])

/**
 * The objects that are declarations of their own: a `const`'s with no type of its own, what a function given a name
 * and no stated return type returns, and an object one of those holds as a member. An object handed to a call, or
 * under `satisfies` or `as`, takes the type its context gives it.
 */
const ownObjects = (all: ReadonlyArray<Standing>): ReadonlyArray<Node> => {
  const named = A.flatMap(all, ({ node }): ReadonlyArray<Node> => {
    if (node.type === "FunctionDeclaration") return [node]
    if (!untypedConst(node)) return []
    const init = unwrapped(node["init"])
    return isFunction(init) ? [init] : []
  })
  const objectOf = (root: unknown): O.Option<Node> => {
    const value = bare(root)
    return O.liftPredicate(value, isNode).pipe(O.filter((node) => node.type === "ObjectExpression"))
  }
  const roots = [
    ...A.flatMap(all, ({ node }) => (untypedConst(node) ? O.toArray(objectOf(node["init"])) : [])),
    ...A.flatMap(named, (fn) =>
      isNode(fn["returnType"]) ? [] : A.flatMap(returnsOf(fn), (value) => O.toArray(objectOf(value)))
    )
  ]
  return A.fromIterable(
    walkDepthFirst(roots)((node) =>
      Iterable.flatMap(nodesIn(node["properties"]), (property) => O.toArray(objectOf(property["value"])))
    )
  )
}

/**
 * Whether the class-member reader reads a member: a method, an abstract one, or an untyped field, not named as a hook,
 * and not a static of a class at module scope, which the statics reader reads.
 */
const classMemberRead =
  (place: { readonly atModule: boolean }) =>
  (member: Node): boolean =>
    !(member["static"] === true && place.atModule) &&
    !hookKeyed(member) &&
    (member.type === "MethodDefinition" ||
      member.type === "TSAbstractMethodDefinition" ||
      (member.type === "PropertyDefinition" && !isNode(member["typeAnnotation"])))

/** Whether a function declared inside another, or an untyped `const` holding one, takes two values, not a hook. */
const innerFunctionNotDual = (node: Node): boolean => {
  if (node.type === "FunctionDeclaration") return takesTwo(node) && !O.exists(nameOf(node["id"]), isHookName)
  if (!untypedConst(node) || O.exists(nameOf(node["id"]), isHookName)) return false
  const init = unwrapped(node["init"])
  return isFunction(init) && takesTwo(init)
}

/**
 * Where a function of two values or more is not dual beyond the module-scope readers (Benjamin, 2026-11-30, "dual
 * covers every function but a hook"): one declared inside another function's body, at any depth; an object's member
 * where the object is a declaration of its own (`ownObjects`); and a class's member, an instance method or field
 * anywhere and a static on a class inside a function. A callback handed to a call takes the call's order and is not
 * read, nor is a React hook, nor what the older reader, R3, the module-scope reader or the statics reader counts.
 *
 * **Example** (Finding a two-argument helper inside a function)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { innerNotDual } from "./shapesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "const f = () => { const g = (a, b) => a }"
 * const program = O.getOrThrow(parsedAs({ file: "sample.ts", source }).program)
 * innerNotDual(program).length // => 1
 * ```
 *
 * @category getters
 */
export const innerNotDual = (program: Node): ReadonlyArray<number> => {
  const all = standingsOf(program)
  const counted = [...helpersNotDual(program), ...generatorsNotDual(program)]
  const moduleClasses = A.map(A.flatMap(nodesIn(program["body"]), classesAt), (declared) => declared.start)
  const inner = A.flatMap(all, ({ depth, node }): ReadonlyArray<number> => {
    if (depth === 0) return []
    return innerFunctionNotDual(node) ? [node.start] : []
  })
  const members = A.flatMap(ownObjects(all), (object) =>
    A.flatMap(nodesIn(object["properties"]), (property): ReadonlyArray<number> =>
      property.type === syntaxNodeTypes.Property && !hookKeyed(property) && O.exists(memberFunction(property), takesTwo)
        ? [property.start]
        : []
    )
  )
  const classMembers = A.flatMap(all, ({ node }): ReadonlyArray<number> => {
    if (node.type !== "ClassDeclaration" && node.type !== "ClassExpression") return []
    const body = node["body"]
    const read = A.filter(
      isNode(body) ? nodesIn(body["body"]) : [],
      classMemberRead({ atModule: A.contains(moduleClasses, node.start) })
    )
    return A.flatMap(read, (member) => (O.exists(memberFunction(member), takesTwo) ? [member.start] : []))
  })
  return A.filter(A.dedupe([...inner, ...members, ...classMembers]), (offset) => !A.contains(counted, offset))
}

/**
 * SF-2 refuses a credential or email field whose codec carries ordinary text. Read field expressions, including
 * tagged-error fields and local aliases. A domain key (SKU, row key) is ordinary data; API and private keys are secrets.
 *
 * @category getters
 */
export const clearSecretFields = (program: Node): ReadonlyArray<number> => {
  const all = nodesOf(program)
  const modules = schemaModules(all)
  const memberOfSchema = (expression: Node): string =>
    O.match(chainRoot(expression), {
      onNone: () => "",
      onSome: ({ module, member }) => (A.contains(modules, module) ? member : "")
    })
  const clearText = (expression: unknown): boolean => {
    if (!isNode(expression)) return false
    if (expression.type === syntaxNodeTypes.Identifier) return O.exists(localValue(expression, all, []), clearText)
    if (expression.type !== "CallExpression")
      return A.contains(["String", "NonEmptyString", "Trim"], memberOfSchema(expression))
    return clearCall(expression)
  }
  /** A decodeTo changes the decoded side, while annotations and checks preserve it. Read stages in order. */
  const clearPipe = ({ called, args }: { readonly called: Node; readonly args: ReadonlyArray<Node> }): boolean =>
    A.reduce(args, clearText(called["object"]), (clear, stage) =>
      Match.value(memberOfSchema(stage)).pipe(
        Match.whenOr("Redacted", "RedactedFromValue", () => false),
        Match.when("decodeTo", () => A.some(nodesIn(stage["arguments"]), clearText)),
        Match.orElse(() => clear)
      )
    )
  /** A call on a schema: a pipe read stage by stage, a wrapper by what it wraps, else what it is called on. */
  const clearCall = (expression: Node): boolean => {
    const called = expression["callee"]
    if (!isNode(called) || called.type !== "MemberExpression") return false
    const args = nodesIn(expression["arguments"])
    if (O.contains(nameOf(called["property"]), "pipe")) return clearPipe({ called, args })
    if (
      A.contains(
        ["optional", "optionalKey", "Option", "NullOr", "UndefinedOr", "Union", "Array"],
        memberOfSchema(expression)
      )
    ) {
      return A.some(args, (arg) =>
        arg.type === "ArrayExpression" ? A.some(nodesIn(arg["elements"]), clearText) : clearText(arg)
      )
    }
    return clearText(called["object"]) || A.contains(["String", "NonEmptyString", "Trim"], memberOfSchema(called))
  }
  return A.flatMap(all, (field) => {
    if (field.type !== syntaxNodeTypes.Property || !isNode(field["key"])) return []
    const key = field["key"]["name"] ?? field["key"]["value"]
    return P.isString(key) &&
      /^(?:password|secret|token|apiKey|privateKey|email)$|(?:Password|Secret|Token|ApiKey|PrivateKey|Email)$/.test(
        key
      ) &&
      clearText(field["value"])
      ? [field.start]
      : []
  })
}
