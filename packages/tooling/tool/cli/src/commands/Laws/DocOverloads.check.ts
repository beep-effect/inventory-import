/**
 * A dual has a shared lead and each signature documents an example in its own calling form.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { ts } from "ts-morph"

import { readScopedBlock } from "../Docs/DocBlock.rules.ts"
import { dualCall, dualForms, importsOf } from "../Docs/DocFacets.rules.ts"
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
    Str.endsWith(".tsx")(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )

interface ExampleTarget {
  readonly moduleName: string
  readonly path: ReadonlyArray<string>
  readonly instanceMember?: string
}

const memberAccess = (node: ts.Node): { readonly name: string; readonly receiver: ts.Expression } | undefined => {
  if (ts.isPropertyAccessExpression(node)) return { name: node.name.text, receiver: node.expression }
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression))
    return { name: node.argumentExpression.text, receiver: node.expression }
  return undefined
}

const exampleCalls = (input: {
  readonly code: string
  readonly sourceFile: string
  readonly target: ExampleTarget
  readonly arity: number
}): boolean => {
  const { code, target, arity } = input
  const file = sourceOf("example.ts")(code)
  const options = { noLib: true, noResolve: true, types: [] }
  const host = ts.createCompilerHost(options)
  host.getSourceFile = (name) => (name === file.fileName ? file : undefined)
  const checker = ts.createProgram([file.fileName], options, host).getTypeChecker()
  const declaredBy = (node: ts.Node): ts.Declaration | undefined => checker.getSymbolAtLocation(node)?.declarations?.[0]
  const importedFrom = (statement: ts.Node): boolean =>
    ts.isImportDeclaration(statement) &&
    ts.isStringLiteral(statement.moduleSpecifier) &&
    (statement.moduleSpecifier.text === target.moduleName ||
      statement.moduleSpecifier.text === "./" + Str.replace(/^.*\//, "")(input.sourceFile))
  const matches =
    (node: ts.Node) =>
    (path: ReadonlyArray<string>): boolean => {
      if (ts.isParenthesizedExpression(node)) return matches(node.expression)(path)
      const member = memberAccess(node)
      if (member !== undefined)
        return member.name === path[path.length - 1] && matches(member.receiver)(A.dropRight(path, 1))
      if (ts.isQualifiedName(node))
        return node.right.text === path[path.length - 1] && matches(node.left)(A.dropRight(path, 1))
      if (!ts.isIdentifier(node)) return false
      const declaration = declaredBy(node)
      if (declaration === undefined) return path.length === 1 && node.text === path[0]
      if (ts.isNamespaceImport(declaration))
        return A.isReadonlyArrayEmpty(path) && importedFrom(declaration.parent.parent)
      if (path.length !== 1) return false
      if (ts.isImportSpecifier(declaration))
        return (
          (declaration.propertyName ?? declaration.name).text === path[0] &&
          importedFrom(declaration.parent.parent.parent)
        )
      return ts.isImportClause(declaration) && path[0] === "default" && importedFrom(declaration.parent)
    }
  const callsTarget = (node: ts.Expression): boolean => {
    if (target.instanceMember === undefined) return matches(node)(target.path)
    const member = memberAccess(node)
    if (member === undefined || member.name !== target.instanceMember) return false
    const receiver = declaredBy(member.receiver)
    if (receiver === undefined || !(ts.isVariableDeclaration(receiver) || ts.isParameter(receiver))) return false
    return (
      receiver.type !== undefined &&
      ts.isTypeReferenceNode(receiver.type) &&
      matches(receiver.type.typeName)(target.path)
    )
  }
  const knownArity = (args: ReadonlyArray<ts.Expression>): boolean => {
    let count = 0
    for (const arg of args) {
      if (!ts.isSpreadElement(arg)) {
        count += 1
        continue
      }
      const type = checker.getTypeAtLocation(arg.expression)
      if (!checker.isTupleType(type) || !P.hasProperty(type, "target")) return false
      const target = type.target
      if (
        !P.hasProperty(target, "elementFlags") ||
        !A.isArray(target.elementFlags) ||
        !A.every(target.elementFlags, (flag) => flag === ts.ElementFlags.Required)
      )
        return false
      count += target.elementFlags.length
    }
    return count === arity
  }
  const visit = (node: ts.Node): boolean =>
    (ts.isCallExpression(node) && callsTarget(node.expression) && knownArity(node.arguments)) ||
    ts.forEachChild(node, (child) => visit(child) || undefined) === true
  return visit(file)
}

const signatureArity = (signature: string): number => {
  // The printed name can be an export name such as default, which cannot name a standalone function.
  const declaration = Str.replace(/^declare function [^(<]+/, "declare function example")(signature)
  const node = sourceOf("signature.ts")(declaration).statements[0]
  return node !== undefined && ts.isFunctionDeclaration(node) ? node.parameters.length : 0
}

const checkDual = (input: {
  readonly file: string
  readonly name: string
  readonly target: ExampleTarget
  readonly offset: number
  readonly lead: string | null
  readonly signatures: ReadonlyArray<SignatureBlock>
  readonly requireForms?: true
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
    ...(input.requireForms !== true ||
    A.every(["DataFirst", "DataLast"], (form) => A.some(input.signatures, (signature) => signature.form === form))
      ? []
      : [place(input.offset)("Declare the data-first and data-last overloads with their blocks")]),
    ...A.flatMap(input.signatures, (signature) => {
      const { lead, examples, offset } = signature
      const form = { DataFirst: "data-first", DataLast: "data-last" }[signature.form]
      if (lead === null) return [place(offset)(`The ${form} overload needs its own block`)]
      const example = examples[0]
      return [
        ...(!Str.includes("\n")(lead) && new RegExp(`\\b${form}\\b`, "i").test(lead)
          ? []
          : [place(offset)(`Name the ${form} calling form in the lead`)]),
        ...(examples.length === 1 &&
        example !== undefined &&
        exampleCalls({ code: example.code, sourceFile: input.file, target: input.target, arity: signature.arity })
          ? []
          : [place(offset)(`Give one example calling the ${form} overload`)])
      ]
    })
  ]
}

/** The shared and overload blocks of exported duals as read by the extractor. */
export const docOverloads = (model: DocModel.Encoded): ReadonlyArray<DocPlace.Encoded> => [
  ...A.flatMap(
    A.filter(model.apis, (api) => api.form === "Dual"),
    (api: DocApi.Encoded) =>
      checkDual({
        file: api.source.file,
        name: api.localName,
        target: { moduleName: api.moduleName, path: Str.split(api.apiName, ".") },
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
      A.filter(diagnostics, (d) => d.code === "member-overload" || d.code === "dual-overload"),
      (d) => ({
        file,
        key: file,
        offset: d.range[0],
        message: d.message
      })
    )
  )
]

const readDoc = (doc: ts.JSDoc) => readScopedBlock({ raw: doc.getText(), doc, moduleHeader: false })

const blockOf = (node: ts.Node) => O.map(A.last(A.filter(ts.getJSDocCommentsAndTags(node), ts.isJSDoc)), readDoc)

const programBindings = new WeakMap<ts.Program, ReturnType<typeof memberBindings>>()

const memberBindings = ({
  checker,
  sources
}: {
  readonly checker: ts.TypeChecker
  readonly sources: ReadonlyArray<ts.SourceFile>
}) => {
  const readers = new WeakMap<ts.SourceFile, ReturnType<typeof dualCall>>()
  const readerFor = (file: ts.SourceFile) => {
    const found = readers.get(file)
    if (found !== undefined) return found
    const read = dualCall({ imports: importsOf(file), checker })
    readers.set(file, read)
    return read
  }
  const declared = ({
    type,
    name,
    call
  }: {
    readonly type: ts.Type | undefined
    readonly name: string
    readonly call: ts.CallExpression
  }): Iterable<readonly [ts.Declaration, ts.CallExpression]> =>
    Iterable.map(type?.getProperty(name)?.declarations ?? [], (member) => [member, call] as const)
  const declarationsOf = (node: ts.Node): Iterable<readonly [ts.Declaration, ts.CallExpression]> => {
    if (
      (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) &&
      ts.isObjectLiteralExpression(node.parent)
    ) {
      const name = node.name
      if (ts.isIdentifier(name) || ts.isStringLiteral(name)) {
        const call = readerFor(node.getSourceFile())(ts.isPropertyAssignment(node) ? node.initializer : node.name)
        if (O.isSome(call))
          return declared({ type: checker.getContextualType(node.parent), name: name.text, call: call.value })
      }
    }
    if (
      ts.isPropertyDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      ts.isClassDeclaration(node.parent) &&
      node.parent.heritageClauses !== undefined &&
      !A.some(node.modifiers ?? [], (m) => m.kind === ts.SyntaxKind.StaticKeyword)
    ) {
      const implementation = A.findFirst(
        node.parent.heritageClauses,
        (clause) => clause.token === ts.SyntaxKind.ImplementsKeyword
      )
      const call = O.flatMap(implementation, (clause) =>
        O.map(readerFor(node.getSourceFile())(node.initializer), (call) => ({ clause, call }))
      )
      if (O.isSome(call)) {
        const name = node.name.text
        const { clause, call: initializer } = call.value
        return Iterable.flatMap(clause.types, (type) =>
          declared({ type: checker.getTypeAtLocation(type), name, call: initializer })
        )
      }
    }
    return Iterable.empty()
  }
  const childrenOf = (node: ts.Node): Iterable<ts.Node> => {
    // TypeScript exposes child fields through callbacks. Keep its child arrays intact and in visit order.
    const fields: Array<ReadonlyArray<ts.Node>> = []
    ts.forEachChild(
      node,
      (child) => {
        fields.push([child])
      },
      (children) => {
        fields.push(children)
      }
    )
    return Iterable.flatten(fields)
  }
  const walk = function* (root: ts.Node): Generator<ts.Node> {
    yield root
    const pending = [childrenOf(root)[Symbol.iterator]()]
    while (A.isArrayNonEmpty(pending)) {
      const current = pending[pending.length - 1]?.next()
      if (current === undefined || current.done === true) pending.pop()
      else {
        yield current.value
        pending.push(childrenOf(current.value)[Symbol.iterator]())
      }
    }
  }
  const owned = Iterable.filter(
    sources,
    (source) => !source.isDeclarationFile && !Str.includes("/node_modules/")(source.fileName)
  )
  const nodes: Iterable<ts.Node> = Iterable.flatMap(owned, walk)
  return new WeakMap(Iterable.flatMap(nodes, declarationsOf))
}

/** The shared and signature blocks of member duals, while their declaring program is open. */
export const memberOverloads = (input: {
  readonly file: string
  readonly source: ts.SourceFile
  readonly moduleName: string
  readonly checker: ts.TypeChecker
  readonly program: ts.Program | undefined
  readonly readSignature: (node: ts.Node) => void
}): ReadonlyArray<DocDiagnostic.Encoded> => {
  const { file, source, moduleName, checker, program } = input
  const effectDual = dualCall({ imports: importsOf(source), checker })
  const bindings =
    program === undefined
      ? memberBindings({ checker, sources: [source] })
      : O.getOrElse(O.fromNullishOr(programBindings.get(program)), () => {
          const found = memberBindings({ checker, sources: program.getSourceFiles() })
          programBindings.set(program, found)
          return found
        })
  const visit =
    (namespace: ReadonlyArray<string>) =>
    (node: ts.Node): ReadonlyArray<DocPlace.Encoded> => {
      if (
        !ts.canHaveModifiers(node) ||
        !A.some(ts.getModifiers(node) ?? [], (m) => m.kind === ts.SyntaxKind.ExportKeyword)
      )
        return []
      if (ts.isModuleDeclaration(node) && node.body !== undefined && ts.isModuleBlock(node.body))
        return A.flatMap(node.body.statements, visit(A.append(namespace, node.name.text)))
      if (!(ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node))) return []
      const owner = A.some(ts.getModifiers(node) ?? [], (m) => m.kind === ts.SyntaxKind.DefaultKeyword)
        ? "default"
        : node.name?.text
      if (owner === undefined) return []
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
            ts.isPrivateIdentifier(member.name))
        )
          return []
        const name = ts.isStringLiteralLike(member.name) ? member.name.text : member.name.getText()
        const dual = ts.isPropertyDeclaration(member)
          ? effectDual(member.initializer)
          : O.fromNullishOr(bindings.get(member))
        if (O.isNone(dual)) return []
        const calls = checker.getNonNullableType(checker.getTypeAtLocation(member.name)).getCallSignatures()
        if (ts.isMethodSignature(member) && calls[0]?.getDeclaration() !== member) return []
        const docs = A.filter(ts.getJSDocCommentsAndTags(member), ts.isJSDoc)
        const firstIsShared =
          ts.isMethodSignature(member) && docs.length === 1 && !/data-(?:first|last)/i.test(docs[0]?.getText() ?? "")
        const shared =
          ts.isMethodSignature(member) && !firstIsShared
            ? O.map(A.get(docs, docs.length - 2), readDoc)
            : blockOf(member)
        const formOf = dualForms({ checker, call: dual.value })
        const classified = A.filterMap(
          calls,
          Filter.fromPredicateOption((call) => O.map(formOf(call), (form) => ({ call, form })))
        )
        const signatures = A.map(classified, ({ call, form }): SignatureBlock => {
          const declaration = call.getDeclaration()
          const block =
            firstIsShared && declaration === member ? O.none() : O.flatMap(O.fromNullishOr(declaration), blockOf)
          return {
            form,
            arity: call.getParameters().length,
            offset: declaration?.getSourceFile() === source ? declaration.getStart() : member.getStart(),
            lead: O.getOrNull(O.flatMap(block, (b) => O.fromNullishOr(b.description.lead))),
            examples: O.match(block, { onSome: (b) => b.examples, onNone: () => [] })
          }
        })
        A.forEach(calls, (call) => {
          const declaration = call.getDeclaration()
          if (declaration !== undefined && ts.isCallSignatureDeclaration(declaration)) input.readSignature(declaration)
        })
        return checkDual({
          file,
          name,
          target: ts.isPropertyDeclaration(member)
            ? { moduleName, path: [...namespace, owner, name] }
            : { moduleName, path: [...namespace, owner], instanceMember: name },
          offset: member.getStart(),
          lead: O.getOrNull(O.flatMap(shared, (b) => O.fromNullishOr(b.description.lead))),
          signatures,
          requireForms: true
        })
      })
    }
  return A.map(A.flatMap(source.statements, visit([])), (place) => ({
    code: "member-overload",
    message: place.message,
    range: [place.offset, place.offset]
  }))
}
