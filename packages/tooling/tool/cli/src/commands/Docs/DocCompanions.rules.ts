/**
 * Expected navigation between a schema and its own encoded input in one source file.
 * Derive the two directions from declarations before consulting any written links.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"

import { ts } from "ts-morph"

import type { DocApi } from "@beep/doc-model/DocModel.schema"

import { isSchemaType } from "./DocFacets.rules.ts"

/**
 * Both directions between directly exported schemas and their exported Encoded types.
 *
 * **Details**
 *
 * Use {@link isSchemaType} to distinguish schema classes from ordinary classes. Match declarations to the records left after folding same-name twins.
 * A re-export in a barrel cannot establish another owner. The caller supplies one file's
 * records and receives pairs of source and destination record IDs in declaration order.
 *
 * @category getters
 */
export const companionDirections = ({
  checker,
  sourceFile,
  apis
}: {
  readonly checker: ts.TypeChecker
  readonly sourceFile: ts.SourceFile
  readonly apis: ReadonlyArray<DocApi.Encoded>
}): ReadonlyArray<readonly [string, string]> => {
  const moduleSymbol = checker.getSymbolAtLocation(sourceFile)
  if (moduleSymbol === undefined) return []
  const records = HashMap.fromIterable(A.map(apis, (api) => [api.source.range[0], api] as const))
  const recordAt = (node: ts.Declaration) =>
    records.pipe(
      HashMap.get(node.getStart()),
      O.filter((api) => node.getSourceFile() === sourceFile && api.source.range[1] === node.getEnd())
    )
  return A.flatMap(checker.getExportsOfModule(moduleSymbol), (symbol): ReadonlyArray<readonly [string, string]> => {
    const value = symbol.valueDeclaration
    if (value === undefined || !(ts.isVariableDeclaration(value) || ts.isClassDeclaration(value))) return []
    const owner = recordAt(value)
    if (O.isNone(owner) || owner.value.scope !== "RootDeclaration" || owner.value.bucket !== "Value") return []
    const member = A.findFirst(checker.getExportsOfModule(symbol), (item) => item.name === "Encoded")
    if (O.isNone(member) || !isSchemaType(checker.getTypeOfSymbolAtLocation(symbol, value))) return []
    const declarations = member.value.declarations ?? []
    if (A.length(declarations) !== 1) return []
    const declaration = declarations[0]
    if (
      declaration === undefined ||
      !(ts.isTypeAliasDeclaration(declaration) || ts.isInterfaceDeclaration(declaration))
    )
      return []
    const encoded = recordAt(declaration)
    if (
      O.isNone(encoded) ||
      encoded.value.scope !== "NamespaceDeclaration" ||
      encoded.value.parentApiName !== owner.value.apiName ||
      encoded.value.bucket !== "Type"
    )
      return []
    return [
      [owner.value.id, encoded.value.id],
      [encoded.value.id, owner.value.id]
    ]
  })
}
