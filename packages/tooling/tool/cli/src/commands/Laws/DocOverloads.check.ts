/**
 * A dual has a shared lead and each signature documents an example in its own calling form.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { ts } from "ts-morph"

import { readBlock } from "../Docs/DocBlock.rules.ts"
import { importsOf, isDualCall } from "../Docs/DocFacets.rules.ts"
import type { DocApi, DocDiagnostic, DocExample, DocModel, DocOverloadForm } from "../Docs/DocModel.schema.ts"
import type { DocPlace } from "./DocLaw.schema.ts"

interface SignatureBlock {
  readonly form: DocOverloadForm
  readonly lead: string | null
  readonly examples: ReadonlyArray<DocExample.Encoded>
  readonly offset: number
  readonly arity: number
}

const sourceOf = (file: string) => (text: string) =>
  ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )

const callName = (node: ts.Expression): string =>
  ts.isIdentifier(node) ? node.text : ts.isPropertyAccessExpression(node) ? node.name.text : ""

const exampleCalls = (input: { readonly code: string; readonly name: string; readonly arity: number }): boolean => {
  const { code, name, arity } = input
  const file = sourceOf("example.ts")(code)
  const aliases = A.flatMap(file.statements, (statement) => {
    if (!ts.isImportDeclaration(statement)) return []
    const bindings = statement.importClause?.namedBindings
    return bindings && ts.isNamedImports(bindings)
      ? A.map(
          A.filter(bindings.elements, (el) => el.propertyName?.text === name),
          (el) => el.name.text
        )
      : []
  })
  const visit = (node: ts.Node): boolean =>
    (ts.isCallExpression(node) &&
      A.contains([name, ...aliases], callName(node.expression)) &&
      node.arguments.length === arity) ||
    ts.forEachChild(node, (child) => visit(child) || undefined) === true
  return visit(file)
}

const signatureArity = (signature: string): number => {
  const node = sourceOf("signature.ts")(signature).statements[0]
  return node && ts.isFunctionDeclaration(node) ? node.parameters.length : 0
}

const checkDual = (input: {
  readonly file: string
  readonly name: string
  readonly offset: number
  readonly lead: string | null
  readonly signatures: ReadonlyArray<SignatureBlock>
}): ReadonlyArray<DocPlace.Encoded> => {
  const place =
    (offset: number) =>
    (message: string): DocPlace.Encoded => ({
      file: input.file,
      key: input.file,
      offset,
      message: `${input.name}: ${message}`
    })
  return [
    ...(input.lead === null ? [place(input.offset)("The dual needs a shared block with a lead")] : []),
    ...A.flatMap(input.signatures, (signature) => {
      const { form, lead, examples, offset } = signature
      if (lead === null) return [place(offset)(`The ${form} overload needs its own block`)]
      const example = examples[0]
      return [
        ...(!Str.includes("\n")(lead) && new RegExp(`\\b${form}\\b`, "i").test(lead)
          ? []
          : [place(offset)(`Name the ${form} calling form in the lead`)]),
        ...(examples.length === 1 &&
        example &&
        exampleCalls({ code: example.code, name: input.name, arity: signature.arity })
          ? []
          : [place(offset)(`Give one example calling the ${form} overload`)])
      ]
    })
  ]
}

/** The shared and overload blocks of exported duals as read by the extractor. */
export const docOverloads = (model: DocModel.Encoded): ReadonlyArray<DocPlace.Encoded> => [
  ...A.flatMap(
    A.filter(model.apis, (api) => api.form === "dual"),
    (api: DocApi.Encoded) =>
      checkDual({
        file: api.source.file,
        name: api.localName,
        lead: api.description.lead,
        offset: api.source.range[0],
        signatures: A.map(api.overloads, (overload) => ({
          ...overload,
          offset: overload.range[0],
          arity: signatureArity(overload.signature)
        }))
      })
  ),
  ...A.flatMap(model.modules, ({ file, diagnostics }) =>
    A.map(
      A.filter(diagnostics, (d) => d.code === "member-overload"),
      (d) => ({
        file,
        key: file,
        offset: d.range[0],
        message: d.message
      })
    )
  )
]

