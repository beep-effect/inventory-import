/**
 * What the generator reads from box-node-sdk's declaration files: each exported class, interface and type alias as a
 * declaration, the managers of `BoxClient`, and each manager method as an operation, or the reason it is left out.
 *
 * **Details**
 *
 * A class that extends another declaration is read with its base's fields written into it, since a generated struct
 * has no base. A method marked deprecated is left out, and so is one whose signature names a byte or event stream:
 * the streaming module wraps those by hand.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { ts } from "ts-morph"

import type { GeneratedField, GenerationState, LiteralValue, Rendered } from "./sdkSchema.ts"
import {
  docOf,
  fieldOf,
  keyText,
  literalValuesOf,
  namesStream,
  schemaForType,
  streamingSignature,
  typeNameText
} from "./sdkSchema.ts"

export type GeneratedDeclaration = Data.TaggedEnum<{
  readonly Struct: {
    readonly name: string
    readonly bases: ReadonlyArray<string>
    readonly fields: ReadonlyArray<GeneratedField>
    readonly description: O.Option<string>
  }
  readonly Alias: {
    readonly name: string
    readonly rendered: Rendered
    readonly description: O.Option<string>
  }
  readonly Kit: {
    readonly name: string
    readonly values: A.NonEmptyReadonlyArray<LiteralValue>
    readonly owner: O.Option<string>
  }
}>

/**
 * One declaration of the SDK as the generator writes it: a struct of fields, a list of literal values, or the schema
 * of any other type alias; with its constructors and matcher. A list read inside another declaration names that
 * declaration as its owner.
 *
 * @category models
 */
export const GeneratedDeclaration = Data.taggedEnum<GeneratedDeclaration>()

/**
 * One parameter of a manager method.
 *
 * @category models
 */
export interface MethodParameter {
  readonly name: string
  readonly optional: boolean
  readonly rendered: Rendered
}

/**
 * One manager method wrapped as a generated operation.
 *
 * @category models
 */
export interface ManagerMethod {
  readonly managerName: string
  readonly methodName: string
  readonly fullMethodName: string
  readonly parameters: ReadonlyArray<MethodParameter>
  readonly payloadName: string
  readonly successName: string
  readonly success: Rendered
}

export type MethodDisposition = Data.TaggedEnum<{
  readonly Generated: { readonly method: ManagerMethod }
  readonly Deprecated: { readonly name: string }
  readonly Skipped: { readonly name: string }
}>

/**
 * What the generator does with one manager method: wraps it, or leaves it out as deprecated or as naming a stream;
 * with its constructors and matcher.
 *
 * @category models
 */
export const MethodDisposition = Data.taggedEnum<MethodDisposition>()

/**
 * A manager of `BoxClient`: the property it is reached by and its class.
 *
 * @category models
 */
export interface ManagerProperty {
  readonly managerName: string
  readonly className: string
}

/** The names the SDK declares that are not data: its managers, authentication and network plumbing. */
const notData: ReadonlyArray<string> = ["Authentication", "NetworkSession", "FetchResponse"]

/**
 * Whether a declaration's name is one the generator leaves out.
 *
 * @category predicates
 */
export const leftOut = (name: string): boolean =>
  Str.endsWith("Manager")(name) || Str.endsWith("ManagerInput")(name) || A.contains(notData, name)

const isExported = (node: ts.Node): boolean =>
  ts.canHaveModifiers(node) &&
  pipe(
    O.fromUndefinedOr(ts.getModifiers(node)),
    O.exists(A.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword))
  )

/**
 * The name of an exported class, interface or type alias.
 *
 * @category reading
 */
export const exportedName = (statement: ts.Statement): O.Option<string> =>
  Match.value(statement).pipe(
    Match.when(ts.isInterfaceDeclaration, (declaration) => O.some(declaration.name.text)),
    Match.when(ts.isClassDeclaration, (declaration) =>
      O.fromUndefinedOr(declaration.name).pipe(O.map((name) => name.text))
    ),
    Match.when(ts.isTypeAliasDeclaration, (declaration) => O.some(declaration.name.text)),
    Match.orElse(() => O.none<string>()),
    O.filter(() => isExported(statement))
  )

