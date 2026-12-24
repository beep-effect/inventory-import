/**
 * The checker's half of the Promise ban: every expression of a file whose type is a Promise, read by the installed
 * `tsrs` compiler through its async API (`tsrs/async`), over each file's own configured project, whatever its name.
 * Up to `compilersAtOnce` compilers run side by side over project batches, and findings stay in batch order. The names
 * and oxlint's typed rules miss a Promise that no name says and nothing leaves floating: a function of ours that
 * returns one (`export const ask = (input) => locks.request(…)`), one bound to a name, passed on, or returned by an
 * arrow's `void` body. This half finds each of them, by the type alone.
 *
 * **Details**
 *
 * What passes: a Promise a function returns into a slot whose own type asks for one, a callback whose contextual type
 * returns a Promise (`Effect.tryPromise({ try: () => fetch(…) })`, `Effect.promise(() => …)`, `React.lazy(() =>
 * import(…))`, Better Auth's hooks, a test of vitest's). Such a slot's type says Promise, which only a library or an
 * entry point may write, so the edge stays where the law puts it. A type is a Promise when its own name is `Promise`
 * or `PromiseLike`, or it is a union of them and nothing but `null`, `undefined` or `void` (`Awaitable<void>` is one;
 * React 19's `ReactNode`, which holds a Promise among much else, is not).
 *
 * What stays open: a slot typed by a generic parameter takes the function's own type, so `identity(() => fetch(…))`
 * passes; and a type that is a Promise under another name (a class of a library that extends one) passes.
 *
 * Compared with TypeScript 7.0, `tsrs` parses interface `extends` and class `implements` heritage entries as
 * `TypeReference` nodes rather than `ExpressionWithTypeArguments`. Those are pure type positions where no runtime
 * Promise value can sit, so skipping them cannot hide a Promise value. Runtime `class extends` clauses remain
 * `ExpressionWithTypeArguments` and are still asked. Nor is an expression whose syntax says it is no Promise
 * (`neverPromises`), nor what a call calls: on this repository that halves what is asked.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { ArrowFunction, FunctionExpression, Node, SourceFile } from "tsrs/ast"
import { SyntaxKind } from "tsrs/ast"
import {
  isArrowFunction,
  isCallExpression,
  isExpression,
  isFunctionExpression,
  isIdentifier,
  isNewExpression,
  isPropertyAccessExpression,
  isReturnStatement
} from "tsrs/ast/is"
import type { Checker, Project, API as TsrsApi, Type } from "tsrs/async"
import { SignatureKind, TypeFlags } from "tsrs/async"

import { RepoError } from "../../../Cli.errors.ts"
import { collapsedLine } from "../../../Text.schema.ts"
import { ask, openTsrsChecker } from "./checkerApi.ts"

/**
 * One place the checker reads a Promise that no slot asks for: its file, from the root, its line, and the code.
 *
 * @category models
 */
export interface CheckedPlace {
  readonly file: string
  readonly line: number
  readonly code: string
}

/**
 * A file the checker could not read, and why.
 *
 * @category models
 */
export interface CheckedUnread {
  readonly file: string
  readonly why: string
}

/**
 * What the checker read: each place, and each file it could not read.
 *
 * @category models
 */
export interface CheckedRead {
  readonly places: ReadonlyArray<CheckedPlace>
  readonly unread: ReadonlyArray<CheckedUnread>
}

/** The types no Promise is, by their flags alone: asked nothing more. */
const plain =
  TypeFlags.Any |
  TypeFlags.Unknown |
  TypeFlags.String |
  TypeFlags.Number |
  TypeFlags.Boolean |
  TypeFlags.BigInt |
  TypeFlags.ESSymbol |
  TypeFlags.UniqueESSymbol |
  TypeFlags.Void |
  TypeFlags.Undefined |
  TypeFlags.Null |
  TypeFlags.Never |
  TypeFlags.StringLiteral |
  TypeFlags.NumberLiteral |
  TypeFlags.BigIntLiteral |
  TypeFlags.BooleanLiteral |
  TypeFlags.EnumLiteral |
  TypeFlags.TemplateLiteral

/** The members of a union a Promise may stand beside and the union still be one. */
const nullish = TypeFlags.Null | TypeFlags.Undefined | TypeFlags.Void

