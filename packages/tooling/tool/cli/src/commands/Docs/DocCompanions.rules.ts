/**
 * Expected navigation between schemas and their encoded inputs in a TypeScript program.
 * A declaration owns its links even when several barrels expose it under different names.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"

import { ts } from "ts-morph"

import type { DocApi, DocDiagnostic } from "@beep/doc-model/DocModel.schema"

import { isSchemaType } from "./DocFacets.rules.ts"

interface Source {
  readonly sourceFile: ts.SourceFile
  readonly apis: ReadonlyArray<DocApi.Encoded>
}

type Finding = DocDiagnostic.Encoded & { readonly file: string }
type Direction = readonly [string, string]

const indexRecords = (sources: ReadonlyArray<Source>) => {
  const records = A.flatMap(sources, ({ sourceFile, apis }) => A.map(apis, (api) => ({ sourceFile, api })))
  const byId = A.groupBy(records, ({ api }) => api.id)
  const bySpan = A.groupBy(
    records,
    ({ sourceFile, api }) => `${sourceFile.fileName}:${api.source.range[0]}:${api.source.range[1]}`
  )
  return (node: ts.Declaration) => {
    const file = node.getSourceFile()
    return R.get(bySpan, `${file.fileName}:${node.getStart()}:${node.getEnd()}`).pipe(
      O.filter((matches) => A.length(matches) === 1),
      O.map(A.headNonEmpty),
      O.filter((match) => match.sourceFile === file && !match.api.hasFqnCollision),
      O.map((match) => match.api),
      O.filter((api) => O.exists(R.get(byId, api.id), (matches) => A.length(matches) === 1))
    )
  }
}

const isInput = (node: ts.Declaration) => ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)

const isValue = (node: ts.Declaration) => ts.isVariableDeclaration(node) || ts.isClassDeclaration(node)

const incomplete = (checker: ts.TypeChecker) => (value: ts.VariableDeclaration | ts.ClassDeclaration) => {
  const unknown = (node: ts.Node) =>
    (checker.getTypeAtLocation(node).flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0
  if (ts.isVariableDeclaration(value)) return unknown(value.name)
  return A.some(
    value.heritageClauses ?? [],
    (clause) =>
      clause.token === ts.SyntaxKind.ExtendsKeyword && A.some(clause.types, (base) => unknown(base.expression))
  )
}

/**
 * Both directions for each schema and the evidence that prevented a unique match.
 *
 * **Details**
 *
 * Supply the files and folded documentation records from one checker. Follow aliases to their
 * declarations before consulting {@link isSchemaType}. Each namespace is visited once, including
 * when a barrel points back to an earlier module. Missing records and collisions stay visible.
 * Each direction names the source record first and the destination second.
 *
 * @category getters
 */
