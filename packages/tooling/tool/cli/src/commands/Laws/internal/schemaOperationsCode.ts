/**
 * Proves a schema operation's factory and owner through TypeScript symbols.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { ts } from "ts-morph"

import { isVendoredUi } from "./uiPackages.ts"

const operations =
  /^(?:(?:decode|encode)(?:Unknown)?(?:Effect|Exit|Option|Result|Promise|Sync)|is|asserts|toEquivalence)$/
const operationMember =
  /^(?:(?:decode|encode)(?:Unknown)?(?:Effect|Exit|Option|Result|Promise|Sync)|is|asserts|equivalence|equals|match|matchOrElse|isAnyOf)$/
const presetMember = /^(?:initial|empty|default|(?:.+Preset))$/
const presetNames = ["empty", "initial", "default"]
const names =
  /\b(?:decode|encode)(?:Unknown)?(?:Effect|Exit|Option|Result|Promise|Sync)\b|\b(?:fromJsonString|is|asserts|toEquivalence|equivalence|equals|initial|empty|\w+Preset)\b/
const kitModule = /\/schema\/src\/(?:LiteralKit|MappedLiteralKit)\//
const schemaModule = /\/node_modules\/effect\/(?:dist|src)\/Schema(?:Parser)?(?:\.d)?\.[cm]?[jt]s$/
const staticsModule = /\/schema\/src\/SchemaUtils\/withStatics\.ts$/

/**
 * Recognize files in the maintained source and test tree, including owned scaffolds.
 *
 * @category predicates
 */
export const readsSchemaOperations = (file: string): boolean =>
  /\.[cm]?[jt]sx?$/.test(file) &&
  !/(^|\/)(?:node_modules|dist|vendor|scratchpad|\.generated|\.scratch|\.claude|\.codex)(\/|$)/.test(file)

/**
 * One source position and the owner operation the caller can write.
 *
 * @category models
 */
export interface SchemaOperationIssue {
  readonly file: string
  readonly line: number
  readonly message: string
}

interface ScanInput {
  readonly root: string
  readonly files: ReadonlyArray<string>
  readonly excluded: HashSet.HashSet<string>
  readonly templates?: ReadonlyArray<{ readonly file: string; readonly source: string }>
}

interface Access {
  readonly object: ts.Expression
  readonly key: string
}

const access = (node: ts.Expression): Access | undefined => {
  if (ts.isPropertyAccessExpression(node)) return { object: node.expression, key: node.name.text }
  if (
    ts.isElementAccessExpression(node) &&
    P.isNotUndefined(node.argumentExpression) &&
    ts.isStringLiteralLike(node.argumentExpression)
  ) {
    return { object: node.expression, key: node.argumentExpression.text }
  }
  return undefined
}