/** What reading one project asks: its checker, and what it already told of each type, by the type's id. */
interface Reading {
  readonly checker: Checker
  readonly told: MutableHashMap.MutableHashMap<number, boolean>
}

/** Whether a type is a Promise: named `Promise` or `PromiseLike`, or a union of them beside nothing but nullish. */
const isPromise = Effect.fnUntraced(function* (input: {
  readonly reading: Reading
  readonly type: Type
}): Effect.fn.Return<boolean, RepoError> {
  const { type } = input
  const told = MutableHashMap.get(input.reading.told, type.id)
  if (O.isSome(told)) return told.value
  const answer = yield* promiseType({ reading: input.reading, type })
  MutableHashMap.set(input.reading.told, type.id, answer)
  return answer
})

const promiseType = Effect.fnUntraced(function* (input: {
  readonly reading: Reading
  readonly type: Type
}): Effect.fn.Return<boolean, RepoError> {
  const { type } = input
  if ((type.flags & plain) !== 0) return false
  if (type.isUnionType()) {
    const members = yield* ask({ what: "list a union's members", call: () => type.getTypes() })
    const kept = A.filter(members, (member) => (member.flags & nullish) === 0)
    if (A.isReadonlyArrayEmpty(kept)) return false
    const other = yield* Effect.findFirst(kept, (member) =>
      Effect.map(isPromise({ reading: input.reading, type: member }), (promised) => !promised)
    )
    return O.isNone(other)
  }
  const symbol = yield* ask({ what: "name a type", call: () => type.getSymbol() })
  return O.exists(O.fromUndefinedOr(symbol), (named) => named.name === "Promise" || named.name === "PromiseLike")
})

/**
 * The kinds of expression no Promise is, by their syntax alone: a literal, `this`, a function, a class, an object or
 * array literal, a JSX element, and an operator whose answer is a boolean, a number, a string or `undefined`. What is
 * inside one is still asked about.
 */
const neverPromises: ReadonlyArray<SyntaxKind> = [
  SyntaxKind.StringLiteral,
  SyntaxKind.NumericLiteral,
  SyntaxKind.BigIntLiteral,
  SyntaxKind.NoSubstitutionTemplateLiteral,
  SyntaxKind.TemplateExpression,
  SyntaxKind.RegularExpressionLiteral,
  SyntaxKind.TrueKeyword,
  SyntaxKind.FalseKeyword,
  SyntaxKind.NullKeyword,
  SyntaxKind.ThisKeyword,
  SyntaxKind.SuperKeyword,
  SyntaxKind.ArrowFunction,
  SyntaxKind.FunctionExpression,
  SyntaxKind.ClassExpression,
  SyntaxKind.ObjectLiteralExpression,
  SyntaxKind.ArrayLiteralExpression,
  SyntaxKind.JsxElement,
  SyntaxKind.JsxSelfClosingElement,
  SyntaxKind.JsxFragment,
  SyntaxKind.TypeOfExpression,
  SyntaxKind.VoidExpression,
  SyntaxKind.DeleteExpression,
  SyntaxKind.PrefixUnaryExpression,
  SyntaxKind.PostfixUnaryExpression
]

/** Expression wrappers that preserve the inner expression's role for its enclosing parent. */
const outerExpressions: ReadonlyArray<SyntaxKind> = [
  SyntaxKind.ParenthesizedExpression,
  SyntaxKind.TypeAssertionExpression,
  SyntaxKind.AsExpression,
  SyntaxKind.SatisfiesExpression,
  SyntaxKind.ExpressionWithTypeArguments,
  SyntaxKind.NonNullExpression,
  SyntaxKind.PartiallyEmittedExpression
]

/** Whether a node is what a call or a `new` calls: a function or a class, never a Promise. */
const isCalled = (node: Node): boolean =>
  (isCallExpression(node.parent) || isNewExpression(node.parent)) && node.parent.expression === node

/** Whether a node is a type written out: nothing in it is a value. */
const isTypeNode = (node: Node): boolean =>
  Num.between(node.kind, { minimum: SyntaxKind.FirstTypeNode, maximum: SyntaxKind.LastTypeNode })

/** Whether a node is a name, not a value: a declaration's name, or a name after a dot (its access is asked). */
const isBareName = (node: Node): boolean =>
  isIdentifier(node) &&
  (!isExpression(node.parent) || (isPropertyAccessExpression(node.parent) && node.parent.name === node))

