/**
 * The places one file settles absence, a starting value or a clean-up in its own code, read from its syntax tree and
 * from nothing else: no types, no flow, no judgement of what the code means. Four things are found, each by how it is
 * written: a fallback (`??`, `??=`, `||` and `||=` before a value written out, `getOrElse`, an `O.match` whose `onSome`
 * gives its value back (decision of 2026-12-01, "an O.match identity is a fallback"), and outside a `.tsx` file a
 * parameter or a destructured name given a default: in a `.tsx` file that is where a component's optional prop takes
 * its default, Benjamin's decision of 2026-11-23, and the reader cannot tell a component from another function),
 * a comparison with `null` or `undefined`, a test if/ternary guarded by Option/Result/Exit, and in contract/domain/host
 * an onNone arrow returning a number, empty string/array/object, null or undefined, or an unwrapped optionalKey;
 * Result.getOrThrow and Effect.runSync calls (direct or piped) in src outside tests; an Option turned back into a missing
 * value (`getOrUndefined`, `getOrNull`), and a trim or a change of case that is not a schema's own
 * (`SchemaGetter.trim()`, `SchemaTransformation.toLowerCase()`). A pattern over the text would also take the words
 * out of a comment or a string, so the tree is read; the read is one parse and one walk, so a whole repository takes
 * about a second and one file a few milliseconds.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../../internal/identity.ts"
import { linesOf } from "./lines.ts"
import { isIdentityMatch } from "./loopLawsCode.ts"
import type { Node } from "./tryCode.ts"
import { child, children, isNode, syntaxNodeTypes, stringField as text } from "./tryCode.ts"

/** The four ways code answers a question its schema should have answered. */
const DefaultsKind = LiteralKit(["Fallback", "Absence", "Unwrap", "Normalise"]).pipe(
  $I.annotate("DefaultsKind", { description: "How code answers a question its schema should have answered" })
)

/** The decoded value of `DefaultsKind`. */
type DefaultsKind = typeof DefaultsKind.Type
/**
 * How code answers a question its schema should have answered
 *
 * @category models
 */
export type { DefaultsKind }

/**
 * The scanner's finding kind, for the reporting schema.
 *
 * @category constants
 */
export const defaultsFindingFields = { kind: DefaultsKind }

/** One place: its kind, its line from 1, and the code itself, by which a place is known again when its line moves. */
class DefaultsPlace extends S.Opaque<DefaultsPlace, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: DefaultsKind.pipe(S.annotateKey({ description: "The syntax finding kind" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line from one" })),
    code: S.String.pipe(S.annotateKey({ description: "Source text identifying the finding independently of its line" }))
  }).pipe($I.annotate("DefaultsPlace", { description: "One default or absence idiom in a source file" }))
) {}

/**
 * What a source file holds for the defaults law
 *
 * @category models
 */
export const DefaultsRead = S.TaggedUnion({
  Read: { found: S.Array(DefaultsPlace).pipe(S.annotateKey({ description: "The places sorted by line" })) },
  Unread: {
    complaint: S.String.pipe(S.annotateKey({ description: "The first parser complaint when reading stopped" }))
  }
}).pipe(
  $I.annotate("DefaultsRead", { description: "What a source file holds for the defaults law" }),
  withStatics((schema) => ({
    /**
     * The places a read found: none when the parser stopped, which the law says on its own.
     */
    placesIn: schema.match({
      Read: ({ found }) => found,
      Unread: () => A.empty<DefaultsPlace>()
    }),
    /** Where reading stopped: the parser's complaint, or none when the file was read. */
    complaintOf: schema.match({
      Read: () => O.none<string>(),
      Unread: ({ complaint }) => O.some(complaint)
    })
  }))
)

export type DefaultsRead = typeof DefaultsRead.Type

