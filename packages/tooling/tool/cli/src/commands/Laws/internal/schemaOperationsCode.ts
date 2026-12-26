/**
 * Proves a schema operation's factory and owner through TypeScript symbols.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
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
  /** When one program ends and the next begins; {@link programLimits} where absent. */
  readonly limits?: ProgramLimits
}

/**
 * How much one TypeScript program of the scan reads before the scan lets it go and starts the next.
 *
 * @category models
 */
export interface ProgramLimits {
  /** The most files one program checks. */
  readonly files: number
  /** The types its checker may hold before another file is read. The file that passes it is still read whole. */
  readonly types: number
}

/**
 * The limits the law runs with.
 *
 * **Details**
 *
 * A checker keeps every type it resolved until it is released. Files differ greatly in how many types they make, so the
 * count of files alone does not bound the memory.
 *
 * @category constants
 */
export const programLimits: ProgramLimits = { files: 800, types: 250_000 }

/** A file that can change what a name means in a file that never imports it: an ambient declaration or a script. */
const reachesEveryFile = ({ file, source }: { readonly file: string; readonly source: string }): boolean =>
  /\.d\.[cm]?ts$/.test(file) ||
  /\bdeclare\s+(?:global|module)\b/.test(source) ||
  !/^\s*(?:import|export)\b/m.test(source)

/**
 * Free the released programs now.
 *
 * Bun collects late while memory is free, so the programs of a scan would pile up although nothing refers to them.
 * Node.js needs no help here and has no such call.
 */
const collectReleased = (): void => {
  const runtime: unknown = globalThis
  if (!P.hasProperty(runtime, "Bun") || !P.hasProperty(runtime.Bun, "gc")) return
  if (P.isFunction(runtime.Bun.gc)) runtime.Bun.gc(true)
}

/**
 * A member read by a name: `object.key`, or `object["key"]` with a string written in the brackets.
 *
 * @category models
 */
export interface Access {
  readonly object: ts.Expression
  readonly key: string
}

/**
 * The receiver and the name of a member read by a name (`a.b`, `a["b"]`); undefined for any other node, a computed
 * key included.
 *
 * **Example** (Reading a member written in brackets)
 *
 * ```ts
 * import { ts } from "ts-morph"
 * import { memberAccess } from "./schemaOperationsCode.ts"
 *
 * const file = ts.createSourceFile("a.ts", 'S["String"]', ts.ScriptTarget.Latest)
 * const [statement] = file.statements
 * statement !== undefined && ts.isExpressionStatement(statement) ? memberAccess(statement.expression)?.key : undefined
 * // => "String"
 * ```
 *
 * @category getters
 */
export const memberAccess = (node: ts.Node): Access | undefined => {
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
  O.fromUndefinedOr(symbol?.declarations?.[0]?.getSourceFile().fileName).pipe(O.getOrElse(() => ""))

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
    /\/packages\/patches\/test\/alchemy-symbolic\/(03-a-schemas-own-guards|09-utc-day-and-kernel-id)\/[^/]+\.aggregate\.ts$/
  )(source.fileName)
  if (O.isNone(proof)) return false
  const annotation = Str.slice(operand.getFullStart(), operand.getStart(source))(source.text)
  const marker = Str.match(/^\s*\/\* schema-operation-proof: (\S+) (\S[^*]*)\*\/\s*$/)(annotation)
  return O.exists(marker, (entry) => entry[1] === proof.value[1])
}

const combinators = /^(?:pipe|annotate|check|mapFields|mapMembers|pick|omit|toTaggedUnion|extend)$/
const literalKinds: ReadonlyArray<ts.SyntaxKind> = [
  ts.SyntaxKind.TrueKeyword,
  ts.SyntaxKind.FalseKeyword,
  ts.SyntaxKind.NullKeyword
]

type Field = readonly [string, string]

/** A literal field value as the preset comparison spells it. */
const literalText = (value: ts.Expression): string | undefined => {
  if (ts.isStringLiteralLike(value)) return `text:${value.text}`
  if (ts.isNumericLiteral(value)) return `number:${value.text}`
  return A.contains(literalKinds, value.kind) ? value.getText() : undefined
}

const literalField = (property: ts.ObjectLiteralElementLike): Field | undefined => {
  if (!ts.isPropertyAssignment(property) || !(ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name)))
    return undefined
  const name = property.name.text
  const value = literalText(unwrapped(property.initializer))
  return P.isUndefined(value) || name === "__proto__" ? undefined : ([name, value] as const)
}

