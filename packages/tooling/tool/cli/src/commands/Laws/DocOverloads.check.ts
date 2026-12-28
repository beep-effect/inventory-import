/**
 * A dual has a shared lead and each signature documents an example in its own calling form.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as Iterable from "effect/Iterable"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { ts } from "ts-morph"

import type { DocApi, DocDiagnostic, DocExample, DocModel, DocOverloadForm } from "@beep/doc-model/DocModel.schema"

import { readBlock, readScopedBlock } from "../Docs/DocBlock.rules.ts"
import { dualCall, dualForms, importsOf } from "../Docs/DocFacets.rules.ts"
import { docBlocksOf } from "../Docs/DocInstalled.rules.ts"
import type { DocPlace } from "./DocLaw.schema.ts"
import { memberAccess } from "./internal/schemaOperationsCode.ts"
import { preorder } from "./internal/tryCode.ts"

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
        return member.key === path[path.length - 1] && matches(member.object)(A.dropRight(path, 1))
      if (ts.isQualifiedName(node))
        return node.right.text === path[path.length - 1] && matches(node.left)(A.dropRight(path, 1))
      if (!ts.isIdentifier(node)) return false
      return identifierMatches({ node, path })
    }
  /** A name matches a path by what declares it: the path's one name itself, a namespace import, or an import. */
  const identifierMatches = ({
    node,
    path
  }: {
    readonly node: ts.Identifier
    readonly path: ReadonlyArray<string>
  }): boolean => {
    const declaration = declaredBy(node)
    if (declaration === undefined) return path.length === 1 && node.text === path[0]
    if (ts.isNamespaceImport(declaration))
      return A.isReadonlyArrayEmpty(path) && importedFrom(declaration.parent.parent)
    if (path.length !== 1) return false
    return importMatches({ declaration, name: path[0] })
  }
  /** A named or default import of the target's module, under the path's one name. */
  const importMatches = ({
    declaration,
    name
  }: {
    readonly declaration: ts.Declaration
    readonly name: string | undefined
  }): boolean => {
    if (ts.isImportSpecifier(declaration))
      return (
        (declaration.propertyName ?? declaration.name).text === name && importedFrom(declaration.parent.parent.parent)
      )
    return ts.isImportClause(declaration) && name === "default" && importedFrom(declaration.parent)
  }
  /** Whether a receiver is a variable or a parameter typed as the target. */
  const receiverIsTarget = (expression: ts.Expression): boolean => {
    const receiver = declaredBy(expression)
    if (receiver === undefined || !(ts.isVariableDeclaration(receiver) || ts.isParameter(receiver))) return false
    return (
      receiver.type !== undefined &&
      ts.isTypeReferenceNode(receiver.type) &&
      matches(receiver.type.typeName)(target.path)
    )
  }
  const callsTarget = (node: ts.Expression): boolean => {
    if (target.instanceMember === undefined) return matches(node)(target.path)
    const member = memberAccess(node)
    if (member === undefined || member.key !== target.instanceMember) return false
    return receiverIsTarget(member.object)
  }
  /** How many values a spread tuple of required elements gives, when it is one. */
  const tupleLength = (expression: ts.Expression): O.Option<number> => {
    const type = checker.getTypeAtLocation(expression)
    if (!checker.isTupleType(type) || !P.hasProperty(type, "target")) return O.none()
    const tuple = type.target
    if (
      !P.hasProperty(tuple, "elementFlags") ||
      !A.isArray(tuple.elementFlags) ||
      !A.every(tuple.elementFlags, (flag) => flag === ts.ElementFlags.Required)
    )
      return O.none()
    return O.some(tuple.elementFlags.length)
  }
  const knownArity = (args: ReadonlyArray<ts.Expression>): boolean => {
    let count = 0
    for (const arg of args) {
      if (!ts.isSpreadElement(arg)) {
        count += 1
        continue
      }
      const length = tupleLength(arg.expression)
      if (O.isNone(length)) return false
      count += length.value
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

/**
 * The shared and overload blocks of exported duals as read by the extractor.
 *
 * @category getters
 */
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

const blockOf = (node: ts.Node) => O.map(A.last(docBlocksOf(node)), readDoc)

/** A property written with a value in an object or a class: no other node can bind a member. */
type WrittenProperty = ts.PropertyAssignment | ts.ShorthandPropertyAssignment | ts.PropertyDeclaration

const isWrittenProperty = (node: ts.Node): node is WrittenProperty =>
  ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node) || ts.isPropertyDeclaration(node)

/** A node's children in visit order, its tokens left out: a token has no children and is no property. */
const branchesOf = (node: ts.Node): ReadonlyArray<ts.Node> => {
  const branches: Array<ts.Node> = []
  ts.forEachChild(node, (child) => {
    if (!ts.isToken(child)) branches.push(child)
  })
  return branches
}

// Many programs hold the same parsed file, and which properties it writes is a fact of its tree alone, so each tree is
// walked once. The key is the tree, never its path: one path can be parsed in two modes. Whether a property binds a
// dual depends on the files it imports, so that answer is kept by program and never here.
const writtenProperties = new WeakMap<ts.SourceFile, ReadonlyArray<WrittenProperty>>()

const propertiesIn = (source: ts.SourceFile): ReadonlyArray<WrittenProperty> => {
  const known = writtenProperties.get(source)
  if (known !== undefined) return known
  const found = A.fromIterable(Iterable.filter(preorder<ts.Node>([source], branchesOf), isWrittenProperty))
  writtenProperties.set(source, found)
  return found
}

const programBindings = new WeakMap<ts.Program, ReturnType<typeof memberBindings>>()

/** The name written for a property, when it is written as a word or in quotes. */
const writtenName = (name: ts.PropertyName): O.Option<string> =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) ? O.some(name.text) : O.none()

