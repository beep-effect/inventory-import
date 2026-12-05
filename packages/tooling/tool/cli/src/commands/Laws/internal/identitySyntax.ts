/**
 * Reads the expressions, members and imports in a TypeScript syntax tree.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { preorder, syntaxNodeTypes } from "./tryCode.ts"

/** A node of oxc's tree. */
export type Node = Readonly<Record<string, unknown>> & {
  readonly type: string
  readonly start: number
  readonly end: number
}

export const isNode = (value: unknown): value is Node =>
  P.isObject(value) && P.isString(value["type"]) && P.isNumber(value["start"]) && P.isNumber(value["end"])

export const field: {
  (key: string): (node: Node) => O.Option<Node>
  (node: Node, key: string): O.Option<Node>
} = dual(2, (node: Node, key: string): O.Option<Node> => O.liftPredicate(node[key], isNode))

export const list: {
  (key: string): (node: Node) => ReadonlyArray<Node>
  (node: Node, key: string): ReadonlyArray<Node>
} = dual(2, (node: Node, key: string): ReadonlyArray<Node> => {
  const value = node[key]
  return A.isArray(value) ? A.filter(value, isNode) : []
})

export const children = (node: Node): ReadonlyArray<Node> =>
  A.flatMap(R.toEntries(node), ([key, value]) =>
    key === "parent" ? [] : A.isArray(value) ? A.filter(value, isNode) : isNode(value) ? [value] : []
  )

export const wrappers: ReadonlyArray<string> = [
  "ParenthesizedExpression",
  "TSNonNullExpression",
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
  "TSInstantiationExpression",
  "ChainExpression"
]

/** An expression with what only wraps it taken off: `S.Class` of `S.Class<X>`. */
export const bare = (node: Node): Node =>
  A.contains(wrappers, node.type) ? O.match(field(node, "expression"), { onNone: () => node, onSome: bare }) : node

export const bareAt: {
  (key: string): (node: Node) => O.Option<Node>
  (node: Node, key: string): O.Option<Node>
} = dual(2, (node: Node, key: string): O.Option<Node> => O.map(field(node, key), bare))

export const argumentsOf = (call: Node): ReadonlyArray<Node> => A.map(list(call, "arguments"), bare)

export const argumentAt: {
  (index: number): (call: Node) => O.Option<Node>
  (call: Node, index: number): O.Option<Node>
} = dual(2, (call: Node, index: number): O.Option<Node> => A.get(argumentsOf(call), index))

export const identifierOf = (node: Node): O.Option<string> =>
  (node.type === syntaxNodeTypes.Identifier || node.type === "IdentifierName") && P.isString(node["name"])
    ? O.some(node["name"])
    : O.none()

/** Local names introduced by a declaration in a named export. */
const declaredNames = (declaration: Node): ReadonlyArray<string> =>
  declaration.type === "VariableDeclaration"
    ? A.filterMap(
        list(declaration, "declarations"),
        Filter.fromPredicateOption((declarator) => O.flatMap(field(declarator, "id"), identifierOf))
      )
    : A.fromOption(O.flatMap(field(declaration, "id"), identifierOf))

/** Local names of a named export. The fixer also reserves individually type-only names in a mixed export list. */
export const localNamedExports = (input: {
  readonly statement: Node
  readonly includeTypeSpecifiers: boolean
}): ReadonlyArray<string> => {
  const { statement, includeTypeSpecifiers } = input
  if (statement.type !== "ExportNamedDeclaration" || statement["exportKind"] === "type") return []
  if (O.isSome(field(statement, "source"))) return []
  const declared = O.match(field(statement, "declaration"), { onNone: () => [], onSome: declaredNames })
  const listed = A.filterMap(
    list(statement, "specifiers"),
    Filter.fromPredicateOption((specifier) =>
      !includeTypeSpecifiers && specifier["exportKind"] === "type"
        ? O.none()
        : O.flatMap(field(specifier, "local"), identifierOf)
    )
  )
  return A.appendAll(declared, listed)
}

/** The text a node writes out: a string, or a template with nothing put into it. */
export const textOf = (node: Node): O.Option<string> => {
  if (node.type === syntaxNodeTypes.Literal) return O.liftPredicate(node["value"], P.isString)
  if (node.type !== "TemplateLiteral" || !A.isReadonlyArrayEmpty(list(node, "expressions"))) return O.none()
  return O.flatMap(A.head(list(node, "quasis")), (quasi) =>
    P.isObject(quasi["value"]) && P.isString(quasi["value"]["cooked"]) ? O.some(quasi["value"]["cooked"]) : O.none()
  )
}

/** A member's name, after a dot or in brackets as a string. */
export const propertyOf = (member: Node): O.Option<string> =>
  O.flatMap(field(member, "property"), (property) =>
    member["computed"] === true ? textOf(property) : identifierOf(property)
  )

