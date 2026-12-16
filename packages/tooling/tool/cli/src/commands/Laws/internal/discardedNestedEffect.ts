/**
 * Finds a synchronous thunk that returns an Effect immediately discarded by a success replacement.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { CallExpression, Expression, Node, SourceFile } from "typescript/unstable/ast"
import {
  isCallExpression,
  isElementAccessExpression,
  isOuterExpression,
  isPropertyAccessExpression,
  isSpreadElement
} from "typescript/unstable/ast/is"
import type { Checker, Symbol, Type } from "typescript/unstable/async"
import { API, SignatureKind, SymbolFlags, TypeFlags } from "typescript/unstable/async"

import { RepoError } from "../../../Cli.errors.ts"
import { preorder } from "./tryCode.ts"

/** The range of the sync call to repair, with one-based coordinates and an exclusive end. */
interface DiscardedNestedEffect {
  readonly file: string
  readonly line: number
  readonly column: number
  readonly endLine: number
  readonly endColumn: number
}

interface CheckerInput {
  readonly root: string
  readonly files: ReadonlyArray<string>
  readonly projects: ReadonlyArray<string>
}

interface Candidate {
  readonly discard: CallExpression
  readonly sync: CallExpression
  readonly thunk: Expression
}

const unavailable = (message: string): RepoError => RepoError.make({ path: "typescript", message })

const ask = <Value>(input: {
  readonly what: string
  readonly call: Parameters<typeof Effect.promise<Value>>[0]
}): Effect.Effect<Value, RepoError> =>
  Effect.tryPromise({
    try: input.call,
    catch: (cause) => unavailable(`TypeScript's checker could not ${input.what}: ${Formatter.format(cause)}`)
  })

const unwrap = (node: Expression): Expression => (isOuterExpression(node) ? unwrap(node.expression) : node)

/** The compiler resolves a literal element access at its key rather than at the whole expression. */
const symbolLocation = (expression: Expression): Node => {
  const node = unwrap(expression)
  return isElementAccessExpression(node) ? node.argumentExpression : node
}

const candidateSync = (node: Expression | undefined): CallExpression | undefined => {
  if (node === undefined) return undefined
  const bare = unwrap(node)
  if (!isCallExpression(bare) || bare.arguments.length !== 1) return undefined
  const callee = unwrap(bare.expression)
  if (isPropertyAccessExpression(callee) && callee.name.text !== "sync") return undefined
  return bare
}

/** TypeScript supplies its children by callback. Preserve their order for the shared iterative walk. */
const childrenOf = (node: Node): ReadonlyArray<Node> => {
  const children: Array<Node> = []
  node.forEachChild((child) => {
    children.push(child)
  })
  return children
}

function* candidates(source: SourceFile): IterableIterator<Candidate> {
  for (const node of preorder<Node>([source], childrenOf)) {
    if (!isCallExpression(node)) continue
    const callee = unwrap(node.expression)
    const receiver =
      isPropertyAccessExpression(callee) || isElementAccessExpression(callee)
        ? candidateSync(callee.expression)
        : undefined
    const argument = candidateSync(node.arguments[0])
    for (const sync of [receiver, argument]) {
      const thunk = sync?.arguments[0]
      if (sync !== undefined && thunk !== undefined && !isSpreadElement(thunk)) yield { discard: node, sync, thunk }
    }
  }
}

const declaredIn = (input: { readonly symbol: Symbol; readonly module: "Effect" | "Function" | "Pipeable" }): boolean =>
  A.some(
    input.symbol.declarations,
    ({ path }) =>
      Str.endsWith(`/node_modules/effect/dist/${input.module}.d.ts`)(path) ||
      Str.endsWith(`/node_modules/effect/src/${input.module}.ts`)(path)
  )

const resolved = Effect.fnUntraced(function* (input: {
  readonly checker: Checker
  readonly symbol: Symbol | undefined
}): Effect.fn.Return<Symbol | undefined, RepoError> {
  const { checker, symbol } = input
  if (symbol === undefined || (symbol.flags & SymbolFlags.Alias) === 0) return symbol
  return yield* ask({ what: `resolve alias ${symbol.name}`, call: () => checker.getAliasedSymbol(symbol) })
})

