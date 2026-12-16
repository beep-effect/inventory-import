/**
 * Advises on dictionary rewrites whose correctness depends on the order of reads.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { Argument, CallExpression, Node, ObjectExpression } from "oxc-parser"
import { Visitor } from "oxc-parser"

import { parseIdiomSource } from "../IdiomHook/IdiomHook.rules.ts"
import { isVendored } from "../Laws/Kinds.schema.ts"
import { declaredIn, importOf } from "../Laws/internal/fixReads.ts"
import { linesOf } from "../Laws/internal/lines.ts"
import type { Node as SyntaxNode } from "../Laws/internal/tryCode.ts"
import { child, isNode, nameOf, nodes, syntaxNodeTypes } from "../Laws/internal/tryCode.ts"
import { isVendoredUi } from "../Laws/internal/uiPackages.ts"
import { schemaFile } from "./Hook.rules.ts"

const traversalHint =
  "Consider R.collect for a string-keyed dictionary with stable reads. The entries snapshot reads all values before the first callback, while R.collect reads each value just before its callback. Keep the snapshot if getters, proxies or callback writes can affect later reads. R.collect passes key then value."
const updateHint =
  "Consider R.set for a dictionary update if moving the key and replacement expressions before the copy is safe. The spread reads the old values first. Keep the spread if those expressions or source getters can change what the copy observes."

const typeOf = (node: SyntaxNode) =>
  O.flatMap(child(node, "typeAnnotation"), (annotation) => child(annotation, "typeAnnotation"))

const stringKey = (type: SyntaxNode) => {
  const key = O.flatMap(child(type, "typeArguments"), (args) => A.head(nodes(args["params"])))
  return O.exists(key, (node) => node.type === "TSStringKeyword")
}

const globalDictionary = (globalRecord: boolean) => (name: SyntaxNode) => globalRecord && nameOf(name) === "Record"

const dictionaryType = ({
  type,
  globalRecord,
  isRecordNamespace
}: {
  readonly type: SyntaxNode
  readonly globalRecord: boolean
  readonly isRecordNamespace: (name: string) => boolean
}): boolean => {
  if (type.type !== "TSTypeReference") return false
  const typeName = O.getOrUndefined(child(type, "typeName"))
  if (typeName === undefined || !stringKey(type)) return false
  if (typeName.type === syntaxNodeTypes.Identifier) return globalDictionary(globalRecord)(typeName)
  return (
    typeName.type === "TSQualifiedName" &&
    O.exists(
      child(typeName, "left"),
      (left) => left.type === syntaxNodeTypes.Identifier && isRecordNamespace(nameOf(left))
    ) &&
    O.exists(child(typeName, "right"), (right) => nameOf(right) === "ReadonlyRecord" || nameOf(right) === "Record")
  )
}

/** Only a direct method call has a receiver and method we can identify. */
const methodCall = (node: CallExpression) => {
  const member = node.callee
  if (
    node.optional ||
    member.type !== "MemberExpression" ||
    member.optional ||
    member.computed ||
    member.property.type !== syntaxNodeTypes.Identifier
  )
    return undefined
  return { receiver: member.object, method: member.property.name }
}

const unaryCall = (node: Argument | undefined) =>
  node?.type === "CallExpression" && node.arguments.length === 1 ? node : undefined

const entriesCall = (argument: Argument | undefined) => {
  const node = unaryCall(argument)
  if (node === undefined) return undefined
  const method = methodCall(node)
  if (method?.receiver.type !== syntaxNodeTypes.Identifier) return undefined
  const owner = method.receiver.name
  if (owner === "Object" && method.method === "entries") return { source: node.arguments[0], record: undefined }
  return method.method === "toEntries" ? { source: node.arguments[0], record: owner } : undefined
}

const firstOfPair = (node: CallExpression) => (node.arguments.length === 2 ? node.arguments[0] : undefined)

const traversal = (node: CallExpression) => {
  const member = methodCall(node)
  if (member?.method !== "map") return undefined
  if (node.arguments.length === 1) {
    const entries = entriesCall(member.receiver)
    return entries === undefined ? undefined : { ...entries, callback: node.arguments[0], array: undefined }
  }
  if (member.receiver.type !== syntaxNodeTypes.Identifier) return undefined
  const entries = entriesCall(firstOfPair(node))
  return entries === undefined ? undefined : { ...entries, callback: node.arguments[1], array: member.receiver.name }
}

