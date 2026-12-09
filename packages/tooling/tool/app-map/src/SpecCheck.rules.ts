/**
 * The spec check: a spec `map test` replays may use only what the allow-list names. Pure; it reads one file's text
 * and reports every construct outside the list.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Node } from "oxc-parser"
import { parseSync } from "oxc-parser"

import { SpecBinding, SpecFinding, SpecFixture, SpecGlobal, SpecImport, SpecMember } from "./SpecCheck.schema.ts"

/**
 * The one module a spec may import.
 *
 * @category constants
 */
export const fixtureModule = "@beep/app-map/playwright"

const isImport = S.is(SpecImport)
const isFixture = S.is(SpecFixture)
const isGlobal = S.is(SpecGlobal)
const isMember = S.is(SpecMember)
const isBinding = S.is(SpecBinding)

// Statements and expressions that carry no rule of their own: what they hold is walked.
const plain = HashSet.make(
  "ExpressionStatement",
  "IfStatement",
  "ReturnStatement",
  "EmptyStatement",
  "AwaitExpression",
  "CallExpression",
  "ChainExpression",
  "ParenthesizedExpression",
  "ConditionalExpression",
  "LogicalExpression",
  "BinaryExpression",
  "ArrayExpression",
  "ObjectExpression",
  "SpreadElement",
  "TemplateLiteral",
  "TemplateElement",
  "Literal",
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression"
)
// Type-only declarations, erased before the spec runs.
const typeOnly = HashSet.make("TSTypeAliasDeclaration", "TSInterfaceDeclaration")
// Children that are types, never code: they are not walked.
const typeKeys = HashSet.make("typeAnnotation", "returnType", "typeArguments", "typeParameters")

const lineAt = ({ source, offset }: { readonly source: string; readonly offset: number }): number =>
  Str.split(Str.slice(0, offset)(source), "\n").length

const isNode = (value: unknown): value is Node =>
  P.isObject(value) && P.hasProperty(value, "type") && P.isString(value.type)

// Every code child of a node, in source order.
const childrenOf = (node: Node): ReadonlyArray<Node> =>
  A.flatMap(Reflect.ownKeys(node), (key) => {
    const value: unknown = Reflect.get(node, key)
    return !P.isString(key) || HashSet.has(typeKeys, key)
      ? []
      : P.isIterable(value) && !P.isString(value)
        ? A.filter(A.fromIterable(value), isNode)
        : isNode(value)
          ? [value]
          : []
  })

// The name an identifier or a string literal writes.
const nameOf: (node: Node) => O.Option<string> = Match.type<Node>().pipe(
  Match.discriminators("type")({
    Identifier: (node) => O.some(node.name),
    Literal: (node) => (P.isString(node.value) ? O.some(node.value) : O.none())
  }),
  Match.orElse(() => O.none())
)

const identifierName: (node: Node) => O.Option<string> = Match.type<Node>().pipe(
  Match.discriminators("type")({ Identifier: (node) => O.some(node.name) }),
  Match.orElse(() => O.none())
)

// The names a block's `const` and `let` declarations and the fixture's import bind, before any statement runs.
const declaredIn = (statements: ReadonlyArray<Node>): ReadonlyArray<string> =>
  A.flatMap(
    statements,
    Match.type<Node>().pipe(
      Match.discriminators("type")({
        VariableDeclaration: (statement) =>
          isBinding(statement.kind)
            ? A.flatMap(statement.declarations, (declarator) => O.toArray(identifierName(declarator.id)))
            : [],
        // The fixture's names bind where the import stands; any other import is refused, and binds nothing.
        ImportDeclaration: (declaration) =>
          declaration.source.value === fixtureModule
            ? A.filter(
                A.map(declaration.specifiers, (specifier) => specifier.local.name),
                (name) => isImport(name)
              )
            : []
      }),
      Match.orElse((): ReadonlyArray<string> => [])
    )
  )

type Scope = HashSet.HashSet<string>

/**
 * Every construct of one spec outside the allow-list, in the order they stand
 *
 * **Details**
 *
 * A spec may import `test` and `expect` from {@link fixtureModule} and nothing else; take the fixtures of
 * `SpecFixture` in a test's first parameter; use the globals of `SpecGlobal`, its own `const` and `let` bindings and
 * its arrow functions' parameters; read or call the members of `SpecMember`, by name; and write literals, untagged
 * templates, arrays, objects, calls, `await`, `if`, `for … of` and `return`. Everything else is refused: a computed
 * member (`a["fetch"]`), any `_`-prefixed member, `new`, a tagged template, a `function` or a class, `this`, `var`,
 * an assignment to anything but a local name, an export, `import()` and `import.meta`, and any name or member not on
 * a list (`String.fromCharCode`, `process`, `request`, `route`). A spec that does not parse is refused whole. Code a
 * spec hands the page as a string (`page.evaluate("…")`) runs in the browser, behind the guard, and is not read.
 *
 * **Gotchas**
 *
 * The check reads names, not types: an allowed member is allowed on any object. The list holds only names that send
 * nothing from Node and remove no route on any object Playwright hands a spec.
 *
 * @category getters
 */