/** Whether a node is asked about: an expression that may be a Promise, by its place and syntax. */
const isAsked = (node: Node): boolean =>
  isExpression(node) && !isBareName(node) && !isCalled(node) && !A.contains(neverPromises, node.kind)

/** Adapt the compiler's synchronous child callbacks to one iterator, reusing its arrays of siblings. */
const childNodes = (node: Node): Iterator<Node> => {
  const children: Array<Iterable<Node>> = []
  node.forEachChild(
    (child) => {
      children.push([child])
    },
    (siblings) => {
      children.push(siblings)
    }
  )
  return Iterable.flatten(children)[Symbol.iterator]()
}

/** The nodes asked about, in compiler preorder with type-only subtrees skipped. */
const askedNodes = (file: SourceFile): ReadonlyArray<Node> => {
  function* expressions(): IterableIterator<Node> {
    const stack = [childNodes(file)]
    while (A.isArrayNonEmpty(stack)) {
      const next = A.lastNonEmpty(stack).next()
      if (next.done === true) {
        stack.pop()
        continue
      }
      const node = next.value
      if (isTypeNode(node)) continue
      yield node
      stack.push(childNodes(node))
    }
  }
  return A.fromIterable(Iterable.filter(expressions(), isAsked))
}

/** The types of `nodes`, in order. */
const typesOf = (input: {
  readonly checker: Checker
  readonly nodes: ReadonlyArray<Node>
}): Effect.Effect<ReadonlyArray<Type>, RepoError> =>
  A.isReadonlyArrayEmpty(input.nodes)
    ? Effect.succeed(A.empty<Type>())
    : ask({ what: "type a file's expressions", call: () => input.checker.getTypeAtLocation(input.nodes) })

/** Whether a node is a function written where it is handed on: an arrow or a function expression. */
const isInlineFunction = (node: Node): node is ArrowFunction | FunctionExpression =>
  isArrowFunction(node) || isFunctionExpression(node)

/** A node with the brackets and `as` around it: what its parent sees. */
const outermost = (node: Node): Node => (A.contains(outerExpressions, node.parent.kind) ? outermost(node.parent) : node)

/** The inline function a `return` returns from; none when a declaration, a method or the file holds it first. */
const returningFunction = (node: Node): O.Option<Node> => {
  if (isInlineFunction(node)) return O.some(node)
  const ends = [SyntaxKind.SourceFile, SyntaxKind.FunctionDeclaration, SyntaxKind.MethodDeclaration]
  return A.contains(ends, node.kind) ? O.none() : returningFunction(node.parent)
}

/** The function a node is what it returns, through brackets and `as`: an arrow's body, or a `return`'s value. */
const returnedFrom = (node: Node): O.Option<Node> => {
  const at = outermost(node)
  const parent = at.parent
  if (isInlineFunction(parent) && parent.body === at) return O.some(parent)
  return isReturnStatement(parent) ? returningFunction(parent) : O.none()
}

/** Whether the slot a function is handed to asks for one that returns a Promise: its contextual type says so. */
const slotAsks = Effect.fnUntraced(function* (input: {
  readonly reading: Reading
  readonly handed: Node
}): Effect.fn.Return<boolean, RepoError> {
  const { checker } = input.reading
  const handed = input.handed
  if (!isExpression(handed)) return false
  const slot = yield* ask({ what: "find a function's slot", call: () => checker.getContextualType(handed) })
  if (slot === undefined) return false
  const parts = slot.isUnionType() ? yield* ask({ what: "list a slot's members", call: () => slot.getTypes() }) : [slot]
  const returns = yield* Effect.forEach(
    parts,
    (part) =>
      Effect.flatMap(
        ask({ what: "read a slot's signatures", call: () => checker.getSignaturesOfType(part, SignatureKind.Call) }),
        (signatures) =>
          Effect.forEach(
            signatures,
            (signature) =>
              ask({ what: "read a slot's return", call: () => checker.getReturnTypeOfSignature(signature) }),
            { concurrency: 1 }
          )
      ),
    { concurrency: 1 }
  )
  const promised = yield* Effect.findFirst(A.flatten(returns), (returned) =>
    isPromise({ reading: input.reading, type: returned })
  )
  return O.isSome(promised)
})