/** Check the declaring module's export so a namesake, including a shadowed import, cannot match. */
const isExport = Effect.fnUntraced(function* (input: {
  readonly symbol: Symbol | undefined
  readonly module: "Effect" | "Function"
  readonly name: string
}): Effect.fn.Return<boolean, RepoError> {
  const { symbol, name } = input
  if (symbol === undefined || symbol.name !== name || !declaredIn({ symbol, module: input.module })) return false
  const parent = yield* ask({ what: `find the module for ${name}`, call: () => symbol.getParent() })
  if (parent === undefined) return false
  const exports = yield* ask({ what: `read the exports of ${input.module}`, call: () => parent.getExports() })
  return exports.get(symbol.escapedName)?.id === symbol.id
})

const symbolOf = Effect.fnUntraced(function* (input: {
  readonly checker: Checker
  readonly expression: Expression
}): Effect.fn.Return<Symbol | undefined, RepoError> {
  const { checker, expression } = input
  const symbol = yield* ask({
    what: "resolve a call or pipe stage",
    call: () => checker.getSymbolAtLocation(symbolLocation(expression))
  })
  return yield* resolved({ checker, symbol })
})

const replacesInPipe = Effect.fnUntraced(function* (input: {
  readonly checker: Checker
  readonly stage: Expression | undefined
}): Effect.fn.Return<boolean, RepoError> {
  const { checker, stage } = input
  if (stage === undefined) return false
  const bare = unwrap(stage)
  if (isCallExpression(bare)) {
    if (bare.arguments.length !== 1 || A.some(bare.arguments, isSpreadElement)) return false
    const symbol = yield* symbolOf({ checker, expression: bare.expression })
    return yield* isExport({ symbol, module: "Effect", name: "as" })
  }
  const symbol = yield* symbolOf({ checker, expression: bare })
  return yield* isExport({ symbol, module: "Effect", name: "asVoid" })
})

const immediatelyDiscards = Effect.fnUntraced(function* (input: {
  readonly checker: Checker
  readonly candidate: Candidate
}): Effect.fn.Return<boolean, RepoError> {
  const {
    checker,
    candidate: { discard, sync }
  } = input
  const callee = unwrap(discard.expression)
  const symbol = yield* symbolOf({ checker, expression: callee })
  if ((isPropertyAccessExpression(callee) || isElementAccessExpression(callee)) && unwrap(callee.expression) === sync) {
    if (symbol?.name !== "pipe" || !declaredIn({ symbol, module: "Pipeable" })) return false
    return yield* replacesInPipe({ checker, stage: discard.arguments[0] })
  }
  if (yield* isExport({ symbol, module: "Function", name: "pipe" })) {
    return yield* replacesInPipe({ checker, stage: discard.arguments[1] })
  }
  if (discard.arguments.length === 1) return yield* isExport({ symbol, module: "Effect", name: "asVoid" })
  if (discard.arguments.length !== 2 || A.some(discard.arguments, isSpreadElement)) return false
  return yield* isExport({ symbol, module: "Effect", name: "as" })
})

/** Effect 4's required type marker survives type aliases and inherited Effect interfaces. */
const isEffectType = Effect.fnUntraced(function* (input: {
  readonly checker: Checker
  readonly type: Type | undefined
}): Effect.fn.Return<boolean, RepoError> {
  const { checker, type } = input
  if (type === undefined || (type.flags & (TypeFlags.Any | TypeFlags.Unknown | TypeFlags.Never)) !== 0) return false
  const marker = yield* ask({
    what: "inspect the thunk return for Effect's type marker",
    call: () => checker.getPropertyOfType(type, "~effect/Effect")
  })
  return (
    marker !== undefined &&
    (marker.flags & SymbolFlags.Optional) === 0 &&
    declaredIn({ symbol: marker, module: "Effect" })
  )
})

const returnsEffect = Effect.fnUntraced(function* (input: {
  readonly checker: Checker
  readonly thunk: Expression
}): Effect.fn.Return<boolean, RepoError> {
  const { checker, thunk } = input
  const type = yield* ask({ what: "type the sync thunk", call: () => checker.getTypeAtLocation(thunk) })
  if (type === undefined) return false
  const signatures = yield* ask({
    what: "read the thunk's call signatures",
    call: () => checker.getSignaturesOfType(type, SignatureKind.Call)
  })
  if (A.isReadonlyArrayEmpty(signatures)) return false
  const unproven = yield* Effect.findFirst(signatures, (signature) =>
    ask({ what: "read the thunk's return type", call: () => checker.getReturnTypeOfSignature(signature) }).pipe(
      Effect.flatMap((type) => isEffectType({ checker, type })),
      Effect.map((proven) => !proven)
    )
  )
  return O.isNone(unproven)
})