/** The fields of an object literal whose values are all literals, each named once. */
const flatLiterals = (input: ts.Expression): ReadonlyArray<Field> | undefined => {
  if (!ts.isObjectLiteralExpression(input)) return undefined
  const fields = A.filter(A.map(input.properties, literalField), P.isNotUndefined)
  if (fields.length !== input.properties.length) return undefined
  const fieldNames = A.map(fields, ([name]) => name)
  return HashSet.size(HashSet.fromIterable(fieldNames)) === fieldNames.length ? fields : undefined
}

const sameFields = ({
  built,
  canonical
}: {
  readonly built: ReadonlyArray<Field>
  readonly canonical: ReadonlyArray<Field>
}): boolean => R.makeEquivalence<string, string>(Str.Equivalence)(R.fromEntries(built), R.fromEntries(canonical))

const spellsPreset = ({ key, spelling }: { readonly key: string; readonly spelling: string }): boolean =>
  spelling === key ||
  (Str.startsWith(key)(spelling) && /^[A-Z]/.test(Str.slice(key.length)(spelling))) ||
  Str.endsWith(Str.capitalize(key))(spelling)

/** The preset a top-level constant's name spells, such as `empty`, `emptyRow` or `rowEmpty`. */
const presetSpelling = (node: ts.VariableDeclaration): O.Option<string> => {
  if (!ts.isSourceFile(node.parent.parent.parent) || !ts.isIdentifier(node.name)) return O.none()
  const spelling = node.name.text
  return A.findFirst(presetNames, (key) => spellsPreset({ key, spelling }))
}

const presetType = (type: ts.TypeNode | undefined): ts.Identifier | undefined =>
  P.isNotUndefined(type) && ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName) ? type.typeName : undefined

const presetLiteral = (
  node: ts.VariableDeclaration
): { readonly name: string; readonly input: ts.LiteralExpression } | undefined =>
  ts.isIdentifier(node.name) &&
  presetMember.test(node.name.text) &&
  P.isNotUndefined(node.initializer) &&
  ts.isLiteralExpression(node.initializer)
    ? { name: node.name.text, input: node.initializer }
    : undefined

const isConst = (declaration: ts.VariableDeclaration): boolean => (declaration.parent.flags & ts.NodeFlags.Const) !== 0

const errorMapperName = /^map(?:[A-Z]\w*)?Error$/

const guardOwner = (member: Access) => {
  const guard = memberAccess(member.object)
  return guard?.key === "guards" || guard?.key === "is" ? guard.object : undefined
}

const possibleAlias = (member: Access): boolean =>
  operationMember.test(member.key) ||
  presetMember.test(member.key) ||
  errorMapperName.test(member.key) ||
  P.isNotUndefined(guardOwner(member))

const formReader = (node: ts.CallExpression) => {
  const member = memberAccess(node.expression)
  return member?.key === "get" || member?.key === "getAll" ? member : undefined
}

/** A fresh literal or callback cannot refer to a declared schema or an immutable alias of a view. */
const possibleOperand = (node: ts.CallExpression): boolean => {
  const [first] = node.arguments
  if (P.isUndefined(first)) return false
  const value = unwrapped(first)
  return (
    !ts.isLiteralExpression(value) &&
    !ts.isObjectLiteralExpression(value) &&
    !ts.isArrayLiteralExpression(value) &&
    !ts.isArrowFunction(value) &&
    !ts.isFunctionExpression(value)
  )
}

/**
 * On a call's result only a member that bears a factory's own name is looked up. Asking for any other member, such as
 * `pipe` or `toBe`, would infer the whole chain before it: most of the types the scan would make. An operation renamed
 * by a module that a call returns is therefore not seen.
 */
const possibleFactory = (callee: ts.Expression): boolean => {
  const member = memberAccess(callee)
  return (
    P.isUndefined(member) ||
    !ts.isCallExpression(unwrapped(member.object)) ||
    operations.test(member.key) ||
    member.key === "fromJsonString"
  )
}

/**
 * The property a destructured name reads: `x` in `{ x }` and in `{ x: y }`, or none for a computed name.
 *
 * @category getters
 */
export const bindingName = (declaration: ts.BindingElement): string | undefined => {
  const name = O.fromUndefinedOr(declaration.propertyName).pipe(O.getOrElse(() => declaration.name))
  return ts.isIdentifier(name) || ts.isStringLiteralLike(name) ? name.text : undefined
}

/** An operation factory called on the schema alone: an explicitly configured factory has different semantics. */
const plainOperation = ({ node, factory }: { readonly node: ts.CallExpression; readonly factory: string }): boolean =>
  operations.test(factory) && (node.arguments.length === 1 || factory === "asserts")

const opName = (factory: string): string => (factory === "toEquivalence" ? "equivalence" : factory)