/**
 * A source file of the SDK, parsed.
 *
 * @category reading
 */
export const sourceFileOf = Effect.fn("BoxGenerate.sourceFileOf")(function* (
  file: string
): Effect.fn.Return<ts.SourceFile, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const content = yield* fs.readFileString(file)
  return ts.createSourceFile(file, content, ts.ScriptTarget.Latest, true)
})

/**
 * Every declaration file under a folder of the SDK, sorted.
 *
 * @category reading
 */
export const declarationFiles = Effect.fn("BoxGenerate.declarationFiles")(function* (
  folder: string
): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const entries = yield* fs.readDirectory(folder, { recursive: true })
  return pipe(
    entries,
    A.filter(Str.endsWith(".d.ts")),
    A.map((entry) => `${folder}/${entry}`),
    A.sort(Order.String)
  )
})

const membersOf = (reading: {
  readonly members: ReadonlyArray<ts.ClassElement | ts.TypeElement>
  readonly state: GenerationState
}): ReadonlyArray<GeneratedField> =>
  A.getSomes(
    A.map(reading.members, (member) =>
      ts.isPropertyDeclaration(member) || ts.isPropertySignature(member)
        ? fieldOf({ node: member, state: reading.state })
        : O.none<GeneratedField>()
    )
  )

const basesOf = (reading: {
  readonly node: ts.ClassDeclaration
  readonly state: GenerationState
}): ReadonlyArray<string> =>
  O.fromUndefinedOr(reading.node.heritageClauses).pipe(
    O.map(A.flatMap((clause) => clause.types)),
    O.getOrElse(() => A.empty<ts.ExpressionWithTypeArguments>()),
    A.map((heritage) => heritage.expression.getText(reading.node.getSourceFile())),
    A.filter((candidate) => HashSet.has(reading.state.declarationNames, candidate))
  )

/** A part of an intersection the generator can write as fields: a declared name, or a type literal. */
const isFieldPart = (reading: { readonly node: ts.TypeNode; readonly state: GenerationState }): boolean =>
  ts.isTypeLiteralNode(reading.node) ||
  (ts.isTypeReferenceNode(reading.node) &&
    HashSet.has(reading.state.declarationNames, typeNameText(reading.node.typeName)))

/**
 * A type alias written as an intersection of declared names and type literals, read as a struct whose bases are the
 * names and whose own fields are the literals'.
 */
const intersectionStruct = (reading: {
  readonly name: string
  readonly node: ts.TypeAliasDeclaration
  readonly state: GenerationState
}): O.Option<GeneratedDeclaration> =>
  pipe(
    O.liftPredicate(ts.isIntersectionTypeNode)(reading.node.type),
    O.filter((intersection) =>
      A.every(intersection.types, (part) => isFieldPart({ node: part, state: reading.state }))
    ),
    O.map((intersection) =>
      GeneratedDeclaration.Struct({
        name: reading.name,
        bases: A.getSomes(
          A.map(intersection.types, (part) =>
            ts.isTypeReferenceNode(part) ? O.some(typeNameText(part.typeName)) : O.none<string>()
          )
        ),
        fields: A.flatMap(intersection.types, (part) =>
          ts.isTypeLiteralNode(part) ? membersOf({ members: part.members, state: reading.state }) : []
        ),
        description: docOf(reading.node)
      })
    )
  )

/**
 * One statement as a declaration, when it is an exported class, interface or type alias the generator keeps.
 *
 * **Details**
 *
 * A type alias written only of literals is a list of values; a long literal list met inside another declaration is
 * declared on its own and named for the declaration it is first read in.
 *
 * @category reading
 */
