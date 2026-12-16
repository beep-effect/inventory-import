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

const keyReader =
  (apiOf: ApiOf) =>
  (expression: ts.Expression): KeyRead | undefined => {
    const invoked = call(expression)
    if (invoked === undefined) return undefined
    const [first, second, ...rest] = invoked.arguments
    if (first === undefined || A.isReadonlyArrayNonEmpty(rest)) return undefined
    const api = apiOf(invoked.expression)
    if (second === undefined && api === "Record.keys") return { keys: invoked.expression, record: first }
    if (second !== undefined && api === "Function.pipe" && apiOf(second) === "Record.keys") {
      return { keys: second, record: first }
    }
    return undefined
  }

const countReader = (apiOf: ApiOf) => {
  const readsKeys = keyReader(apiOf)
  return (node: ts.Node): KeyRead | undefined => {
    if (ts.isPropertyAccessExpression(node)) {
      return node.name.text === "length" && !ts.isOptionalChain(node) ? readsKeys(node.expression) : undefined
    }
    if (!ts.isCallExpression(node)) return undefined
    const invoked = call(node)
    if (invoked === undefined) return undefined
    const [first, second, third, ...rest] = invoked.arguments
    if (first === undefined || A.isReadonlyArrayNonEmpty(rest)) return undefined
    const api = apiOf(invoked.expression)
    if (api === "Array.length" && second === undefined) return readsKeys(first)
    if (api !== "Function.pipe" || second === undefined) return undefined
    if (third === undefined && apiOf(second) === "Array.length") return readsKeys(first)
    if (third !== undefined && apiOf(second) === "Record.keys" && apiOf(third) === "Array.length") {
      return { keys: second, record: first }
    }
    return undefined
  }
}

const importsOf = (source: ts.SourceFile): ApiOf => {
  const names = MutableHashMap.empty<string, string>()
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue
    const module = statement.moduleSpecifier.text
    const clause = statement.importClause
    const bindings = clause?.namedBindings
    if (!Str.startsWith("effect/")(module) || clause?.phaseModifier !== undefined || bindings === undefined) continue
    const name = Str.slice("effect/".length)(module)
    if (ts.isNamespaceImport(bindings)) MutableHashMap.set(names, bindings.name.text, name)
    else {
      for (const binding of bindings.elements) {
        if (!binding.isTypeOnly)
          MutableHashMap.set(names, binding.name.text, `${name}.${binding.propertyName?.text ?? binding.name.text}`)
      }
    }
  }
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