/** `object.property` with the object a bare identifier: both names. */
export const memberNames = (node: Node): O.Option<{ readonly object: string; readonly property: string }> => {
  const member = bare(node)
  if (member.type !== "MemberExpression") return O.none()
  return O.flatMap(O.flatMap(bareAt(member, "object"), identifierOf), (object) =>
    O.map(propertyOf(member), (property) => ({ object, property }))
  )
}

/** The identifier a chain of members and calls starts from: `$KernelId` of `$KernelId.create("A").annoteSchema`. */
export const rootOf = (node: Node): O.Option<string> => {
  const at = bare(node)
  if (at.type === syntaxNodeTypes.Identifier) return identifierOf(at)
  if (at.type === "MemberExpression") return O.flatMap(bareAt(at, "object"), rootOf)
  if (at.type === "CallExpression") return O.flatMap(bareAt(at, "callee"), rootOf)
  if (at.type === "TaggedTemplateExpression") return O.flatMap(bareAt(at, "tag"), rootOf)
  return O.none()
}

/** The member a chain starts from, `S.Struct` of `S.Struct({}).pipe(...)`: its module's name and its own. */
export const chainRoot = (node: Node): O.Option<{ readonly object: string; readonly property: string }> => {
  const at = bare(node)
  if (at.type === "CallExpression") return O.flatMap(bareAt(at, "callee"), chainRoot)
  if (at.type !== "MemberExpression") return O.none()
  return O.orElse(memberNames(at), () => O.flatMap(bareAt(at, "object"), chainRoot))
}

/** The line, from 1, of each offset. */
export const linesOf = (source: string): ((offset: number) => number) => {
  // Each line's first offset: the one before it, its length and its newline.
  const starts = A.scan(Str.split(source, "\n"), 0, (start, line) => start + line.length + 1)
  return (offset) =>
    O.getOrElse(
      A.findLastIndex(starts, (start) => start <= offset),
      () => 0
    ) + 1
}

// The file's imports

export interface Imported {
  readonly namespace: boolean
  readonly module: string
  /** The name taken out of the module, or none for the module whole (`* as`, or its default). */
  readonly imported: O.Option<string>
}

export const importsOf = (program: Node): HashMap.HashMap<string, Imported> =>
  HashMap.fromIterable(
    A.flatMap(list(program, "body"), (statement): ReadonlyArray<readonly [string, Imported]> => {
      if (statement.type !== "ImportDeclaration" || statement["importKind"] === "type") return []
      return O.match(O.flatMap(field(statement, "source"), textOf), {
        onNone: () => [],
        onSome: (module) =>
          A.flatMap(list(statement, "specifiers"), (specifier): ReadonlyArray<readonly [string, Imported]> => {
            if (specifier["importKind"] === "type") return []
            const local = O.flatMap(field(specifier, "local"), identifierOf)
            const imported =
              specifier.type === "ImportSpecifier"
                ? O.flatMap(field(specifier, "imported"), (name) => O.orElse(identifierOf(name), () => textOf(name)))
                : O.none()
            return O.match(local, {
              onNone: () => [],
              onSome: (name): ReadonlyArray<readonly [string, Imported]> => [
                [name, { module, imported, namespace: specifier.type === "ImportNamespaceSpecifier" }]
              ]
            })
          })
      })
    })
  )

/** The statically known name of an object property. */
export const propertyName = (property: Node): O.Option<string> =>
  O.flatMap(field(property, "key"), (key) =>
    property["computed"] === true ? textOf(key) : O.orElse(identifierOf(key), () => textOf(key))
  )

/** A property of an object literal, by its key. */
export const propertyIn: {
  (key: string): (object: Node) => O.Option<Node>
  (object: Node, key: string): O.Option<Node>
} = dual(2, (object: Node, key: string): O.Option<Node> =>
  A.findFirst(
    list(object, "properties"),
    (property) => property.type === syntaxNodeTypes.Property && O.contains(propertyName(property), key)
  )
)