/** The name a member goes by; one written in brackets goes by its symbol's name. */
const declaredName = ({
  checker,
  name
}: {
  readonly checker: ts.TypeChecker
  readonly name: ts.PropertyName
}): string => O.getOrElse(writtenName(name), () => checker.getSymbolAtLocation(name)?.name ?? name.getText())

/**
 * The `dual` call a member is bound to by the properties written in the sources. What a written property binds is asked
 * of the compiler only once a member of its name is read, since the type an object is written for can be costly to
 * work out and most written properties bind no member that is read.
 */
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
  const objectDeclarations = (node: ts.PropertyAssignment | ts.ShorthandPropertyAssignment) => {
    if (!ts.isObjectLiteralExpression(node.parent)) return Iterable.empty()
    const name = node.name
    if (!ts.isIdentifier(name) && !ts.isStringLiteral(name)) return Iterable.empty()
    const call = readerFor(node.getSourceFile())(ts.isPropertyAssignment(node) ? node.initializer : node.name)
    return O.isSome(call)
      ? declared({ type: checker.getContextualType(node.parent), name: name.text, call: call.value })
      : Iterable.empty()
  }
  const classDeclarations = (node: ts.PropertyDeclaration) => {
    const name = node.name
    if (
      !ts.isIdentifier(name) ||
      !ts.isClassDeclaration(node.parent) ||
      O.exists(
        O.fromUndefinedOr(node.modifiers),
        A.some((modifier: ts.ModifierLike) => modifier.kind === ts.SyntaxKind.StaticKeyword)
      )
    )
      return Iterable.empty()
    const implementation = A.findFirst(
      node.parent.heritageClauses ?? [],
      (clause) => clause.token === ts.SyntaxKind.ImplementsKeyword
    )
    if (O.isNone(implementation)) return Iterable.empty()
    const call = readerFor(node.getSourceFile())(node.initializer)
    if (O.isNone(call)) return Iterable.empty()
    return Iterable.flatMap(implementation.value.types, (type) =>
      declared({ type: checker.getTypeAtLocation(type), name: name.text, call: call.value })
    )
  }
  const declarationsOf = (node: WrittenProperty): Iterable<readonly [ts.Declaration, ts.CallExpression]> =>
    ts.isPropertyDeclaration(node) ? classDeclarations(node) : objectDeclarations(node)
  const owned = Iterable.filter(
    sources,
    (source) => !source.isDeclarationFile && !Str.includes("/node_modules/")(source.fileName)
  )
  const written: Iterable<WrittenProperty> = Iterable.flatMap(owned, propertiesIn)
  const byName = MutableHashMap.empty<string, Array<WrittenProperty>>()
  for (const property of written) {
    const name = writtenName(property.name)
    if (O.isNone(name)) continue
    const named = MutableHashMap.get(byName, name.value)
    if (O.isSome(named)) named.value.push(property)
    else MutableHashMap.set(byName, name.value, [property])
  }
  const asked = MutableHashMap.empty<string, WeakMap<ts.Node, ts.CallExpression>>()
  const boundTo = (name: string): WeakMap<ts.Node, ts.CallExpression> =>
    asked.pipe(
      MutableHashMap.get(name),
      O.getOrElse(() => {
        const properties = byName.pipe(
          MutableHashMap.get(name),
          O.getOrElse(() => [])
        )
        const found = new WeakMap(Iterable.flatMap(properties, declarationsOf))
        MutableHashMap.set(asked, name, found)
        return found
      })
    )
  return (member: ts.PropertySignature | ts.MethodSignature): O.Option<ts.CallExpression> =>
    O.fromNullishOr(boundTo(declaredName({ checker, name: member.name })).get(member))
}

