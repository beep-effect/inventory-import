/**
 * Advisory syntax checks for arithmetic and ordering over clock values and time projections.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { BinaryExpression, BindingPattern, BindingRestElement, Expression, ParamPattern } from "oxc-parser"
import { Visitor } from "oxc-parser"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { parseIdiomSource } from "../IdiomHook/IdiomHook.rules.ts"
import { linesOf } from "../Laws/internal/lines.ts"
import { syntaxNodeTypes } from "../Laws/internal/tryCode.ts"

const Origin = LiteralKit(["WallClock", "Instant", "Duration"])
type Origin = typeof Origin.Type
type Binding = Data.TaggedEnum<{
  readonly Module: { readonly origin: Origin }
  readonly Constant: { readonly expression: Expression; readonly scope: Scope }
  readonly Local: {}
}>
const Binding = Data.taggedEnum<Binding>()
// literal-case: oxc names JavaScript const declarations with the written keyword.
const isConstKind = S.is(S.Literal("const"))

interface Scope {
  readonly parent: O.Option<Scope>
  readonly bindings: MutableHashMap.MutableHashMap<string, Binding>
  readonly ownsVar: boolean
}

const bindingNames = (node: BindingPattern | BindingRestElement | ParamPattern | null): ReadonlyArray<string> =>
  P.isNull(node)
    ? []
    : Match.value(node).pipe(
        Match.discriminators("type")({
          Identifier: (binding) => [binding.name],
          ArrayPattern: (binding) => A.flatMap(binding.elements, bindingNames),
          ObjectPattern: (binding) =>
            A.flatMap(binding.properties, (property) =>
              bindingNames(property.type === "RestElement" ? property.argument : property.value)
            ),
          AssignmentPattern: (binding) => bindingNames(binding.left),
          RestElement: (binding) => bindingNames(binding.argument),
          TSParameterProperty: (binding) => bindingNames(binding.parameter)
        }),
        Match.exhaustive
      )

const findBinding = ({ name, scope }: { readonly name: string; readonly scope: Scope }): O.Option<Binding> =>
  scope.bindings.pipe(
    MutableHashMap.get(name),
    O.orElse(() => O.flatMap(scope.parent, (parent) => findBinding({ name, scope: parent })))
  )

const varScope = (scope: Scope): Scope =>
  scope.ownsVar ? scope : O.match(scope.parent, { onNone: () => scope, onSome: varScope })

const unwrapped = (expression: Expression): Expression =>
  expression.type === "ParenthesizedExpression" ||
  expression.type === "TSAsExpression" ||
  expression.type === "TSSatisfiesExpression" ||
  expression.type === "TSNonNullExpression" ||
  expression.type === "TSTypeAssertion"
    ? unwrapped(expression.expression)
    : expression

const isGlobalName = ({
  expression,
  name,
  scope
}: {
  readonly expression: Expression
  readonly name: string
  readonly scope: Scope
}): boolean =>
  expression.type === syntaxNodeTypes.Identifier && expression.name === name && O.isNone(findBinding({ name, scope }))

const isGlobalDate = ({ expression, scope }: { readonly expression: Expression; readonly scope: Scope }): boolean =>
  isGlobalName({ expression, name: "Date", scope }) ||
  (expression.type === "MemberExpression" &&
    !expression.computed &&
    expression.property.type === syntaxNodeTypes.Identifier &&
    expression.property.name === "Date" &&
    isGlobalName({ expression: expression.object, name: "globalThis", scope }))

const projectionOrigin = ({
  object,
  method,
  scope
}: {
  readonly object: Expression
  readonly method: string
  readonly scope: Scope
}): O.Option<Origin> => {
  if (object.type !== syntaxNodeTypes.Identifier) return O.none()
  return O.flatMap(findBinding({ name: object.name, scope }), (binding) => {
    if (!Binding.$is("Module")(binding)) return O.none()
    if (Origin.is.Instant(binding.origin) && (method === "toEpochMillis" || method === "toEpochSeconds"))
      return O.some(binding.origin)
    if (
      Origin.is.Duration(binding.origin) &&
      /^to(?:Millis|Micros|Seconds|Minutes|Hours|Days|Weeks|NanosUnsafe)$/.test(method)
    )
      return O.some(binding.origin)
    return O.none()
  })
}

const constructedDateOrigin = ({
  expression,
  scope
}: {
  readonly expression: Expression
  readonly scope: Scope
}): O.Option<Origin> => {
  if (expression.type !== "NewExpression" || !isGlobalDate({ expression: expression.callee, scope })) return O.none()
  return O.some(A.isReadonlyArrayEmpty(expression.arguments) ? "WallClock" : "Instant")
}

const callOrigin = ({
  expression,
  scope
}: {
  readonly expression: Expression
  readonly scope: Scope
}): O.Option<Origin> => {
  if (expression.type !== "CallExpression" || expression.callee.type !== "MemberExpression") return O.none()
  const member = expression.callee
  if (member.computed || member.property.type !== syntaxNodeTypes.Identifier) return O.none()
  const object = unwrapped(member.object)
  const method = member.property.name
  if (method === "now" && isGlobalDate({ expression: object, scope })) return O.some("WallClock")
  if (method === "getTime") return constructedDateOrigin({ expression: object, scope })

  return projectionOrigin({ object, method, scope })
}

const originOf = ({
  expression,
  scope
}: {
  readonly expression: Expression
  readonly scope: Scope
}): O.Option<Origin> => {
  const node = unwrapped(expression)
  if (node.type !== syntaxNodeTypes.Identifier) return callOrigin({ expression: node, scope })
  // A local const can name one direct clock read. Avoid following arbitrary aliases or mutable values.
  return O.flatMap(findBinding({ name: node.name, scope }), (binding) =>
    Binding.$is("Constant")(binding)
      ? callOrigin({ expression: unwrapped(binding.expression), scope: binding.scope })
      : O.none()
  )
}

const numericLiteral = (node: Expression): boolean => {
  const expression = unwrapped(node)
  return expression.type === syntaxNodeTypes.Literal
    ? P.isNumber(expression.value) || P.isBigInt(expression.value)
    : expression.type === "UnaryExpression" &&
        (expression.operator === "-" || expression.operator === "+") &&
        numericLiteral(expression.argument)
}

const guidance = ({ node, scope }: { readonly node: BinaryExpression; readonly scope: Scope }): O.Option<string> => {
  const { operator, left, right } = node
  if (
    !/^(?:[+*/%<>-]|\*\*|<=|>=)$/.test(operator) ||
    A.some(
      [unwrapped(left), unwrapped(right)],
      (part) =>
        (part.type === syntaxNodeTypes.Literal && P.isNull(part.value)) ||
        (part.type === syntaxNodeTypes.Identifier && part.name === "undefined")
    )
  )
    return O.none()

  const fromLeft = originOf({ expression: left, scope })
  const fromRight = originOf({ expression: right, scope })
  // A plus with an unknown operand can be string concatenation. Require numeric syntax on both sides.
  if (
    operator === "+" &&
    ((!numericLiteral(left) && O.isNone(fromLeft)) || (!numericLiteral(right) && O.isNone(fromRight)))
  )
    return O.none()

  return fromLeft.pipe(
    O.orElse(() => fromRight),
    O.map(
      Origin.match({
        WallClock: () =>
          "Use DateTime.now and DateTime.distance for wall-clock instants. Use Clock.monotonicTimeNanos with a Duration for elapsed execution time.",
        Instant: () =>
          "Use DateTime.distance for elapsed time, DateTime.Order for ordering, or DateTime.startOf for a calendar boundary. Check the encoded unit before decoding an instant.",
        Duration: () =>
          "Keep the Duration through comparison and arithmetic. Use Duration.Order, sum, subtract or times and convert to the required unit when writing."
      })
    )
  )
}

