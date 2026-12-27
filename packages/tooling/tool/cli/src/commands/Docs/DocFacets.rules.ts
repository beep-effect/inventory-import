/**
 * The repository's additions to a record of the documentation model, each read from the syntax tree and the
 * type-checker, never by importing the module it documents: the kind of the file, the form of the declaration, the
 * role the form decides, the overloads of a dual with their own blocks, and the annotation of a schema or a block.
 *
 * **Details**
 *
 * - The kind is the ending of the file's name when the registry of kinds knows it, and `module` for a file named for
 *   its module, with no ending; an ending the registry does not know gives none.
 * - The form is the declaration's syntax: a `class`, a `function`, a `type`, an `interface` or a `namespace` as
 *   written. A value made with Effect's `dual` is a `dual`, including one passed on by a binding or default export.
 *   A const whose type is a schema is a `schema`, one that can be called is a `function`, and any other is a
 *   `constant`. A name passed on by `export { … }` takes the form of the declaration it names.
 * - The role is generated where the declaration decides it, and then it wins over a written `@category`: a schema, a
 *   schema class, a block class of the domain kit and an interface are `models`, a `…Shape` interface `services`; a
 *   `TaggedError` class and a `Domain.Rejection` are `errors`; a `Context.Service`, a `Context.Reference`, a
 *   `Domain.RequestContext` and an `RpcMiddleware.Service` are `services`; a value typed `Layer.Layer`, made by a
 *   `Layer` function or by `.toLayer(…)` is `layers`; a `const` typed with the domain kit's `Rule`, `Asked`, `Sometimes` or
 *   `Invariant` is `properties`; a `Command.make` is `programs` and a `Metric` instrument `constants`. Other type aliases, functions and duals
 *   have their role written.
 * - A dual's overloads are its call signatures: one whose parameters reach the dual's arity is data-first, and the
 *   others are data-last; with no arity written, one that answers a function is data-last. A dual whose signatures do
 *   not give one of each is published as a function and the overload law reports the missing form.
 * - A schema's annotation is read from the expression that makes it, outermost last, so a later annotation's field
 *   wins as it does at run time: a composer's `annotate` or `named` call, an `.annotate(…)` or
 *   `S.annotate(…)` given one record, the argument a schema class takes after its fields (second for `Class`, `Error`
 *   and a `Model.Class`, third for `TaggedClass` and `TaggedError`), and the third argument of a block of the domain kit; each of
 *   the last two is a record or a composer's call. An argument in any other place, such as a class's fields or the key
 *   of `.annotate(key, value)`, is not an annotation, and a record that writes none of the fields gives none. A field
 *   written as a literal is read; one written as a name or a call is not. An ontology pointer is a spread of
 *   `aboutClass`, `aboutProperty`, `aboutScheme` or `aboutPath`, its argument as written. The annotation of a struct's
 *   field, `annotateKey`, is the field's and not the schema's.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { ts } from "ts-morph"

import type {
  DocAbout,
  DocAnnotations,
  DocCategory,
  DocForm,
  DocModuleKind,
  DocOverload,
  DocOverloadForm
} from "@beep/doc-model/DocModel.schema"
import { KindEnding } from "@beep/doc-model/KindEnding.schema"

import { endingOf } from "../Laws/Kinds.schema.ts"
import { readScopedBlock } from "./DocBlock.rules.ts"
import type { ValueForm } from "./DocForm.rules.ts"
import { formOfType, madeForm } from "./DocForm.rules.ts"
import { docBlocksOf } from "./DocInstalled.rules.ts"

/**
 * The kind of a file from its name: its ending when the registry of kinds knows it, `module` when it has no ending,
 * and none for an ending the registry does not know.
 *
 * @category getters
 */
export const kindOfFile = (file: string): O.Option<DocModuleKind.Encoded> =>
  O.match(endingOf(file), {
    onNone: () => O.some("module" as const),
    onSome: (ending) => O.liftPredicate(ending, KindEnding.is)
  })

// What a local name of a file is bound to by an import: the module, and the name it imports (none for a namespace).
interface Imported {
  readonly module: string
  readonly name: O.Option<string>
}

/**
 * The names a file binds by its imports, each to the module and the name it imports.
 *
 * @category models
 */
export type Imports = MutableHashMap.MutableHashMap<string, Imported>

/**
 * The names a file binds by its imports: a default import to its module and the name `default`, a namespace import to its module, a named import to its module and the name
 * it imports.
 *
 * @category getters
 */