const unwrapped = (node: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(node) || ts.isSatisfiesExpression(node) || ts.isAsExpression(node)
    ? unwrapped(node.expression)
    : node

const pathOf = (symbol: ts.Symbol | undefined): string =>
  O.getOrElse(O.fromUndefinedOr(symbol?.declarations?.[0]?.getSourceFile().fileName), () => "")

/** The prover's patch tests deliberately leave the exact applied Schema.is syntax in the source it interprets. */
const isProofGuard = (input: {
  readonly call: ts.CallExpression
  readonly operand: ts.Expression
  readonly source: ts.SourceFile
}): boolean => {
  const { call, operand, source } = input
  if (
    !ts.isPropertyAccessExpression(call.expression) ||
    call.expression.name.text !== "is" ||
    !ts.isCallExpression(call.parent) ||
    call.parent.expression !== call
  )
    return false
  const proof = Str.match(
    /\/packages\/patches\/test\/alchemy-domain\/(03-a-schemas-own-guards|09-utc-day-and-kernel-id)\/[^/]+\.aggregate\.ts$/
  )(source.fileName)
  if (O.isNone(proof)) return false
  const annotation = Str.slice(operand.getFullStart(), operand.getStart(source))(source.text)
  const marker = Str.match(/^\s*\/\* schema-operation-proof: (\S+) (\S[^*]*)\*\/\s*$/)(annotation)
  return O.exists(marker, (entry) => entry[1] === proof.value[1])
}

const reader = ({
  checker,
  owned
}: {
  readonly checker: ts.TypeChecker
  readonly owned: (file: string) => boolean
}) => {
  const resolved = (symbol: ts.Symbol | undefined): ts.Symbol | undefined =>
    P.isNotUndefined(symbol) && (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol

  const memberSymbol = (member: Access): ts.Symbol | undefined =>
    resolved(checker.getTypeAtLocation(member.object).getProperty(member.key))

  const symbolOf = (node: ts.Expression): ts.Symbol | undefined => {
    const expression = unwrapped(node)
    const member = access(expression)
    const at = ts.isPropertyAccessExpression(expression) ? expression.name : expression
    const symbol = checker.getSymbolAtLocation(at)
    return P.isUndefined(symbol) && P.isNotUndefined(member) ? memberSymbol(member) : resolved(symbol)
  }

  const isConst = (declaration: ts.VariableDeclaration): boolean =>
    (declaration.parent.flags & ts.NodeFlags.Const) !== 0

  /** Follow imported and re-exported names as well as const and destructured aliases. */
  const target = (input: {
    readonly symbol: ts.Symbol | undefined
    readonly depth?: number
  }): ts.Symbol | undefined => {
    const { symbol, depth = 0 } = input
    if (P.isUndefined(symbol) || depth > 12) return undefined
    const declaration = symbol.valueDeclaration
    if (
      P.isNotUndefined(declaration) &&
      ts.isVariableDeclaration(declaration) &&
      isConst(declaration) &&
      P.isNotUndefined(declaration.initializer)
    ) {
      const expression = unwrapped(declaration.initializer)
      if (ts.isIdentifier(expression) || P.isNotUndefined(access(expression))) {
        return target({ symbol: symbolOf(expression), depth: depth + 1 })
      }
    }
    if (
      P.isNotUndefined(declaration) &&
      ts.isBindingElement(declaration) &&
      ts.isObjectBindingPattern(declaration.parent)
    ) {
      const variable = declaration.parent.parent
      const name = O.getOrElse(O.fromUndefinedOr(declaration.propertyName), () => declaration.name)
      if (
        ts.isVariableDeclaration(variable) &&
        isConst(variable) &&
        P.isNotUndefined(variable.initializer) &&
        (ts.isIdentifier(name) || ts.isStringLiteralLike(name))
      ) {
        const member = checker.getTypeAtLocation(variable.initializer).getProperty(name.text)
        return target({ symbol: resolved(member), depth: depth + 1 })
      }
    }
    return symbol
  }

  const factoryOf = (node: ts.Expression): string | undefined => {
    const factory = target({ symbol: symbolOf(node) })
    const name = factory?.getName()
    return P.isNotUndefined(name) && schemaModule.test(pathOf(factory))
      ? name === "ArraySchema"
        ? "Array"
        : name
      : undefined
  }

  const schemaAt = (node: ts.Expression) =>
    P.isNotUndefined(checker.getTypeAtLocation(node).getProperty("~effect/Schema/Schema"))

  const librarySchema = (symbol: ts.Symbol | undefined): boolean =>
    schemaModule.test(pathOf(symbol)) || kitModule.test(pathOf(symbol))

  const staticProperty = (node: ts.PropertyDeclaration): boolean =>
    (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Static) !== 0

  /** The schema is a fixed declaration or a closed construction with schema combinators. */
  const closedConstruction = (input: { readonly node: ts.Expression; readonly depth?: number }): boolean => {
    const { node, depth = 0 } = input
    if (depth > 12) return false
    const expression = unwrapped(node)
    if (!ts.isCallExpression(expression)) return librarySchema(target({ symbol: symbolOf(expression) }))
    const callee = expression.expression
    if (librarySchema(target({ symbol: symbolOf(callee) }))) return true
    const method = access(callee)
    if (
      P.isUndefined(method) ||
      !/^(?:pipe|annotate|check|mapFields|mapMembers|pick|omit|toTaggedUnion|extend)$/.test(method.key)
    )
      return false
    if (ts.isCallExpression(method.object)) return closedConstruction({ node: method.object, depth: depth + 1 })
    const origin = target({ symbol: symbolOf(method.object) })
    if (librarySchema(origin)) return true
    const declaration = origin?.valueDeclaration
    return (
      P.isNotUndefined(declaration) &&
      (ts.isClassDeclaration(declaration) ||
        (ts.isVariableDeclaration(declaration) &&
          isConst(declaration) &&
          P.isNotUndefined(declaration.initializer) &&
          closedConstruction({ node: declaration.initializer, depth: depth + 1 })))
    )
  }

  const usesSchemaParameter = (root: ts.Node): boolean => {
    const outside = (node: ts.Node): boolean => {
      if (ts.isIdentifier(node)) {
        const symbol = target({ symbol: symbolOf(node) })
        const declaration = symbol?.valueDeclaration
        if (
          P.isNotUndefined(declaration) &&
          ts.isParameter(declaration) &&
          (declaration.pos < root.pos || declaration.end > root.end)
        )
          return schemaAt(node)
      }
      return ts.forEachChild(node, (child) => (outside(child) ? true : undefined)) === true
    }
    return outside(root)
  }

  const fixedSchema = (node: ts.Expression) => {
    const expression = unwrapped(node)
    if (!ts.isIdentifier(expression) && P.isUndefined(access(expression))) return undefined
    const symbol = target({ symbol: symbolOf(expression) })
    const declaration = symbol?.valueDeclaration
    if (
      P.isNotUndefined(declaration) &&
      (ts.isClassDeclaration(declaration) ||
        (ts.isVariableDeclaration(declaration) &&
          isConst(declaration) &&
          P.isNotUndefined(declaration.initializer) &&
          closedConstruction({ node: declaration.initializer }) &&
          !usesSchemaParameter(declaration.initializer)) ||
        (ts.isPropertyDeclaration(declaration) && staticProperty(declaration))) &&
      owned(declaration.getSourceFile().fileName) &&
      schemaAt(expression)
    ) {
      return declaration
    }
    return undefined
  }

  const representation = (expression: ts.Expression): string | undefined => {
    const factory = factoryOf(expression)
    if (factory === "fromJsonString") return "FromJson"
    if (factory === "toType") return "Decoded"
    if (factory === "toCodecJson") return "JsonValue"
    return undefined
  }

  const collectionOf = (factory: string): string | undefined => {
    if (factory === "Array") return "Collection"
    if (factory === "NonEmptyArray") return "NonEmptyCollection"
    if (factory === "ReadonlySet" || factory === "HashSet") return factory
    return undefined
  }

  const viewStep = (expression: ts.Expression): string | undefined => {
    const factory = factoryOf(expression)
    if (P.isUndefined(factory)) return undefined
    return O.getOrElse(O.fromUndefinedOr(representation(expression)), () => collectionOf(factory))
  }

  /** An exact composition rooted on a named schema, with an optional immutable local alias. */
  const schemaView = (input: { readonly expression: ts.Expression; readonly depth?: number }): string | undefined => {
    const { depth = 0 } = input
    const expression = unwrapped(input.expression)
    if (depth > 8) return undefined
    if (!ts.isCallExpression(expression)) {
      const declaration = target({ symbol: symbolOf(expression) })?.valueDeclaration
      if (
        P.isNotUndefined(declaration) &&
        ts.isVariableDeclaration(declaration) &&
        isConst(declaration) &&
        P.isNotUndefined(declaration.initializer) &&
        ts.isCallExpression(unwrapped(declaration.initializer))
      ) {
        return schemaView({ expression: declaration.initializer, depth: depth + 1 })
      }
      return undefined
    }
    const nextRoot = (subject: ts.Expression): string | undefined =>
      P.isNotUndefined(fixedSchema(subject)) && !ts.isCallExpression(subject)
        ? subject.getText()
        : schemaView({ expression: subject, depth: depth + 1 })
    const pipe = access(expression.expression)
    if (P.isNotUndefined(pipe) && pipe.key === "pipe") {
      const steps = A.map(expression.arguments, viewStep)
      if (A.isReadonlyArrayEmpty(steps) || !A.every(steps, P.isNotUndefined)) return undefined
      const subject = nextRoot(pipe.object)
      if (P.isNotUndefined(subject)) return `${subject}.${A.join(steps, ".")}`
    } else if (expression.arguments.length === 1) {
      const [argument] = expression.arguments
      const step = viewStep(expression.expression)
      if (P.isUndefined(argument) || P.isUndefined(step)) return undefined
      const subject = step === "FromJson" && factoryOf(argument) === "Unknown" ? "UnknownValue" : nextRoot(argument)
      if (P.isNotUndefined(subject)) return `${subject}.${step}`
    }
    return undefined
  }

  /** Direct initializers establish the spelling without relying on helper names. */
  const memberOf = (call: ts.CallExpression): ts.PropertyAssignment | ts.PropertyDeclaration | undefined => {
    const parent = call.parent
    if ((ts.isPropertyAssignment(parent) || ts.isPropertyDeclaration(parent)) && parent.initializer === call) {
      return parent
    }
    return undefined
  }

  const memberName = (member: ts.PropertyAssignment | ts.PropertyDeclaration): string | undefined =>
    ts.isIdentifier(member.name) || ts.isStringLiteralLike(member.name) ? member.name.text : undefined

  const builderOwns = ({
    member,
    operand
  }: {
    readonly member: ts.PropertyAssignment
    readonly operand: ts.Expression
  }): boolean => {
    for (let at: ts.Node | undefined = member.parent; at; at = at.parent) {
      if (
        (ts.isArrowFunction(at) || ts.isFunctionExpression(at)) &&
        ts.isCallExpression(at.parent) &&
        A.contains(at.parent.arguments, at) &&
        staticsModule.test(pathOf(target({ symbol: symbolOf(at.parent.expression) }))) &&
        P.isNotUndefined(at.parameters[0]) &&
        checker.getSymbolAtLocation(at.parameters[0].name) === symbolOf(operand)
      ) {
        return true
      }
    }
    return false
  }

  const opName = (factory: string): string => (factory === "toEquivalence" ? "equivalence" : factory)

  const canonicalMember = (member: Access): boolean => {
    const symbol = memberSymbol(member)
    if (P.isUndefined(symbol)) return false
    const guard = access(member.object)
    if (
      P.isNotUndefined(guard) &&
      (guard.key === "guards" || guard.key === "is") &&
      P.isNotUndefined(fixedSchema(guard.object))
    ) {
      return true
    }
    const errorMapper =
      /^map(?:[A-Z]\w*)?Error$/.test(member.key) &&
      A.isReadonlyArrayNonEmpty(checker.getTypeOfSymbolAtLocation(symbol, member.object).getCallSignatures())
    return (
      P.isNotUndefined(fixedSchema(member.object)) &&
      (operationMember.test(member.key) ||
        errorMapper ||
        (presetMember.test(member.key) && P.isNotUndefined(symbol?.valueDeclaration)))
    )
  }

  const nativeFacade = ({
    node,
    member
  }: {
    readonly node: ts.VariableDeclaration
    readonly member: Access
  }): boolean => {
    if (
      !ts.isIdentifier(node.name) ||
      node.name.text !== member.key ||
      !/^(?:match|matchOrElse|isAnyOf)$/.test(member.key) ||
      !ts.isVariableStatement(node.parent.parent) ||
      !A.some(
        O.getOrElse(O.fromUndefinedOr(node.parent.parent.modifiers), A.empty),
        (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword
      )
    )
      return false
    return fixedSchema(member.object)?.getSourceFile() === node.getSourceFile()
  }

  /** Recognize a deliberate duplicate of an already declared literal preset, without assuming constructor identity. */
  const exactPreset = (node: ts.VariableDeclaration): string | undefined => {
    const type = node.type
    const input = node.initializer
    if (
      P.isUndefined(type) ||
      !ts.isTypeReferenceNode(type) ||
      !ts.isIdentifier(type.typeName) ||
      !ts.isIdentifier(node.name) ||
      !presetMember.test(node.name.text) ||
      P.isUndefined(input) ||
      !ts.isLiteralExpression(input)
    )
      return undefined
    const typeSymbol = resolved(checker.getSymbolAtLocation(type.typeName))
    const owner = typeSymbol?.valueDeclaration
    if (
      P.isUndefined(owner) ||
      !(ts.isVariableDeclaration(owner) || ts.isClassDeclaration(owner)) ||
      P.isUndefined(owner.name) ||
      !ts.isIdentifier(owner.name) ||
      P.isUndefined(fixedSchema(owner.name))
    )
      return undefined
    const preset = checker.getTypeAtLocation(owner.name).getProperty(node.name.text)
    if (P.isUndefined(preset)) return undefined
    const expected = checker.getTypeOfSymbolAtLocation(preset, owner.name)
    const actual = checker.getTypeAtLocation(input)
    return expected.isLiteral() && actual.isLiteral() && expected.value === actual.value
      ? `${type.typeName.text}.${node.name.text}`
      : undefined
  }

  const flatLiterals = (input: ts.Expression): ReadonlyArray<readonly [string, string]> | undefined => {
    if (!ts.isObjectLiteralExpression(input)) return undefined
    const fields: Array<readonly [string, string]> = []
    for (const property of input.properties) {
      if (
        !ts.isPropertyAssignment(property) ||
        !(ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name))
      )
        return undefined
      const name = property.name.text
      const value = unwrapped(property.initializer)
      if (name === "__proto__" || A.some(fields, ([seen]) => seen === name)) return undefined
      if (ts.isStringLiteralLike(value)) fields.push([name, `text:${value.text}`])
      else if (ts.isNumericLiteral(value)) fields.push([name, `number:${value.text}`])
      else if (
        value.kind === ts.SyntaxKind.TrueKeyword ||
        value.kind === ts.SyntaxKind.FalseKeyword ||
        value.kind === ts.SyntaxKind.NullKeyword
      )
        fields.push([name, value.getText()])
      else return undefined
    }
    return fields
  }

  const scalarType = (type: ts.Type): boolean =>
    type.isUnion()
      ? A.every(type.types, scalarType)
      : (type.flags &
          (ts.TypeFlags.StringLike |
            ts.TypeFlags.BooleanLike |
            ts.TypeFlags.NumberLike |
            ts.TypeFlags.BigIntLike |
            ts.TypeFlags.ESSymbolLike |
            ts.TypeFlags.Null |
            ts.TypeFlags.Undefined)) !==
        0

  const constructorRead = (node: ts.Expression | undefined) => {
    if (
      P.isUndefined(node) ||
      !ts.isCallExpression(node) ||
      node.arguments.length !== 1 ||
      factoryOf(node.expression) !== "make"
    )
      return undefined
    const receiver = access(node.expression)?.object
    const [input] = node.arguments
    if (P.isUndefined(receiver) || P.isUndefined(input)) return undefined
    const fields = flatLiterals(unwrapped(input))
    return P.isUndefined(fields) ? undefined : { receiver, fields }
  }

  const exactConstruction = (node: ts.VariableDeclaration): string | undefined => {
    if (!ts.isSourceFile(node.parent.parent.parent) || !ts.isIdentifier(node.name)) return undefined
    const spelling = node.name.text
    const name = A.findFirst(
      presetNames,
      (key) =>
        spelling === key ||
        (Str.startsWith(key)(spelling) && /^[A-Z]/.test(Str.slice(key.length)(spelling))) ||
        Str.endsWith(Str.capitalize(key))(spelling)
    )
    if (O.isNone(name)) return undefined
    const built = constructorRead(node.initializer)
    if (P.isUndefined(built)) return undefined
    const owner = fixedSchema(built.receiver)
    if (P.isUndefined(owner)) return undefined
    const schema = checker.getTypeAtLocation(built.receiver)
    const decoded = schema.getProperty("Type")
    if (
      P.isUndefined(decoded) ||
      !A.every(checker.getTypeOfSymbolAtLocation(decoded, built.receiver).getProperties(), (field) =>
        scalarType(checker.getTypeOfSymbolAtLocation(field, built.receiver))
      )
    )
      return undefined
    const preset = schema.getProperty(name.value)?.valueDeclaration
    if (P.isUndefined(preset) || !(ts.isPropertyDeclaration(preset) || ts.isPropertyAssignment(preset)))
      return undefined
    const canonical = constructorRead(preset.initializer)
    if (P.isUndefined(canonical)) return undefined
    const sameOwner = ts.isPropertyDeclaration(preset)
      ? staticProperty(preset) &&
        (fixedSchema(canonical.receiver) === owner ||
          (canonical.receiver.kind === ts.SyntaxKind.ThisKeyword && preset.parent === owner))
      : builderOwns({ member: preset, operand: canonical.receiver })
    if (
      !sameOwner ||
      built.fields.length !== canonical.fields.length ||
      !A.every(built.fields, ([key, value]) =>
        A.some(canonical.fields, ([there, expected]) => key === there && value === expected)
      )
    ) {
      return undefined
    }
    return `${built.receiver.getText()}.${name.value}`
  }

  return (source: ts.SourceFile) => {
    const issues: Array<{ readonly node: ts.Node; readonly message: string }> = []
    const report = (issue: { readonly node: ts.Node; readonly message: string }): void => {
      issues.push(issue)
    }
    const atCall = (node: ts.CallExpression): void => {
      const factory = factoryOf(node.expression)
      if (P.isUndefined(factory)) return
      const [operand] = node.arguments
      if (factory === "fromJsonString" && P.isNotUndefined(operand) && factoryOf(operand) === "Unknown") {
        const parent = node.parent
        const consuming = ts.isCallExpression(parent) ? factoryOf(parent.expression) : undefined
        if (P.isUndefined(consuming) || !operations.test(consuming)) {
          report({ node: node, message: "Use UnknownValue.FromJson for arbitrary JSON." })
        }
        return
      }
      if (!operations.test(factory)) return
      // An explicitly configured factory has different semantics from the schema's unconfigured operation.
      if (P.isUndefined(operand) || (node.arguments.length > 1 && factory !== "asserts")) return
      if (factory === "is" && isProofGuard({ call: node, operand, source })) return
      const member = memberOf(node)
      const owner = fixedSchema(operand)
      if (
        P.isNotUndefined(member) &&
        ((ts.isPropertyDeclaration(member) &&
          staticProperty(member) &&
          (owner === member.parent || (operand.kind === ts.SyntaxKind.ThisKeyword && schemaAt(operand)))) ||
          (ts.isPropertyAssignment(member) && builderOwns({ member, operand })))
      ) {
        if (memberName(member) !== opName(factory))
          report({ node: member, message: `Name this schema member ${opName(factory)}.` })
        return
      }
      const view = schemaView({ expression: operand })
      if (P.isNotUndefined(view)) {
        const subject = view === "UnknownValue.FromJson" ? "arbitrary JSON" : "this schema view"
        report({ node, message: `Use ${view}.${opName(factory)} for ${subject}.` })
      } else if (P.isNotUndefined(owner)) {
        report({ node, message: `Use ${operand.getText(source)}.${opName(factory)} for this schema operation.` })
      }
    }
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) atCall(node)
      if (ts.isVariableDeclaration(node) && isConst(node) && P.isNotUndefined(node.initializer)) {
        const member = access(unwrapped(node.initializer))
        if (P.isNotUndefined(member) && canonicalMember(member) && !nativeFacade({ node, member })) {
          report({ node: node, message: `Read ${node.initializer.getText(source)} directly from its schema.` })
        }
        const preset = O.getOrElse(O.fromUndefinedOr(exactPreset(node)), () => exactConstruction(node))
        if (P.isNotUndefined(preset)) report({ node: node, message: `Read ${preset} directly from its schema.` })
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
    return issues
  }
}

/**
 * Scan the selected maintained files and resolve declarations from their real module exports.
 * This does not use TypeScript diagnostics as findings. An unresolved symbol makes no ownership claim.
 *
 * @category programs
 */
export const scanSchemaOperations = (input: ScanInput): ReadonlyArray<SchemaOperationIssue> => {
  const { root, files, excluded } = input
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    paths: { "@/*": [`${root}/apps/inventory/src/web/*`] },
    allowJs: true,
    skipLibCheck: true,
    types: [],
    jsx: ts.JsxEmit.Preserve
  }
  const templates = O.getOrElse(O.fromUndefinedOr(input.templates), A.empty)
  const virtual: Readonly<Record<string, string>> = R.fromEntries(
    A.map(templates, ({ file, source }) => [`${root}/${file}`, source] as const)
  )
  const host = ts.createCompilerHost(options, true)
  const read = host.readFile
  const get = host.getSourceFile
  const exists = host.fileExists
  const folder = host.directoryExists
  host.readFile = (file) => O.getOrElse(R.get(virtual, file), () => read(file))
  host.fileExists = (file) => R.has(virtual, file) || exists(file)
  host.directoryExists = (name) =>
    folder?.(name) === true || A.some(templates, ({ file }) => Str.startsWith(`${name}/`)(`${root}/${file}`))
  host.getSourceFile = (file, languageVersion, onError, shouldCreateNewSourceFile) => {
    const template = R.get(virtual, file)
    return O.isNone(template)
      ? get(file, languageVersion, onError, shouldCreateNewSourceFile)
      : ts.createSourceFile(file, template.value, languageVersion, true)
  }
  const candidates = A.filter([...files, ...A.map(templates, ({ file }) => file)], (file) => {
    if (!readsSchemaOperations(file) || isVendoredUi(file) || HashSet.has(excluded, file)) return false
    const source = host.readFile(`${root}/${file}`)
    return P.isNotUndefined(source) && (names.test(source) || /\bimport\b/.test(source))
  })
  if (A.isReadonlyArrayEmpty(candidates)) return []
  const program = ts.createProgram(
    A.map(candidates, (file) => `${root}/${file}`),
    options,
    host
  )
  const checker = program.getTypeChecker()
  const owned = (file: string) => {
    if (!Str.startsWith(`${root}/`)(file)) return false
    const relative = Str.slice(root.length + 1)(file)
    return readsSchemaOperations(relative) && !isVendoredUi(relative) && !HashSet.has(excluded, relative)
  }
  const assignments = reader({ checker, owned })
  return A.flatMap(candidates, (file) => {
    const source = program.getSourceFile(`${root}/${file}`)
    return P.isNotUndefined(source)
      ? A.map(assignments(source), ({ node, message }) => ({
          file,
          line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
          message
        }))
      : []
  })
}
