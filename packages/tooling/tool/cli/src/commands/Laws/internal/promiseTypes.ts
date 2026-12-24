/**
 * The checker's half of the Promise ban: every expression of a file whose type is a Promise, read by TypeScript's own
 * checker (the repository's `typescript`, version 7, through its `unstable/async` API, over each file's own project),
 * whatever its name. The names and oxlint's typed rules miss a Promise that no name says and nothing leaves floating:
 * a function of ours that returns one (`export const ask = (input) => locks.request(…)`), one bound to a name, passed
 * on, or returned by an arrow's `void` body. This half finds each of them, by the type alone.
 *
 * **Details**
 *
 * What passes: a Promise a function returns into a slot whose own type asks for one, a callback whose contextual type
 * returns a Promise (`Effect.tryPromise({ try: () => fetch(…) })`, `Effect.promise(() => …)`, `React.lazy(() =>
 * import(…))`, Better Auth's hooks, a test of vitest's). Such a slot's type says Promise, which only a library, an
 * entry point may write, so the edge stays where the law puts it. A type is a Promise when its own
 * name is `Promise` or `PromiseLike`, or it is a union of them and nothing but `null`, `undefined` or `void`
 * (`Awaitable<void>` is one; React 19's `ReactNode`, which holds a Promise among much else, is not).
 *
 * What stays open: a slot typed by a generic parameter takes the function's own type, so `identity(() => fetch(…))`
 * passes; and a type that is a Promise under another name (a class of a library that extends one) passes.
 *
 * TypeScript 7.0's server fails on a tuple type (an empty array literal's, `[]`): "not *checker.TupleType". A tuple is
 * no Promise, so no array literal is asked about, and a failure with those words is read as "not a Promise" for the
 * one node or union it is about, found by halving the batch; any other failure is said, never passed over. Nor is an
 * expression whose syntax says it is no Promise (`neverPromises`), nor what a call calls: on this repository that
 * halves what is asked.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Iterable from "effect/Iterable"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { ArrowFunction, FunctionExpression, Node, SourceFile } from "typescript/unstable/ast"
import { SyntaxKind } from "typescript/unstable/ast"
import {
  isArrowFunction,
  isCallExpression,
  isExpression,
  isFunctionExpression,
  isIdentifier,
  isNewExpression,
  isOuterExpression,
  isPropertyAccessExpression,
  isReturnStatement
} from "typescript/unstable/ast/is"
import type { Checker, Project, Type } from "typescript/unstable/async"
import { SignatureKind, TypeFlags } from "typescript/unstable/async"

import type { RepoError } from "../../../Cli.errors.ts"
import { collapsedLine } from "../../../Text.schema.ts"
import { $I } from "../../../internal/identity.ts"
import { ask, failedTo, openChecker } from "./checkerApi.ts"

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

/** What a call of the checker's API hands back, as `Effect.promise` takes it. */
type Asked<A> = Parameters<typeof Effect.promise<A>>[0]

/** The words of TypeScript 7.0's failure on a tuple type, which is no Promise. */
const tupleFailure = "not *checker.TupleType"

/** TypeScript 7.0's failure on a tuple type: the type it was asked about is no Promise. */
class TupleTypeUnsupported extends S.TaggedError<TupleTypeUnsupported, { readonly brand: unique symbol }>(
  $I.id("TupleTypeUnsupported")
)("TupleTypeUnsupported", {}, { description: "TypeScript 7.0's checker failed on a tuple type, no Promise" }) {}

/** The encoded value of `TupleTypeUnsupported`, written out. */
declare namespace TupleTypeUnsupported {
  export interface Encoded {
    readonly _tag: "TupleTypeUnsupported"
  }
}

/**
 * One call of the checker's API about a type that may be a tuple: TypeScript 7.0's failure on one, told by its words,
 * is `TupleTypeUnsupported`; any other a `RepoError` that names what was asked.
 */
const askTupled = <A>(input: {
  readonly what: string
  readonly call: Asked<A>
}): Effect.Effect<A, RepoError | TupleTypeUnsupported> =>
  Effect.tryPromise({
    try: input.call,
    catch: (cause) =>
      Str.includes(tupleFailure)(Formatter.format(cause))
        ? TupleTypeUnsupported.make({})
        : failedTo({ what: input.what, cause })
  })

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
  readonly type: O.Option<Type>
}): Effect.fn.Return<boolean, RepoError> {
  if (O.isNone(input.type)) return false
  const type = input.type.value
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
    const members = yield* askTupled({ what: "list a union's members", call: () => type.getTypes() }).pipe(
      Effect.asSome,
      Effect.catchTag("TupleTypeUnsupported", () => Effect.succeedNone)
    )
    if (O.isNone(members)) return false
    const kept = A.filter(members.value, (member) => (member.flags & nullish) === 0)
    if (A.isReadonlyArrayEmpty(kept)) return false
    const other = yield* Effect.findFirst(kept, (member) =>
      Effect.map(isPromise({ reading: input.reading, type: O.some(member) }), (promised) => !promised)
    )
    return O.isNone(other)
  }
  const symbol = yield* ask({ what: "name a type", call: () => type.getSymbol() })
  return O.exists(O.fromUndefinedOr(symbol), (named) => named.name === "Promise" || named.name === "PromiseLike")
})