export const companionInventory = ({
  checker,
  sources
}: {
  readonly checker: ts.TypeChecker
  readonly sources: ReadonlyArray<Source>
}): {
  readonly directions: ReadonlyArray<Direction>
  readonly diagnostics: ReadonlyArray<Finding>
} => {
  const recordAt = indexRecords(sources)
  const visited = new WeakSet<ts.Symbol>()
  let directions = Chunk.empty<Direction>()
  let diagnostics = Chunk.empty<Finding>()
  const report =
    (node: ts.Node) =>
    (code: string) =>
    (message: string): void => {
      diagnostics = Chunk.append(diagnostics, {
        file: node.getSourceFile().fileName,
        range: [node.getStart(), node.getEnd()],
        code,
        message
      })
    }

  const owns = (owner: DocApi.Encoded) => (member: DocApi.Encoded) =>
    owner.bucket === "Value" &&
    member.bucket === "Type" &&
    member.scope === "NamespaceDeclaration" &&
    member.parentApiName === owner.apiName &&
    member.moduleName === owner.moduleName

  const pair =
    (value: ts.Declaration) =>
    (member: ts.Declaration): void => {
      const owner = recordAt(value)
      const encoded = recordAt(member)
      if (O.isNone(owner) || O.isNone(encoded)) {
        report(value)("companion-record")(
          "Supply unique documentation records for the schema and its Encoded declaration."
        )
        return
      }
      if (!owns(owner.value)(encoded.value)) {
        report(member)("companion-owner")(`Cannot verify that ${owner.value.apiFqn} owns this Encoded type.`)
        return
      }
      directions = Chunk.append(directions, [owner.value.id, encoded.value.id])
      directions = Chunk.append(directions, [encoded.value.id, owner.value.id])
    }

  const schemaValue = (symbol: ts.Symbol) => {
    const value = symbol.valueDeclaration
    if (value === undefined || !isValue(value)) return O.none()
    if (isSchemaType(checker.getTypeOfSymbolAtLocation(symbol, value))) return O.some(value)
    if (incomplete(checker)(value)) report(value)("companion-type")(`Resolve the schema type of ${symbol.name}.`)
    return O.none()
  }

  const inspect =
    (symbol: ts.Symbol) =>
    (member: ts.Symbol): void => {
      const declarations = A.filter(member.declarations ?? [], isInput)
      if (!A.isArrayNonEmpty(declarations)) return
      const owner = schemaValue(symbol)
      if (O.isNone(owner)) return
      if (A.length(declarations) !== 1) {
        report(owner.value)("companion-ambiguous")(`${symbol.name} has multiple Encoded declarations.`)
        return
      }
      pair(owner.value)(A.headNonEmpty(declarations))
    }

  const resolve = (symbol: ts.Symbol) =>
    (symbol.flags & ts.SymbolFlags.Alias) === 0 ? symbol : checker.getAliasedSymbol(symbol)

  const visit = (exported: ts.Symbol): void => {
    const symbol = resolve(exported)
    if (checker.isUnknownSymbol(symbol)) {
      A.forEach(exported.declarations ?? [], (node) =>
        report(node)("companion-alias")(`Resolve the export ${exported.name} before classifying it.`)
      )
      return
    }
    if (visited.has(symbol)) return
    visited.add(symbol)
    if ((symbol.flags & ts.SymbolFlags.Module) === 0) return
    const members = checker.getExportsOfModule(symbol)
    const encoded = A.findFirst(members, (item) => item.name === "Encoded")
    if (O.isSome(encoded)) inspect(symbol)(encoded.value)
    A.forEach(members, visit)
  }

  // The checker can return just the first of two conflicting star exports.
  const checkBarrels = (root: ts.Symbol) => (sourceFile: ts.SourceFile) => {
    const origins = MutableHashMap.empty<string, ts.Symbol>()
    A.forEach(sourceFile.statements, (statement) => {
      if (
        !ts.isExportDeclaration(statement) ||
        statement.exportClause !== undefined ||
        statement.moduleSpecifier === undefined
      )
        return
      const target = checker.getSymbolAtLocation(statement.moduleSpecifier)
      if (target === undefined) {
        report(statement)("companion-barrel")("Resolve this wildcard export before classifying its members.")
        return
      }
      A.forEach(checker.getExportsOfModule(target), (item) => {
        if (item.name === "default" || root.exports?.has(item.escapedName) === true) return
        const origin = resolve(item)
        const previous = MutableHashMap.get(origins, item.name)
        if (O.exists(previous, (other) => other !== origin)) {
          report(statement)("companion-conflict")(
            `Multiple wildcard exports provide ${item.name}. Export it explicitly.`
          )
        }
        MutableHashMap.set(origins, item.name, origin)
      })
    })
  }

  const ordered = A.sort(
    sources,
    Order.mapInput(Order.String, (source: Source) => source.sourceFile.fileName)
  )
  A.forEach(ordered, ({ sourceFile }) => {
    const root = checker.getSymbolAtLocation(sourceFile)
    if (root === undefined) {
      if (ts.isExternalModule(sourceFile))
        report(sourceFile)("companion-module")("Include this module in the checker program.")
      return
    }
    checkBarrels(root)(sourceFile)
    visit(root)
  })
  return { directions: Chunk.toReadonlyArray(directions), diagnostics: Chunk.toReadonlyArray(diagnostics) }
}