export const declarationOf = (reading: {
  readonly node: ts.Statement
  readonly state: GenerationState
}): O.Option<GeneratedDeclaration> =>
  pipe(
    exportedName(reading.node),
    O.filter((name) => !leftOut(name)),
    O.flatMap((name) => {
      MutableRef.set(reading.state.owner, name)
      return Match.value(reading.node).pipe(
        Match.when(ts.isInterfaceDeclaration, (node) =>
          O.some(
            GeneratedDeclaration.Struct({
              name,
              bases: [],
              fields: membersOf({ members: node.members, state: reading.state }),
              description: docOf(node)
            })
          )
        ),
        Match.when(ts.isClassDeclaration, (node) =>
          O.some(
            GeneratedDeclaration.Struct({
              name,
              bases: basesOf({ node, state: reading.state }),
              fields: membersOf({ members: node.members, state: reading.state }),
              description: docOf(node)
            })
          )
        ),
        Match.when(ts.isTypeAliasDeclaration, (node) =>
          O.match(literalValuesOf(node.type), {
            onSome: (values) => O.some(GeneratedDeclaration.Kit({ name, values, owner: O.none() })),
            onNone: () =>
              O.orElse(intersectionStruct({ name, node, state: reading.state }), () =>
                O.some(
                  GeneratedDeclaration.Alias({
                    name,
                    rendered: schemaForType({ node: node.type, state: reading.state }),
                    description: docOf(node)
                  })
                )
              )
          })
        ),
        Match.orElse(() => O.none<GeneratedDeclaration>())
      )
    })
  )

/** A struct's own fields after its base's, each own field replacing the base field of the same key. */
const overlaid = (fields: {
  readonly base: ReadonlyArray<GeneratedField>
  readonly own: ReadonlyArray<GeneratedField>
}): ReadonlyArray<GeneratedField> =>
  A.appendAll(
    A.filter(fields.base, (field) => !A.some(fields.own, (own) => own.key === field.key)),
    fields.own
  )

const noFields: ReadonlyArray<GeneratedField> = []

/** A struct's fields with every base's fields written in. */
const flattenedFields = (reading: {
  readonly declaration: GeneratedDeclaration
  readonly byName: HashMap.HashMap<string, GeneratedDeclaration>
}): ReadonlyArray<GeneratedField> =>
  GeneratedDeclaration.$match(reading.declaration, {
    Alias: () => A.empty<GeneratedField>(),
    Kit: () => A.empty<GeneratedField>(),
    Struct: (struct) =>
      overlaid({
        base: A.reduce(
          A.getSomes(A.map(struct.bases, (base) => HashMap.get(reading.byName, base))),
          noFields,
          (fields, base) =>
            overlaid({ base: fields, own: flattenedFields({ declaration: base, byName: reading.byName }) })
        ),
        own: struct.fields
      })
  })

/**
 * Every struct with its bases' fields written in, so no generated struct needs a base.
 *
 * @category transformations
 */
export const flattened = (declarations: ReadonlyArray<GeneratedDeclaration>): ReadonlyArray<GeneratedDeclaration> => {
  const byName = HashMap.fromIterable(A.map(declarations, (declaration) => [declaration.name, declaration] as const))
  return A.map(declarations, (declaration) =>
    GeneratedDeclaration.$match(declaration, {
      Alias: () => declaration,
      Kit: () => declaration,
      Struct: (struct) =>
        GeneratedDeclaration.Struct({
          name: struct.name,
          bases: [],
          fields: flattenedFields({ declaration, byName }),
          description: struct.description
        })
    })
  )
}

/**
 * The declarations a declaration refers to.
 *
 * @category reading
 */
export const referencesOf = (declaration: GeneratedDeclaration): ReadonlyArray<string> =>
  GeneratedDeclaration.$match(declaration, {
    Alias: (alias) => alias.rendered.refs,
    Kit: () => A.empty<string>(),
    Struct: (struct) => A.flatMap(struct.fields, (field) => field.rendered.refs)
  })

/**
 * The names reached from the roots, each name leading on to the names a reading gives it.
 *
 * @category reading
 */
export const reachedThrough = (reading: {
  readonly roots: ReadonlyArray<string>
  readonly next: (name: string) => ReadonlyArray<string>
}): HashSet.HashSet<string> => {
  const step = (visit: { readonly reached: HashSet.HashSet<string>; readonly name: string }): HashSet.HashSet<string> =>
    HashSet.has(visit.reached, visit.name)
      ? visit.reached
      : A.reduce(reading.next(visit.name), HashSet.add(visit.reached, visit.name), (reached, name) =>
          step({ reached, name })
        )
  return A.reduce(reading.roots, HashSet.empty<string>(), (reached, name) => step({ reached, name }))
}