export declare namespace DefaultsRead {
  /**
   * A file that the defaults law finished reading.
   *
   * @category models
   */
  export type Read = Extract<DefaultsRead, { readonly _tag: "Read" }>
  /**
   * The wire form of a completed defaults read.
   *
   * @category models
   */
  export namespace Read {
    /**
     * The tag and places found, in source order.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Read"
      readonly found: ReadonlyArray<{ readonly kind: DefaultsKind; readonly line: number; readonly code: string }>
    }
  }
  /**
   * A file the defaults law could not read.
   *
   * @category models
   */
  export type Unread = Extract<DefaultsRead, { readonly _tag: "Unread" }>
  /**
   * The wire form of a refused defaults read.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The tag and first parser complaint.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly complaint: string
    }
  }
  /**
   * A completed or refused defaults read as encoded data.
   *
   * @category models
   */
  export type Encoded = Read.Encoded | Unread.Encoded
}

/**
 * One default or absence idiom in a source file
 *
 * @category models
 */
export type { DefaultsPlace }

// What a comparison's side is once its brackets and its type notes are taken off: `(x as Y)!` is `x`.
const wrappers = ["ParenthesizedExpression", "TSAsExpression", "TSNonNullExpression", "TSSatisfiesExpression"]
const bare = (node: Node): Node => {
  let at = node
  for (let inner = child(at, "expression"); A.contains(wrappers, at.type) && O.isSome(inner);) {
    at = inner.value
    inner = child(at, "expression")
  }
  return at
}

const named: {
  (name: string): (node: Node) => boolean
  (node: Node, name: string): boolean
} = dual(
  2,
  (node: Node, name: string): boolean =>
    node.type === syntaxNodeTypes.Identifier && O.exists(text(node, "name"), (own) => own === name)
)
const isMissing = (node: Node): boolean =>
  named(node, "undefined") ||
  (node.type === syntaxNodeTypes.Literal && O.exists(text(node, "raw"), (raw) => raw === "null"))
// `typeof x === "undefined"` asks the same thing in other words.
const isTypeofMissing: {
  (other: Node): (one: Node) => boolean
  (one: Node, other: Node): boolean
} = dual(
  2,
  (one: Node, other: Node): boolean =>
    one.type === "UnaryExpression" &&
    O.exists(text(one, "operator"), (operator) => operator === "typeof") &&
    other.type === syntaxNodeTypes.Literal &&
    O.exists(text(other, "value"), (value) => value === "undefined")
)

const comparisons = ["===", "!==", "==", "!="]
// `x || ""` is `x ?? ""` in older words. Told from a condition (`a || b`) by its right side being a value written out.
const writtenOut = ["Literal", "TemplateLiteral", "ArrayExpression", "ObjectExpression"]
const fallbacks = ["getOrElse"]
// `option.valueOrUndefined` is `O.getOrUndefined(option)` read as a property.
const unwraps = ["getOrUndefined", "getOrNull", "valueOrUndefined"]
const cleanUps = ["trim", "trimStart", "trimEnd", "toLowerCase", "toUpperCase"]
// A schema's own clean-up is where the rule wants it.
const schemaModules = ["SchemaGetter", "SchemaTransformation"]

/**
 * What is counted, in the reader's own words. A baseline says which of these it was written for, so one written
 * before the reader counted more is known for what it is and is not held against the fuller one.
 *
 * @category predicates
 */
export const whatIsCounted: ReadonlyArray<string> = [
  "??",
  "??=",
  "|| value",
  "||= value",
  ...fallbacks,
  "O.match whose onSome gives its value back",
  "name = value outside .tsx",
  "null",
  "undefined",
  ...unwraps,
  ...cleanUps,
  "Option/Result/Exit guard in a test if or ternary",
  "onNone number/empty string/empty array/empty object/null/undefined arrow in contract/domain/host",
  "Result.getOrThrow/O.getOrThrow/Effect.runSync calls in src, outside tests",
  "unwrapped S.optionalKey in contract/domain/host"
]

// These additions deliberately stay syntactic: a branch in a test may skip its assertions; only a literal
// onNone data literal is an invented value. A schema wrapper must consume this optionalKey, never a neighbouring field.
const memberName = (node: Node): O.Option<string> =>
  node.type === "MemberExpression" && node["computed"] !== true
    ? O.flatMap(child(node, "property"), (property) => text(property, "name"))
    : O.none()
const memberOf: {
  (module: string, name: string): (node: Node) => boolean
  (node: Node, module: string, name: string): boolean
} = dual(
  3,
  (node: Node, module: string, name: string): boolean =>
    O.exists(memberName(node), (own) => own === name) &&
    O.exists(child(node, "object"), (object) => named(object, module))
)
const argumentsOf = (node: Node): ReadonlyArray<Node> =>
  A.isArray(node["arguments"]) ? A.filter(node["arguments"], isNode) : []
const called = (node: Node): Node => O.getOrElse(child(bare(node), "callee"), () => bare(node))
const propertyIs: {
  (name: string): (node: Node) => boolean
  (node: Node, name: string): boolean
} = dual(2, (node: Node, name: string): boolean =>
  O.exists(
    child(node, "key"),
    (key) =>
      named(key, name) ||
      (key.type === syntaxNodeTypes.Literal && O.exists(text(key, "value"), (value) => value === name))
  )
)
const decodingWrapper = (node: Node): boolean => {
  const callee = called(node)
  if (named(callee, "absentAsNone") || named(callee, "emptyWhenLeftOut")) return true
  if (O.exists(child(callee, "object"), (object) => named(object, "S"))) {
    if (
      O.exists(
        memberName(callee),
        (name) => Str.startsWith("OptionFrom")(name) || Str.startsWith("withDecodingDefault")(name)
      )
    )
      return true
    // A custom decoding default, used by storedFlag: constructor defaults alone do not settle decoded absence.
    if (memberOf(callee, "S", "decodeTo"))
      return A.some(
        argumentsOf(node),
        (argument) =>
          argument.type === "ObjectExpression" &&
          A.some(
            children(argument),
            (property) =>
              propertyIs(property, "decode") &&
              O.exists(child(property, "value"), (value) => memberOf(called(value), "SchemaGetter", "withDefault"))
          )
      )
  }
  return false
}
/** Whether a call of `current` pipes it into a decoding wrapper. */
const calleePipes = ({ parent, current }: { readonly parent: Node; readonly current: Node }): boolean =>
  O.exists(memberName(current), (name) => name === "pipe") && A.some(argumentsOf(parent), decodingWrapper)

/** A call `current` is handed to: wrapped when it is a decoding wrapper or pipes into one, none to climb on. */
const argumentStep = ({ parent, current }: { readonly parent: Node; readonly current: Node }): O.Option<boolean> => {
  const args = argumentsOf(parent)
  const index = A.findFirstIndex(args, (argument) => argument === current)
  if (O.isNone(index)) return O.some(false)
  const callee = called(parent)
  const piping = O.exists(memberName(callee), (name) => name === "pipe") || named(callee, "pipe")
  if (!piping) return O.some(decodingWrapper(parent))
  return A.some(A.drop(args, index.value + 1), decodingWrapper) ? O.some(true) : O.none()
}

/** One step up from `current` to its parent: whether an optional key is wrapped there, or none to climb on. */
const climbOptional = ({ parent, current }: { readonly parent: Node; readonly current: Node }): O.Option<boolean> => {
  if (A.contains(wrappers, parent.type)) return O.none()
  if (parent.type === "MemberExpression" && parent["object"] === current) return O.none()
  if (parent.type !== "CallExpression") return O.some(false)
  if (parent["callee"] === current) return calleePipes({ parent, current }) ? O.some(true) : O.none()
  return argumentStep({ parent, current })
}

const optionalIsWrapped: {
  (ancestors: ReadonlyArray<Node>): (node: Node) => boolean
  (node: Node, ancestors: ReadonlyArray<Node>): boolean
} = dual(2, (node: Node, ancestors: ReadonlyArray<Node>): boolean => {
  let current = node
  for (const parent of A.reverse(ancestors)) {
    const answer = climbOptional({ parent, current })
    if (O.isSome(answer)) return answer.value
    current = parent
  }
  return false
})
/** A number, an empty string or `null`. */
const emptyLiteral = (value: Node): boolean =>
  value.type === syntaxNodeTypes.Literal &&
  (P.isNumber(value["value"]) || (P.isString(value["value"]) && Str.isEmpty(value["value"])) || value["value"] === null)

/** An empty array or object. */
const emptyCollection = (value: Node): boolean =>
  (value.type === "ArrayExpression" && A.isArray(value["elements"]) && A.isArrayEmpty(value["elements"])) ||
  (value.type === "ObjectExpression" && A.isArray(value["properties"]) && A.isArrayEmpty(value["properties"]))

/** A number written with a sign, `-1` or `+1`. */
const signedNumber = (value: Node): boolean =>
  value.type === "UnaryExpression" &&
  O.exists(text(value, "operator"), (operator) => operator === "-" || operator === "+") &&
  O.exists(
    child(value, "argument"),
    (argument) => argument.type === syntaxNodeTypes.Literal && P.isNumber(argument["value"])
  )

const literalFallback = (node: Node): boolean => {
  const value = bare(node)
  return emptyLiteral(value) || named(value, "undefined") || emptyCollection(value) || signedNumber(value)
}
/** Whether a callee is a guard of an Option, an Exit or a Result. */
const isGuardCall = (callee: Node): boolean =>
  memberOf(callee, "O", "isSome") ||
  memberOf(callee, "O", "isNone") ||
  A.some(["Exit", "Result"], (module) => memberOf(callee, module, "isSuccess") || memberOf(callee, module, "isFailure"))

/** What may stand between a guard and the test it is part of. */
const guardWrappers = [...wrappers, "UnaryExpression", "LogicalExpression", "BinaryExpression"]

/** Whether a node is an `if`'s or a ternary's test. */
const testsWith = ({ parent, current }: { readonly parent: Node; readonly current: Node }): boolean =>
  (parent.type === "IfStatement" || parent.type === "ConditionalExpression") && parent["test"] === current

const testGuard: {
  (ancestors: ReadonlyArray<Node>): (node: Node) => boolean
  (node: Node, ancestors: ReadonlyArray<Node>): boolean
} = dual(2, (node: Node, ancestors: ReadonlyArray<Node>): boolean => {
  if (node.type !== "CallExpression" || !isGuardCall(called(node))) return false
  let current = node
  for (const parent of A.reverse(ancestors)) {
    if (testsWith({ parent, current })) return true
    if (!A.contains(guardWrappers, parent.type)) return false
    current = parent
  }
  return false
})

// A component's first parameter owns its props, including reads captured by callbacks. A callback
// parameter or local declaration that binds the same name cuts off that outer prop's scope.
const bindingHas: {
  (name: string): (node: Node) => boolean
  (node: Node, name: string): boolean
} = dual(2, (node: Node, name: string): boolean => {
  if (named(node, name)) return true
  if (node.type === "AssignmentPattern") return O.exists(child(node, "left"), (left) => bindingHas(left, name))
  if (node.type === syntaxNodeTypes.Property) return O.exists(child(node, "value"), (value) => bindingHas(value, name))
  if (node.type === "ObjectPattern" || node.type === "ArrayPattern" || node.type === "RestElement")
    return A.some(children(node), (child) => bindingHas(child, name))
  return false
})
const functions = ["ArrowFunctionExpression", "FunctionExpression", "FunctionDeclaration"]
// A function draws when its own body holds JSX. JSX inside a function it makes is that function's: a factory that
// returns a renderer is no component.
const drawsJsx = (node: Node): boolean =>
  node.type === "JSXElement" ||
  node.type === "JSXFragment" ||
  A.some(children(node), (inner) => !A.contains(functions, inner.type) && drawsJsx(inner))
const declares: {
  (name: string): (statement: Node) => boolean
  (statement: Node, name: string): boolean
} = dual(
  2,
  (statement: Node, name: string): boolean =>
    statement.type === "VariableDeclaration" &&
    A.some(children(statement), (declaration) =>
      O.exists(child(declaration, "id"), (binding) => bindingHas(binding, name))
    )
)
/** Whether a loop's own clause declares the name. */
const loopDeclares = ({ scope, name }: { readonly scope: Node; readonly name: string }): boolean =>
  (scope.type === "ForStatement" && O.exists(child(scope, "init"), (init) => declares(init, name))) ||
  ((scope.type === "ForInStatement" || scope.type === "ForOfStatement") &&
    O.exists(child(scope, "left"), (left) => declares(left, name)))

// A name a `catch` or a loop binds is that clause's own, as a block's declaration is.
const rebinds: {
  (name: string): (scope: Node) => boolean
  (scope: Node, name: string): boolean
} = dual(
  2,
  (scope: Node, name: string): boolean =>
    (scope.type === "BlockStatement" && A.some(children(scope), (statement) => declares(statement, name))) ||
    (scope.type === "CatchClause" && O.exists(child(scope, "param"), (param) => bindingHas(param, name))) ||
    loopDeclares({ scope, name })
)
// `props.title` and `props["aria-label"]` read a prop; `props[key]` reads whatever `key` holds.
const propRead = (value: Node): boolean =>
  value.type === "MemberExpression" &&
  (value["computed"] !== true ||
    O.exists(child(value, "property"), (key) => key.type === syntaxNodeTypes.Literal && P.isString(key["value"])))
/** Whether a function is a component that draws: named with a capital, its body holding JSX. */
const drawsComponent = ({ scope, owner }: { readonly scope: Node; readonly owner: Node | undefined }): boolean => {
  const component = O.orElse(child(scope, "id"), () =>
    isNode(owner) && owner.type === "VariableDeclarator" ? child(owner, "id") : O.none()
  )
  return O.exists(component, (node) => O.exists(text(node, "name"), (name) => /^[A-Z]/.test(name))) && drawsJsx(scope)
}

/**
 * Whether a function above the read binds the name in its parameters: a component's first parameter owns its props;
 * any other binding of it does not. None when this function does not bind it.
 */
const paramOwner = ({
  value,
  scope,
  owner,
  name
}: {
  readonly value: Node
  readonly scope: Node
  readonly owner: Node | undefined
  readonly name: string
}): O.Option<boolean> => {
  const params = scope["params"]
  if (!A.contains(functions, scope.type) || !A.isArray(params)) return O.none()
  const bindings = A.filter(params, isNode)
  if (!A.some(bindings, (binding) => bindingHas(binding, name))) return O.none()
  if (!drawsComponent({ scope, owner })) return O.some(false)
  return O.some(
    A.head(bindings).pipe(
      O.exists(
        (param) =>
          bindingHas(param, name) &&
          (param.type === syntaxNodeTypes.Identifier ? propRead(value) : value.type === syntaxNodeTypes.Identifier)
      )
    )
  )
}

const ownProp: {
  (ancestors: ReadonlyArray<Node>): (value: Node) => boolean
  (value: Node, ancestors: ReadonlyArray<Node>): boolean
} = dual(2, (value: Node, ancestors: ReadonlyArray<Node>): boolean => {
  const reference = propRead(value) ? child(value, "object") : O.some(value)
  const localName = O.flatMap(reference, (node) =>
    node.type === syntaxNodeTypes.Identifier ? text(node, "name") : O.none()
  )
  if (O.isNone(localName)) return false
  const name = localName.value
  for (const { index, node: scope } of A.reverse(A.map(ancestors, (node, index) => ({ index, node })))) {
    if (rebinds(scope, name)) return false
    const owned = paramOwner({ value, scope, owner: ancestors[index - 1], name })
    if (O.isSome(owned)) return owned.value
  }
  return false
})

/** A node as the defaults law reads it: the node, the kind of file it is in, and the nodes above it. */
interface KindRead {
  readonly node: Node
  readonly screen: boolean
  readonly test: boolean
  readonly business: boolean
  readonly src: boolean
  readonly ancestors: ReadonlyArray<Node>
}

/** Whether a node names an unwrap that throws or runs: `Result.getOrThrow`, `O.getOrThrow`, `Effect.runSync`. */
const isUnwrap = (one: Node): boolean =>
  memberOf(one, "Result", "getOrThrow") || memberOf(one, "O", "getOrThrow") || memberOf(one, "Effect", "runSync")

/** Whether a call is a `pipe` that takes `node` as one of its steps. */
const pipesIn = ({ call, node }: { readonly call: Node; readonly node: Node }): boolean =>
  call.type === "CallExpression" &&
  (named(called(call), "pipe") || O.exists(memberName(called(call)), (name) => name === "pipe")) &&
  A.some(argumentsOf(call), (argument, index) => argument === node && (!named(called(call), "pipe") || index > 0))

/** Whether an `onNone` is a function of no values that gives a literal back. */
const literalOnNone = (value: Node): boolean =>
  value.type === "ArrowFunctionExpression" &&
  value["async"] !== true &&
  A.isArray(value["params"]) &&
  A.isArrayEmpty(value["params"]) &&
  O.exists(child(value, "body"), literalFallback)

/** Whether a node's operator is the one written. */
const operatorIs = ({ node, written }: { readonly node: Node; readonly written: string }): boolean =>
  O.exists(text(node, "operator"), (own) => own === written)

/** Whether a screen compares its own prop with `undefined`, which says whether it was given, not a fallback. */
const screenPropCheck = ({
  read,
  one,
  other
}: {
  readonly read: KindRead
  readonly one: Node
  readonly other: Node
}): boolean =>
  read.screen &&
  (operatorIs({ node: read.node, written: "===" }) || operatorIs({ node: read.node, written: "!==" })) &&
  ((named(one, "undefined") && ownProp(other, read.ancestors)) ||
    (named(other, "undefined") && ownProp(one, read.ancestors)))

/** Whether either side of a comparison asks for a missing value. */
const comparesMissing = ({ one, other }: { readonly one: Node; readonly other: Node }): boolean =>
  isMissing(one) || isMissing(other) || isTypeofMissing(one, other) || isTypeofMissing(other, one)

/** A comparison with a missing value: an absence, but a screen's check of its own prop. */
const comparisonKind = (read: KindRead): O.Option<DefaultsKind> => {
  const { node } = read
  if (node.type !== "BinaryExpression" || !O.exists(text(node, "operator"), (own) => A.contains(comparisons, own)))
    return O.none()
  return O.flatMap(child(node, "left"), (left) =>
    O.flatMap(child(node, "right"), (right) => {
      const sides = { one: bare(left), other: bare(right) }
      if (screenPropCheck({ read, ...sides })) return O.none()
      return comparesMissing(sides) ? O.some(DefaultsKind.Enum.Absence) : O.none()
    })
  )
}

/** A member a fallback, an unwrap or a clean-up is called by, a clean-up not on a schema module. */
const memberKind = ({ node }: KindRead): O.Option<DefaultsKind> => {
  if (node.type !== "MemberExpression" || node["computed"] === true) return O.none()
  return O.flatMap(child(node, "property"), (property) =>
    O.flatMap(text(property, "name"), (name) => {
      if (A.contains(fallbacks, name)) return O.some(DefaultsKind.Enum.Fallback)
      if (A.contains(unwraps, name)) return O.some(DefaultsKind.Enum.Unwrap)
      const onSchema = O.exists(child(node, "object"), (object) =>
        A.some(schemaModules, (module) => named(object, module))
      )
      return A.contains(cleanUps, name) && !onSchema ? O.some(DefaultsKind.Enum.Normalise) : O.none()
    })
  )
}

/** The kind a rule finds, when it finds one. */
const when = ({ found, kind }: { readonly found: boolean; readonly kind: DefaultsKind }): O.Option<DefaultsKind> =>
  found ? O.some(kind) : O.none()

/** The defaults law's rules over one node, in the order they are tried. */
const kindRules: ReadonlyArray<(read: KindRead) => O.Option<DefaultsKind>> = [
  // An unwrap called in code outside tests.
  ({ node, src, test }) =>
    when({
      found:
        src && !test && node.type === "CallExpression" && child(node, "callee").pipe(O.map(bare), O.exists(isUnwrap)),
      kind: DefaultsKind.Enum.Fallback
    }),
  // An unwrap handed to a pipe outside tests.
  ({ node, src, test, ancestors }) =>
    when({
      found: src && !test && isUnwrap(node) && O.exists(A.last(ancestors), (call) => pipesIn({ call, node })),
      kind: DefaultsKind.Enum.Fallback
    }),
  ({ node, test, ancestors }) => when({ found: test && testGuard(node, ancestors), kind: DefaultsKind.Enum.Absence }),
  // `O.match(x, { onNone: () => 0, onSome: identity })` is `O.getOrElse(x, () => 0)` written so the getOrElse is
  // not seen: the same fallback, counted once, at the call.
  ({ node }) => when({ found: isIdentityMatch(node), kind: DefaultsKind.Enum.Fallback }),
  // An `onNone` giving a literal back; inside an O.match that gives its value back, the whole call is the one place,
  // counted there.
  ({ node, business, ancestors }) =>
    when({
      found:
        business &&
        node.type === syntaxNodeTypes.Property &&
        node["computed"] !== true &&
        propertyIs(node, "onNone") &&
        !O.exists(A.get(ancestors, A.length(ancestors) - 2), isIdentityMatch) &&
        O.exists(child(node, "value"), literalOnNone),
      kind: DefaultsKind.Enum.Fallback
    }),
  ({ node, business, ancestors }) =>
    when({
      found: business && memberOf(node, "S", "optionalKey") && !optionalIsWrapped(node, ancestors),
      kind: DefaultsKind.Enum.Absence
    }),
  ({ node }) =>
    when({
      found:
        (node.type === "LogicalExpression" && operatorIs({ node, written: "??" })) ||
        (node.type === "AssignmentExpression" && operatorIs({ node, written: "??=" })),
      kind: DefaultsKind.Enum.Fallback
    }),
  // `(n = 0) =>` and `const { n = 0 } = x`: the same fallback, written where the name is bound.
  ({ node, screen }) => when({ found: node.type === "AssignmentPattern" && !screen, kind: DefaultsKind.Enum.Fallback }),
  ({ node }) =>
    when({
      found:
        ((node.type === "LogicalExpression" && operatorIs({ node, written: "||" })) ||
          (node.type === "AssignmentExpression" && operatorIs({ node, written: "||=" }))) &&
        O.exists(child(node, "right"), (right) => A.contains(writtenOut, bare(right).type)),
      kind: DefaultsKind.Enum.Fallback
    }),
  comparisonKind,
  memberKind
]

const kindOf: {
  (
    screen: boolean,
    test: boolean,
    business: boolean,
    src: boolean,
    ancestors: ReadonlyArray<Node>
  ): (node: Node) => O.Option<DefaultsKind>
  (
    node: Node,
    screen: boolean,
    test: boolean,
    business: boolean,
    src: boolean,
    ancestors: ReadonlyArray<Node>
  ): O.Option<DefaultsKind>
} = dual(
  6,
  (
    node: Node,
    screen: boolean,
    test: boolean,
    business: boolean,
    src: boolean,
    ancestors: ReadonlyArray<Node>
  ): O.Option<DefaultsKind> => {
    const read: KindRead = { node, screen, test, business, src, ancestors }
    for (const rule of kindRules) {
      const kind = rule(read)
      if (O.isSome(kind)) return kind
    }
    return O.none()
  }
)

/** A screen's file, as the defaults law reads it: a `.tsx`. */
const ScreenFile = S.String.check(S.isPattern(/\.tsx$/, { expected: "a .tsx file" })).pipe(
  $I.annotate("ScreenFile", { description: "A .tsx file, which the defaults law reads as a screen's" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** A test file, as the defaults law reads it: under a `test/` or `tests/` folder, or named `.test.` or `.spec.`. */
const DefaultsTest = S.String.check(
  S.isPattern(/(?:^|\/)(?:test|tests)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/, { expected: "a test file" })
).pipe(
  $I.annotate("DefaultsTest", { description: "A test file, as the defaults law reads one" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** A file under a `src/` folder. */
const SourceFile = S.String.check(S.isPattern(/(?:^|\/)src\//, { expected: "a file under src/" })).pipe(
  $I.annotate("SourceFile", { description: "A file under a src/ folder" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** A file of a context's business packages: its contract, domain or host. */
const BusinessFile = S.String.check(
  S.isPattern(/^packages\/[^/]+\/(?:contract|domain|host)\//, { expected: "a file of a contract, domain or host" })
).pipe(
  $I.annotate("BusinessFile", { description: "A file of a context's contract, domain or host package" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * The places of one file, in the order they are written.
 *
 * **Example** (Locating a nullish fallback in a declaration)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { readDefaults } from "./defaultsCode.ts"
 *
 * const read = readDefaults({ file: "a.ts", source: "export const n = (x?: number) => x ?? 0" })
 * const places = read._tag === "Read" ? A.map(read.found, (place) => [place.kind, place.line, place.code]) : []
 * places // => [["Fallback", 1, "x ?? 0"]]
 * ```
 *
 * @category converting
 */
export const readDefaults = (input: { readonly file: string; readonly source: string }): DefaultsRead => {
  const parsed = parseSync(input.file, input.source)
  const refused = A.head(parsed.errors)
  if (O.isSome(refused)) return DefaultsRead.cases.Unread.make({ complaint: refused.value.message })
  if (!isNode(parsed.program)) return DefaultsRead.cases.Unread.make({ complaint: "the parser gave no program" })
  const lineOf = linesOf(input.source)
  const screen = ScreenFile.is(input.file)
  const test = DefaultsTest.is(input.file)
  const src = SourceFile.is(input.file)
  const business = BusinessFile.is(input.file)
  const walk = function* (root: Node) {
    // An explicit stack keeps deeply nested files off the call stack.
    const pending: Array<{ readonly node: Node; readonly ancestors: ReadonlyArray<Node> }> = [
      { node: root, ancestors: [] }
    ]
    while (A.isArrayNonEmpty(pending)) {
      const entry = pending.pop()
      if (entry === undefined) continue
      yield entry
      const { node, ancestors } = entry
      for (const next of A.reverse(children(node))) pending.push({ node: next, ancestors: [...ancestors, node] })
    }
  }
  const found = Iterable.filterMap(
    walk(parsed.program),
    Filter.fromPredicateOption(({ node, ancestors }) =>
      O.map(kindOf(node, screen, test, business, src, ancestors), (kind) =>
        DefaultsPlace.make({ kind, line: lineOf(node.start), code: Str.slice(node.start, node.end)(input.source) })
      )
    )
  )
  return DefaultsRead.cases.Read.make({
    found: A.sortWith(
      found,
      (place) => place.line,
      (a, b) => (a < b ? -1 : a > b ? 1 : 0)
    )
  })
}
