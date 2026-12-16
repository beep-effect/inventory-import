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
  const key = O.flatMap(child(type, "typeArguments"), (args) => A.head(nodes(args["params"])))
  if (typeName === undefined || !O.exists(key, (node) => node.type === "TSStringKeyword")) return false
  if (typeName.type === syntaxNodeTypes.Identifier) return nameOf(typeName) === "Record" && globalRecord
  return (
    typeName.type === "TSQualifiedName" &&
    O.exists(
      child(typeName, "left"),
      (left) => left.type === syntaxNodeTypes.Identifier && isRecordNamespace(nameOf(left))
    ) &&
    O.exists(child(typeName, "right"), (right) => nameOf(right) === "ReadonlyRecord" || nameOf(right) === "Record")
  )
}

const entriesCall = (node: Argument | undefined) => {
  if (
    node?.type !== "CallExpression" ||
    node.optional ||
    node.arguments.length !== 1 ||
    node.callee.type !== "MemberExpression" ||
    node.callee.optional ||
    node.callee.computed ||
    node.callee.object.type !== syntaxNodeTypes.Identifier ||
    node.callee.property.type !== syntaxNodeTypes.Identifier
  )
    return undefined
  const owner = node.callee.object.name
  const method = node.callee.property.name
  if (owner === "Object" && method === "entries") return { source: node.arguments[0], record: undefined }
  return method === "toEntries" ? { source: node.arguments[0], record: owner } : undefined
}

/** Read the traversal source from `Object.entries(source).map(f)` or an imported Array namespace's map. */
const traversal = (node: CallExpression) => {
  const member = node.callee
  if (
    node.optional ||
    member.type !== "MemberExpression" ||
    member.computed ||
    member.optional ||
    member.property.type !== syntaxNodeTypes.Identifier ||
    member.property.name !== "map"
  )
    return undefined
  const receiver = entriesCall(member.object)
  if (receiver !== undefined && node.arguments.length === 1)
    return { ...receiver, callback: node.arguments[0], array: undefined }
  const entries = entriesCall(node.arguments[0])
  if (member.object.type === syntaxNodeTypes.Identifier && node.arguments.length === 2 && entries !== undefined)
    return { ...entries, callback: node.arguments[1], array: member.object.name }
  return undefined
}

/** A copy followed by exactly one dynamic property assignment. */
const updateSource = ({ properties }: ObjectExpression) => {
  const [copy, override] = properties
  return properties.length === 2 &&
    copy?.type === "SpreadElement" &&
    override?.type === syntaxNodeTypes.Property &&
    override.kind === "init" &&
    !override.method &&
    override.computed &&
    override.key.type !== syntaxNodeTypes.Literal &&
    override.key.type !== "TemplateLiteral"
    ? copy.argument
    : undefined
}

interface Candidate {
  readonly node: Node
  readonly name: string
  readonly hint: string
  readonly array: string | undefined
  readonly record: string | undefined
}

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
  if (
    !schemaFile.test(file) ||
    /\.d\.[cm]?ts$|(?:^|\/)(?:generated|vendor|vendored|node_modules)\/|(?:^|\/)Generated\.data\.ts$/.test(file) ||
    isVendored(source) ||
    isVendoredUi(file)
  )
    return []

  const { program, errors } = parseIdiomSource(file, source)
  if (A.isReadonlyArrayNonEmpty(errors) || !isNode(program)) return []
  const candidates: Array<Candidate> = []
  new Visitor({
    CallExpression: (node) => {
      const visit = traversal(node)
      if (
        visit?.source?.type !== syntaxNodeTypes.Identifier ||
        visit.callback?.type !== "ArrowFunctionExpression" ||
        visit.callback.params.length !== 1 ||
        visit.callback.params[0]?.type !== "ArrayPattern"
      )
        return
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
  const dictionaries = A.filter(candidates, ({ name, hint, array, record }) => {
    if (
      hint === traversalHint &&
      ((record === undefined ? !globalObject : !namespace({ name: record, path: "effect/Record", typesToo: false })) ||
        (array !== undefined && !namespace({ name: array, path: "effect/Array", typesToo: false })))
    )
      return false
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
