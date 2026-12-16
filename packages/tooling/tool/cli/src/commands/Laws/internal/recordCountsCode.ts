/**
 * Proves key counts against the resolved Effect exports and dictionary type.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { Project, ts } from "ts-morph"

import { folderOf } from "./identityChains.ts"
import { emptinessTests } from "./idiomsCode.ts"
import { parsedAs } from "./tryCode.ts"
import { isVendoredUi } from "./uiPackages.ts"

const protectedPath =
  /(?:^|\/)(?:\.agents|\.claude|\.codex|\.generated|\.scratch|\.state|dist|dist-ssr|node_modules|vendor)(?:\/|$)/
const installedEffect = /\/node_modules\/effect\/(?:dist|src)\/(Array|Function|Record)(?:\.d)?\.ts$/

type Api = NonNullable<ReturnType<typeof apiName>>
type ApiOf = (node: ts.Expression) => Api | undefined

/**
 * Whether a repository path can contain a maintained Record count.
 *
 * @category predicates
 */
export const readsRecordCounts = (file: string): boolean =>
  /\.(?:ts|tsx|mts|cts)$/.test(file) && !/\.d\.[cm]?ts$/.test(file) && !protectedPath.test(file) && !isVendoredUi(file)

/**
 * A location and replacement for a proven key count.
 *
 * @category models
 */
export interface RecordCountIssue {
  readonly file: string
  readonly line: number
  readonly message: string
}

interface ScanInput {
  readonly root: string
  readonly files: ReadonlyArray<string>
  readonly excluded: HashSet.HashSet<string>
}

interface KeyRead {
  readonly keys: ts.Expression
  readonly record: ts.Expression
}

const parentheses = (node: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(node) ? parentheses(node.expression) : node

const apiName = (text: string) => {
  if (text === "Array.length" || text === "Function.pipe" || text === "Record.keys") return text
  return undefined
}

const call = (node: ts.Expression): ts.CallExpression | undefined => {
  const bare = parentheses(node)
  return ts.isCallExpression(bare) &&
    !ts.isOptionalChain(bare) &&
    bare.typeArguments === undefined &&
    !A.some(bare.arguments, ts.isSpreadElement)
    ? bare
    : undefined
}

/** Normalize a direct call or a short pipe into its input and ordered stages. */
const stagesOf = (apiOf: ApiOf) => (expression: ts.Expression) => {
  const invoked = call(expression)
  if (invoked === undefined) return undefined
  const [input, ...stages] = invoked.arguments
  if (input === undefined) return undefined
  if (apiOf(invoked.expression) === "Function.pipe") return { input, stages }
  return A.isReadonlyArrayEmpty(stages) ? { input, stages: [invoked.expression] } : undefined
}

const countReader = (apiOf: ApiOf) => {
  const stages = stagesOf(apiOf)
  const keysOf = (expression: ts.Expression): KeyRead | undefined => {
    const chain = stages(expression)
    if (chain === undefined || chain.stages.length !== 1) return undefined
    const keys = chain.stages[0]
    return keys !== undefined && apiOf(keys) === "Record.keys" ? { keys, record: chain.input } : undefined
  }
  const keysThenLength = (keys: ts.Expression) => (length: ts.Expression) =>
    apiOf(keys) === "Record.keys" && apiOf(length) === "Array.length"
  const countCall = (expression: ts.CallExpression): KeyRead | undefined => {
    const chain = stages(expression)
    if (chain === undefined) return undefined
    const [first, second, ...rest] = chain.stages
    if (first === undefined || A.isReadonlyArrayNonEmpty(rest)) return undefined
    if (second === undefined) return apiOf(first) === "Array.length" ? keysOf(chain.input) : undefined
    return keysThenLength(first)(second) ? { keys: first, record: chain.input } : undefined
  }
  return (node: ts.Node): KeyRead | undefined => {
    if (ts.isCallExpression(node)) return countCall(node)
    if (!ts.isPropertyAccessExpression(node) || ts.isOptionalChain(node) || node.name.text !== "length")
      return undefined
    return keysOf(node.expression)
  }
}

const importedName = (binding: ts.ImportSpecifier) => binding.propertyName?.text ?? binding.name.text

const valueImport = (statement: ts.Statement) => {
  if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) return undefined
  const module = statement.moduleSpecifier.text
  const clause = statement.importClause
  if (clause === undefined) return undefined
  const bindings = clause.namedBindings
  if (bindings === undefined || clause.phaseModifier !== undefined || !Str.startsWith("effect/")(module))
    return undefined
  return { name: Str.slice("effect/".length)(module), bindings }
}