const dynamicProperty = (property: ObjectExpression["properties"][number]) =>
  property.type === syntaxNodeTypes.Property &&
  property.kind === "init" &&
  !property.method &&
  property.computed &&
  property.key.type !== syntaxNodeTypes.Literal &&
  property.key.type !== "TemplateLiteral"

const updateSource = ({ properties }: ObjectExpression) => {
  const [copy, override] = properties
  return properties.length === 2 &&
    copy?.type === "SpreadElement" &&
    override !== undefined &&
    dynamicProperty(override)
    ? copy.argument
    : undefined
}

const takesPair = (callback: Argument | undefined) =>
  callback?.type === "ArrowFunctionExpression" &&
  callback.params.length === 1 &&
  callback.params[0]?.type === "ArrayPattern"

interface Candidate {
  readonly node: Node
  readonly name: string
  readonly hint: string
  readonly array: string | undefined
  readonly record: string | undefined
}

const protectedSource = ({ file, source }: { readonly file: string; readonly source: string }) =>
  !schemaFile.test(file) ||
  /\.d\.[cm]?ts$|(?:^|\/)(?:generated|vendor|vendored|node_modules)\/|(?:^|\/)Generated\.data\.ts$/.test(file) ||
  isVendored(source) ||
  isVendoredUi(file)

/**
 * One hint per recognized dictionary idiom in an edited file.
 *
 * **Details**
 *
 * The file must contain an explicit string-keyed dictionary annotation. Reused binding names are ambiguous.
 * Only real syntax is visited, and generated, vendored and declaration files are skipped.
 *
 * @category getters
 */
export const recordIdiomHints = ({
  file,
  source
}: {
  readonly file: string
  readonly source: string
}): ReadonlyArray<string> => {
  if (protectedSource({ file, source })) return []
  const { program, errors } = parseIdiomSource(file, source)
  if (A.isReadonlyArrayNonEmpty(errors) || !isNode(program)) return []
  const candidates: Array<Candidate> = []
  new Visitor({
    CallExpression: (node) => {
      const visit = traversal(node)
      if (visit?.source?.type !== syntaxNodeTypes.Identifier || !takesPair(visit.callback)) return
      candidates.push({ node, name: visit.source.name, hint: traversalHint, array: visit.array, record: visit.record })
    },
    ObjectExpression: (node) => {
      const source = updateSource(node)
      if (source?.type === syntaxNodeTypes.Identifier)
        candidates.push({ node, name: source.name, hint: updateHint, array: undefined, record: undefined })
    }
  }).visit(program)
  if (A.isReadonlyArrayEmpty(candidates)) return []

  const declared = declaredIn(program)
  const lookup = importOf({ program, declared })
  const namespace = ({
    name,
    path,
    typesToo
  }: {
    readonly name: string
    readonly path: string
    readonly typesToo: boolean
  }) => O.isSome(lookup({ name, source: path, kind: "ImportNamespaceSpecifier", typesToo }))
  const globalRecord = !A.some(declared, (binding) => nameOf(binding) === "Record")
  const globalObject = !A.some(declared, (binding) => nameOf(binding) === "Object")
  const isRecordNamespace = (name: string): boolean => namespace({ name, path: "effect/Record", typesToo: true })
  const knownTraversal = ({ array, record }: Candidate) => {
    const snapshot =
      record === undefined ? globalObject : namespace({ name: record, path: "effect/Record", typesToo: false })
    return snapshot && (array === undefined || namespace({ name: array, path: "effect/Array", typesToo: false }))
  }
  const dictionaries = A.filter(candidates, (candidate) => {
    if (candidate.hint === traversalHint && !knownTraversal(candidate)) return false
    const name = candidate.name
    const matches = A.filter(declared, (binding) => nameOf(binding) === name)
    return (
      A.isReadonlyArrayNonEmpty(matches) &&
      matches.length === 1 &&
      O.exists(typeOf(matches[0]), (type) => dictionaryType({ type, globalRecord, isRecordNamespace }))
    )
  })
  const line = linesOf(source)
  return A.map(
    A.dedupeWith(dictionaries, (left, right) => left.hint === right.hint),
    ({ node, hint }) => `Line ${line(node.start)}  ${hint}`
  )
}