/** Finds immutable bindings in the lexical scope of a use, including declarations later in the block. */
export const bindingsOf = (program: Node) => {
  interface Frame {
    readonly outer: O.Option<Frame>
    readonly values: MutableHashMap.MutableHashMap<string, Node>
  }
  type Location = { readonly node: Node; readonly frame: Frame }
  type Pick = { readonly object: Node; readonly property: string }
  function* destructuredBindings({ pattern, object }: { readonly pattern: Node; readonly object: Node }) {
    for (const prop of list(pattern, "properties")) {
      const target = field(prop, "value")
      if (O.isNone(target)) continue
      const name = identifierOf(target.value)
      const property = O.flatMap(field(prop, "key"), (key) =>
        prop["computed"] === true ? textOf(key) : O.orElse(identifierOf(key), () => textOf(key))
      )
      if (O.isSome(name) && O.isSome(property))
        yield { name: name.value, node: target.value, pick: { object, property: property.value } }
    }
  }
  function* variableBindings({
    node,
    frame
  }: Location): Generator<{ readonly kind: "pick"; readonly node: Node; readonly pick: Pick }> {
    for (const decl of list(node, "declarations")) {
      const pattern = field(decl, "id")
      const init = bareAt(decl, "init")
      const constant = node["kind"] === "const"
      if (constant && O.isSome(init) && O.isSome(pattern) && pattern.value.type === "ObjectPattern") {
        for (const entry of destructuredBindings({ pattern: pattern.value, object: init.value })) {
          MutableHashMap.set(frame.values, entry.name, entry.node)
          yield { kind: "pick", node: entry.node, pick: entry.pick }
        }
      }
      O.map(O.flatMap(pattern, identifierOf), (name) => {
        MutableHashMap.set(frame.values, name, constant ? O.getOrElse(init, () => decl) : decl)
      })
    }
  }
  const opensFrame = (node: Node): boolean =>
    A.contains(
      ["BlockStatement", "TSModuleBlock", "ArrowFunctionExpression", "FunctionExpression", "FunctionDeclaration"],
      node.type
    )
  const register = ({ node, frame }: Location): Location => {
    const local: Frame = opensFrame(node) ? { outer: O.some(frame), values: MutableHashMap.empty() } : frame
    if (node.type === "FunctionDeclaration")
      O.map(O.flatMap(field(node, "id"), identifierOf), (name) => MutableHashMap.set(frame.values, name, node))
    return { node, frame: local }
  }
  function* index(): Generator<
    | { readonly kind: "scope"; readonly node: Node; readonly frame: Frame }
    | { readonly kind: "pick"; readonly node: Node; readonly pick: Pick }
  > {
    const root = register({ node: program, frame: { outer: O.none(), values: MutableHashMap.empty() } })
    const locations = preorder([root], ({ node, frame }) =>
      Iterable.map(children(node), (child) => register({ node: child, frame }))
    )
    for (const location of locations) {
      const { node, frame } = location
      if (node.type === "VariableDeclaration") yield* variableBindings(location)
      A.forEach(list(node, "params"), (param) =>
        O.map(identifierOf(param), (name) => MutableHashMap.set(frame.values, name, param))
      )
      if (node.type === syntaxNodeTypes.Identifier) yield { kind: "scope", node, frame }
    }
  }
  const { scopes, picked } = Iterable.reduce(
    index(),
    { scopes: HashMap.empty<Node, Frame>(), picked: HashMap.empty<Node, Pick>() },
    (indexed, entry) =>
      entry.kind === "scope"
        ? { ...indexed, scopes: HashMap.set(indexed.scopes, entry.node, entry.frame) }
        : { ...indexed, picked: HashMap.set(indexed.picked, entry.node, entry.pick) }
  )
  const binding = (node: Node): O.Option<Node> => {
    const name = identifierOf(node)
    if (O.isNone(name)) return O.none()
    let frame = HashMap.get(scopes, node)
    while (O.isSome(frame)) {
      const next = MutableHashMap.get(frame.value.values, name.value)
      if (O.isSome(next)) return next
      frame = frame.value.outer
    }
    return O.none()
  }
  const resolve = (node: Node): Node => {
    let current = bare(node)
    let visited = HashSet.empty<Node>()
    while (current.type === syntaxNodeTypes.Identifier && !HashSet.has(visited, current)) {
      visited = HashSet.add(visited, current)
      const next = binding(current)
      if (O.isNone(next)) break
      current = next.value
    }
    return current
  }
  const unboundName = (node: Node): O.Option<string> => {
    const value = resolve(node)
    return O.isNone(binding(value)) ? identifierOf(value) : O.none()
  }
  const member = (node: Node): O.Option<{ readonly object: string; readonly property: string }> => {
    const at = resolve(node)
    const pick = HashMap.get(picked, at)
    const receiver = O.isSome(pick) ? O.some(pick.value.object) : bareAt(at, "object")
    const property = O.isSome(pick) ? O.some(pick.value.property) : propertyOf(at)
    return O.all({ object: O.flatMap(receiver, unboundName), property })
  }
  return { resolve, unboundName, member }
}

/** These receivers have ordinary JavaScript methods with names that also occur on schemas. */
export const ordinaryReceiver = (node: Node): boolean =>
  A.contains(
    [
      "Literal",
      "ObjectExpression",
      "ArrayExpression",
      "FunctionDeclaration",
      "FunctionExpression",
      "ArrowFunctionExpression"
    ],
    node.type
  )