const staticProperty = (node: ts.PropertyDeclaration): boolean =>
  (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Static) !== 0

const declaredName = (owner: ts.Declaration | undefined): ts.Identifier | undefined =>
  P.isNotUndefined(owner) &&
  (ts.isVariableDeclaration(owner) || ts.isClassDeclaration(owner)) &&
  P.isNotUndefined(owner.name) &&
  ts.isIdentifier(owner.name)
    ? owner.name
    : undefined

const sameLiteral = ({ expected, actual }: { readonly expected: ts.Type; readonly actual: ts.Type }): boolean =>
  expected.isLiteral() && actual.isLiteral() && expected.value === actual.value

const representation = (factory: string): string | undefined => {
  if (factory === "fromJsonString") return "FromJson"
  if (factory === "toType") return "Decoded"
  return factory === "toCodecJson" ? "JsonValue" : undefined
}

const collectionOf = (factory: string): string | undefined => {
  if (factory === "Array") return "Collection"
  if (factory === "NonEmptyArray") return "NonEmptyCollection"
  return factory === "ReadonlySet" || factory === "HashSet" ? factory : undefined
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
    const member = memberAccess(expression)
    const at = ts.isPropertyAccessExpression(expression) ? expression.name : expression
    const symbol = checker.getSymbolAtLocation(at)
    return P.isUndefined(symbol) && P.isNotUndefined(member) ? memberSymbol(member) : resolved(symbol)
  }

  /** The initializer of a `const` declaration. */
  const constInitializer = (declaration: ts.Declaration | undefined): ts.Expression | undefined =>
    P.isNotUndefined(declaration) && ts.isVariableDeclaration(declaration) && isConst(declaration)
      ? declaration.initializer
      : undefined

  /** Following only earlier initializers in the same file keeps a chain of immutable aliases finite. */
  const localConstValue = (expression: ts.Expression): ts.Expression => {
    const node = unwrapped(expression)
    const initializer = constInitializer(checker.getSymbolAtLocation(node)?.valueDeclaration)
    return initializer !== undefined &&
      initializer.getSourceFile() === node.getSourceFile() &&
      initializer.end < node.getStart()
      ? localConstValue(initializer)
      : node
  }

  /** Undeclared, or declared by a package: type packages such as Node.js's declare the browser's globals as well. */
  const browserGlobal = (node: ts.Expression): boolean => {
    const declarations = checker.getSymbolAtLocation(node)?.declarations ?? []
    return (
      A.isReadonlyArrayEmpty(declarations) ||
      A.some(declarations, (declaration) => Str.includes("/node_modules/")(declaration.getSourceFile().fileName))
    )
  }

  /** Recognize the browser constructor by its binding, including a qualified reference. */
  const nativeFormConstructor = (expression: ts.Expression): boolean => {
    const node = localConstValue(expression)
    if (ts.isIdentifier(node)) return node.text === "FormData" && browserGlobal(node)
    const member = memberAccess(node)
    return (
      member?.key === "FormData" &&
      ts.isIdentifier(member.object) &&
      /^(?:window|globalThis)$/.test(member.object.text) &&
      browserGlobal(member.object)
    )
  }

  const hasFormArgument = (node: ts.NewExpression): boolean => {
    const argument = node.arguments?.[0]
    return (
      argument !== undefined &&
      !ts.isVoidExpression(argument) &&
      !(ts.isIdentifier(argument) && argument.text === "undefined")
    )
  }

  const submittedFormData = (expression: ts.Expression): boolean => {
    const node = localConstValue(expression)
    return ts.isNewExpression(node) && hasFormArgument(node) && nativeFormConstructor(node.expression)
  }

  /** The symbol a `const` alias names: `const x = y` or `const x = y.z`. */
  const constAlias = (declaration: ts.Declaration | undefined): O.Option<ts.Symbol | undefined> => {
    const initializer = constInitializer(declaration)
    if (P.isUndefined(initializer)) return O.none()
    const expression = unwrapped(initializer)
    return ts.isIdentifier(expression) || P.isNotUndefined(memberAccess(expression))
      ? O.some(symbolOf(expression))
      : O.none()
  }

  /** The member a destructured `const` names: `const { x } = y`. */
  const bindingAlias = (declaration: ts.Declaration | undefined): O.Option<ts.Symbol | undefined> => {
    if (
      P.isUndefined(declaration) ||
      !ts.isBindingElement(declaration) ||
      !ts.isObjectBindingPattern(declaration.parent)
    )
      return O.none()
    const initializer = constInitializer(declaration.parent.parent)
    const name = bindingName(declaration)
    return P.isUndefined(initializer) || P.isUndefined(name)
      ? O.none()
      : O.some(resolved(checker.getTypeAtLocation(initializer).getProperty(name)))
  }

  /** Follow imported and re-exported names as well as const and destructured aliases. */
  const target = (input: {
    readonly symbol: ts.Symbol | undefined
    readonly depth?: number
  }): ts.Symbol | undefined => {
    const { symbol, depth = 0 } = input
    if (P.isUndefined(symbol) || depth > 12) return undefined
    const declaration = symbol.valueDeclaration
    return constAlias(declaration).pipe(
      O.orElse(() => bindingAlias(declaration)),
      O.match({
        onNone: () => symbol,
        onSome: (next) => target({ symbol: next, depth: depth + 1 })
      })
    )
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

  /** A class, or a `const` whose initializer is a closed construction. */
  const declaredClosed = (input: {
    readonly declaration: ts.Declaration | undefined
    readonly depth: number
  }): boolean => {
    const { declaration, depth } = input
    if (P.isNotUndefined(declaration) && ts.isClassDeclaration(declaration)) return true
    const initializer = constInitializer(declaration)
    return P.isNotUndefined(initializer) && closedConstruction({ node: initializer, depth: depth + 1 })
  }

  /** The receiver of a schema combinator is itself closed. */
  const closedOrigin = (input: { readonly node: ts.Expression; readonly depth: number }): boolean => {
    const { node, depth } = input
    if (ts.isCallExpression(node)) return closedConstruction({ node, depth: depth + 1 })
    const origin = target({ symbol: symbolOf(node) })
    return librarySchema(origin) || declaredClosed({ declaration: origin?.valueDeclaration, depth })
  }

  /** The schema is a fixed declaration or a closed construction with schema combinators. */
  const closedConstruction = (input: { readonly node: ts.Expression; readonly depth: number }): boolean => {
    const { depth } = input
    if (depth > 12) return false
    const expression = unwrapped(input.node)
    if (!ts.isCallExpression(expression)) return librarySchema(target({ symbol: symbolOf(expression) }))
    if (librarySchema(target({ symbol: symbolOf(expression.expression) }))) return true
    const method = memberAccess(expression.expression)
    return P.isNotUndefined(method) && combinators.test(method.key) && closedOrigin({ node: method.object, depth })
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

  /** A class, a static property, or a `const` closed construction that reads no schema parameter. */
  const fixedDeclaration = (declaration: ts.Declaration): boolean => {
    if (ts.isClassDeclaration(declaration)) return true
    if (ts.isPropertyDeclaration(declaration)) return staticProperty(declaration)
    const initializer = constInitializer(declaration)
    return (
      P.isNotUndefined(initializer) &&
      closedConstruction({ node: initializer, depth: 0 }) &&
      !usesSchemaParameter(initializer)
    )
  }

  const ownedSchema = ({
    declaration,
    expression
  }: {
    readonly declaration: ts.Declaration | undefined
    readonly expression: ts.Expression
  }): ts.Declaration | undefined =>
    P.isNotUndefined(declaration) &&
    fixedDeclaration(declaration) &&
    owned(declaration.getSourceFile().fileName) &&
    schemaAt(expression)
      ? declaration
      : undefined

  const fixedSchema = (node: ts.Expression): ts.Declaration | undefined => {
    const expression = unwrapped(node)
    if (!ts.isIdentifier(expression) && P.isUndefined(memberAccess(expression))) return undefined
    return ownedSchema({ declaration: target({ symbol: symbolOf(expression) })?.valueDeclaration, expression })
  }

  const viewStep = (expression: ts.Expression): string | undefined => {
    const factory = factoryOf(expression)
    if (P.isUndefined(factory)) return undefined
    return O.fromUndefinedOr(representation(factory)).pipe(O.getOrElse(() => collectionOf(factory)))
  }

  /** A view read through an immutable local alias. */
  const aliasedView = (input: { readonly expression: ts.Expression; readonly depth: number }): string | undefined => {
    const initializer = constInitializer(target({ symbol: symbolOf(input.expression) })?.valueDeclaration)
    return P.isNotUndefined(initializer) && ts.isCallExpression(unwrapped(initializer))
      ? schemaView({ expression: initializer, depth: input.depth + 1 })
      : undefined
  }

  const viewRoot = ({ subject, depth }: { readonly subject: ts.Expression; readonly depth: number }) =>
    P.isNotUndefined(fixedSchema(subject)) && !ts.isCallExpression(subject)
      ? subject.getText()
      : schemaView({ expression: subject, depth: depth + 1 })

  /** `X.pipe(S.fromJsonString, ...)`: each piped factory is one step of the view. */
  const pipedView = ({
    pipe,
    call,
    depth
  }: {
    readonly pipe: Access
    readonly call: ts.CallExpression
    readonly depth: number
  }): string | undefined => {
    const steps = A.map(call.arguments, viewStep)
    if (A.isReadonlyArrayEmpty(steps) || !A.every(steps, P.isNotUndefined)) return undefined
    const subject = viewRoot({ subject: pipe.object, depth })
    return P.isUndefined(subject) ? undefined : `${subject}.${A.join(steps, ".")}`
  }

  const stepSubject = ({
    step,
    argument,
    depth
  }: {
    readonly step: string
    readonly argument: ts.Expression
    readonly depth: number
  }): string | undefined =>
    step === "FromJson" && factoryOf(argument) === "Unknown" ? "UnknownValue" : viewRoot({ subject: argument, depth })

  /** `S.fromJsonString(X)`: one factory applied to one schema. */
  const appliedView = ({ call, depth }: { readonly call: ts.CallExpression; readonly depth: number }) => {
    const [argument] = call.arguments
    if (P.isUndefined(argument) || call.arguments.length > 1) return undefined
    const step = viewStep(call.expression)
    if (P.isUndefined(step)) return undefined
    const subject = stepSubject({ step, argument, depth })
    return P.isUndefined(subject) ? undefined : `${subject}.${step}`
  }

  /** An exact composition rooted on a named schema, with an optional immutable local alias. */
  const schemaView = (input: { readonly expression: ts.Expression; readonly depth?: number }): string | undefined => {
    const { depth = 0 } = input
    const expression = unwrapped(input.expression)
    if (depth > 8) return undefined
    if (!ts.isCallExpression(expression)) return aliasedView({ expression, depth })
    const pipe = memberAccess(expression.expression)
    return P.isNotUndefined(pipe) && pipe.key === "pipe"
      ? pipedView({ pipe, call: expression, depth })
      : appliedView({ call: expression, depth })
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

  /** The function is a `withStatics` builder whose parameter is the operand. */
  const buildsStatics = ({
    builder,
    operand
  }: {
    readonly builder: ts.ArrowFunction | ts.FunctionExpression
    readonly operand: ts.Expression
  }): boolean => {
    const [parameter] = builder.parameters
    return (
      ts.isCallExpression(builder.parent) &&
      A.contains(builder.parent.arguments, builder) &&
      staticsModule.test(pathOf(target({ symbol: symbolOf(builder.parent.expression) }))) &&
      P.isNotUndefined(parameter) &&
      checker.getSymbolAtLocation(parameter.name) === symbolOf(operand)
    )
  }

  const builderOwns = ({
    member,
    operand
  }: {
    readonly member: ts.PropertyAssignment
    readonly operand: ts.Expression
  }): boolean => {
    for (let at: ts.Node | undefined = member.parent; at; at = at.parent) {
      if ((ts.isArrowFunction(at) || ts.isFunctionExpression(at)) && buildsStatics({ builder: at, operand }))
        return true
    }
    return false
  }

  const guardMember = (member: Access): boolean => {
    const owner = guardOwner(member)
    return P.isNotUndefined(owner) && P.isNotUndefined(fixedSchema(owner))
  }

  const errorMapper = ({ member, symbol }: { readonly member: Access; readonly symbol: ts.Symbol }): boolean =>
    errorMapperName.test(member.key) &&
    A.isReadonlyArrayNonEmpty(checker.getTypeOfSymbolAtLocation(symbol, member.object).getCallSignatures())

  const operationOrPreset = (input: { readonly member: Access; readonly symbol: ts.Symbol }): boolean =>
    operationMember.test(input.member.key) ||
    errorMapper(input) ||
    (presetMember.test(input.member.key) && P.isNotUndefined(input.symbol.valueDeclaration))

  const canonicalMember = (member: Access): boolean => {
    if (!possibleAlias(member)) return false
    const symbol = memberSymbol(member)
    if (P.isUndefined(symbol)) return false
    return (
      guardMember(member) || (P.isNotUndefined(fixedSchema(member.object)) && operationOrPreset({ member, symbol }))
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
        O.fromUndefinedOr(node.parent.parent.modifiers).pipe(O.getOrElse(A.empty)),
        (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword
      )
    )
      return false
    return fixedSchema(member.object)?.getSourceFile() === node.getSourceFile()
  }

  const presetOwner = (typeName: ts.Identifier): ts.Identifier | undefined => {
    const name = declaredName(resolved(checker.getSymbolAtLocation(typeName))?.valueDeclaration)
    return P.isNotUndefined(name) && P.isNotUndefined(fixedSchema(name)) ? name : undefined
  }

  /** The type of the preset the owning schema declares under this name. */
  const ownerPreset = ({ typeName, name }: { readonly typeName: ts.Identifier; readonly name: string }) => {
    const owner = presetOwner(typeName)
    const preset = P.isUndefined(owner) ? undefined : checker.getTypeAtLocation(owner).getProperty(name)
    return P.isUndefined(owner) || P.isUndefined(preset) ? undefined : checker.getTypeOfSymbolAtLocation(preset, owner)
  }

  /** Recognize a deliberate duplicate of an already declared literal preset, without assuming constructor identity. */
  const exactPreset = (node: ts.VariableDeclaration): string | undefined => {
    const typeName = presetType(node.type)
    const literal = presetLiteral(node)
    if (P.isUndefined(typeName) || P.isUndefined(literal)) return undefined
    const expected = ownerPreset({ typeName, name: literal.name })
    return P.isNotUndefined(expected) && sameLiteral({ expected, actual: checker.getTypeAtLocation(literal.input) })
      ? `${typeName.text}.${literal.name}`
      : undefined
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

  const scalarFields = (receiver: ts.Expression): boolean => {
    const decoded = checker.getTypeAtLocation(receiver).getProperty("Type")
    return (
      P.isNotUndefined(decoded) &&
      A.every(checker.getTypeOfSymbolAtLocation(decoded, receiver).getProperties(), (field) =>
        scalarType(checker.getTypeOfSymbolAtLocation(field, receiver))
      )
    )
  }

  const makeCall = (node: ts.Expression | undefined): ts.CallExpression | undefined =>
    P.isNotUndefined(node) &&
    ts.isCallExpression(node) &&
    node.arguments.length === 1 &&
    factoryOf(node.expression) === "make"
      ? node
      : undefined

  /** `X.make({ ... })` with literal fields only. */
  const constructorRead = (node: ts.Expression | undefined) => {
    const call = makeCall(node)
    if (P.isUndefined(call)) return undefined
    const receiver = memberAccess(call.expression)
    const [input] = call.arguments
    if (P.isUndefined(receiver) || P.isUndefined(input)) return undefined
    const fields = flatLiterals(unwrapped(input))
    return P.isUndefined(fields) ? undefined : { receiver: receiver.object, fields }
  }

  const presetRead = ({ receiver, name }: { readonly receiver: ts.Expression; readonly name: string }) => {
    const preset = checker.getTypeAtLocation(receiver).getProperty(name)?.valueDeclaration
    return P.isNotUndefined(preset) && (ts.isPropertyDeclaration(preset) || ts.isPropertyAssignment(preset))
      ? preset
      : undefined
  }

  /** The preset the schema declares under this name, when it is itself a literal construction. */
  const canonicalPreset = (input: { readonly receiver: ts.Expression; readonly name: string }) => {
    const preset = presetRead(input)
    const canonical = P.isUndefined(preset) ? undefined : constructorRead(preset.initializer)
    return P.isUndefined(preset) || P.isUndefined(canonical) ? undefined : { preset, canonical }
  }

  const presetOwned = ({
    preset,
    receiver,
    owner
  }: {
    readonly preset: ts.PropertyDeclaration | ts.PropertyAssignment
    readonly receiver: ts.Expression
    readonly owner: ts.Declaration
  }): boolean => {
    if (ts.isPropertyAssignment(preset)) return builderOwns({ member: preset, operand: receiver })
    return (
      staticProperty(preset) &&
      (fixedSchema(receiver) === owner || (receiver.kind === ts.SyntaxKind.ThisKeyword && preset.parent === owner))
    )
  }

  /** A top-level constant spelled as a preset and built from a fixed schema with scalar fields. */
  const builtPreset = (node: ts.VariableDeclaration) => {
    const name = presetSpelling(node)
    if (O.isNone(name)) return undefined
    const built = constructorRead(node.initializer)
    if (P.isUndefined(built)) return undefined
    const owner = fixedSchema(built.receiver)
    return P.isUndefined(owner) || !scalarFields(built.receiver) ? undefined : { name: name.value, built, owner }
  }

  const exactConstruction = (node: ts.VariableDeclaration): string | undefined => {
    const found = builtPreset(node)
    const there = P.isUndefined(found)
      ? undefined
      : canonicalPreset({ receiver: found.built.receiver, name: found.name })
    if (P.isUndefined(found) || P.isUndefined(there)) return undefined
    return presetOwned({ preset: there.preset, receiver: there.canonical.receiver, owner: found.owner }) &&
      sameFields({ built: found.built.fields, canonical: there.canonical.fields })
      ? `${found.built.receiver.getText()}.${found.name}`
      : undefined
  }

  /** The member initialized by this call belongs to the schema the call operates on. */
  const declaredOwner = ({
    member,
    operand,
    owner
  }: {
    readonly member: ts.PropertyAssignment | ts.PropertyDeclaration
    readonly operand: ts.Expression
    readonly owner: ts.Declaration | undefined
  }): boolean => {
    if (ts.isPropertyAssignment(member)) return builderOwns({ member, operand })
    return (
      staticProperty(member) &&
      (owner === member.parent || (operand.kind === ts.SyntaxKind.ThisKeyword && schemaAt(operand)))
    )
  }

  /** The call is the argument of a schema operation, such as `S.decodeEffect(S.fromJsonString(S.Unknown))`. */
  const consumedByOperation = (node: ts.CallExpression): boolean => {
    const consuming = ts.isCallExpression(node.parent) ? factoryOf(node.parent.expression) : undefined
    return P.isNotUndefined(consuming) && operations.test(consuming)
  }

  return (source: ts.SourceFile, file: string) => {
    const issues: Array<{ readonly node: ts.Node; readonly message: string }> = []
    const report = (issue: { readonly node: ts.Node; readonly message: string }): void => {
      issues.push(issue)
    }
    /** `S.fromJsonString(S.Unknown)` outside an operation's own argument: arbitrary JSON has its own schema. */
    const jsonCall = ({
      node,
      factory,
      operand
    }: {
      readonly node: ts.CallExpression
      readonly factory: string
      readonly operand: ts.Expression | undefined
    }): boolean => {
      if (factory !== "fromJsonString" || P.isUndefined(operand) || factoryOf(operand) !== "Unknown") return false
      if (!consumedByOperation(node)) report({ node, message: "Use UnknownValue.FromJson for arbitrary JSON." })
      return true
    }
    /** A schema member defined by this call: it must carry the operation's own name. */
    const memberCall = (input: {
      readonly node: ts.CallExpression
      readonly factory: string
      readonly operand: ts.Expression
      readonly owner: ts.Declaration | undefined
    }): boolean => {
      const member = memberOf(input.node)
      if (P.isUndefined(member) || !declaredOwner({ member, operand: input.operand, owner: input.owner })) return false
      if (memberName(member) !== opName(input.factory)) {
        report({ node: member, message: `Name this schema member ${opName(input.factory)}.` })
      }
      return true
    }
    const inlineMessage = ({
      factory,
      operand,
      owner
    }: {
      readonly factory: string
      readonly operand: ts.Expression
      readonly owner: ts.Declaration | undefined
    }): string | undefined => {
      const view = schemaView({ expression: operand })
      if (P.isNotUndefined(view)) {
        return `Use ${view}.${opName(factory)} for ${view === "UnknownValue.FromJson" ? "arbitrary JSON" : "this schema view"}.`
      }
      return P.isUndefined(owner)
        ? undefined
        : `Use ${operand.getText(source)}.${opName(factory)} for this schema operation.`
    }
    const operationCall = ({
      node,
      factory,
      operand
    }: {
      readonly node: ts.CallExpression
      readonly factory: string
      readonly operand: ts.Expression
    }): void => {
      if (factory === "is" && isProofGuard({ call: node, operand, source })) return
      const owner = fixedSchema(operand)
      if (memberCall({ node, factory, operand, owner })) return
      const message = inlineMessage({ factory, operand, owner })
      if (P.isNotUndefined(message)) report({ node, message })
    }
    const checkFormRead = (node: ts.CallExpression): void => {
      const member = formReader(node)
      if (
        member !== undefined &&
        file !== "packages/foundation/ui-system/form/src/ScalarForm.browser.ts" &&
        submittedFormData(member.object)
      ) {
        report({
          node,
          message:
            "Decode the submission with S.fromFormData and its field schema. For scalar text use readScalarForm(Fields)(event.currentTarget)."
        })
      }
    }
    const atCall = (node: ts.CallExpression): void => {
      checkFormRead(node)
      if (!possibleOperand(node) || !possibleFactory(node.expression)) return
      const factory = factoryOf(node.expression)
      if (P.isUndefined(factory)) return
      const [operand] = node.arguments
      if (jsonCall({ node, factory, operand })) return
      if (P.isUndefined(operand) || !plainOperation({ node, factory })) return
      operationCall({ node, factory, operand })
    }
    const detachedAlias = ({
      node,
      initializer
    }: {
      readonly node: ts.VariableDeclaration
      readonly initializer: ts.Expression
    }): boolean => {
      const member = memberAccess(unwrapped(initializer))
      return P.isNotUndefined(member) && canonicalMember(member) && !nativeFacade({ node, member })
    }
    const atDeclaration = (node: ts.VariableDeclaration): void => {
      const initializer = node.initializer
      if (!isConst(node) || P.isUndefined(initializer)) return
      if (detachedAlias({ node, initializer })) {
        report({ node, message: `Read ${initializer.getText(source)} directly from its schema.` })
      }
      const preset = O.fromUndefinedOr(exactPreset(node)).pipe(O.getOrElse(() => exactConstruction(node)))
      if (P.isNotUndefined(preset)) report({ node, message: `Read ${preset} directly from its schema.` })
    }
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) atCall(node)
      if (ts.isVariableDeclaration(node)) atDeclaration(node)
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
  const templates = O.fromUndefinedOr(input.templates).pipe(O.getOrElse(A.empty))
  const virtual: R.ReadonlyRecord<string, string> = R.fromIterableWith(
    templates,
    ({ file, source }) => [`${root}/${file}`, source] as const
  )
  const host = ts.createCompilerHost(options, true)
  // Keep type-bearing JavaScript comments without building documentation trees for TS dependencies.
  host.jsDocParsingMode = ts.JSDocParsingMode.ParseForTypeInfo
  const read = host.readFile
  const get = host.getSourceFile
  const exists = host.fileExists
  const folder = host.directoryExists
  host.readFile = (file) => O.getOrElse(R.get(virtual, file), () => read(file))
  host.fileExists = (file) => R.has(virtual, file) || exists(file)
  host.directoryExists = (name) =>
    folder?.(name) === true || A.some(templates, ({ file }) => Str.startsWith(`${name}/`)(`${root}/${file}`))
  let parsed = HashMap.empty<string, ts.SourceFile>()
  host.getSourceFile = (file, languageVersion, onError, shouldCreateNewSourceFile) => {
    const known = HashMap.get(parsed, file)
    if (O.isSome(known)) return known.value
    const template = R.get(virtual, file)
    return O.isNone(template)
      ? get(file, languageVersion, onError, shouldCreateNewSourceFile)
      : ts.createSourceFile(file, template.value, languageVersion, true)
  }
  const candidates = A.filterMap([...files, ...A.map(templates, ({ file }) => file)], (file) => {
    if (!readsSchemaOperations(file) || isVendoredUi(file) || HashSet.has(excluded, file)) return Result.failVoid
    const source = host.readFile(`${root}/${file}`)
    return P.isNotUndefined(source) && (names.test(source) || /\b(?:FormData|import)\b/.test(source))
      ? Result.succeed({ file, everywhere: reachesEveryFile({ file, source }) })
      : Result.failVoid
  })
  const everywhere = A.filter(candidates, (candidate) => candidate.everywhere)
  const owned = (file: string) => {
    if (!Str.startsWith(`${root}/`)(file)) return false
    const relative = Str.slice(root.length + 1)(file)
    return readsSchemaOperations(relative) && !isVendoredUi(relative) && !HashSet.has(excluded, relative)
  }
  const limits = O.getOrElse(O.fromUndefinedOr(input.limits), () => programLimits)
  /** The issues of the files one program read, one entry a file, from the first that waits. */
  const readTogether = (batch: ReadonlyArray<string>): ReadonlyArray<ReadonlyArray<SchemaOperationIssue>> => {
    const program = ts.createProgram(
      A.map(A.dedupe([...batch, ...A.map(everywhere, ({ file }) => file)]), (file) => `${root}/${file}`),
      options,
      host
    )
    const assignments = reader({ checker: program.getTypeChecker(), owned })
    const issuesOf = (file: string): ReadonlyArray<SchemaOperationIssue> => {
      const source = program.getSourceFile(`${root}/${file}`)
      if (P.isUndefined(source)) return []
      return A.map(assignments(source, file), ({ node, message }) => ({
        file,
        line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
        message
      }))
    }
    const read = A.filterMap(batch, (file, index) =>
      index > 0 && program.getTypeCount() >= limits.types ? Result.failVoid : Result.succeed(issuesOf(file))
    )
    // The next program takes over the parsed files alone, so this one's checker can be freed.
    parsed = HashMap.fromIterable(A.map(program.getSourceFiles(), (source) => [source.fileName, source] as const))
    return read
  }
  return A.flatten(
    A.flatten(
      A.unfold(
        A.map(candidates, ({ file }) => file),
        (waiting) => {
          if (A.isReadonlyArrayEmpty(waiting)) return O.none()
          const read = readTogether(A.take(waiting, limits.files))
          const next = A.drop(waiting, read.length)
          if (A.isReadonlyArrayNonEmpty(next)) collectReleased()
          return O.some([read, next] as const)
        }
      )
    )
  )
}