/**
 * Guidance for recognizable time math in a source file edited by an agent.
 *
 * @category getters
 */
export const temporalIdiomHints = (input: {
  readonly file: string
  readonly source: string
}): ReadonlyArray<string> => {
  const parsed = parseIdiomSource(input.file, input.source)
  if (A.isReadonlyArrayNonEmpty(parsed.errors)) return []
  const root: Scope = { parent: O.none(), bindings: MutableHashMap.empty(), ownsVar: true }
  let scope = root
  const expressions: Array<{ readonly node: BinaryExpression; readonly scope: Scope }> = []
  const enter = (ownsVar = false): void => {
    scope = { parent: O.some(scope), bindings: MutableHashMap.empty(), ownsVar }
  }
  const leave = (): void => {
    scope = O.getOrElse(scope.parent, () => root)
  }
  const bind = (node: BindingPattern | BindingRestElement | ParamPattern | null): void => {
    A.forEach(bindingNames(node), (name) => MutableHashMap.set(scope.bindings, name, Binding.Local()))
  }
  const enterFunction = (params: ReadonlyArray<ParamPattern>): void => {
    enter(true)
    A.forEach(params, bind)
  }

  new Visitor({
    ImportDeclaration(node) {
      if (node.importKind === "type") return
      A.forEach(node.specifiers, (specifier) => {
        if (specifier.type === "ImportSpecifier" && specifier.importKind === "type") return
        const path = node.source.value
        if (
          specifier.type === "ImportNamespaceSpecifier" &&
          (path === "effect/DateTime" || path === "effect/Duration")
        ) {
          MutableHashMap.set(
            root.bindings,
            specifier.local.name,
            Binding.Module({
              origin: path === "effect/DateTime" ? "Instant" : "Duration"
            })
          )
        } else bind(specifier.local)
      })
    },
    VariableDeclaration(node) {
      const home = node.kind === "var" ? varScope(scope) : scope
      A.forEach(node.declarations, ({ id, init }) => {
        const binding: Binding =
          isConstKind(node.kind) && id.type === syntaxNodeTypes.Identifier && P.isNotNull(init)
            ? Binding.Constant({ expression: init, scope })
            : Binding.Local()
        A.forEach(bindingNames(id), (name) => MutableHashMap.set(home.bindings, name, binding))
      })
    },
    FunctionDeclaration(node) {
      bind(node.id)
      enterFunction(node.params)
    },
    "FunctionDeclaration:exit": leave,
    FunctionExpression(node) {
      enterFunction(node.params)
      bind(node.id)
    },
    "FunctionExpression:exit": leave,
    ArrowFunctionExpression: (node) => enterFunction(node.params),
    "ArrowFunctionExpression:exit": leave,
    BlockStatement: () => enter(),
    "BlockStatement:exit": leave,
    ForStatement: () => enter(),
    "ForStatement:exit": leave,
    ForInStatement: () => enter(),
    "ForInStatement:exit": leave,
    ForOfStatement: () => enter(),
    "ForOfStatement:exit": leave,
    SwitchStatement: () => enter(),
    "SwitchStatement:exit": leave,
    CatchClause(node) {
      enter()
      bind(node.param)
    },
    "CatchClause:exit": leave,
    ClassDeclaration: (node) => bind(node.id),
    ClassExpression(node) {
      enter()
      bind(node.id)
    },
    "ClassExpression:exit": leave,
    TSEnumDeclaration: (node) => bind(node.id),
    TSDeclareFunction: (node) => bind(node.id),
    BinaryExpression: (node) => expressions.push({ node, scope })
  }).visit(parsed.program)

  const lineOf = linesOf(input.source)
  return A.dedupe(
    A.getSomes(
      A.map(expressions, ({ node, scope }) =>
        O.map(guidance({ node, scope }), (advice) => `Line ${lineOf(node.start)}  ${advice}`)
      )
    )
  )
}