/**
 * The names reached from the roots, following each declaration's references.
 *
 * @category reading
 */
export const reachedFrom = (reading: {
  readonly declarations: ReadonlyArray<GeneratedDeclaration>
  readonly roots: ReadonlyArray<string>
}): HashSet.HashSet<string> => {
  const byName = HashMap.fromIterable(
    A.map(reading.declarations, (declaration) => [declaration.name, declaration] as const)
  )
  return reachedThrough({
    roots: reading.roots,
    next: (name) => HashMap.get(byName, name).pipe(O.match({ onNone: A.empty<string>, onSome: referencesOf }))
  })
}

const managerOf = (member: ts.ClassElement): O.Option<ManagerProperty> =>
  pipe(
    O.liftPredicate(ts.isPropertyDeclaration)(member),
    O.filter((property) => ts.isIdentifier(property.name)),
    O.flatMap((property) =>
      pipe(
        O.fromUndefinedOr(property.type),
        O.filter(ts.isTypeReferenceNode),
        O.map((reference): ManagerProperty => ({
          className: typeNameText(reference.typeName),
          managerName: property.name.getText()
        }))
      )
    ),
    O.filter((property) => Str.endsWith("Manager")(property.className))
  )

/**
 * The managers `BoxClient` declares, sorted by property.
 *
 * @category reading
 */
export const managersOf = (client: ts.SourceFile): ReadonlyArray<ManagerProperty> =>
  pipe(
    A.findFirst(client.statements, ts.isClassDeclaration),
    O.filter((declaration) => O.contains(exportedName(declaration), "BoxClient")),
    O.match({
      onNone: () => A.empty<ManagerProperty>(),
      onSome: (declaration) => A.getSomes(A.map(declaration.members, managerOf))
    }),
    A.sort(Order.mapInput(Order.String, (property: ManagerProperty) => property.managerName))
  )

const isDeprecated = (member: ts.MethodDeclaration): boolean =>
  A.some(ts.getJSDocTags(member), (tag) => tag.tagName.text === "deprecated") ||
  Str.includes("@deprecated")(member.getFullText(member.getSourceFile()))

const capitalized = (name: string): string => Str.capitalize(name)

const parametersOf = (reading: {
  readonly node: ts.MethodDeclaration
  readonly state: GenerationState
}): ReadonlyArray<MethodParameter> =>
  A.map(reading.node.parameters, (parameter): MethodParameter => ({
    name: keyText(parameter.name.getText()),
    optional: P.isNotUndefined(parameter.questionToken),
    rendered: O.match(O.fromUndefinedOr(parameter.type), {
      onNone: () =>
        schemaForType({ node: ts.factory.createKeywordTypeNode(ts.SyntaxKind.UnknownKeyword), state: reading.state }),
      onSome: (type) => schemaForType({ node: type, state: reading.state })
    })
  }))

const signatureNamesStream = (reading: {
  readonly node: ts.MethodDeclaration
  readonly returns: ts.TypeNode
  readonly state: GenerationState
}): boolean =>
  streamingSignature.test(reading.returns.getText()) ||
  namesStream({ node: reading.returns, state: reading.state }) ||
  A.some(reading.node.parameters, (parameter) =>
    O.exists(
      O.fromUndefinedOr(parameter.type),
      (type) => streamingSignature.test(type.getText()) || namesStream({ node: type, state: reading.state })
    )
  )

/**
 * What the generator does with one method of a manager.
 *
 * @category reading
 */