const importsOf = (source: ts.SourceFile): ApiOf => {
  const names = MutableHashMap.empty<string, string>()
  const register = (statement: ts.Statement) => {
    const imported = valueImport(statement)
    if (imported === undefined) return
    const { name, bindings } = imported
    if (ts.isNamespaceImport(bindings)) {
      MutableHashMap.set(names, bindings.name.text, name)
      return
    }
    for (const binding of bindings.elements) {
      if (!binding.isTypeOnly) MutableHashMap.set(names, binding.name.text, `${name}.${importedName(binding)}`)
    }
  }
  for (const statement of source.statements) register(statement)
  return (expression) => {
    const node = parentheses(expression)
    if (ts.isIdentifier(node))
      return apiName(
        names.pipe(
          MutableHashMap.get(node.text),
          O.getOrElse(() => "")
        )
      )
    if (!ts.isPropertyAccessExpression(node) || ts.isOptionalChain(node) || !ts.isIdentifier(node.expression)) {
      return undefined
    }
    return apiName(
      `${names.pipe(
        MutableHashMap.get(node.expression.text),
        O.getOrElse(() => "")
      )}.${node.name.text}`
    )
  }
}

const declaredApi =
  (checker: ts.TypeChecker) =>
  (symbol: ts.Symbol): Api | undefined => {
    const target = (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol
    const declaration = target.valueDeclaration ?? A.head(target.declarations ?? []).pipe(O.getOrUndefined)
    const module =
      declaration === undefined ? undefined : installedEffect.exec(declaration.getSourceFile().fileName)?.[1]
    return module === undefined ? undefined : apiName(`${module}.${target.getName()}`)
  }

const importedBinding = (namespace: boolean) => (binding: ts.Symbol) =>
  (binding.flags & ts.SymbolFlags.Alias) !== 0 &&
  A.some(binding.declarations ?? [], (declaration) =>
    namespace ? ts.isNamespaceImport(declaration) : ts.isImportSpecifier(declaration)
  )

const resolvedApi =
  (checker: ts.TypeChecker) =>
  (expression: ts.Expression): Api | undefined => {
    const node = parentheses(expression)
    const member = ts.isPropertyAccessExpression(node) ? node : undefined
    const binding = checker.getSymbolAtLocation(member === undefined ? node : member.expression)
    if (binding === undefined || !importedBinding(member !== undefined)(binding)) return undefined
    const symbol = member === undefined ? binding : checker.getSymbolAtLocation(member.name)
    if (symbol === undefined) return undefined
    return declaredApi(checker)(symbol)
  }

const provenApi = (input: { readonly checker: ts.TypeChecker; readonly source: ts.SourceFile }): ApiOf => {
  const lexical = importsOf(input.source)
  const resolved = resolvedApi(input.checker)
  return (node) => {
    const api = lexical(node)
    return api !== undefined && resolved(node) === api ? api : undefined
  }
}

const assertion = (node: ts.Node) =>
  ts.isAsExpression(node) || ts.isTypeAssertionExpression(node) || ts.isNonNullExpression(node)

const hasAssertion = (node: ts.Node): boolean =>
  assertion(node) || ts.forEachChild(node, (child) => (hasAssertion(child) ? true : undefined)) === true

const assertedInitializer = (checker: ts.TypeChecker) => (node: ts.Expression) => {
  const symbol = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(node) ? node.name : node)
  const declaration = symbol?.valueDeclaration
  return (
    declaration !== undefined &&
    ts.isVariableDeclaration(declaration) &&
    declaration.initializer !== undefined &&
    hasAssertion(declaration.initializer)
  )
}

