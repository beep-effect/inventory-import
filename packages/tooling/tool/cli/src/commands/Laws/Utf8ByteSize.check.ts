/**
 * Finds duplicate UTF-8 text measurements using TypeScript's resolved signatures and argument types.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { Project, ts } from "ts-morph"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { CodeFile, TestFile } from "../../Text.schema.ts"
import { listPresentFiles } from "./internal/listed.ts"
import { memberAccess } from "./internal/schemaOperationsCode.ts"

const owner = "packages/foundation/modeling/text/src/Utf8.ts"

const reads = (file: string): boolean =>
  CodeFile.is(file) &&
  file !== owner &&
  !TestFile.is(file) &&
  !/(?:^|\/)(?:fixtures|__fixtures__)\/|\.fixture\.[cm]?[jt]sx?$/.test(file)

// Both method names are written somewhere in the file for direct calls and same-file aliases. Escaped
// identifiers can spell either name without either substring. Imports and types are resolved after this filter.
const candidate = /encode|byteLength|\\[ux]/

const unwrap = (node: ts.Expression): ts.Expression =>
  ts.isParenthesizedExpression(node) ? unwrap(node.expression) : node

const lengthRead = (node: ts.Node) => {
  const member = memberAccess(node)
  return member?.key === "length" || member?.key === "byteLength" ? member : undefined
}

const outerExpression = (node: ts.Expression): ts.Expression => {
  let expression = node
  while (ts.isParenthesizedExpression(expression.parent)) expression = expression.parent
  return expression
}

const encodeSyntax = (node: ts.Expression): boolean => {
  const value = unwrap(node)
  return ts.isCallExpression(value) && memberAccess(unwrap(value.expression))?.key === "encode"
}

const sharedNamespace = (node: ts.Node): O.Option<ts.Identifier> => {
  if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) return O.none()
  if (node.moduleSpecifier.text !== "@beep/text/Utf8") return O.none()
  const binding = node.importClause?.namedBindings
  return binding !== undefined && ts.isNamespaceImport(binding) ? O.some(binding.name) : O.none()
}

const isCallee = (node: ts.Node): boolean => ts.isCallExpression(node.parent) && node.parent.expression === node

const usedAsMethod = (node: ts.Node): boolean => {
  const parent = node.parent
  return (
    isCallee(node) ||
    (ts.isVariableDeclaration(parent) && parent.initializer === node) ||
    ts.isParenthesizedExpression(parent)
  )
}

const bindingKey = (node: ts.BindingElement): string | undefined => {
  const property = node.propertyName ?? node.name
  return ts.isIdentifier(property) || ts.isStringLiteralLike(property) ? property.text : undefined
}

// Only files with plausible calls need their imports and types resolved. The syntax pass tracks potential
// aliases and temporaries by name. The checker later proves that the names refer to the required declarations.
const hasMeasurement =
  (file: string) =>
  (text: string): boolean => {
    if (!candidate.test(text)) return false
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
    const shared = A.findFirst(source.statements, sharedNamespace).pipe(O.getOrUndefined)
    const encodedLocals = MutableHashSet.empty<string>()
    const measuredLocals = MutableHashSet.empty<string>()
    let found = false
    let foundLength = false
    let foundEncoderAlias = false
    let foundSharedCall = false
    let sharedMayBeShadowed = false

    const readSize = (object: ts.Expression): void => {
      foundLength = true
      const value = unwrap(object)
      if (encodeSyntax(value)) found = true
      if (ts.isIdentifier(value)) MutableHashSet.add(measuredLocals, value.text)
    }

    const readByteLength =
      (node: ts.Node) =>
      (expression: ts.Expression): void => {
        if (!usedAsMethod(node)) return
        const object = unwrap(expression)
        if (ts.isIdentifier(object) && object.text === shared?.text) foundSharedCall = true
        else found = true
      }

    const readMember = (node: ts.Node): void => {
      const member = memberAccess(node)
      if (member === undefined) return
      if (member.key === "encode" && !isCallee(node)) foundEncoderAlias = true
      if (member.key === "length" || member.key === "byteLength") readSize(member.object)
      if (member.key === "byteLength") readByteLength(node)(member.object)
    }

    const readBinding = (node: ts.BindingElement): void => {
      const key = bindingKey(node)
      if (key === "byteLength") found = true
      if (key === "encode") foundEncoderAlias = true
    }

    const readDeclaration = (node: ts.VariableDeclaration): void => {
      const { name, initializer } = node
      if (ts.isIdentifier(name) && initializer !== undefined && encodeSyntax(initializer))
        MutableHashSet.add(encodedLocals, name.text)
    }

    const checkSharedUse = (node: ts.Identifier): void => {
      if (node.text !== shared?.text || node === shared) return
      if (memberAccess(node.parent)?.object !== node) sharedMayBeShadowed = true
    }

    const visit = (node: ts.Node): void => {
      if (found) return
      readMember(node)
      if (ts.isBindingElement(node)) readBinding(node)
      if (ts.isVariableDeclaration(node)) readDeclaration(node)
      if (ts.isIdentifier(node)) checkSharedUse(node)
      ts.forEachChild(node, visit)
    }

    const measuredLocal = (): boolean =>
      encodedLocals.pipe(
        A.fromIterable,
        A.some((name) => MutableHashSet.has(measuredLocals, name))
      )

    visit(source)
    return found || (foundEncoderAlias && foundLength) || (foundSharedCall && sharedMayBeShadowed) || measuredLocal()
  }

const isLengthUse = (node: ts.Identifier): boolean => {
  const expression = outerExpression(node)
  return lengthRead(expression.parent)?.object === expression
}

const constantScope = (declaration: ts.VariableDeclaration): ts.Block | ts.SourceFile | undefined => {
  const list = declaration.parent
  if (!ts.isVariableDeclarationList(list) || (list.flags & ts.NodeFlags.Const) === 0) return undefined
  const statement = list.parent
  if (!ts.isVariableStatement(statement)) return undefined
  if (ts.isBlock(statement.parent)) return statement.parent
  if (!ts.isSourceFile(statement.parent) || (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Export) !== 0)
    return undefined
  return statement.parent
}

const inspect =
  (checker: ts.TypeChecker) =>
  (file: ts.SourceFile): ReadonlyArray<number> => {
    const argumentType = (argument: ts.Expression): ts.Type => {
      const type = checker.getTypeAtLocation(argument)
      return checker.getBaseConstraintOfType(type) ?? type
    }

    const isString = (argument: ts.Expression): boolean => {
      if (ts.isSpreadElement(argument)) return false
      const type = argumentType(argument)
      return (
        (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Never)) === 0 &&
        checker.isTypeAssignableTo(type, checker.getStringType())
      )
    }

    const utf8Encoding = (type: ts.Type): boolean => {
      if (type.isUnion()) return A.every(type.types, utf8Encoding)
      if ((type.flags & ts.TypeFlags.Undefined) !== 0) return true
      if (!type.isStringLiteral()) return false
      const value = Str.toLowerCase(type.value)
      return value === "utf8" || value === "utf-8"
    }

    const method = (call: ts.CallExpression): ts.MethodSignature | ts.MethodDeclaration | undefined => {
      const declaration = checker.getResolvedSignature(call)?.declaration
      return declaration !== undefined && (ts.isMethodSignature(declaration) || ts.isMethodDeclaration(declaration))
        ? declaration
        : undefined
    }

    const acceptsEncoderText = (text: ts.Expression | undefined): boolean =>
      text === undefined || isString(text) || (argumentType(text).flags & ts.TypeFlags.Undefined) !== 0

    const encoderCall = (call: ts.CallExpression): boolean => {
      const declaration = method(call)
      if (declaration === undefined || !ts.isIdentifier(declaration.name) || declaration.name.text !== "encode")
        return false
      const origin = declaration.getSourceFile().fileName
      return (
        (/(?:^|\/)@types\/node\/util\.d\.ts$/.test(origin) ||
          /(?:^|\/)typescript\/lib\/lib\.(?:dom|webworker)\.d\.ts$/.test(origin)) &&
        acceptsEncoderText(call.arguments[0])
      )
    }

    const takesUtf8 = (call: ts.CallExpression): boolean => {
      const [text, encoding] = call.arguments
      if (text === undefined || !isString(text)) return false
      return encoding === undefined || (!ts.isSpreadElement(encoding) && utf8Encoding(argumentType(encoding)))
    }

    const bufferCall = (call: ts.CallExpression): boolean => {
      const declaration = method(call)
      if (declaration === undefined || !ts.isIdentifier(declaration.name) || declaration.name.text !== "byteLength")
        return false
      return /(?:^|\/)@types\/node\/buffer\.d\.ts$/.test(declaration.getSourceFile().fileName) && takesUtf8(call)
    }

    const referencedValue = (node: ts.Identifier): ts.Symbol | undefined => {
      const { parent } = node
      if (ts.isExportSpecifier(parent)) return checker.getExportSpecifierLocalTargetSymbol(parent)
      if (ts.isShorthandPropertyAssignment(parent)) return checker.getShorthandAssignmentValueSymbol(parent)
      return checker.getSymbolAtLocation(node)
    }

    // Follow a private const through all its uses, including nested functions. Any use of the bytes
    // themselves (including a shorthand object property or an alias) makes the encode a binary operation.
    const localLengthUses = (declaration: ts.VariableDeclaration): ReadonlyArray<ts.Node> => {
      const { name } = declaration
      const scope = constantScope(declaration)
      if (!ts.isIdentifier(name) || scope === undefined) return []
      const symbol = checker.getSymbolAtLocation(name)
      if (symbol === undefined) return []

      const lengths: Array<ts.Node> = []
      let usesBytes = false
      const use = (node: ts.Identifier): void => {
        if (node.text !== name.text || node === name || ts.isPartOfTypeNode(node)) return
        if (referencedValue(node) !== symbol) return
        if (isLengthUse(node)) lengths.push(node)
        else usesBytes = true
      }
      const visit = (node: ts.Node): void => {
        if (usesBytes) return
        if (ts.isIdentifier(node)) use(node)
        ts.forEachChild(node, visit)
      }
      visit(scope)
      return usesBytes ? [] : lengths
    }

    const places: Array<number> = []
    const record = (node: ts.Node): void => {
      places.push(node.getStart(file))
    }
    const recordEncoder = (call: ts.CallExpression): void => {
      const result = outerExpression(call)
      const parent = result.parent
      if (lengthRead(parent)?.object === result) record(parent)
      if (ts.isVariableDeclaration(parent) && parent.initializer === result) A.forEach(localLengthUses(parent), record)
    }
    const walk = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        if (bufferCall(node)) record(node)
        else if (encoderCall(node)) recordEncoder(node)
      }
      ts.forEachChild(node, walk)
    }
    walk(file)
    return A.sort(places, Num.Order)
  }

const fail = (message: string): Line => err(`utf8-byte-size:check FAIL  ${message}`)

/**
 * Checks Git-visible production code for duplicate UTF-8 text measurements and names each place to migrate.
 *
 * @category programs
 */