export const importsOf = (sourceFile: ts.SourceFile): Imports =>
  MutableHashMap.fromIterable(
    Iterable.flatMap(sourceFile.statements, (statement): ReadonlyArray<readonly [string, Imported]> => {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) return []
      const module = statement.moduleSpecifier.text
      const clause = statement.importClause
      if (clause === undefined) return []
      const defaultImport: ReadonlyArray<readonly [string, Imported]> =
        clause.name === undefined ? [] : [Tuple.make(clause.name.text, { module, name: O.some("default") })]
      const bindings = clause.namedBindings
      if (bindings === undefined) return defaultImport
      if (ts.isNamespaceImport(bindings)) {
        return A.append(defaultImport, Tuple.make(bindings.name.text, { module, name: O.none() }))
      }
      return A.appendAll(
        defaultImport,
        A.map(bindings.elements, (element) =>
          Tuple.make(element.name.text, { module, name: O.some((element.propertyName ?? element.name).text) })
        )
      )
    })
  )

// A name read through the file's imports: the module and the name it exports.
interface Head {
  readonly module: string
  readonly name: string
}

const unwrapped = (expression: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(expression) ||
  ts.isAsExpression(expression) ||
  ts.isSatisfiesExpression(expression) ||
  ts.isNonNullExpression(expression) ||
  ts.isExpressionWithTypeArguments(expression)
    ? unwrapped(expression.expression)
    : expression

// A name or a namespace's member, read through the file's imports.
const importedName =
  (imports: Imports) =>
  (expression: ts.Expression): O.Option<Head> => {
    const node = unwrapped(expression)
    if (ts.isIdentifier(node)) {
      return imports.pipe(
        MutableHashMap.get(node.text),
        O.flatMap((imported) => O.map(imported.name, (name) => ({ module: imported.module, name })))
      )
    }
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
      const member = node.name.text
      return imports.pipe(
        MutableHashMap.get(node.expression.text),
        O.flatMap((imported) =>
          O.isNone(imported.name) ? O.some({ module: imported.module, name: member }) : O.none()
        )
      )
    }
    return O.none()
  }

// The function a chain of calls starts from: `Layer.effect` of `Layer.effect(…).pipe(…)`, `S.Opaque` of
// `S.Opaque<X>()(…)`, read through the file's imports.
const chainHead =
  (imports: Imports) =>
  (expression: ts.Expression): O.Option<Head> => {
    const node = unwrapped(expression)
    if (ts.isCallExpression(node)) return chainHead(imports)(node.expression)
    if (ts.isPropertyAccessExpression(node) && !ts.isIdentifier(unwrapped(node.expression))) {
      return chainHead(imports)(node.expression)
    }
    if (ts.isTaggedTemplateExpression(node)) return chainHead(imports)(node.tag)
    return importedName(imports)(node)
  }

// The names of the methods a chain of calls calls, outermost first: `pipe` and `toLayer` of `X.toLayer(…).pipe(…)`.
const chainMethods = (expression: ts.Expression): ReadonlyArray<string> => {
  const node = unwrapped(expression)
  if (ts.isCallExpression(node)) {
    const callee = unwrapped(node.expression)
    return ts.isPropertyAccessExpression(callee)
      ? [callee.name.text, ...chainMethods(callee.expression)]
      : chainMethods(callee)
  }
  if (ts.isPropertyAccessExpression(node)) return chainMethods(node.expression)
  return A.empty<string>()
}

const isModule =
  (module: string) =>
  (head: Head): boolean =>
    head.module === module

const fromDomainKit = (head: Head): boolean =>
  head.module === "@alchemy.run/domain" || Str.startsWith("@alchemy.run/domain/")(head.module)

const fromCliCommand = (head: Head): boolean => Str.endsWith("cli/Command")(head.module) && head.name === "make"

const errorClasses: ReadonlyArray<string> = ["TaggedErrorClass", "ErrorClass", "TaggedError", "Error"]

// What a class's base says it is, the first rule that matches its head deciding.
const domainKitRoles: R.ReadonlyRecord<string, DocCategory.Encoded> = {
  Rejection: "errors",
  RequestContext: "services"
}
const headRoles: ReadonlyArray<{
  readonly matches: (head: Head) => boolean
  readonly role: (head: Head) => DocCategory.Encoded
}> = [
  {
    matches: fromDomainKit,
    role: (head) => O.getOrElse(R.get(domainKitRoles, head.name), (): DocCategory.Encoded => "models")
  },
  {
    matches: (head) => isModule("effect/Context")(head) && (head.name === "Service" || head.name === "Reference"),
    role: () => "services"
  },
  { matches: (head) => Str.endsWith("RpcMiddleware")(head.module) && head.name === "Service", role: () => "services" },
  {
    matches: isModule("effect/Schema"),
    role: (head) => (A.contains(errorClasses, head.name) ? "errors" : "models")
  },
  { matches: (head) => isModule("effect/Data")(head) && A.contains(errorClasses, head.name), role: () => "errors" }
]