export const dispositionOf = (reading: {
  readonly manager: ManagerProperty
  readonly node: ts.MethodDeclaration
  readonly state: GenerationState
}): MethodDisposition => {
  const methodName = reading.node.name.getText()
  const fullMethodName = `${reading.manager.managerName}.${methodName}`
  if (isDeprecated(reading.node)) return MethodDisposition.Deprecated({ name: fullMethodName })
  return O.match(O.fromUndefinedOr(reading.node.type), {
    onNone: () => MethodDisposition.Skipped({ name: fullMethodName }),
    onSome: (returns) => {
      if (signatureNamesStream({ node: reading.node, returns, state: reading.state })) {
        return MethodDisposition.Skipped({ name: fullMethodName })
      }
      const operationName = `${capitalized(reading.manager.managerName)}${capitalized(methodName)}`
      MutableRef.set(reading.state.owner, `${operationName}Payload`)
      const parameters = parametersOf(reading)
      MutableRef.set(reading.state.owner, `${operationName}Success`)
      const success = schemaForType({ node: returns, state: reading.state })
      return MethodDisposition.Generated({
        method: {
          managerName: reading.manager.managerName,
          methodName,
          fullMethodName,
          parameters,
          payloadName: `${operationName}Payload`,
          successName: `${operationName}Success`,
          success
        }
      })
    }
  })
}

/**
 * Each method of a manager's class, and what the generator does with it.
 *
 * @category reading
 */
export const methodsOf = (reading: {
  readonly manager: ManagerProperty
  readonly file: ts.SourceFile
  readonly state: GenerationState
}): ReadonlyArray<MethodDisposition> =>
  pipe(
    A.findFirst(
      reading.file.statements,
      (statement): statement is ts.ClassDeclaration =>
        ts.isClassDeclaration(statement) && O.contains(exportedName(statement), reading.manager.className)
    ),
    O.match({
      onNone: () => A.empty<MethodDisposition>(),
      onSome: (declaration) =>
        A.getSomes(
          A.map(declaration.members, (member) =>
            pipe(
              O.liftPredicate(ts.isMethodDeclaration)(member),
              O.filter((method) => ts.isIdentifier(method.name)),
              O.map((node) => dispositionOf({ manager: reading.manager, node, state: reading.state }))
            )
          )
        )
    })
  )

const valueMember = (reading: { readonly node: ts.Node; readonly alias: string }): O.Option<string> =>
  ts.isPropertyAccessExpression(reading.node) &&
  ts.isIdentifier(reading.node.expression) &&
  reading.node.expression.text === reading.alias
    ? O.some(reading.node.name.text)
    : O.none()

const typeMember = (reading: { readonly node: ts.Node; readonly alias: string }): O.Option<string> =>
  ts.isQualifiedName(reading.node) && ts.isIdentifier(reading.node.left) && reading.node.left.text === reading.alias
    ? O.some(reading.node.right.text)
    : O.none()

const membersRead = (reading: { readonly node: ts.Node; readonly alias: string }): ReadonlyArray<string> =>
  A.appendAll(
    A.appendAll(O.toArray(valueMember(reading)), O.toArray(typeMember(reading))),
    A.flatMap(reading.node.getChildren(), (child) => membersRead({ node: child, alias: reading.alias }))
  )

/** Whether an import names a generated models module. */
const importsModels = (statement: ts.Statement): statement is ts.ImportDeclaration =>
  ts.isImportDeclaration(statement) &&
  ts.isStringLiteral(statement.moduleSpecifier) &&
  Str.includes("generated/BoxModels")(statement.moduleSpecifier.text)

/** The names one import of a generated models module reads, through a namespace or by name. */
const importRead = (reading: {
  readonly file: ts.SourceFile
  readonly statement: ts.ImportDeclaration
}): ReadonlyArray<string> =>
  O.fromUndefinedOr(reading.statement.importClause).pipe(
    O.flatMap((clause) => O.fromUndefinedOr(clause.namedBindings)),
    O.match({
      onNone: () => A.empty<string>(),
      onSome: (bindings) =>
        ts.isNamespaceImport(bindings)
          ? membersRead({ node: reading.file, alias: bindings.name.text })
          : A.map(bindings.elements, (element) =>
              O.fromUndefinedOr(element.propertyName).pipe(
                O.match({ onNone: () => element.name.text, onSome: (property) => property.text })
              )
            )
    })
  )

/**
 * The names a hand-written module reads from the generated models modules, through a namespace or by name.
 *
 * @category reading
 */
export const modelsRead = (file: ts.SourceFile): ReadonlyArray<string> =>
  pipe(
    file.statements,
    A.filter(importsModels),
    A.flatMap((statement) => importRead({ file, statement }))
  )