const classType = (type: ts.Type) => ((type.getSymbol()?.flags ?? 0) & ts.SymbolFlags.Class) !== 0

const nonDictionary = (checker: ts.TypeChecker) => (type: ts.Type) => {
  return (
    (type.flags & ts.TypeFlags.Object) === 0 ||
    classType(type) ||
    checker.isArrayType(type) ||
    checker.isTupleType(type) ||
    A.isReadonlyArrayNonEmpty(checker.getSignaturesOfType(type, ts.SignatureKind.Call)) ||
    A.isReadonlyArrayNonEmpty(checker.getSignaturesOfType(type, ts.SignatureKind.Construct))
  )
}

const dictionaryReader =
  (checker: ts.TypeChecker) =>
  (record: ts.Expression): boolean => {
    if (hasAssertion(record)) return false
    const node = parentheses(record)
    if (assertedInitializer(checker)(node)) return false
    const type = checker.getTypeAtLocation(node)
    if (nonDictionary(checker)(type)) return false
    const indexes = checker.getIndexInfosOfType(type)
    if (A.some(indexes, ({ keyType }) => (keyType.flags & ts.TypeFlags.String) === 0)) return false
    const properties = checker.getPropertiesOfType(type)
    if (A.isReadonlyArrayEmpty(indexes) && A.isReadonlyArrayEmpty(properties)) return ts.isObjectLiteralExpression(node)
    return A.every(
      properties,
      (property) =>
        !/^(?:__@|\d+$)/.test(property.getName()) &&
        !A.some(property.declarations ?? [], (member) => ts.isMethodDeclaration(member) || ts.isMethodSignature(member))
    )
  }

const walk = (visit: (node: ts.Node) => void): ((node: ts.Node) => void) => {
  const next = (node: ts.Node): void => {
    visit(node)
    ts.forEachChild(node, next)
  }
  return next
}

const hasCount = (source: ts.SourceFile): boolean => {
  const read = countReader(importsOf(source))
  const some = (node: ts.Node): true | undefined => (read(node) === undefined ? ts.forEachChild(node, some) : true)
  return some(source) === true
}

const loopTarget = (node: ts.Node) => {
  const parent = node.parent
  return (
    parent !== undefined && (ts.isForInStatement(parent) || ts.isForOfStatement(parent)) && parent.initializer === node
  )
}

const assignment = (operator: ts.SyntaxKind) =>
  operator >= ts.SyntaxKind.FirstAssignment && operator <= ts.SyntaxKind.LastAssignment

const writesTo = (node: ts.Node): boolean => {
  const parent = node.parent
  if (ts.isDeleteExpression(parent) || ts.isPostfixUnaryExpression(parent)) return true
  if (ts.isPrefixUnaryExpression(parent))
    return parent.operator === ts.SyntaxKind.PlusPlusToken || parent.operator === ts.SyntaxKind.MinusMinusToken
  if (!ts.isBinaryExpression(parent) || parent.left !== node) return false
  return assignment(parent.operatorToken.kind)
}

const existingTest = (existing: HashSet.HashSet<number>) => (node: ts.Node) =>
  assertion(node) ||
  ((ts.isBinaryExpression(node) || ts.isPrefixUnaryExpression(node)) && HashSet.has(existing, node.getStart()))

const unsafeUse = (input: {
  readonly node: ts.Node
  readonly source: ts.SourceFile
  readonly existing: HashSet.HashSet<number>
}): boolean => {
  const covered = existingTest(input.existing)
  let child = input.node
  for (let parent = child.parent; parent !== undefined && !ts.isStatement(parent); parent = child.parent) {
    if (HashSet.has(input.existing, child.getStart(input.source))) return true
    if (writesTo(child)) return true
    if (covered(parent)) return true
    child = parent
  }
  return HashSet.has(input.existing, child.getStart(input.source)) || loopTarget(child)
}