const propertyTypes: ReadonlyArray<string> = ["Rule", "Asked", "Sometimes", "Invariant"]

// The role a class's heritage decides.
const classRole =
  (imports: Imports) =>
  (heritage: O.Option<ts.Expression>): O.Option<DocCategory.Encoded> =>
    heritage.pipe(
      O.flatMap(chainHead(imports)),
      O.flatMap((head) => A.findFirst(headRoles, (rule) => rule.matches(head)).pipe(O.map((rule) => rule.role(head))))
    )

// The last name of a type reference: `Layer` of `Layer.Layer<A>`, `Rule` of `Rule`.
const typeReferenceName = (
  type: ts.TypeNode
): O.Option<{ readonly name: string; readonly qualifier: O.Option<string> }> => {
  if (!ts.isTypeReferenceNode(type)) return O.none()
  const name = type.typeName
  if (ts.isIdentifier(name)) return O.some({ name: name.text, qualifier: O.none() })
  return O.some({
    name: name.right.text,
    qualifier: ts.isIdentifier(name.left) ? O.some(name.left.text) : O.none()
  })
}

const isLayerType =
  (imports: Imports) =>
  (type: ts.TypeNode): boolean =>
    O.exists(typeReferenceName(type), (reference) =>
      O.match(reference.qualifier, {
        onNone: () =>
          imports.pipe(
            MutableHashMap.get(reference.name),
            O.exists(
              (imported) => imported.module === "effect/Layer" && O.exists(imported.name, (name) => name === "Layer")
            )
          ),
        onSome: (qualifier) =>
          reference.name === "Layer" &&
          imports.pipe(
            MutableHashMap.get(qualifier),
            O.exists((imported) => imported.module === "effect/Layer" && O.isNone(imported.name))
          )
      })
    )