const resolvedApi =
  (checker: ts.TypeChecker) =>
  (expression: ts.Expression): Api | undefined => {
    const node = parentheses(expression)
    const member = ts.isPropertyAccessExpression(node) ? node : undefined
    const binding = checker.getSymbolAtLocation(member?.expression ?? node)
    const imports = binding?.declarations
    if (
      binding === undefined ||
      (binding.flags & ts.SymbolFlags.Alias) === 0 ||
      imports === undefined ||
      !A.some(imports, (declaration) =>
        member === undefined ? ts.isImportSpecifier(declaration) : ts.isNamespaceImport(declaration)
      )
    )
      return undefined
    const symbol = member === undefined ? binding : checker.getSymbolAtLocation(member.name)
    if (symbol === undefined) return undefined
    const target = (symbol.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(symbol) : symbol
    const declaration = target.valueDeclaration ?? A.head(target.declarations ?? []).pipe(O.getOrUndefined)
    const module =
      declaration === undefined ? undefined : installedEffect.exec(declaration.getSourceFile().fileName)?.[1]
    return module === undefined ? undefined : apiName(`${module}.${target.getName()}`)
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

const dictionaryReader =
  (checker: ts.TypeChecker) =>
  (record: ts.Expression): boolean => {
    if (hasAssertion(record)) return false
    const node = parentheses(record)
    const symbol = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(node) ? node.name : node)
    const declaration = symbol?.valueDeclaration
    if (
      declaration !== undefined &&
      ts.isVariableDeclaration(declaration) &&
      declaration.initializer !== undefined &&
      hasAssertion(declaration.initializer)
    )
      return false
    const type = checker.getTypeAtLocation(node)
    if (
      (type.flags & ts.TypeFlags.Object) === 0 ||
      ((type.getSymbol()?.flags ?? 0) & ts.SymbolFlags.Class) !== 0 ||
      checker.isArrayType(type) ||
      checker.isTupleType(type) ||
      A.isReadonlyArrayNonEmpty(checker.getSignaturesOfType(type, ts.SignatureKind.Call)) ||
      A.isReadonlyArrayNonEmpty(checker.getSignaturesOfType(type, ts.SignatureKind.Construct))
    )
      return false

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

const unsafeUse = (input: {
  readonly node: ts.Node
  readonly source: ts.SourceFile
  readonly existing: HashSet.HashSet<number>
}): boolean => {
  let child = input.node
  for (let parent = child.parent; parent !== undefined && !ts.isStatement(parent); parent = child.parent) {
    if (assertion(parent) || HashSet.has(input.existing, child.getStart(input.source))) return true
    if (
      ts.isDeleteExpression(parent) ||
      ts.isPostfixUnaryExpression(parent) ||
      (ts.isPrefixUnaryExpression(parent) &&
        (parent.operator === ts.SyntaxKind.PlusPlusToken || parent.operator === ts.SyntaxKind.MinusMinusToken)) ||
      (ts.isBinaryExpression(parent) &&
        parent.left === child &&
        parent.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        parent.operatorToken.kind <= ts.SyntaxKind.LastAssignment)
    )
      return true
    if (
      HashSet.has(input.existing, parent.getStart(input.source)) &&
      (ts.isBinaryExpression(parent) || ts.isPrefixUnaryExpression(parent))
    )
      return true
    child = parent
  }
  return (
    HashSet.has(input.existing, child.getStart(input.source)) ||
    (child.parent !== undefined &&
      (ts.isForInStatement(child.parent) || ts.isForOfStatement(child.parent)) &&
      child.parent.initializer === child)
  )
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

const parentFolder = (path: string): string =>
  Str.slice(
    0,
    O.getOrElse(Str.lastIndexOf(path, "/"), () => 0)
  )(path)

const projectsIn = (root: string) => {
  const configs = MutableHashMap.empty<string, ts.ParsedCommandLine | undefined>()
  const fallback: ts.CompilerOptions = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    strict: true,
    types: []
  }
  return (file: string): ts.CompilerOptions => {
    let dir = parentFolder(file)
    while (dir === root || Str.startsWith(`${root}/`)(dir)) {
      for (const name of ["tsconfig.json", "tsconfig.test.json", "tsconfig.config.json"]) {
        const path = `${dir}/${name}`
        if (!MutableHashMap.has(configs, path)) {
          const read = ts.sys.fileExists(path) ? ts.readConfigFile(path, ts.sys.readFile) : undefined
          MutableHashMap.set(
            configs,
            path,
            read === undefined || read.error !== undefined
              ? undefined
              : ts.parseJsonConfigFileContent(read.config, ts.sys, dir, undefined, path)
          )
        }
        const config = configs.pipe(MutableHashMap.get(path), O.getOrUndefined)
        if (config !== undefined && A.contains(config.fileNames, file)) return config.options
      }
      dir = parentFolder(dir)
    }
    return fallback
  }
}

/**
 * Scan the requested files in their TypeScript projects, resolving imports only after a syntax prefilter.
 *
 * @category programs
 */
export const scanRecordCounts = ({ root, files, excluded }: ScanInput): ReadonlyArray<RecordCountIssue> => {
  const projectOf = projectsIn(root)
  const projects: Array<readonly [ts.CompilerOptions, Array<string>]> = []
  for (const file of files) {
    if (!readsRecordCounts(file) || HashSet.has(excluded, file)) continue
    const path = `${root}/${file}`
    const text = ts.sys.readFile(path)
    if (text === undefined || !Str.includes("effect/Record")(text)) continue
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.ESNext, true)
    if (!hasCount(source)) continue
    const options = projectOf(path)
    if ((options.strictNullChecks ?? options.strict) !== true) continue
    const project = A.findFirst(projects, ([key]) => key === options)
    if (O.isNone(project)) projects.push([options, [file]])
    else project.value[1].push(file)
  }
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