/** The line of a place in a file, from 1. */
const lineAt = ({ at, file }: { readonly file: SourceFile; readonly at: number }): number =>
  O.match(
    A.findLastIndex(file.getLineStarts(), (start) => start <= at),
    { onNone: () => 1, onSome: (index) => index + 1 }
  )

/** The places of one file: each line with a Promise no slot asks for, once, with the code there. */
const placesOf = Effect.fnUntraced(function* (input: {
  readonly reading: Reading
  readonly file: string
  readonly source: SourceFile
}): Effect.fn.Return<ReadonlyArray<CheckedPlace>, RepoError> {
  const nodes = askedNodes(input.source)
  const types = yield* typesOf({ checker: input.reading.checker, nodes })
  const found = yield* Effect.forEach(
    A.zip(nodes, types),
    Effect.fnUntraced(function* ([node, type]): Effect.fn.Return<O.Option<CheckedPlace>, RepoError> {
      if (!(yield* isPromise({ reading: input.reading, type }))) return O.none<CheckedPlace>()
      const handed = returnedFrom(node)
      if (O.isSome(handed) && (yield* slotAsks({ reading: input.reading, handed: handed.value }))) {
        return O.none<CheckedPlace>()
      }
      const start = node.getStart(input.source)
      const code = collapsedLine(Str.slice(start, node.end)(input.source.text))
      return O.some<CheckedPlace>({
        file: input.file,
        line: lineAt({ file: input.source, at: start }),
        code: Str.takeLeft(60)(code)
      })
    }),
    { concurrency: 1 }
  )
  return A.dedupeWith(A.getSomes(found), (one, other) => one.line === other.line)
})

/** Files to open from one repository root. */
interface CheckerInput {
  readonly root: string
  readonly files: ReadonlyArray<string>
}

interface ParsedProject {
  readonly files: HashSet.HashSet<string>
  readonly references: ReadonlyArray<string>
}

interface ProjectLookup {
  readonly api: TsrsApi
  readonly root: string
  readonly known: HashSet.HashSet<string>
  readonly byFolder: R.ReadonlyRecord<string, ReadonlyArray<string>>
  readonly parsed: MutableHashMap.MutableHashMap<string, ParsedProject>
}

interface ResolvedFile {
  readonly file: string
  readonly config: O.Option<string>
}

interface BatchInput extends CheckerInput {
  readonly index: number
  readonly count: number
  readonly byFolder: R.ReadonlyRecord<string, ReadonlyArray<string>>
  readonly known: HashSet.HashSet<string>
}

const folderOf = (file: string): string => (Str.includes("/")(file) ? Str.replace(/[^/]+$/, "")(file) : "")

const ancestorFolders = (file: string): ReadonlyArray<string> => {
  const segments = Str.includes("/")(file) ? A.dropRight(Str.split("/")(file), 1) : A.empty<string>()
  return A.makeBy(A.length(segments) + 1, (index) => {
    const kept = A.take(segments, A.length(segments) - index)
    return A.isReadonlyArrayEmpty(kept) ? "" : `${A.join(kept, "/")}/`
  })
}

const referencePath = (target: string): string =>
  Str.endsWith(".json")(target) ? target : `${Str.replace(/\/$/, "")(target)}/tsconfig.json`

const isPrimaryConfig = (config: string): boolean =>
  config === "tsconfig.json" || Str.endsWith("/tsconfig.json")(config)