const blockOf = (node: ts.Node) =>
  O.map(A.last(A.filter(ts.getJSDocCommentsAndTags(node), ts.isJSDoc)), (doc) => readBlock(doc.getText()))

/** The shared and signature blocks of member duals, while their declaring program is open. */
export const memberOverloads = (input: {
  readonly file: string
  readonly source: ts.SourceFile
  readonly checker: ts.TypeChecker
  readonly readSignature: (node: ts.Node) => void
}): ReadonlyArray<DocDiagnostic.Encoded> => {
  const { file, source, checker } = input
  const imports = importsOf(source)
  const visit = (node: ts.Node): ReadonlyArray<DocPlace.Encoded> => {
    if (
      !ts.canHaveModifiers(node) ||
      !A.some(ts.getModifiers(node) ?? [], (m) => m.kind === ts.SyntaxKind.ExportKeyword)
    )
      return []
    if (ts.isModuleDeclaration(node) && node.body && ts.isModuleBlock(node.body))
      return A.flatMap(node.body.statements, visit)
    if (!(ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node))) return []
    const members: ReadonlyArray<ts.ClassElement | ts.TypeElement> = node.members
    return A.flatMap(members, (member) => {
      if (!ts.isPropertySignature(member) && !ts.isMethodSignature(member) && !ts.isPropertyDeclaration(member))
        return []
      if (
        ts.isPropertyDeclaration(member) &&
        (!A.some(member.modifiers ?? [], (m) => m.kind === ts.SyntaxKind.StaticKeyword) ||
          A.some(
            member.modifiers ?? [],
            (m) => m.kind === ts.SyntaxKind.PrivateKeyword || m.kind === ts.SyntaxKind.ProtectedKeyword
          ) ||
          ts.isPrivateIdentifier(member.name) ||
          !isDualCall(imports)(member))
      )
        return []
      const name = member.name.getText()
      const calls = checker.getNonNullableType(checker.getTypeAtLocation(member.name)).getCallSignatures()
      if (calls.length < 2)
        return ts.isPropertyDeclaration(member)
          ? [
              {
                file,
                key: file,
                offset: member.getStart(),
                message: `${name}: declare the data-first and data-last overloads with their blocks`
              }
            ]
          : []
      if (ts.isMethodSignature(member) && calls[0]?.getDeclaration() !== member) return []
      const docs = A.filter(ts.getJSDocCommentsAndTags(member), ts.isJSDoc)
      const firstIsShared =
        ts.isMethodSignature(member) && docs.length === 1 && !/data-(?:first|last)/i.test(docs[0]?.getText() ?? "")
      const shared =
        ts.isMethodSignature(member) && !firstIsShared
          ? O.map(A.get(docs, docs.length - 2), (doc) => readBlock(doc.getText()))
          : blockOf(member)
      const signatures = A.map(calls, (call): SignatureBlock => {
        const declaration = call.getDeclaration()
        const block =
          firstIsShared && declaration === member ? O.none() : O.flatMap(O.fromNullishOr(declaration), blockOf)
        return {
          form: A.isReadonlyArrayNonEmpty(call.getReturnType().getCallSignatures()) ? "data-last" : "data-first",
          arity: call.getParameters().length,
          offset: declaration?.getSourceFile() === source ? declaration.getStart() : member.getStart(),
          lead: O.getOrNull(O.flatMap(block, (b) => O.fromNullishOr(b.description.lead))),
          examples: O.match(block, { onSome: (b) => b.examples, onNone: () => [] })
        }
      })
      if (
        !A.some(
          signatures,
          (first) =>
            first.form === "data-first" &&
            A.some(signatures, (last) => last.form === "data-last" && last.arity + 1 === first.arity)
        )
      )
        return []
      A.forEach(calls, (call) => {
        const declaration = call.getDeclaration()
        if (declaration && ts.isCallSignatureDeclaration(declaration)) input.readSignature(declaration)
      })
      return checkDual({
        file,
        name,
        offset: member.getStart(),
        lead: O.getOrNull(O.flatMap(shared, (b) => O.fromNullishOr(b.description.lead))),
        signatures
      })
    })
  }
  return A.map(A.flatMap(source.statements, visit), (place) => ({
    code: "member-overload",
    message: place.message,
    range: [place.offset, place.offset]
  }))
}
