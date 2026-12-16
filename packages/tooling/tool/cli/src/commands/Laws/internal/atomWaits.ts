/**
 * Oxlint rule for a one-shot Effect atom wait. Require evidence for the registry, completion and cleanup in the
 * same callback. Ordinary observers and subscriptions to other services have different lifetimes.
 *
 * @packageDocumentation
 */

import type { Context, ESTree, Scope, Variable } from "@oxlint/plugins"
import { definePlugin, defineRule } from "@oxlint/plugins"

type Node = ESTree.Node

// Oxlint loads this file directly, without the CLI parser and its workspace dependencies.
const syntax = {
  Identifier: "Identifier",
  Property: "Property"
} as const satisfies Record<string, Node["type"]>
const constKind: ESTree.VariableDeclaration["kind"] = "const"

/** Resolve a use in its lexical scope, including a captured or renamed parameter. */
const binding = (source: Context["sourceCode"]) => (id: ESTree.IdentifierReference) => {
  for (let scope: Scope | null = source.getScope(id); scope !== null; scope = scope.upper) {
    const variable = scope.set.get(id.name)
    if (variable !== undefined) return variable
  }
  return undefined
}

const namespace = (variable: Variable | undefined) => {
  const declaration = variable?.defs[0]?.node
  if (declaration?.type === "ImportNamespaceSpecifier" && declaration.parent.type === "ImportDeclaration") {
    return declaration.parent.source.value
  }
  return undefined
}

/** Accept an annotated parameter or a property taken from an inline options type. */
const annotation = (variable: Variable | undefined) => {
  const id = variable?.identifiers[0]
  if (id === undefined) return undefined
  if (id.typeAnnotation != null) return id.typeAnnotation.typeAnnotation
  const property = id.parent
  if (
    property.type !== syntax.Property ||
    property.key.type !== syntax.Identifier ||
    property.parent.type !== "ObjectPattern"
  ) {
    return undefined
  }
  const type = property.parent.typeAnnotation?.typeAnnotation
  if (type?.type !== "TSTypeLiteral") return undefined
  for (const field of type.members) {
    if (
      field.type === "TSPropertySignature" &&
      field.key.type === syntax.Identifier &&
      field.key.name === property.key.name
    ) {
      return field.typeAnnotation?.typeAnnotation
    }
  }
  return undefined
}

const method = (name: string) => (node: Node) =>
  node.type === "MemberExpression" &&
  !node.computed &&
  node.property.type === syntax.Identifier &&
  node.property.name === name &&
  node.object.type === syntax.Identifier
    ? node.object
    : undefined

const subscribe = method("subscribe")
const callback = method("callback")
const sync = method("sync")
const unit = method("void")

const make = method("make")
const service = method("AtomRegistry")

/** Only match a known AtomRegistry. An arbitrary object with a subscribe method may be a browser API. */
const registryOf = (resolve: ReturnType<typeof binding>) => (receiver: ESTree.IdentifierReference) => {
  const variable = resolve(receiver)
  const type = annotation(variable)
  if (type !== undefined) {
    return (
      type.type === "TSTypeReference" &&
      type.typeName.type === "TSQualifiedName" &&
      type.typeName.right.name === "AtomRegistry" &&
      type.typeName.left.type === syntax.Identifier &&
      namespace(resolve(type.typeName.left)) === "effect/reactivity/AtomRegistry"
    )
  }
  const declaration = variable?.defs[0]?.node
  if (
    declaration?.type !== "VariableDeclarator" ||
    declaration.id.type !== syntax.Identifier ||
    declaration.parent.type !== "VariableDeclaration" ||
    declaration.parent.kind !== constKind
  )
    return false
  const init = declaration.init
  const module =
    init?.type === "CallExpression"
      ? make(init.callee)
      : init?.type === "YieldExpression" && init.delegate && init.argument != null
        ? service(init.argument)
        : undefined
  return module !== undefined && namespace(resolve(module)) === "effect/reactivity/AtomRegistry"
}