const scanFile = Effect.fnUntraced(function* (input: {
  readonly checker: Checker
  readonly source: SourceFile
  readonly file: string
}): Effect.fn.Return<ReadonlyArray<DiscardedNestedEffect>, RepoError> {
  const { checker, source, file } = input
  const possible = A.fromIterable(candidates(source))
  if (A.isReadonlyArrayEmpty(possible)) return []
  const symbols = yield* ask({
    what: `resolve possible sync calls in ${file}`,
    call: () => checker.getSymbolAtLocation(A.map(possible, ({ sync }) => symbolLocation(sync.expression)))
  })
  const findings = yield* Effect.forEach(
    A.zip(possible, symbols),
    Effect.fnUntraced(function* ([candidate, raw]): Effect.fn.Return<O.Option<DiscardedNestedEffect>, RepoError> {
      const symbol = yield* resolved({ checker, symbol: raw })
      if (!(yield* isExport({ symbol, module: "Effect", name: "sync" }))) return O.none()
      if (!(yield* immediatelyDiscards({ checker, candidate }))) return O.none()
      if (!(yield* returnsEffect({ checker, thunk: candidate.thunk }))) return O.none()
      const start = source.getLineAndCharacterOfPosition(candidate.sync.getStart(source))
      const end = source.getLineAndCharacterOfPosition(candidate.sync.end)
      return O.some({
        file,
        line: start.line + 1,
        column: start.character + 1,
        endLine: end.line + 1,
        endColumn: end.character + 1
      })
    }),
    { concurrency: 1 }
  )
  return A.getSomes(findings)
})

const readBatch = Effect.fnUntraced(function* (
  input: CheckerInput
): Effect.fn.Return<ReadonlyArray<DiscardedNestedEffect>, RepoError, Scope.Scope> {
  const path = (file: string) => `${input.root}/${file}`
  const api = yield* Effect.acquireRelease(
    Effect.try({
      try: () => new API({ cwd: input.root }),
      catch: (cause) => unavailable(`TypeScript's checker could not start: ${Formatter.format(cause)}`)
    }),
    (api) => Effect.ignore(ask({ what: "stop", call: () => api.close() }), { log: "Debug" })
  )
  const snapshot = yield* ask({
    what: "open files",
    call: () => api.updateSnapshot({ openFiles: A.map(input.files, path), openProjects: A.map(input.projects, path) })
  })
  const findings = yield* Effect.forEach(
    input.files,
    Effect.fnUntraced(function* (file): Effect.fn.Return<ReadonlyArray<DiscardedNestedEffect>, RepoError> {
      const preferred = yield* ask({
        what: `find ${file}'s project`,
        call: () => snapshot.getDefaultProjectForFile(path(file))
      })
      const project =
        preferred !== undefined && preferred.configFileName !== "/dev/null/inferred"
          ? preferred
          : A.findFirst(
              snapshot.getProjects(),
              (owner) => A.contains(owner.rootFiles, path(file)) && owner.configFileName !== "/dev/null/inferred"
            ).pipe(O.getOrUndefined)
      if (project === undefined) {
        return yield* unavailable(`TypeScript found no owning project for ${file}`)
      }
      const source = yield* ask({ what: `read ${file}`, call: () => project.program.getSourceFile(path(file)) })
      if (source === undefined) return yield* unavailable(`TypeScript's project does not contain ${file}`)
      return yield* scanFile({ checker: project.checker, source, file })
    }),
    { concurrency: 8 }
  )
  return A.flatten(findings)
}, Effect.scoped)

/**
 * Checks the given repository-relative files in their owning TypeScript projects.
 *
 * @category programs
 */
export const discardedNestedEffects = Effect.fn("discardedNestedEffect.discardedNestedEffects")(function* (
  input: CheckerInput
): Effect.fn.Return<ReadonlyArray<DiscardedNestedEffect>, RepoError> {
  const batches = yield* Effect.forEach(
    A.chunksOf(input.files, 128),
    (files) => readBatch({ root: input.root, files, projects: input.projects }),
    { concurrency: 1 }
  )
  return A.flatten(batches)
})
