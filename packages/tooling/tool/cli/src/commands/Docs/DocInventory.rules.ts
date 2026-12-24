/**
 * The review inventory covers every module Git sees. Keep review-only files and excluded inputs
 * visible without adding them to the published reference.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"
import { ts } from "ts-morph"

import type { DocApi } from "@beep/doc-model/DocModel.schema"

import { isJsDoc } from "../Laws/internal/idiomsCode.ts"
import { isModuleBlock } from "./DocSource.rules.ts"

/**
 * The JavaScript and TypeScript family, including handwritten declarations and module variants.
 *
 * @category predicates
 */
export const isInventoryFile = (file: string): boolean => /\.[cm]?[jt]sx?$/.test(file)

/**
 * Assign a path to its deepest workspace. Files outside workspaces belong to the repository.
 *
 * @category getters
 */
export const inventoryOwner = (folders: ReadonlyArray<string>) => {
  const ordered = A.sort(
    folders,
    Order.mapInput(Order.flip(Order.Number), (dir: string) => dir.length)
  )
  return (file: string) =>
    O.getOrElse(
      A.findFirst(ordered, (dir) => Str.startsWith(`${dir}/`)(file)),
      () => "."
    )
}

/**
 * Why a tracked module is outside the editable documentation inventory.
 *
 * @category getters
 */
export const exclusion =
  (kit: HashSet.HashSet<string>) =>
  (file: string): O.Option<string> => {
    if (Str.startsWith("apps/inventory/test/server/supported/")(file)) return O.some("Frozen deployed caller contract")
    if (HashSet.has(kit, file)) return O.some("Hashed kit manifest")
    if (
      A.some([".agents/skills/design-taste-frontend/", ".agents/skills/extract-taste/"], (dir) =>
        Str.startsWith(dir)(file)
      )
    )
      return O.some("Vendored design skill")
    if (Str.startsWith("vendor/")(file)) return O.some("Vendored tree")
    if (/(?:^|\/)generated\/|\.(?:generated|gen)\.[cm]?[jt]sx?$/.test(file)) return O.some("Generated module path")
    return O.none()
  }

const overload = (node: ts.Node) =>
  ts.isCallSignatureDeclaration(node) ||
  ts.isMethodSignature(node) ||
  (ts.isFunctionDeclaration(node) && node.body === undefined)

const blockKind = (doc: ts.JSDoc) => {
  if (isModuleBlock(doc)) return "Header"
  if (overload(doc.parent)) return "Signature"
  return "Declaration"
}

const hosts = (source: ts.SourceFile) => {
  const result = MutableHashMap.empty<number, ts.JSDoc>()
  const walk = (node: ts.Node): void => {
    if (node.pos < node.getStart(source)) {
      for (const doc of node.getChildren(source)) {
        if (ts.isJSDoc(doc) && doc.parent === node) MutableHashMap.set(result, doc.pos, doc)
      }
    }
    ts.forEachChild(node, walk)
  }
  walk(source)
  return result
}

const ownerOf = (checker: ts.TypeChecker) => (apis: ReadonlyArray<DocApi.Encoded>) => (doc: ts.JSDoc) => {
  const start = doc.parent.getStart()
  const end = doc.parent.getEnd()
  const shared = ts.isVariableStatement(doc.parent) || ts.isExportDeclaration(doc.parent)
  const siblings =
    ts.isFunctionDeclaration(doc.parent) && doc.parent.name !== undefined
      ? (checker.getSymbolAtLocation(doc.parent.name)?.declarations ?? [])
      : []
  return A.flatMap(apis, (api) => {
    const owns = (range: readonly [number, number]) =>
      (range[0] === start && range[1] === end) ||
      A.some(
        siblings,
        (node) => node.getSourceFile() === doc.getSourceFile() && node.getStart() === range[0] && node.end === range[1]
      ) ||
      (shared && range[0] >= start && range[1] <= end && api.scope !== "Member")
    return owns(api.source.range) ||
      A.some(api.twins, (twin) => owns(twin.source.range)) ||
      A.some(api.overloads, (signature) => owns(signature.range))
      ? [api.id]
      : []
  })
}

/**
 * Reconcile the parser's comment ranges with the compiler's attached JSDoc, including private
 * declarations and signatures. A comment inside a string or template is never a review item.
 *
 * @category getters
 */
export const reviewBlocks = ({
  source,
  checker,
  file,
  apis
}: {
  readonly checker: ts.TypeChecker
  readonly source: ts.SourceFile
  readonly file: string
  readonly apis: ReadonlyArray<DocApi.Encoded>
}) => {
  const parsed = parseSync(file, source.text)
  const attached = hosts(source)
  const owners = ownerOf(checker)(apis)
  const comments = A.filter(parsed.comments, isJsDoc)
  const blocks = A.map(comments, ({ start, end }) => {
    const doc = MutableHashMap.get(attached, start)
    const ids = O.match(doc, {
      onNone: A.empty<string>,
      onSome: (found) => (isModuleBlock(found) ? [] : owners(found))
    })
    const kind = O.match(doc, {
      onNone: () => "Unassigned",
      onSome: (found) =>
        blockKind(found) === "Declaration" && A.isReadonlyArrayEmpty(ids) ? "Private" : blockKind(found)
    })
    return {
      start,
      end,
      kind,
      ids,
      host: doc.pipe(
        O.map(({ parent }) => [parent.getStart(), parent.end]),
        O.getOrNull
      )
    }
  })
  return { blocks, errors: A.map(parsed.errors, (error) => error.message) }
}

interface Entry {
  readonly file: string
  readonly owner: string
  readonly blocks?: ReadonlyArray<{ readonly start: number; readonly end: number; readonly kind: string }>
}

/**
 * Compare both sides of the Git partition and require one disposition per physical comment.
 * Merged declarations can share an API name, so the review identity uses the file and offsets.
 *
 * @category getters
 */
export const inventoryProblems = (input: {
  readonly listed: ReadonlyArray<string>
  readonly entries: ReadonlyArray<Entry>
}) => {
  const paths = A.map(input.entries, (entry) => entry.file)
  const expected = HashSet.fromIterable(input.listed)
  const actual = HashSet.fromIterable(paths)
  const duplicates = (values: ReadonlyArray<string>) => {
    const seen = MutableHashMap.empty<string, boolean>()
    return A.filter(values, (value) => {
      const repeated = MutableHashMap.has(seen, value)
      MutableHashMap.set(seen, value, true)
      return repeated
    })
  }
  return [
    ...A.map(duplicates(paths), (file) => `Duplicate path: ${file}`),
    ...A.map(duplicates(input.listed), (file) => `Duplicate input: ${file}`),
    ...expected.pipe(
      HashSet.difference(actual),
      A.fromIterable,
      A.map((file) => `Unassigned path: ${file}`)
    ),
    ...actual.pipe(
      HashSet.difference(expected),
      A.fromIterable,
      A.map((file) => `Unexpected path: ${file}`)
    ),
    ...A.flatMap(input.entries, ({ file, owner, blocks = [] }) => [
      ...(Str.isEmpty(owner) ? [`Unassigned owner: ${file}`] : []),
      ...A.map(
        duplicates(A.map(blocks, (block) => `${block.start}:${block.end}`)),
        (key) => `Duplicate block: ${file}:${key}`
      ),
      ...A.flatMap(blocks, (block) =>
        Str.Equivalence(block.kind, "Unassigned") ? [`Unassigned block: ${file}:${block.start}`] : []
      )
    ])
  ]
}