export const utf8ByteSize = Effect.fn("Utf8ByteSize.utf8ByteSize")(function* (): Effect.fn.Return<
  ReadonlyArray<Line>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const listed = yield* listPresentFiles({ keep: reads, concurrency: 16 })
  if (Result.isFailure(listed)) return [fail(`git could not list the files: ${listed.failure}`)]

  const files = yield* Effect.forEach(
    A.sort(listed.success, Str.Order),
    Effect.fnUntraced(function* (
      file: string
    ): Effect.fn.Return<
      { readonly file: string; readonly path: string; readonly text: string } | undefined,
      RepoError
    > {
      const path = repo.join(repo.root, file)
      const text = yield* repo.text(path)
      return hasMeasurement(file)(text) ? { file, path, text } : undefined
    }),
    { concurrency: 16 }
  )
  const candidates = A.filter(files, (file) => file !== undefined)
  const clean = [out("utf8-byte-size:check OK  production UTF-8 text measurement uses @beep/text/Utf8")]
  if (A.isReadonlyArrayEmpty(candidates)) return clean
  const project = new Project({
    compilerOptions: {
      allowJs: true,
      jsx: ts.JsxEmit.ReactJSX,
      lib: ["lib.esnext.d.ts", "lib.dom.d.ts"],
      module: ts.ModuleKind.ESNext,
      moduleDetection: ts.ModuleDetectionKind.Force,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
      noEmit: true,
      skipLibCheck: true,
      strict: true,
      typeRoots: [repo.join(repo.root, "node_modules", "@types")],
      types: ["node"]
    }
  })
  const sources = A.map(candidates, ({ file, path, text }) => ({
    file,
    source: project.createSourceFile(path, text, { overwrite: true })
  }))
  const program = project.getProgram().compilerObject
  const errors = program.getOptionsDiagnostics()
  if (A.isReadonlyArrayNonEmpty(errors))
    return A.map(errors, ({ messageText }) => fail(ts.flattenDiagnosticMessageText(messageText, " ")))

  const scan = inspect(program.getTypeChecker())
  const places = A.flatMap(sources, ({ file, source }) => {
    const node = source.compilerNode
    return A.map(scan(node), (offset) => {
      const { line, character } = node.getLineAndCharacterOfPosition(offset)
      return err(`${file}:${line + 1}:${character + 1}  measure with Utf8.byteLength or Utf8.size from @beep/text/Utf8`)
    })
  })
  return A.isReadonlyArrayNonEmpty(places) ? [fail("duplicate UTF-8 text measurements"), ...places] : clean
})
