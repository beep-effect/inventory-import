/**
 * Oxlint rule for a one-shot Effect atom wait. Require evidence for the registry, completion and cleanup in the
 * same callback. Ordinary observers and subscriptions to other services have different lifetimes.
 *
 * @packageDocumentation
 */

import type { Context, ESTree, Reference, Scope, Variable } from "@oxlint/plugins"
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

const fieldType = (name: string) => (type: ESTree.TSTypeLiteral) => {
  for (const field of type.members) {
    if (field.type === "TSPropertySignature" && field.key.type === syntax.Identifier && field.key.name === name) {
      return field.typeAnnotation?.typeAnnotation
    }
  }
  return undefined
}

const destructuredType = (property: Node) => {
  if (
    property.type !== syntax.Property ||
    property.key.type !== syntax.Identifier ||
    property.parent.type !== "ObjectPattern"
  ) {
    return undefined
  }
  const type = property.parent.typeAnnotation?.typeAnnotation
  if (type?.type !== "TSTypeLiteral") return undefined
  return fieldType(property.key.name)(type)
}

/** Accept an annotated parameter or a property taken from an inline options type. */
const annotation = (variable: Variable) => {
  const id = variable.identifiers[0]
  if (id === undefined) return undefined
  if (id.typeAnnotation != null) return id.typeAnnotation.typeAnnotation
  return destructuredType(id.parent)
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

const registryType = (type: ESTree.TSType) => {
  if (type.type !== "TSTypeReference" || type.typeName.type !== "TSQualifiedName") return undefined
  const { left, right } = type.typeName
  return right.name === "AtomRegistry" && left.type === syntax.Identifier ? left : undefined
}

const initializer = (variable: Variable) => {
  const declaration = variable.defs[0]?.node
  if (
    declaration?.type !== "VariableDeclarator" ||
    declaration.id.type !== syntax.Identifier ||
    declaration.parent.type !== "VariableDeclaration" ||
    declaration.parent.kind !== constKind
  )
    return undefined
  return declaration.init
}

const registryValue = (variable: Variable) => {
  const init = initializer(variable)
  if (init?.type === "CallExpression") return make(init.callee)
  if (init?.type === "YieldExpression" && init.delegate && init.argument != null) return service(init.argument)
  return undefined
}

type Resolve = ReturnType<typeof binding>

/** Only match a known AtomRegistry. An arbitrary object with a subscribe method may be a browser API. */
const registryOf = (resolve: Resolve) => (receiver: ESTree.IdentifierReference) => {
  const variable = resolve(receiver)
  if (variable === undefined) return false
  const type = annotation(variable)
  const module = type === undefined ? registryValue(variable) : registryType(type)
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

const references = (variable: Variable) => (node: Node) => {
  for (const { identifier } of variable.references) if (identifier === node) return true
  return false
}

const releases = (stop: Variable) => (release: ESTree.Argument | undefined) => {
  if (release?.type === syntax.Identifier) return references(stop)(release)
  if (release?.type !== "ArrowFunctionExpression") return false
  const body = release.body.type === "ChainExpression" ? release.body.expression : release.body
  return body.type === "CallExpression" && calledOnceIn(release)(stop) === body
}

const assignmentTarget = (node: Node) => {
  if (node.type === "VariableDeclarator") return node.id
  if (node.type === "AssignmentExpression" && node.operator === "=") return node.left
  return undefined
}

type InlineFunction = Node & { readonly type: "ArrowFunctionExpression" | "FunctionExpression" }

const inlineFunction = (node: Node | undefined): node is InlineFunction =>
  node !== undefined && (node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression")

const assignedInBlock = (assignment: Node) => {
  const target = assignmentTarget(assignment)
  if (target?.type !== syntax.Identifier) return undefined
  const block = assignment.parent?.parent
  if (block?.type !== "BlockStatement") return undefined
  return { target, block }
}

const subscription = (call: ESTree.CallExpression) => {
  const receiver = subscribe(call.callee)
  if (receiver === undefined) return undefined
  const listener = call.arguments[1]
  if (!inlineFunction(listener)) return undefined
  const assigned = assignedInBlock(call.parent)
  if (assigned === undefined) return undefined
  return { receiver, listener, ...assigned, call }
}

type Subscription = NonNullable<ReturnType<typeof subscription>>

const effectCallback = (block: ESTree.BlockStatement) => {
  const fn = block.parent
  if (!inlineFunction(fn)) return undefined
  const outer = fn.parent
  if (outer.type !== "CallExpression" || outer.arguments[0] !== fn) return undefined
  const parameter = fn.params[0]
  if (parameter?.type !== syntax.Identifier) return undefined
  return { fn, parameter, callee: outer.callee }
}

const waitBindings =
  (source: Context["sourceCode"]) =>
  ({ block, target }: Subscription) => {
    const owner = effectCallback(block)
    if (owner === undefined) return undefined
    const scope = source.getScope(owner.fn)
    const resume = scope.set.get(owner.parameter.name)
    const stop = scope.set.get(target.name)
    const name = callback(owner.callee)
    if (name === undefined) return undefined
    const effect = binding(source)(name)
    if (resume === undefined || stop === undefined || effect === undefined) return undefined
    if (namespace(effect) !== "effect/Effect") return undefined
    return { resume, stop, effect, scope }
  }

type Wait = Subscription & NonNullable<ReturnType<ReturnType<typeof waitBindings>>>

const returnsCleanup =
  (resolve: Resolve) =>
  ({ block, stop, effect }: Wait) => {
    const last = block.body[block.body.length - 1]
    if (last?.type !== "ReturnStatement" || last.argument?.type !== "CallExpression") return false
    const cleanup = sync(last.argument.callee)
    if (cleanup === undefined || resolve(cleanup) !== effect) return false
    return releases(stop)(last.argument.arguments[0])
  }

/** Allow an early return for an already known value, but no competing completion source. */
const earlyReturn =
  ({ scope, call }: Wait) =>
  ({ identifier, from }: Reference) => {
    const use = identifier.parent
    return from.variableScope === scope && use.parent?.type === "ReturnStatement" && use.start < call.start
  }

const passesVoid =
  (resolve: Resolve) =>
  ({ use, effect }: { readonly use: ESTree.CallExpression; readonly effect: Variable }) => {
    const value = use.arguments[0]
    const done = value === undefined ? undefined : unit(value)
    return done !== undefined && resolve(done) === effect
  }

const resumeCall = ({ identifier }: Reference) => {
  const use = identifier.parent
  return use.type === "CallExpression" && use.callee === identifier ? use : undefined
}

const resumesWithVoid = (resolve: Resolve) => (wait: Wait) => {
  const finish = calledOnceIn(wait.listener)(wait.resume)
  if (finish === undefined) return false
  for (const ref of wait.resume.references) {
    const use = resumeCall(ref)
    if (use === undefined) return false
    if (use !== finish && !earlyReturn(wait)(ref)) return false
    if (!passesVoid(resolve)({ use, effect: wait.effect })) return false
  }
  return true
}

const atomWaits = defineRule({
  create(context) {
    const source = context.sourceCode
    const resolve = binding(source)
    const isRegistry = registryOf(resolve)
    const bindingsFor = waitBindings(source)
    const completes = resumesWithVoid(resolve)
    const cleansUp = returnsCleanup(resolve)
    return {
      CallExpression(call) {
        const sub = subscription(call)
        if (sub === undefined) return
        const bindings = bindingsFor(sub)
        if (bindings === undefined || !isRegistry(sub.receiver)) return
        if (calledOnceIn(sub.listener)(bindings.stop) === undefined) return
        const wait = { ...sub, ...bindings }
        if (!completes(wait) || !cleansUp(wait)) return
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