const sortFolderConfigs = (configs: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.appendAll(
    A.sort(A.filter(configs, isPrimaryConfig), Str.Order),
    A.sort(
      A.filter(configs, (config) => !isPrimaryConfig(config)),
      Str.Order
    )
  )

const configsByFolder = (configs: ReadonlyArray<string>): R.ReadonlyRecord<string, ReadonlyArray<string>> =>
  R.map(A.groupBy(configs, folderOf), sortFolderConfigs)

const candidateConfigs = (input: {
  readonly byFolder: R.ReadonlyRecord<string, ReadonlyArray<string>>
  readonly file: string
}): ReadonlyArray<string> =>
  A.flatMap(ancestorFolders(input.file), (folder) =>
    O.getOrElse(R.get(input.byFolder, folder), () => A.empty<string>())
  )

const readParsedProject = Effect.fnUntraced(function* (input: {
  readonly config: string
  readonly lookup: ProjectLookup
}): Effect.fn.Return<ParsedProject, RepoError> {
  const cached = MutableHashMap.get(input.lookup.parsed, input.config)
  if (O.isSome(cached)) return cached.value
  const raw = yield* ask({
    what: `parse ${input.config}`,
    call: () => input.lookup.api.parseConfigFile(input.config)
  })
  const parsed: ParsedProject = {
    files: HashSet.fromIterable(raw.fileNames),
    references:
      raw.projectReferences === undefined
        ? A.empty<string>()
        : A.map(raw.projectReferences, (ref) => referencePath(ref.path))
  }
  MutableHashMap.set(input.lookup.parsed, input.config, parsed)
  return parsed
})

const configOwnsFile = Effect.fnUntraced(function* (input: {
  readonly config: string
  readonly lookup: ProjectLookup
  readonly target: string
  readonly visited: HashSet.HashSet<string>
}): Effect.fn.Return<O.Option<string>, RepoError> {
  if (HashSet.has(input.visited, input.config) || !HashSet.has(input.lookup.known, input.config)) {
    return O.none<string>()
  }
  const project = yield* readParsedProject({ config: input.config, lookup: input.lookup })
  if (HashSet.has(project.files, input.target)) return O.some(input.config)
  const nextVisited = HashSet.add(input.visited, input.config)
  for (const reference of project.references) {
    const child = yield* configOwnsFile({
      config: reference,
      lookup: input.lookup,
      target: input.target,
      visited: nextVisited
    })
    if (O.isSome(child)) return child
  }
  return O.none<string>()
})

const configForFile = Effect.fnUntraced(function* (input: {
  readonly file: string
  readonly lookup: ProjectLookup
}): Effect.fn.Return<O.Option<string>, RepoError> {
  const target = `${input.lookup.root}/${input.file}`
  const candidates = candidateConfigs({ byFolder: input.lookup.byFolder, file: input.file })
  for (const relative of candidates) {
    const found = yield* configOwnsFile({
      config: `${input.lookup.root}/${relative}`,
      lookup: input.lookup,
      target,
      visited: HashSet.empty()
    })
    if (O.isSome(found)) return found
  }
  return O.none<string>()
})

const batchFirstFile = (files: ReadonlyArray<string>): string => O.getOrElse(A.head(files), () => "typescript")

const batchLabel = (input: {
  readonly count: number
  readonly files: ReadonlyArray<string>
  readonly index: number
}): string => `batch ${input.index + 1} of ${input.count} (${batchFirstFile(input.files)})`

const openBatchSnapshot = (input: { readonly api: TsrsApi; readonly openProjects: ReadonlyArray<string> }) =>
  Effect.acquireRelease(
    ask({
      what: "open the files",
      call: () => input.api.createSnapshot({ openProjects: input.openProjects })
    }),
    (current) =>
      Effect.ignore(ask({ what: "release the snapshot", call: () => current.dispose() }), {
        log: "Debug",
        message: "TypeScript's checker did not release its snapshot cleanly; everything it read is already said"
      })
  )

const readResolvedFile = Effect.fnUntraced(function* (input: {
  readonly entry: ResolvedFile
  readonly readingOf: (project: Project) => Reading
  readonly root: string
  readonly snapshot: { readonly getConfiguredProject: (config: string) => Project | undefined }
}): Effect.fn.Return<CheckedRead, RepoError> {
  if (O.isNone(input.entry.config)) {
    return { places: [], unread: [{ file: input.entry.file, why: "no project of the repository holds it" }] }
  }
  const project = input.snapshot.getConfiguredProject(input.entry.config.value)
  if (project === undefined) {
    return { places: [], unread: [{ file: input.entry.file, why: "no project of the repository holds it" }] }
  }
  const source = yield* ask({
    what: `read ${input.entry.file}`,
    call: () => project.program.getSourceFile(`${input.root}/${input.entry.file}`)
  })
  if (source === undefined) {
    return { places: [], unread: [{ file: input.entry.file, why: "its project does not read it" }] }
  }
  const places = yield* placesOf({ reading: input.readingOf(project), file: input.entry.file, source })
  return { places, unread: [] }
})

/** Owns one compiler process and closes it as soon as this batch has been read. */
const readBatch = Effect.fn("promiseTypes.readBatch")(
  function* (input: BatchInput): Effect.fn.Return<CheckedRead, RepoError, Scope.Scope> {
    const api = yield* openTsrsChecker(input.root)
    const lookup: ProjectLookup = {
      api,
      root: input.root,
      known: input.known,
      byFolder: input.byFolder,
      parsed: MutableHashMap.empty()
    }
    const resolved = yield* Effect.forEach(
      input.files,
      (file) => Effect.map(configForFile({ lookup, file }), (config): ResolvedFile => ({ file, config })),
      { concurrency: 1 }
    )
    const openProjects = A.dedupe(
      A.filterMap(
        resolved,
        Filter.fromPredicateOption((entry) => entry.config)
      )
    )
    if (A.isReadonlyArrayEmpty(openProjects)) {
      return {
        places: A.empty<CheckedPlace>(),
        unread: A.map(input.files, (file): CheckedUnread => ({ file, why: "no project of the repository holds it" }))
      }
    }
    const snapshot = yield* openBatchSnapshot({ api, openProjects })
    const readings = MutableHashMap.empty<Project["id"], Reading>()
    const readingOf = (project: Project): Reading =>
      readings.pipe(
        MutableHashMap.get(project.id),
        O.getOrElse(() => {
          const made: Reading = { checker: project.checker, told: MutableHashMap.empty() }
          MutableHashMap.set(readings, project.id, made)
          return made
        })
      )
    const read = yield* Effect.forEach(
      resolved,
      (entry) => readResolvedFile({ entry, readingOf, root: input.root, snapshot }),
      { concurrency: 8 }
    )
    return {
      places: A.flatMap(read, (one): ReadonlyArray<CheckedPlace> => one.places),
      unread: A.flatMap(read, (one): ReadonlyArray<CheckedUnread> => one.unread)
    }
  },
  (effect, input) =>
    effect.pipe(
      Effect.scoped,
      Effect.mapError((error) =>
        RepoError.make({
          path: batchFirstFile(input.files),
          message: `${batchLabel(input)}: ${error.message}`
        })
      )
    )
)

/** A compiler retains every project graph it opens until it closes. Bound that working set on small workers. */
const filesPerCompiler = 128

/**
 * Compilers opened side by side across batches. Each `tsrs` process peaks around 1.2 GB, so three keep four-core
 * 16 GB runners busy without exhausting memory.
 *
 * @category constants
 */
export const compilersAtOnce = 3

/**
 * Pack complete project groups together up to the compiler's existing file limit. Only oversized
 * groups split. The grouping is a locality hint. TypeScript still decides the actual project of each file.
 *
 * @category getters
 */
export const projectBatches = (input: {
  readonly files: ReadonlyArray<string>
  readonly projects: ReadonlyArray<string>
}): ReadonlyArray<ReadonlyArray<string>> => {
  const owner = (file: string) =>
    A.reduce(input.projects, "", (nearest, folder) =>
      folder.length > nearest.length && Str.startsWith(folder)(file) ? folder : nearest
    )
  const groups = R.values(A.groupBy(input.files, owner))
  const batches = A.empty<Array<string>>()
  for (const group of groups) {
    for (const part of A.chunksOf(group, filesPerCompiler)) {
      const previous = A.last(batches)
      if (O.isSome(previous) && previous.value.length + part.length <= filesPerCompiler) {
        previous.value.push(...part)
      } else {
        batches.push([...part])
      }
    }
  }
  return batches
}

/**
 * Reads every file in its own configured project, releasing each compiler's project graphs when its batch finishes.
 *
 * @category programs
 */
export const checkedPromises = Effect.fn("promiseTypes.checkedPromises")(function* (
  input: CheckerInput & { readonly projects: ReadonlyArray<string>; readonly configs: ReadonlyArray<string> }
): Effect.fn.Return<CheckedRead, RepoError> {
  const batches = projectBatches(input)
  const count = A.length(batches)
  const byFolder = configsByFolder(input.configs)
  const known = HashSet.fromIterable(A.map(input.configs, (config) => `${input.root}/${config}`))
  const read = yield* Effect.forEach(
    batches,
    (files, index) => readBatch({ root: input.root, files, index, count, byFolder, known }),
    { concurrency: compilersAtOnce }
  )
  return {
    places: A.flatMap(read, (batch) => batch.places),
    unread: A.flatMap(read, (batch) => batch.unread)
  }
})