export const checkSpec = ({
  file,
  source
}: {
  readonly file: string
  readonly source: string
}): ReadonlyArray<SpecFinding> => {
  const parsed = parseSync(file, source, { sourceType: "module", lang: Str.endsWith(".tsx")(file) ? "tsx" : "ts" })
  if (A.isReadonlyArrayNonEmpty(parsed.errors))
    return [SpecFinding.make({ file, line: 1, construct: "a spec that does not parse" })]
  const findings: Array<SpecFinding> = []
  const refuse = ({ node, construct }: { readonly node: Node; readonly construct: string }): void => {
    findings.push(SpecFinding.make({ file, line: lineAt({ source, offset: node.start }), construct }))
  }
  const walkAll = ({ nodes, scope }: { readonly nodes: ReadonlyArray<Node>; readonly scope: Scope }): void =>
    A.forEach(nodes, (node) => walk({ node, scope }))
  const block = ({ statements, scope }: { readonly statements: ReadonlyArray<Node>; readonly scope: Scope }): void =>
    walkAll({
      nodes: statements,
      scope: A.reduce(declaredIn(statements), scope, (bound, name) => HashSet.add(bound, name))
    })
  const isLocal = ({ node, scope }: { readonly node: Node; readonly scope: Scope }): boolean =>
    O.exists(identifierName(node), (name) => HashSet.has(scope, name))

  // One fixture of a test's first parameter, `{ page }`: the name on the list, bound under its own name.
  const fixture = ({ property, scope }: { readonly property: Node; readonly scope: Scope }): Scope =>
    Match.value(property).pipe(
      Match.discriminators("type")({
        Property: (node) => {
          const name = node.computed ? O.none() : nameOf(node.key)
          return O.isSome(name) && isFixture(name.value) && O.contains(identifierName(node.value), name.value)
            ? HashSet.add(scope, name.value)
            : (refuse({
                node,
                construct: "a fixture not on the list (only " + A.join(A.map(SpecFixture.literals, String), ", ") + ")"
              }),
              scope)
        }
      }),
      Match.orElse((node) => (refuse({ node, construct: "a rest of the fixtures" }), scope))
    )

  // A binding a spec writes: a local name, or the fixtures of a test's first parameter.
  const bind = ({
    node,
    scope,
    fixtures
  }: {
    readonly node: Node
    readonly scope: Scope
    readonly fixtures: boolean
  }): Scope =>
    Match.value(node).pipe(
      Match.discriminators("type")({
        Identifier: (binding) => HashSet.add(scope, binding.name),
        AssignmentPattern: (binding) => {
          walk({ node: binding.right, scope })
          return bind({ node: binding.left, scope, fixtures })
        },
        ObjectPattern: (binding) => {
          const properties: ReadonlyArray<Node> = binding.properties
          return fixtures
            ? A.reduce(properties, scope, (bound, property) => fixture({ property, scope: bound }))
            : (refuse({ node: binding, construct: "a destructured binding" }), scope)
        }
      }),
      Match.orElse((binding) => (refuse({ node: binding, construct: "a " + binding.type + " binding" }), scope))
    )

  const walk = ({ node, scope }: { readonly node: Node; readonly scope: Scope }): void =>
    Match.value(node).pipe(
      Match.discriminators("type")({
        Program: (program) => block({ statements: program.body, scope }),
        BlockStatement: (statement) => block({ statements: statement.body, scope }),
        ImportDeclaration: (declaration) => {
          if (declaration.source.value !== fixtureModule)
            return refuse({ node: declaration, construct: "an import from " + declaration.source.value })
          for (const specifier of declaration.specifiers) {
            const imported = Match.value<Node>(specifier).pipe(
              Match.discriminators("type")({ ImportSpecifier: (named) => nameOf(named.imported) }),
              Match.orElse(() => O.none<string>())
            )
            if (!O.exists(imported, (name) => isImport(name) && name === specifier.local.name))
              refuse({ node: specifier, construct: "an import of " + specifier.local.name + " (only test and expect)" })
          }
        },
        VariableDeclaration: (declaration) => {
          if (!isBinding(declaration.kind))
            return refuse({ node: declaration, construct: declaration.kind + " (write const or let)" })
          for (const declarator of declaration.declarations) {
            if (O.isNone(identifierName(declarator.id)))
              refuse({ node: declarator.id, construct: "a destructured binding" })
            if (declarator.init !== null) walk({ node: declarator.init, scope })
          }
        },
        ForOfStatement: (statement) => {
          if (statement.await) refuse({ node: statement, construct: "for await" })
          walk({ node: statement.right, scope })
          const bound = Match.value<Node>(statement.left).pipe(
            Match.discriminators("type")({
              VariableDeclaration: (left) =>
                isBinding(left.kind)
                  ? A.reduce(left.declarations, scope, (inner, declarator) =>
                      bind({ node: declarator.id, scope: inner, fixtures: false })
                    )
                  : (refuse({ node: left, construct: left.kind + " (write const or let)" }), scope)
            }),
            Match.orElse((left) => (refuse({ node: left, construct: "a for … of without const or let" }), scope))
          )
          walk({ node: statement.body, scope: bound })
        },
        ArrowFunctionExpression: (arrow) => {
          const inner = A.reduce(arrow.params, scope, (bound, param: Node, index) =>
            bind({ node: param, scope: bound, fixtures: index === 0 })
          )
          walk({ node: arrow.body, scope: inner })
        },
        Identifier: (identifier) => {
          if (!HashSet.has(scope, identifier.name) && !isGlobal(identifier.name))
            refuse({ node: identifier, construct: "the name " + identifier.name + ", not on the list" })
        },
        MemberExpression: (member) => {
          walk({ node: member.object, scope })
          if (member.computed) return refuse({ node: member, construct: "a computed member [ … ]" })
          const name = identifierName(member.property)
          if (O.isNone(name)) return refuse({ node: member, construct: "a private member" })
          if (Str.startsWith("_")(name.value))
            return refuse({ node: member.property, construct: "the member ." + name.value + ", which is private" })
          if (!isMember(name.value))
            refuse({ node: member.property, construct: "the member ." + name.value + ", not on the list" })
        },
        Property: (property) => {
          if (property.computed) return refuse({ node: property, construct: "a computed key [ … ]" })
          if (property.method || property.kind !== "init")
            return refuse({ node: property, construct: "a method or accessor in an object" })
          if (O.contains(nameOf(property.key), "__proto__"))
            return refuse({ node: property, construct: "a __proto__ key" })
          walk({ node: property.value, scope })
        },
        AssignmentExpression: (assignment) => {
          if (!isLocal({ node: assignment.left, scope })) {
            refuse({ node: assignment, construct: "an assignment to anything but a local name" })
            walk({ node: assignment.left, scope })
          }
          walk({ node: assignment.right, scope })
        },
        UpdateExpression: (update) => {
          if (!isLocal({ node: update.argument, scope }))
            refuse({ node: update, construct: "an update of anything but a local name" })
        },
        UnaryExpression: (unary) =>
          unary.operator === "delete"
            ? refuse({ node: unary, construct: "delete" })
            : walk({ node: unary.argument, scope }),
        NewExpression: (expression) => refuse({ node: expression, construct: "new" }),
        TaggedTemplateExpression: (expression) => refuse({ node: expression, construct: "a tagged template" }),
        ImportExpression: (expression) => refuse({ node: expression, construct: "a dynamic import()" }),
        MetaProperty: (meta) => refuse({ node: meta, construct: meta.meta.name + "." + meta.property.name }),
        ThisExpression: (expression) => refuse({ node: expression, construct: "this" }),
        FunctionDeclaration: (fn) => refuse({ node: fn, construct: "a function (write an arrow function)" }),
        FunctionExpression: (fn) => refuse({ node: fn, construct: "a function (write an arrow function)" }),
        ExportAllDeclaration: (declaration) => refuse({ node: declaration, construct: "an export" }),
        ExportNamedDeclaration: (declaration) => refuse({ node: declaration, construct: "an export" }),
        ExportDefaultDeclaration: (declaration) => refuse({ node: declaration, construct: "an export" })
      }),
      Match.orElse((other) => {
        if (HashSet.has(typeOnly, other.type)) return
        if (HashSet.has(plain, other.type)) return walkAll({ nodes: childrenOf(other), scope })
        refuse({ node: other, construct: "a " + other.type })
      })
    )

  walk({ node: parsed.program, scope: HashSet.empty() })
  return findings
}