const isPropertyType =
  (checker: ts.TypeChecker) =>
  (type: ts.TypeNode): boolean => {
    if (!ts.isTypeReferenceNode(type)) return false
    const symbol = checker.getSymbolAtLocation(type.typeName)
    if (symbol === undefined) return false
    const target = (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol
    return (
      A.contains(propertyTypes, target.getName()) &&
      A.some(target.declarations ?? [], (declaration) =>
        /\/node_modules\/@alchemy\.run\/domain\/(?!.*\/node_modules\/)/.test(declaration.getSourceFile().fileName)
      )
    )
  }

// The role a `const` decides by its type or the call that makes it.
const constRole =
  ({ imports, checker }: FacetContext) =>
  (declaration: ts.VariableDeclaration): O.Option<DocCategory.Encoded> => {
    const type = O.fromNullishOr(declaration.type)
    if (O.exists(type, isLayerType(imports))) return O.some("layers")
    if (O.exists(type, isPropertyType(checker))) return O.some("properties")
    return O.flatMap(O.fromNullishOr(declaration.initializer), (initializer): O.Option<DocCategory.Encoded> => {
      if (A.contains(chainMethods(initializer), "toLayer")) return O.some("layers")
      return O.flatMap(chainHead(imports)(initializer), (head): O.Option<DocCategory.Encoded> => {
        if (isModule("effect/Layer")(head)) return O.some("layers")
        if (isModule("effect/Metric")(head)) return O.some("constants")
        if (fromCliCommand(head)) return O.some("programs")
        return O.none()
      })
    })
  }

const isAlias = (symbol: ts.Symbol | undefined): symbol is ts.Symbol =>
  symbol !== undefined && (symbol.flags & ts.SymbolFlags.Alias) !== 0

// The declaration of the value an identifier names, through an import's alias and a shorthand property.
const valueDeclared = ({
  checker,
  node
}: {
  readonly checker: ts.TypeChecker
  readonly node: ts.Identifier
}): ts.Declaration | undefined => {
  const symbol = ts.isShorthandPropertyAssignment(node.parent)
    ? checker.getShorthandAssignmentValueSymbol(node.parent)
    : checker.getSymbolAtLocation(node)
  return (isAlias(symbol) ? checker.getAliasedSymbol(symbol) : symbol)?.valueDeclaration
}

// The `const` an identifier names, through an import's alias, when it has an initializer not yet followed.
const constNamed = (input: {
  readonly checker: ts.TypeChecker
  readonly node: ts.Identifier
  readonly seen: ReadonlyArray<ts.VariableDeclaration>
}): O.Option<{ readonly declaration: ts.VariableDeclaration; readonly initializer: ts.Expression }> => {
  const declaration = valueDeclared(input)
  if (declaration === undefined || !ts.isVariableDeclaration(declaration)) return O.none()
  const isConst =
    ts.isVariableDeclarationList(declaration.parent) && (declaration.parent.flags & ts.NodeFlags.Const) !== 0
  const initializer = declaration.initializer
  return isConst && initializer !== undefined && !A.contains(input.seen, declaration)
    ? O.some({ declaration, initializer })
    : O.none()
}

// The expression as a call of `dual` from `effect/Function` whose callee is an imported binding.
const dualCallOf = (input: {
  readonly checker: ts.TypeChecker
  readonly imports: Imports
  readonly node: ts.Expression
}): O.Option<ts.CallExpression> => {
  const { node } = input
  if (!ts.isCallExpression(node)) return O.none()
  const named = O.exists(
    importedName(input.imports)(node.expression),
    (head) => head.name === "dual" && head.module === "effect/Function"
  )
  if (!named) return O.none()
  const callee = unwrapped(node.expression)
  const name = ts.isPropertyAccessExpression(callee) ? unwrapped(callee.expression) : callee
  return isAlias(input.checker.getSymbolAtLocation(name)) ? O.some(node) : O.none()
}

/**
 * Finds the Effect dual call that supplies a value, directly or through immutable bindings.
 *
 * @category getters
 */
export const dualCall = ({ imports, checker }: FacetContext) => {
  const read = (input: {
    readonly expression: ts.Expression
    readonly imports: Imports
    readonly seen: ReadonlyArray<ts.VariableDeclaration>
  }): O.Option<ts.CallExpression> => {
    const node = unwrapped(input.expression)
    if (ts.isIdentifier(node))
      return O.flatMap(constNamed({ checker, node, seen: input.seen }), ({ declaration, initializer }) =>
        read({
          expression: initializer,
          imports: importsOf(declaration.getSourceFile()),
          seen: A.append(input.seen, declaration)
        })
      )
    return dualCallOf({ checker, imports: input.imports, node })
  }
  return (expression: ts.Expression | undefined): O.Option<ts.CallExpression> =>
    O.flatMap(O.fromNullishOr(expression), (expression) => read({ expression, imports, seen: [] }))
}

/**
 * What the facets of a declaration are read with: its file's imports and the type of the value it declares, when it
 * declares one.
 *
 * @category models
 */
export interface FacetContext {
  readonly imports: Imports
  readonly checker: ts.TypeChecker
}

/**
 * The form of a declaration and the role it decides, when it decides one.
 *
 * @category models
 */
export interface DeclarationFacets {
  readonly form: DocForm.Encoded
  readonly role: O.Option<DocCategory.Encoded>
}

// The form of the value a name declares, from its type.
const valueForm =
  (checker: ts.TypeChecker) =>
  (name: ts.Node): O.Option<ValueForm> =>
    O.map(O.fromNullishOr(checker.getSymbolAtLocation(name)), (symbol) =>
      formOfType(checker.getTypeOfSymbolAtLocation(symbol, name))
    )

type FacetReader = (context: FacetContext) => (declaration: ts.Node) => O.Option<DeclarationFacets>

// A class decides its role by what it extends, or models when its value is a schema.
const classFacets: FacetReader = (context) => (declaration) => {
  if (!ts.isClassDeclaration(declaration)) return O.none()
  const heritage = A.findFirst(
    declaration.heritageClauses ?? [],
    (clause) => clause.token === ts.SyntaxKind.ExtendsKeyword
  )
  const base = O.flatMap(heritage, (clause) => O.map(A.head(clause.types), (type) => type.expression))
  const role = base.pipe(
    classRole(context.imports),
    O.orElse(() =>
      base.pipe(
        O.flatMap(madeForm(context.checker)),
        O.orElse(() => O.flatMap(O.fromNullishOr(declaration.name), valueForm(context.checker))),
        O.filter((form) => form === "Schema"),
        O.as("models" as const)
      )
    )
  )
  return O.some({ form: "Class", role })
}

// A `const` is a dual by the call that makes it, a schema or a function by what makes it or by its type, and otherwise
// a constant.
const constFacets: FacetReader = (context) => (declaration) => {
  if (!ts.isVariableDeclaration(declaration)) return O.none()
  const { imports, checker } = context
  const role = constRole(context)(declaration)
  if (O.isSome(dualCall({ imports, checker })(declaration.initializer))) return O.some({ form: "Dual", role })
  const made = declaration.type === undefined ? O.fromNullishOr(declaration.initializer) : O.none()
  const form = made.pipe(
    O.flatMap(madeForm(checker)),
    O.orElse(() => valueForm(checker)(declaration.name)),
    O.getOrElse(() => "Constant" as const)
  )
  return O.some({ form, role: form === "Schema" ? O.orElse(role, () => O.some("models")) : role })
}

// A function, an interface and a namespace, whose syntax alone says their form and role.
const syntaxFacets: FacetReader = () => (declaration) => {
  if (ts.isFunctionDeclaration(declaration)) return O.some({ form: "Function", role: O.none() })
  if (ts.isInterfaceDeclaration(declaration))
    return O.some({
      form: "Interface",
      role: O.some(Str.endsWith("Shape")(declaration.name.text) ? "services" : "models")
    })
  if (ts.isModuleDeclaration(declaration)) return O.some({ form: "Namespace", role: O.none() })
  return O.none()
}

// A type alias, whose role is layers when it names a `Layer.Layer`, and an export assignment of a dual.
const aliasFacets: FacetReader = (context) => (declaration) => {
  if (ts.isTypeAliasDeclaration(declaration))
    return O.some({ form: "Type", role: isLayerType(context.imports)(declaration.type) ? O.some("layers") : O.none() })
  if (!ts.isExportAssignment(declaration)) return O.none()
  return O.map(dualCall(context)(declaration.expression), (): DeclarationFacets => ({ form: "Dual", role: O.none() }))
}

const facetReaders: ReadonlyArray<FacetReader> = [classFacets, syntaxFacets, aliasFacets, constFacets]

/**
 * The form of a declaration and the role it decides: a class by its heritage, an interface and a namespace by their
 * syntax, a `const` by its type or the call that makes it; a type alias, a function and a dual decide no role, but a
 * type alias of `Layer.Layer`.
 *
 * @category getters
 */
export const facetsOf =
  (context: FacetContext) =>
  (declaration: ts.Node): O.Option<DeclarationFacets> =>
    A.findFirst(facetReaders, (read): O.Option<DeclarationFacets> => read(context)(declaration))

const signatureFlags = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseSingleQuotesForStringLiteralType

/**
 * One call signature printed as a `declare function` line, as the checker prints it, with an import's path taken out
 * and the repository's root written `./`.
 *
 * @category formatting
 */
export const printSignature =
  (input: { readonly checker: ts.TypeChecker; readonly root: string }) =>
  (named: { readonly name: string; readonly node: ts.Node }) =>
  (signature: ts.Signature): string => {
    const printed = input.checker.signatureToString(signature, named.node, signatureFlags, ts.SignatureKind.Call)
    const shown = Str.replaceAll(`${input.root}/`, "./")(Str.replace(/import\((?:"[^"]+"|'[^']+')\)\./g, "")(printed))
    return `declare function ${named.name}${shown}`
  }

/**
 * Classifies a confirmed dual's signatures using the arity of its call and implementation.
 *
 * @category getters
 */
export const dualForms = ({
  checker,
  call
}: {
  readonly checker: ts.TypeChecker
  readonly call: ts.CallExpression
}) => {
  const [arity, body] = call.arguments
  const count =
    arity !== undefined && ts.isNumericLiteral(arity)
      ? O.some(Number(arity.text))
      : O.map(
          A.head(body === undefined ? [] : checker.getTypeAtLocation(body).getCallSignatures()),
          (signature) => signature.getParameters().length
        )
  return (signature: ts.Signature): O.Option<DocOverloadForm.Encoded> => {
    const callable = A.isReadonlyArrayNonEmpty(signature.getReturnType().getCallSignatures())
    return O.match(count, {
      onNone: () => O.some(callable ? "DataLast" : "DataFirst"),
      onSome: (n) =>
        signature.getParameters().length >= n
          ? O.some("DataFirst")
          : callable && signature.getParameters().length === n - 1
            ? O.some("DataLast")
            : O.none()
    })
  }
}

// The doc block a node carries: the last block before it.
const ownBlock = (node: ts.Node): O.Option<ts.JSDoc> => A.last(docBlocksOf(node))

/**
 * The overloads of a dual: each call signature of its type with its form, its text and its own block's lead and
 * examples. The caller reports an absent calling form before deciding how to publish the signatures.
 *
 * @category getters
 */
export const overloadsOf =
  (input: {
    readonly checker: ts.TypeChecker
    readonly root: string
    readonly readSignature?: (node: ts.Node) => void
  }) =>
  (dual: {
    readonly name: string
    readonly nameNode: ts.Node
    readonly file: ts.SourceFile
    readonly call: ts.CallExpression
    readonly range: readonly [number, number]
  }): ReadonlyArray<DocOverload.Encoded> => {
    const signatures = input.checker.getTypeAtLocation(dual.nameNode).getCallSignatures()
    const formOf = dualForms({ checker: input.checker, call: dual.call })
    const print = printSignature(input)({ name: dual.name, node: dual.nameNode })
    const classified = A.filterMap(
      signatures,
      Filter.fromPredicateOption((signature) => O.map(formOf(signature), (form) => ({ signature, form })))
    )
    return A.map(classified, ({ signature, form }, index): DocOverload.Encoded => {
      const declaration = O.fromNullishOr(signature.getDeclaration())
      if (O.isSome(declaration)) input.readSignature?.(declaration.value)
      const block = declaration.pipe(
        O.flatMap(ownBlock),
        O.map((doc) =>
          readScopedBlock({ raw: Str.slice(doc.pos, doc.end)(doc.getSourceFile().text), doc, moduleHeader: false })
        )
      )
      const here = O.filter(declaration, (node) => node.getSourceFile() === dual.file)
      return {
        index,
        form,
        signature: print(signature),
        lead: block.pipe(
          O.flatMap((read) => O.fromNullishOr(read.description.lead)),
          O.getOrNull
        ),
        examples: O.match(block, { onNone: () => [], onSome: (read) => read.examples }),
        range: O.match(here, {
          onNone: () => dual.range,
          onSome: (node): readonly [number, number] => [node.getStart(), node.getEnd()]
        })
      }
    })
  }

// The annotation fields one record of the source writes; a field it does not write is none.
interface Written {
  readonly identifier: O.Option<string>
  readonly title: O.Option<string>
  readonly description: O.Option<string>
  readonly examples: O.Option<ReadonlyArray<string>>
  readonly default: O.Option<string>
  readonly about: O.Option<DocAbout.Encoded>
}

const nothingWritten: Written = {
  identifier: O.none(),
  title: O.none(),
  description: O.none(),
  examples: O.none(),
  default: O.none(),
  about: O.none()
}

const collapsed = (text: string): string => Str.trim(Str.replace(/\s+/g, " ")(text))

// A string written as a literal: a quoted string, a template with no substitution, or literals joined with `+`.
const literalText = (expression: ts.Expression): O.Option<string> => {
  const node = unwrapped(expression)
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return O.some(node.text)
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    return O.flatMap(literalText(node.left), (left) => O.map(literalText(node.right), (right) => `${left}${right}`))
  }
  return O.none()
}

const aboutHelpers: ReadonlyArray<readonly [string, DocAbout.Encoded["via"]]> = [
  ["aboutClass", "Class"],
  ["aboutProperty", "Property"],
  ["aboutScheme", "Scheme"],
  ["aboutPath", "Path"]
]

// An ontology pointer written as a call of one of its helpers: the helper and its argument as written.
const aboutOf = (expression: ts.Expression): O.Option<DocAbout.Encoded> => {
  const node = unwrapped(expression)
  if (!ts.isCallExpression(node) || !ts.isIdentifier(node.expression)) return O.none()
  const helper = node.expression.text
  return O.flatMap(
    A.findFirst(aboutHelpers, ([name]) => name === helper),
    ([, via]) =>
      O.flatMap(A.head(node.arguments), (argument) =>
        literalText(argument).pipe(
          O.getOrElse(() => collapsed(argument.getText())),
          O.liftPredicate(Str.isNonEmpty),
          O.map((term) => ({ via, term }))
        )
      )
  )
}

const propertyName = (name: ts.PropertyName): O.Option<string> =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) ? O.some(name.text) : O.none()

// The examples an array literal lists, each collapsed to one line; none when the value is not an array literal.
const examplesIn = (value: ts.Expression): O.Option<ReadonlyArray<string>> => {
  const node = unwrapped(value)
  return ts.isArrayLiteralExpression(node)
    ? O.some(
        A.filter(
          A.map(node.elements, (element) => collapsed(element.getText())),
          Str.isNonEmpty
        )
      )
    : O.none()
}

// One field of an annotation's object literal, by its name, and the record written so far.
interface FieldWrite<Name extends string> {
  readonly written: Written
  readonly name: Name
  readonly value: ts.Expression
}

// A text field written over the record so far when its literal is not empty.
const withText = ({ written, name, value }: FieldWrite<"identifier" | "title" | "description">): Written => {
  const text = O.filter(literalText(value), Str.isNonEmpty)
  return O.isSome(text) ? { ...written, [name]: text } : written
}

// One annotation field, found by its name, written over the record so far; a field the reader does not know is ignored.
const withField = ({ written, name, value }: FieldWrite<string>): Written => {
  if (name === "identifier" || name === "title" || name === "description") return withText({ written, name, value })
  if (name === "examples") {
    const examples = examplesIn(value)
    return O.isSome(examples) ? { ...written, examples } : written
  }
  if (name === "default") return { ...written, default: O.some(collapsed(value.getText())) }
  return written
}

// The fields an object literal of an annotation writes.
const writtenIn = (record: ts.ObjectLiteralExpression): Written =>
  A.reduce(record.properties, nothingWritten, (written, property): Written => {
    if (ts.isSpreadAssignment(property)) {
      const about = aboutOf(property.expression)
      return O.isSome(about) ? { ...written, about } : written
    }
    if (!ts.isPropertyAssignment(property)) return written
    const value = property.initializer
    return O.match(propertyName(property.name), {
      onNone: () => written,
      onSome: (name): Written => withField({ written, name, value })
    })
  })

// A record written later wins field by field, as a later annotation does at run time.
const over: {
  (later: Written): (earlier: Written) => Written
  (earlier: Written, later: Written): Written
} = dual(2, (earlier: Written, later: Written): Written => ({
  identifier: O.orElse(later.identifier, () => earlier.identifier),
  title: O.orElse(later.title, () => earlier.title),
  description: O.orElse(later.description, () => earlier.description),
  examples: O.orElse(later.examples, () => earlier.examples),
  default: O.orElse(later.default, () => earlier.default),
  about: O.orElse(later.about, () => earlier.about)
}))

const calleeName = (callee: ts.Expression): O.Option<string> => {
  const node = unwrapped(callee)
  if (ts.isIdentifier(node)) return O.some(node.text)
  if (ts.isPropertyAccessExpression(node)) return O.some(node.name.text)
  return O.none()
}

const composerMember: {
  (name: string): (expression: ts.Expression) => boolean
  (expression: ts.Expression, name: string): boolean
} = dual(2, (expression: ts.Expression, name: string): boolean => {
  const node = unwrapped(expression)
  return (
    ts.isPropertyAccessExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "$I" &&
    node.name.text === name
  )
})

const lastRecord = (call: ts.CallExpression): O.Option<ts.ObjectLiteralExpression> =>
  O.flatMap(A.last(call.arguments), (argument) => {
    const node = unwrapped(argument)
    return ts.isObjectLiteralExpression(node) ? O.some(node) : O.none()
  })

// An annotation written as a step of a pipe: a composer's call, whose first argument is the name it is given, or an
// `S.annotate(…)`.
const stepAnnotation = (step: ts.Expression): O.Option<Written> => {
  const node = unwrapped(step)
  if (!ts.isCallExpression(node)) return O.none()
  const callee = unwrapped(node.expression)
  const curried = ts.isCallExpression(callee) && composerMember("named")(callee.expression)
  if (!curried && !composerMember("named")(callee) && !O.contains(calleeName(callee), "annotate")) return O.none()
  return O.map(lastRecord(curried ? callee : node), (record) => {
    const written = writtenIn(record)
    const position = composerMember("annotate")(callee) && node.arguments.length === 3 ? 1 : 0
    const identifier = O.flatMap(A.get(node.arguments, position), literalText)
    return O.isSome(written.identifier) ? written : { ...written, identifier }
  })
}

// The annotation an argument written in an annotation's place gives: a record, or a composer's call.
const argumentAnnotation =
  (position: number) =>
  (call: ts.CallExpression): O.Option<Written> =>
    O.flatMap(A.get(call.arguments, position), (argument) => {
      const node = unwrapped(argument)
      return ts.isObjectLiteralExpression(node) ? O.some(writtenIn(node)) : stepAnnotation(node)
    })

// Where a schema class of Effect takes its annotation: after its fields, or after its tag and its fields. A model
// class of `effect/schema/Model` takes it after its fields too.
const classAnnotationPlaces: ReadonlyArray<readonly [string, string, number]> = [
  ["effect/Schema", "Class", 1],
  ["effect/Schema", "Error", 1],
  ["effect/Schema", "TaggedClass", 2],
  ["effect/Schema", "TaggedError", 2],
  ["effect/schema/Model", "Class", 1],
  ["effect/unstable/schema/Model", "Class", 1]
]

// A block of the domain kit takes its annotation third: after its name and its definition or fields.
const domainKitAnnotationPlace = 2

interface AnnotatedCall<Callee extends ts.Expression> {
  readonly node: ts.CallExpression
  readonly callee: Callee
}

// `.annotate(record)`: the record after what the receiver already carries.
const annotateMethodAnnotations =
  (imports: Imports) =>
  ({ node, callee }: AnnotatedCall<ts.PropertyAccessExpression>): ReadonlyArray<Written> => {
    // `.annotate(key, value)` writes one keyed annotation, not a record of them.
    const record = node.arguments.length === 1 ? O.map(lastRecord(node), writtenIn) : O.none()
    return [...annotationsIn(imports)(callee.expression), ...O.toArray(record)]
  }

// Any other method: a domain kit's argument, a local receiver read through, and nothing from another import.
const otherMethodAnnotations =
  (imports: Imports) =>
  ({ node, callee }: AnnotatedCall<ts.PropertyAccessExpression>): ReadonlyArray<Written> => {
    const head = importedName(imports)(callee)
    if (O.exists(head, fromDomainKit)) return O.toArray(argumentAnnotation(domainKitAnnotationPlace)(node))
    return O.isNone(head) ? annotationsIn(imports)(callee.expression) : A.empty<Written>()
  }

// A method call's annotations: a pipe's steps, a composer's annotate, `.annotate(record)`, a domain kit's argument.
const methodAnnotations =
  (imports: Imports) =>
  (call: AnnotatedCall<ts.PropertyAccessExpression>): ReadonlyArray<Written> => {
    const { node, callee } = call
    const method = callee.name.text
    if (method === "pipe")
      return [
        ...annotationsIn(imports)(callee.expression),
        ...A.filterMap(node.arguments, Filter.fromPredicateOption(stepAnnotation))
      ]
    if (composerMember("annotate")(callee) && node.arguments.length === 3)
      return [
        ...A.flatMap(O.toArray(A.head(node.arguments)), annotationsIn(imports)),
        ...O.toArray(stepAnnotation(node))
      ]
    if (method === "annotate") return annotateMethodAnnotations(imports)(call)
    return otherMethodAnnotations(imports)(call)
  }

// The identifier a curried class maker is given first: a literal, or a composer's `id(...)` of one.
const makerIdentifier = (callee: ts.CallExpression): O.Option<string> =>
  O.flatMap(A.head(callee.arguments), (first) => {
    const name = unwrapped(first)
    return ts.isCallExpression(name) && composerMember("id")(name.expression)
      ? O.flatMap(A.head(name.arguments), literalText)
      : literalText(first)
  })

// A curried maker: `S.Opaque<X>()(schema)` wraps a schema, `S.Class<X>("X")(fields, record)` takes its record after the
// fields; the curried makers of other modules take no annotation.
const curriedAnnotations =
  (imports: Imports) =>
  ({ node, callee }: AnnotatedCall<ts.CallExpression>): ReadonlyArray<Written> => {
    const maker = chainHead(imports)(callee)
    if (O.exists(maker, (head) => isModule("effect/Schema")(head) && head.name === "Opaque"))
      return O.match(A.head(node.arguments), { onNone: () => A.empty<Written>(), onSome: annotationsIn(imports) })
    const place = O.flatMap(maker, (head) =>
      O.map(
        A.findFirst(classAnnotationPlaces, ([module, name]) => module === head.module && name === head.name),
        ([, , position]) => position
      )
    )
    const named = makerIdentifier(callee)
    return place.pipe(
      O.flatMap((position) => argumentAnnotation(position)(node)),
      O.map((written) => (O.isSome(written.identifier) ? written : { ...written, identifier: named })),
      O.toArray
    )
  }

// The annotation records of the expression that makes a schema or a block, innermost first.
const annotationsIn =
  (imports: Imports) =>
  (expression: ts.Expression): ReadonlyArray<Written> => {
    const node = unwrapped(expression)
    if (!ts.isCallExpression(node)) return A.empty<Written>()
    const callee = unwrapped(node.expression)
    if (ts.isPropertyAccessExpression(callee)) return methodAnnotations(imports)({ node, callee })
    if (ts.isCallExpression(callee)) return curriedAnnotations(imports)({ node, callee })
    return A.empty<Written>()
  }

const writesAny = (written: Written): boolean =>
  O.isSome(written.identifier) ||
  O.isSome(written.title) ||
  O.isSome(written.description) ||
  O.isSome(written.examples) ||
  O.isSome(written.default) ||
  O.isSome(written.about)

/**
 * The annotation of a schema or a block, read from the expression that makes it: the `const`'s value, or the class's
 * heritage. None when the expression writes no annotation.
 *
 * @category getters
 */
export const annotationsOf =
  (imports: Imports) =>
  (declaration: ts.Node): O.Option<DocAnnotations.Encoded> => {
    const maker: O.Option<ts.Expression> = ts.isVariableDeclaration(declaration)
      ? O.fromNullishOr(declaration.initializer)
      : ts.isClassDeclaration(declaration)
        ? O.flatMap(
            A.findFirst(declaration.heritageClauses ?? [], (clause) => clause.token === ts.SyntaxKind.ExtendsKeyword),
            (clause) => O.map(A.head(clause.types), (type) => type.expression)
          )
        : O.none()
    const records = O.match(maker, { onNone: () => A.empty<Written>(), onSome: annotationsIn(imports) })
    const written = A.reduce(records, nothingWritten, over)
    if (!writesAny(written)) return O.none()
    return O.some({
      identifier: O.getOrNull(written.identifier),
      title: O.getOrNull(written.title),
      description: O.getOrNull(written.description),
      examples: O.getOrElse(written.examples, () => A.empty<string>()),
      default: O.getOrNull(written.default),
      about: O.getOrNull(written.about)
    })
  }