/**
 * The member-overload diagnostics for the shared and signature blocks of member duals, while their declaring program is open.
 *
 * @category getters
 */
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
  /** Whether a declaration is exported. */
  const isExported = (node: ts.Node): boolean =>
    ts.canHaveModifiers(node) && A.some(ts.getModifiers(node) ?? [], (m) => m.kind === ts.SyntaxKind.ExportKeyword)
  /** A namespace with a body of statements. */
  const isNamespaceBlock = (node: ts.Node): node is ts.ModuleDeclaration & { readonly body: ts.ModuleBlock } =>
    ts.isModuleDeclaration(node) && node.body !== undefined && ts.isModuleBlock(node.body)
  /** The name members are read under: `default` for a default export, else the declaration's own. */
  const ownerOf = (node: ts.ClassDeclaration | ts.InterfaceDeclaration): string | undefined =>
    A.some(ts.getModifiers(node) ?? [], (m) => m.kind === ts.SyntaxKind.DefaultKeyword) ? "default" : node.name?.text
  /** A static property that is private, protected or named privately, or a property that is not static. */
  const isHiddenProperty = (member: ts.ClassElement | ts.TypeElement): boolean =>
    ts.isPropertyDeclaration(member) &&
    (!A.some(member.modifiers ?? [], (m) => m.kind === ts.SyntaxKind.StaticKeyword) ||
      A.some(
        member.modifiers ?? [],
        (m) => m.kind === ts.SyntaxKind.PrivateKeyword || m.kind === ts.SyntaxKind.ProtectedKeyword
      ) ||
      ts.isPrivateIdentifier(member.name))
  /** A property or method signature, or a public static property: the members a dual can be. */
  const readsMember = (
    member: ts.ClassElement | ts.TypeElement
  ): member is ts.PropertySignature | ts.MethodSignature | ts.PropertyDeclaration =>
    (ts.isPropertySignature(member) || ts.isMethodSignature(member) || ts.isPropertyDeclaration(member)) &&
    !isHiddenProperty(member)
  /** The `dual` call a member is: a static property's initializer, or what a signature is bound to. */
  const dualOf = (member: ts.PropertySignature | ts.MethodSignature | ts.PropertyDeclaration) =>
    ts.isPropertyDeclaration(member) ? effectDual(member.initializer) : bindings(member)
  /** Whether a method's one JSDoc is its shared block: it names no data-first or data-last form. */
  const firstShared = ({
    member,
    docs
  }: {
    readonly member: ts.PropertySignature | ts.MethodSignature | ts.PropertyDeclaration
    readonly docs: ReadonlyArray<ts.JSDoc>
  }): boolean =>
    ts.isMethodSignature(member) && docs.length === 1 && !/data-(?:first|last)/i.test(docs[0]?.getText() ?? "")
  /** The member's shared block: its own, or for an overloaded method the JSDoc comment just before its last one. */
  const sharedBlock = ({
    member,
    docs,
    firstIsShared
  }: {
    readonly member: ts.PropertySignature | ts.MethodSignature | ts.PropertyDeclaration
    readonly docs: ReadonlyArray<ts.JSDoc>
    readonly firstIsShared: boolean
  }) =>
    ts.isMethodSignature(member) && !firstIsShared
      ? O.flatMap(A.last(docs), (signature) => {
          // TypeScript may expose only the last JSDoc on an overloaded method. The immediately preceding
          // leading comment is its shared block if that comment is also JSDoc.
          const preceding = A.filter(
            ts.getLeadingCommentRanges(source.text, member.getFullStart()) ?? [],
            (range) => range.end <= signature.getStart()
          )
          return O.flatMap(A.last(preceding), (range) => {
            const raw = Str.slice(range.pos, range.end)(source.text)
            return Str.startsWith("/**")(raw) ? O.some(readBlock(raw)) : O.none()
          })
        })
      : blockOf(member)
  /** Each call signature of a member with the form it has, and its own block. */
  const signatureBlocks = ({
    member,
    calls,
    call: dual,
    firstIsShared
  }: {
    readonly member: ts.PropertySignature | ts.MethodSignature | ts.PropertyDeclaration
    readonly calls: ReadonlyArray<ts.Signature>
    readonly call: ts.CallExpression
    readonly firstIsShared: boolean
  }): ReadonlyArray<SignatureBlock> => {
    const formOf = dualForms({ checker, call: dual })
    const classified = A.filterMap(
      calls,
      Filter.fromPredicateOption((call) => O.map(formOf(call), (form) => ({ call, form })))
    )
    return A.map(classified, ({ call, form }): SignatureBlock => {
      const declaration = call.getDeclaration()
      const block =
        firstIsShared && declaration === member ? O.none() : O.flatMap(O.fromNullishOr(declaration), blockOf)
      return {
        form,
        arity: call.getParameters().length,
        offset: declaration?.getSourceFile() === source ? declaration.getStart() : member.getStart(),
        lead: block.pipe(
          O.flatMap((b) => O.fromNullishOr(b.description.lead)),
          O.getOrNull
        ),
        examples: O.match(block, { onSome: (b) => b.examples, onNone: () => [] })
      }
    })
  }
  /** Each call signature a member declares is read for its own block. */
  const readSignatures = (calls: ReadonlyArray<ts.Signature>): void =>
    A.forEach(calls, (call) => {
      const declaration = call.getDeclaration()
      if (declaration !== undefined && ts.isCallSignatureDeclaration(declaration)) input.readSignature(declaration)
    })
  /** A member's name as written. */
  const memberName = (member: ts.PropertySignature | ts.MethodSignature | ts.PropertyDeclaration): string =>
    ts.isStringLiteralLike(member.name) ? member.name.text : member.name.getText()
  /** One member read as a dual: its shared block and each calling form's. */
  const memberPlaces =
    ({ namespace, owner }: { readonly namespace: ReadonlyArray<string>; readonly owner: string }) =>
    (member: ts.ClassElement | ts.TypeElement): ReadonlyArray<DocPlace.Encoded> => {
      if (!readsMember(member)) return []
      const name = memberName(member)
      const dual = dualOf(member)
      if (O.isNone(dual)) return []
      const calls = checker.getNonNullableType(checker.getTypeAtLocation(member.name)).getCallSignatures()
      if (ts.isMethodSignature(member) && calls[0]?.getDeclaration() !== member) return []
      const docs = A.filter(ts.getJSDocCommentsAndTags(member), ts.isJSDoc)
      const firstIsShared = firstShared({ member, docs })
      const shared = sharedBlock({ member, docs, firstIsShared })
      const signatures = signatureBlocks({ member, calls, call: dual.value, firstIsShared })
      readSignatures(calls)
      return checkDual({
        file,
        name,
        target: ts.isPropertyDeclaration(member)
          ? { moduleName, path: [...namespace, owner, name] }
          : { moduleName, path: [...namespace, owner], instanceMember: name },
        offset: member.getStart(),
        lead: shared.pipe(
          O.flatMap((b) => O.fromNullishOr(b.description.lead)),
          O.getOrNull
        ),
        signatures,
        requireForms: true
      })
    }
  const visit =
    (namespace: ReadonlyArray<string>) =>
    (node: ts.Node): ReadonlyArray<DocPlace.Encoded> => {
      if (!isExported(node)) return []
      if (isNamespaceBlock(node)) return A.flatMap(node.body.statements, visit(A.append(namespace, node.name.text)))
      if (!(ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node))) return []
      const owner = ownerOf(node)
      if (owner === undefined) return []
      const members: ReadonlyArray<ts.ClassElement | ts.TypeElement> = node.members
      return A.flatMap(members, memberPlaces({ namespace, owner }))
    }
  return A.map(A.flatMap(source.statements, visit([])), (place) => ({
    code: "member-overload",
    message: place.message,
    range: [place.offset, place.offset]
  }))
}