const issuesIn = (input: {
  readonly checker: ts.TypeChecker
  readonly source: ts.SourceFile
  readonly file: string
}) => {
  const { checker, source, file } = input
  const read = countReader(provenApi({ checker, source }))
  const isDictionary = dictionaryReader(checker)
  const parsed = parsedAs({ file, source: source.text })
  const existing = parsed.program.pipe(O.match({ onNone: A.empty, onSome: emptinessTests }), HashSet.fromIterable)
  const issues: Array<RecordCountIssue> = []
  walk((node) => {
    const count = read(node)
    if (count === undefined || unsafeUse({ node, source, existing }) || !isDictionary(count.record)) return
    const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
    const keys = parentheses(count.keys)
    const namespace = ts.isPropertyAccessExpression(keys) ? keys.expression.getText(source) : "R"
    const record = count.record.getText(source)
    const argument = /[\r\n]/.test(record) || Str.length(record) > 80 ? "record" : record
    issues.push({
      file,
      line,
      message: `Use ${namespace}.size(${argument}) from effect/Record to count keys directly.`
    })
  })(source)
  return issues
}

const readConfig = (path: string) => {
  if (!ts.sys.fileExists(path)) return undefined
  const read = ts.readConfigFile(path, ts.sys.readFile)
  return read.error === undefined
    ? ts.parseJsonConfigFileContent(read.config, ts.sys, folderOf(path), undefined, path)
    : undefined
}

const projectsIn = (root: string) => {
  const configs = MutableHashMap.empty<string, ts.ParsedCommandLine | undefined>()
  const configAt = (path: string) => {
    if (!MutableHashMap.has(configs, path)) MutableHashMap.set(configs, path, readConfig(path))
    return configs.pipe(MutableHashMap.get(path), O.getOrUndefined)
  }
  const fallback: ts.CompilerOptions = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    types: []
  }
  return (file: string): ts.CompilerOptions => {
    let dir = folderOf(file)
    while (dir === root || Str.startsWith(`${root}/`)(dir)) {
      for (const name of ["tsconfig.json", "tsconfig.test.json", "tsconfig.config.json"]) {
        const config = configAt(`${dir}/${name}`)
        if (config !== undefined && A.contains(config.fileNames, file)) return config.options
      }
      dir = folderOf(dir)
    }
    return fallback
  }
}

const hasCandidate = (path: string): boolean => {
  const text = ts.sys.readFile(path)
  if (text === undefined || !Str.includes("effect/Record")(text)) return false
  return hasCount(ts.createSourceFile(path, text, ts.ScriptTarget.ESNext, true))
}

const strictNullChecks = (options: ts.CompilerOptions) => options.strictNullChecks ?? options.strict

const candidatesByProject = ({ root, files, excluded }: ScanInput) => {
  const projectOf = projectsIn(root)
  const projects: Array<readonly [ts.CompilerOptions, Array<string>]> = []
  const eligible = (file: string) =>
    readsRecordCounts(file) && !HashSet.has(excluded, file) && hasCandidate(`${root}/${file}`)
  for (const file of files) {
    if (!eligible(file)) continue
    const options = projectOf(`${root}/${file}`)
    if (strictNullChecks(options) !== true) continue
    const project = A.findFirst(projects, ([key]) => key === options)
    if (O.isNone(project)) projects.push([options, [file]])
    else project.value[1].push(file)
  }
  return projects
}

/**
 * Scan the requested files in their TypeScript projects, resolving imports only after a syntax prefilter.
 *
 * @category programs
 */
export const scanRecordCounts = (input: ScanInput): ReadonlyArray<RecordCountIssue> => {
  const { root, files } = input
  const projects = candidatesByProject(input)
  const byFile = MutableHashMap.empty<string, ReadonlyArray<RecordCountIssue>>()
  for (const [options, project] of projects) {
    const typed = new Project({ compilerOptions: { ...options, skipLibCheck: true } })
    for (const file of project) typed.addSourceFileAtPathIfExists(`${root}/${file}`)
    const checker = typed.getTypeChecker().compilerObject
    for (const file of project) {
      const source = typed.getSourceFile(`${root}/${file}`)?.compilerNode
      if (source !== undefined) MutableHashMap.set(byFile, file, issuesIn({ checker, source, file }))
    }
  }
  return A.flatMap(files, (file) => byFile.pipe(MutableHashMap.get(file), O.getOrElse(A.empty)))
}