/**
 * The kinds of expression no Promise is, by their syntax alone: a literal, `this`, a function, a class, an object or
 * array literal (an empty one is also what TypeScript 7.0 fails on), a JSX element, and an operator whose answer is a
 * boolean, a number, a string or `undefined`. What is inside one is still asked about.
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

/** The types of `nodes`, in order; a node TypeScript 7.0 fails on as a tuple is none, found by halving the batch. */
const typesOf = Effect.fnUntraced(function* (input: {
  readonly checker: Checker
  readonly nodes: ReadonlyArray<Node>
}): Effect.fn.Return<ReadonlyArray<O.Option<Type>>, RepoError> {
  const { checker, nodes } = input
  const asked = yield* askTupled({
    what: "type a file's expressions",
    call: () => checker.getTypeAtLocation(nodes)
  }).pipe(
    Effect.map((types) => O.some(A.map(types, O.fromUndefinedOr))),
    Effect.catchTag("TupleTypeUnsupported", () => Effect.succeedNone)
  )
  if (O.isSome(asked)) return asked.value
  if (A.length(nodes) === 1) return [O.none()]
  const half = Math.floor(A.length(nodes) / 2)
  const first = yield* typesOf({ checker, nodes: A.take(nodes, half) })
  const rest = yield* typesOf({ checker, nodes: A.drop(nodes, half) })
  return A.appendAll(first, rest)
})

/** Whether a node is a function written where it is handed on: an arrow or a function expression. */
const isInlineFunction = (node: Node): node is ArrowFunction | FunctionExpression =>
  isArrowFunction(node) || isFunctionExpression(node)

/** A node with the brackets and `as` around it: what its parent sees. */
const outermost = (node: Node): Node => (isOuterExpression(node.parent) ? outermost(node.parent) : node)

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
    isPromise({ reading: input.reading, type: O.fromUndefinedOr(returned) })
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

/** Owns one compiler process and closes it as soon as this batch has been read. */
const readBatch = Effect.fn("promiseTypes.readBatch")(function* (
  input: CheckerInput
): Effect.fn.Return<CheckedRead, RepoError, Scope.Scope> {
  const path = (file: string) => `${input.root}/${file}`
  const api = yield* openChecker(input.root)
  const snapshot = yield* ask({
    what: "open the files",
    call: () => api.updateSnapshot({ openFiles: A.map(input.files, path) })
  })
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
    input.files,
    Effect.fnUntraced(
      function* (file): Effect.fn.Return<CheckedRead, RepoError> {
        const project = yield* ask({
          what: `find ${file}'s project`,
          call: () => snapshot.getDefaultProjectForFile(path(file))
        })
        if (project === undefined)
          return { places: [], unread: [{ file, why: "no project of the repository holds it" }] }
        const source = yield* ask({ what: `read ${file}`, call: () => project.program.getSourceFile(path(file)) })
        if (source === undefined) return { places: [], unread: [{ file, why: "its project does not read it" }] }
        const places = yield* placesOf({ reading: readingOf(project), file, source })
        return { places, unread: [] }
      },
      (effect, file) =>
        Effect.catch(effect, (error) =>
          Effect.succeed<CheckedRead>({ places: [], unread: [{ file, why: error.message }] })
        )
    ),
    { concurrency: 8 }
  )
  return {
    places: A.flatMap(read, (one): ReadonlyArray<CheckedPlace> => one.places),
    unread: A.flatMap(read, (one): ReadonlyArray<CheckedUnread> => one.unread)
  }
}, Effect.scoped)

/** A compiler retains every project graph it opens until it closes. Bound that working set on small workers. */
const filesPerCompiler = 128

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
 * Reads every file in its own project, releasing the compiler's project graphs between batches.
 *
 * @category programs
 */
export const checkedPromises = Effect.fn("promiseTypes.checkedPromises")(function* (
  input: CheckerInput & { readonly projects: ReadonlyArray<string> }
): Effect.fn.Return<CheckedRead, RepoError> {
  const batches = yield* Effect.forEach(projectBatches(input), (files) => readBatch({ root: input.root, files }), {
    concurrency: 1
  })
  return {
    places: A.flatMap(batches, (batch) => batch.places),
    unread: A.flatMap(batches, (batch) => batch.unread)
  }
})