/** The listener calls this binding exactly once, even if the call is guarded or optional. */
const calledOnceIn = (listener: Node) => (variable: Variable) => {
  let found: ESTree.CallExpression | undefined
  for (const { identifier, from } of variable.references) {
    if (from.variableScope.block !== listener) continue
    const call = identifier.parent
    if (found !== undefined || call.type !== "CallExpression" || call.callee !== identifier) return undefined
    found = call
  }
  return found
}

const releases = (stop: Variable) => (release: ESTree.Argument | undefined) => {
  if (release?.type === syntax.Identifier) {
    for (const { identifier } of stop.references) if (identifier === release) return true
    return false
  }
  if (release?.type !== "ArrowFunctionExpression") return false
  const body = release.body.type === "ChainExpression" ? release.body.expression : release.body
  return body.type === "CallExpression" && calledOnceIn(release)(stop) === body
}

const atomWaits = defineRule({
  create(context) {
    const source = context.sourceCode
    const resolve = binding(source)
    const isRegistry = registryOf(resolve)
    return {
      CallExpression(call) {
        const receiver = subscribe(call.callee)
        if (receiver === undefined) return
        const listener = call.arguments[1]
        if (listener?.type !== "ArrowFunctionExpression" && listener?.type !== "FunctionExpression") return
        const assignment = call.parent
        const target =
          assignment.type === "VariableDeclarator"
            ? assignment.id
            : assignment.type === "AssignmentExpression" && assignment.operator === "="
              ? assignment.left
              : undefined
        if (target?.type !== syntax.Identifier) return
        const block = assignment.parent?.parent
        if (block?.type !== "BlockStatement") return
        const fn = block.parent
        if (fn.type !== "ArrowFunctionExpression" && fn.type !== "FunctionExpression") return
        const outer = fn.parent
        if (outer.type !== "CallExpression" || outer.arguments[0] !== fn) return
        const effect = callback(outer.callee)
        if (effect === undefined || namespace(resolve(effect)) !== "effect/Effect") return
        if (!isRegistry(receiver)) return

        const parameter = fn.params[0]
        if (parameter?.type !== syntax.Identifier) return
        const scope = source.getScope(fn)
        const resume = scope.set.get(parameter.name)
        const stop = scope.set.get(target.name)
        if (resume === undefined || stop === undefined) return
        const called = calledOnceIn(listener)
        const finish = called(resume)
        if (called(stop) === undefined || finish === undefined) return
        // Allow an early return for an already known value, but no competing completion source.
        for (const { identifier, from } of resume.references) {
          const use = identifier.parent
          if (use.type !== "CallExpression" || use.callee !== identifier) return
          if (
            use !== finish &&
            (from.variableScope !== scope || use.parent.type !== "ReturnStatement" || use.start >= call.start)
          )
            return
          const value = use.arguments[0]
          const done = value === undefined ? undefined : unit(value)
          if (done === undefined || resolve(done) !== resolve(effect)) return
        }

        const last = block.body[block.body.length - 1]
        if (last?.type !== "ReturnStatement" || last.argument?.type !== "CallExpression") return
        const cleanup = sync(last.argument.callee)
        if (cleanup === undefined || resolve(cleanup) !== resolve(effect)) return
        if (!releases(stop)(last.argument.arguments[0])) return
        context.report({
          node: call,
          message:
            "Use AtomRegistry.getResult for an AsyncResult or AtomRegistry.toStream with Stream.filter and Stream.runHead for a predicate. Preserve waiting, Initial and interruption behavior."
        })
      }
    }
  }
})

/**
 * Oxlint plugin loaded by the shared atom profile to detect one-shot registry waits.
 *
 * @category constants
 */
export default definePlugin({ meta: { name: "beep" }, rules: { "no-manual-atom-wait": atomWaits } })
