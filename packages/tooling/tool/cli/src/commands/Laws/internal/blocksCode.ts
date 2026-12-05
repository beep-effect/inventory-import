/**
 * The Alchemy domain blocks one file declares, read from its syntax tree: a call of a block's maker, under
 * whichever name the file imported it by (`Domain.View(` through `import * as Domain from "@alchemy.run/domain"`, or
 * from `"@alchemy.run/domain/index"`, or through `import Domain = require("@alchemy.run/domain")`, `View(` through
 * `import { View } from "@alchemy.run/domain"`, `View.make(` through `import * as View from
 * "@alchemy.run/domain/View"`, `Domain["View"](` or `Domain[\`View\`](` with the name written out), a call of
 * `RpcMiddleware.Service` (`effect/rpc/RpcMiddleware`) and of `Context.Service` (`effect/Context`, a hand-written port).
 * A callee, and the object of a member, is read through what only wraps it: parentheses, `!`, `as`, `satisfies`,
 * `<T>x`, `x<T>`, an optional chain (`(Domain?.View)(`) and the last expression of a sequence (`(0, Domain.View)(`).
 * Every maker the library's index exports a block by is read (`Model`, `Aggregate`, `Decision`, `Command`, `Event`,
 * `Rejection`, `RequestContext`, `Relation` and the eleven the block-files law places); `Sealed` makes a field, not a
 * block, and is not. A pattern over the text would also take the words out of a comment, a string or a test's fixture
 * text, so the tree is read. It also says whether the file holds anything besides its blocks: a statement at its top
 * that is not an import, a declaration of types only, or one that declares a block. What it cannot see: a maker
 * passed through a name of the file's own (`const V = Domain.View`, `import V = Domain.View`), reached through a module
 * that re-exports it, or called through `.call(...)` or `.apply(...)` (`Domain.View.call(undefined, "V", {})`); a
 * type-only import makes nothing and is not read. The walk keeps its own list, so no file nests it past the stack.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { child, children, isNode, syntaxNodeTypes } from "./tryCode.ts"

/**
 * A block or service port the block-files law recognizes.
 *
 * **Details**
 *
 * This includes the eleven blocks the law places by their ending, the other blocks of the
 * library (a model, an aggregate, a decision, a command, an event, a rejection, a request context, a relation), and a
 * hand-written `Context.Service` port (which takes `.port.ts`).
 *
 * @category models
 */
// literal-case: each is the file ending that holds the block (`X.view.ts`), compared with KindEnding as written
export const BlockKind = LiteralKit([
  "view",
  "query",
  "projection",
  "stream",
  "policy",
  "saga",
  "external",
  "api",
  "rewrite",
  "compaction",
  "middleware",
  "command",
  "port",
  "model",
  "aggregate",
  "decision",
  "event",
  "rejection",
  "context",
  "relation"
]).pipe($I.annotate("BlockKind", { description: "A block or service port the block-files law recognizes." }))

export type BlockKind = typeof BlockKind.Type

export declare namespace BlockKind {
  /**
   * The block kind's spelling in a file name or declaration.
   *
   * @category models
   */
  // literal-case: these are the spellings read by the block-files law.
  export type Encoded =
    | "view"
    | "query"
    | "projection"
    | "stream"
    | "policy"
    | "saga"
    | "external"
    | "api"
    | "rewrite"
    | "compaction"
    | "middleware"
    | "command"
    | "port"
    | "model"
    | "aggregate"
    | "decision"
    | "event"
    | "rejection"
    | "context"
    | "relation"
}

/**
 * One block a file declares: its kind, its name (the class or constant it is declared under, or, for a block written
 * inside another, such as a view in a model's `views`, the name it gives itself), and its line.
 */
class BlockAt extends S.Opaque<BlockAt, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: BlockKind.pipe(S.annotateKey({ description: "What kind of block was declared" })),
    name: S.Option(S.String).pipe(S.annotateKey({ description: "The name of its declaring class or constant" })),
    tag: S.Option(S.String).pipe(S.annotateKey({ description: "The literal tag the block gives itself" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line from one" }))
  }).pipe($I.annotate("BlockAt", { description: "A file’s declared block" }))
) {}

/** One name a file picks out of a module: `Event` of `import { Event } from "./Opened.event.ts"`, a type's included. */
class PickedAt extends S.Opaque<PickedAt, { readonly brand: unique symbol }>()(
  S.Struct({
    imported: S.String.pipe(S.annotateKey({ description: "The imported name" })),
    from: S.String.pipe(S.annotateKey({ description: "The module the name was imported from" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line from one" }))
  }).pipe($I.annotate("PickedAt", { description: "A name picked from an import" }))
) {}

/**
 * The block declarations and imports read in one file
 *
 * **Details**
 *
 * What reading one file gives: its blocks, whether they are all it holds, the names it exports and those it picks, or
 * the parser's first complaint when it could not read the file.
 *
 * @category models
 */
export const BlocksRead = S.TaggedUnion({
  Read: {
    found: S.Array(BlockAt).pipe(S.annotateKey({ description: "The declared blocks in order" })),
    alone: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the file holds only blocks and supporting declarations" })
    ),
    exported: S.Array(S.String).pipe(S.annotateKey({ description: "Top-level exported names" })),
    picked: S.Array(PickedAt).pipe(S.annotateKey({ description: "Imported names in order" }))
  },
  Unread: {
    complaint: S.String.pipe(S.annotateKey({ description: "The parser complaint when reading stopped" }))
  }
}).pipe($I.annotate("BlocksRead", { description: "The block declarations and imports read in one file" }))

export type BlocksRead = typeof BlocksRead.Type

export declare namespace BlocksRead {
  /**
   * Narrows `BlocksRead` to records whose `_tag` is `"Read"`.
   *
   * @category models
   */
  export type Read = Extract<BlocksRead, { readonly _tag: "Read" }>
  /**
   * The wire representation of the `Read` case of `BlocksRead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Read {
    /**
     * The `Read` case of `BlocksRead` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Read"
      readonly found: ReadonlyArray<{
        readonly kind: BlockKind
        readonly name: O.Option<string>
        readonly tag: O.Option<string>
        readonly line: number
      }>
      readonly alone: boolean
      readonly exported: ReadonlyArray<string>
      readonly picked: ReadonlyArray<{ readonly imported: string; readonly from: string; readonly line: number }>
    }
  }
  /**
   * Narrows `BlocksRead` to records whose `_tag` is `"Unread"`. Read the decoded payload from `complaint`.
   *
   * @category models
   */
  export type Unread = Extract<BlocksRead, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `BlocksRead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `BlocksRead` in its serialized form, with `complaint`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly complaint: string
    }
  }
  /**
   * The encoded form accepted by the `BlocksRead` schema.
   *
   * @category models
   */
  export type Encoded = Read.Encoded | Unread.Encoded
}

/**
 * A file’s declared block
 *
 * @category models
 */
export type { BlockAt }

/**
 * A name picked from an import
 *
 * @category models
 */
export type { PickedAt }

/** The library's makers by the name the package's index exports them under, which is also their module's name. */
const makers: Readonly<Record<string, BlockKind>> = {
  View: "view",
  Query: "query",
  Projection: "projection",
  Stream: "stream",
  Policy: "policy",
  Saga: "saga",
  ExternalSystem: "external",
  Api: "api",
  Rewrite: "rewrite",
  Compaction: "compaction",
  Command: "command",
  Model: "model",
  Aggregate: "aggregate",
  Decision: "decision",
  Event: "event",
  Rejection: "rejection",
  RequestContext: "context",
  Relation: "relation"
}

/** The modules whose `Service` declares a block: a middleware, or a port. */
const services: Readonly<Record<string, BlockKind>> = {
  "effect/rpc/RpcMiddleware": "middleware",
  "effect/Context": "port"
}

const domain = "@alchemy.run/domain"

const nameOf: {
  (key: string): (node: Node) => O.Option<string>
  (node: Node, key: string): O.Option<string>
} = dual(2, (node: Node, key: string): O.Option<string> =>
  O.flatMap(child(node, key), (found) => O.liftPredicate(found["name"], P.isString))
)
const stringOf: {
  (key: string): (node: Node) => O.Option<string>
  (node: Node, key: string): O.Option<string>
} = dual(2, (node: Node, key: string): O.Option<string> =>
  O.flatMap(child(node, key), (found) => O.liftPredicate(found["value"], P.isString))
)
const specifiersOf = (node: Node): ReadonlyArray<Node> =>
  A.filter(A.isArray(node["specifiers"]) ? node["specifiers"] : [], isNode)
const typeOnly = (node: Node): boolean => node["importKind"] === "type"
const nodesOf: {
  (key: string): (node: Node) => ReadonlyArray<Node>
  (node: Node, key: string): ReadonlyArray<Node>
} = dual(2, (node: Node, key: string): ReadonlyArray<Node> => A.filter(A.isArray(node[key]) ? node[key] : [], isNode))

/** Nodes that only wrap the expression inside them, under `expression`: it is what they are. */
const wrappers = [
  "ParenthesizedExpression",
  "TSNonNullExpression",
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
  "TSInstantiationExpression",
  "ChainExpression"
]

/** The expression a wrapper holds, or a sequence's last, which is its value. */
const innerOf = (node: Node): O.Option<Node> =>
  A.contains(wrappers, node.type)
    ? child(node, "expression")
    : node.type === "SequenceExpression"
      ? A.last(nodesOf(node, "expressions"))
      : O.none()

/** What an expression is once every wrapper around it is taken off: `Domain.View` of `(0, Domain.View)!`. */
const unwrapped = (node: Node): Node => {
  let at = node
  let inner = innerOf(at)
  while (O.isSome(inner)) {
    at = inner.value
    inner = innerOf(at)
  }
  return at
}

/** The text a node writes out: a string, or a template with nothing put into it (`\`View\``). */
const textOf = (node: Node): O.Option<string> =>
  node.type === syntaxNodeTypes.Literal
    ? O.liftPredicate(node["value"], P.isString)
    : node.type === "TemplateLiteral" && A.isReadonlyArrayEmpty(nodesOf(node, "expressions"))
      ? O.flatMap(A.head(nodesOf(node, "quasis")), (quasi) =>
          O.flatMap(O.liftPredicate(quasi["value"], P.isObject), (value) =>
            O.liftPredicate(value["cooked"], P.isString)
          )
        )
      : O.none()

/** A module's name with a trailing `/index` taken off: `@alchemy.run/domain` of `@alchemy.run/domain/index`. */
const moduleOf = (from: string): string =>
  Str.endsWith("/index")(from) ? Str.slice(0, from.length - "/index".length)(from) : from

/** How the file's names reach a maker: a namespace and the member that is the maker, or a name that is one. */
interface Bindings {
  /** A namespace's local name, to the members of it that are makers. */
  readonly namespaces: Readonly<Record<string, Readonly<Record<string, BlockKind>>>>
  /** A local name that is a maker itself. */
  readonly names: Readonly<Record<string, BlockKind>>
}

/** The makers a module holds, by member name: the index's makers, a module's own `make`, or a `Service`. */
const membersOf = (written: string): Readonly<Record<string, BlockKind>> => {
  const from = moduleOf(written)
  return from === domain
    ? makers
    : O.match(R.get(services, from), {
        onSome: (kind) => R.singleton("Service", kind),
        onNone: () =>
          O.match(
            A.findFirst(R.toEntries(makers), ([name]) => from === `${domain}/${name}`),
            { onNone: () => R.empty<string, BlockKind>(), onSome: ([, kind]) => R.singleton("make", kind) }
          )
      })
}

/**
 * What `import Domain = require("@alchemy.run/domain")` binds: its name, as a namespace of the module's makers. One
 * that names another name (`import V = Domain.View`) binds nothing here.
 */
const requiredOf = (declaration: Node): Bindings => {
  const members = typeOnly(declaration)
    ? R.empty<string, BlockKind>()
    : O.match(
        O.flatMap(
          O.filter(
            child(declaration, "moduleReference"),
            (reference) => reference.type === "TSExternalModuleReference"
          ),
          (reference) => stringOf(reference, "expression")
        ),
        { onNone: () => R.empty<string, BlockKind>(), onSome: membersOf }
      )
  const namespaces =
    R.size(members) > 0 ? O.toArray(O.map(nameOf(declaration, "id"), (local) => [local, members] as const)) : []
  return { namespaces: R.fromEntries(namespaces), names: R.empty<string, BlockKind>() }
}

/** The `import X = ...` declarations at a file's top, `export import X = ...` included. */
const importEqualsOf = (statement: Node): ReadonlyArray<Node> =>
  statement.type === "TSImportEqualsDeclaration"
    ? A.of(statement)
    : statement.type === "ExportNamedDeclaration"
      ? O.toArray(O.filter(child(statement, "declaration"), (inner) => inner.type === "TSImportEqualsDeclaration"))
      : []

/** What one import declaration binds: the members a namespace of its module holds as makers, and each name it imports. */
const bindingsOf = (declaration: Node): Bindings => {
  const members = O.match(stringOf(declaration, "source"), {
    onNone: () => R.empty<string, BlockKind>(),
    onSome: membersOf
  })
  const kept = typeOnly(declaration) ? [] : A.filter(specifiersOf(declaration), (specifier) => !typeOnly(specifier))
  const namespaces = A.flatMap(kept, (specifier) =>
    specifier.type === "ImportNamespaceSpecifier" && R.size(members) > 0
      ? O.toArray(O.map(nameOf(specifier, "local"), (local) => [local, members] as const))
      : []
  )
  const names = A.flatMap(kept, (specifier) =>
    specifier.type === "ImportSpecifier"
      ? O.toArray(
          O.flatMap(
            O.orElse(nameOf(specifier, "imported"), () => stringOf(specifier, "imported")),
            (imported) =>
              O.flatMap(R.get(members, imported), (kind) =>
                O.map(nameOf(specifier, "local"), (local) => [local, kind] as const)
              )
          )
        )
      : []
  )
  return { namespaces: R.fromEntries(namespaces), names: R.fromEntries(names) }
}

/**
 * The member a member expression names: `View` of `Domain.View`, and of `Domain["View"]` or `Domain[\`View\`]` with
 * the name written out.
 */
const memberOf = (callee: Node): O.Option<string> =>
  callee["computed"] === true ? O.flatMap(child(callee, "property"), textOf) : nameOf(callee, "property")

/** The name an expression is, once unwrapped: `Domain` of `(Domain satisfies object)`. */
const identifierOf = (node: Node): O.Option<string> =>
  O.flatMap(
    O.liftPredicate(unwrapped(node), (inner) => inner.type === syntaxNodeTypes.Identifier),
    (inner) => O.liftPredicate(inner["name"], P.isString)
  )

/** The kind a call makes, when its callee, unwrapped, is one of the file's makers. */
const kindOfCall: {
  (bindings: Bindings): (call: Node) => O.Option<BlockKind>
  (call: Node, bindings: Bindings): O.Option<BlockKind>
} = dual(2, (call: Node, bindings: Bindings): O.Option<BlockKind> =>
  O.flatMap(O.map(child(call, "callee"), unwrapped), (callee) =>
    callee.type === syntaxNodeTypes.Identifier
      ? O.flatMap(identifierOf(callee), (name) => R.get(bindings.names, name))
      : callee.type === "MemberExpression"
        ? O.flatMap(O.flatMap(child(callee, "object"), identifierOf), (space) =>
            O.flatMap(R.get(bindings.namespaces, space), (members) =>
              O.flatMap(memberOf(callee), (member) => R.get(members, member))
            )
          )
        : O.none()
  )
)

/** A call's first argument when it is a string written out: the name a block gives itself (`Domain.View("Inline")`). */
const firstText = (call: Node): O.Option<string> =>
  O.flatMap(A.head(A.filter(A.isArray(call["arguments"]) ? call["arguments"] : [], isNode)), (first) =>
    first.type === syntaxNodeTypes.Literal ? O.liftPredicate(first["value"], P.isString) : O.none()
  )

/** The name a node declares for what is under it: a class's own, or a constant's. */
const declaredName = (node: Node): O.Option<string> =>
  node.type === "ClassDeclaration" || node.type === "ClassExpression" || node.type === "VariableDeclarator"
    ? nameOf(node, "id")
    : O.none()

/** Statements that bring names in or declare types only: they hold no code beside a file's blocks. */
const typesOnly = [
  "ImportDeclaration",
  "TSImportEqualsDeclaration",
  "TSTypeAliasDeclaration",
  "TSInterfaceDeclaration",
  "EmptyStatement"
]

/** Whether a statement at a file's top holds no code: an import, types only, or `export { names }`. */
const holdsNoCode = (statement: Node): boolean =>
  A.contains(typesOnly, statement.type) ||
  (statement.type === "TSModuleDeclaration" && statement["declare"] === true) ||
  (statement.type === "ExportNamedDeclaration" &&
    O.match(child(statement, "declaration"), {
      onNone: () => O.isNone(child(statement, "source")),
      onSome: holdsNoCode
    }))

/** A name as an import or an export writes it: an identifier, or a string (`export { a as "b" }`). */
const writtenName: {
  (key: string): (node: Node) => O.Option<string>
  (node: Node, key: string): O.Option<string>
} = dual(2, (node: Node, key: string): O.Option<string> => O.orElse(nameOf(node, key), () => stringOf(node, key)))

/** The names one statement at a file's top exports: what it declares, or each name of a list with no module. */
const exportedBy = (statement: Node): ReadonlyArray<string> =>
  statement.type !== "ExportNamedDeclaration"
    ? []
    : O.match(child(statement, "declaration"), {
        onSome: (declaration) =>
          declaration.type === "VariableDeclaration"
            ? A.filterMap(
                nodesOf(declaration, "declarations"),
                Filter.fromPredicateOption((one) => nameOf(one, "id"))
              )
            : O.toArray(nameOf(declaration, "id")),
        onNone: () =>
          O.isSome(child(statement, "source"))
            ? []
            : A.filterMap(
                specifiersOf(statement),
                Filter.fromPredicateOption((specifier) => writtenName(specifier, "exported"))
              )
      })

/**
 * Every block `source` declares, in the order written, or why it could not be read.
 *
 * **Example** (Reading the name and line of a domain view)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { readBlocks } from "./blocksCode.ts"
 *
 * const source = 'import * as Domain from "@alchemy.run/domain"\nexport class V extends Domain.View("V", {}) {}'
 * const report = readBlocks({ file: "V.ts", source })
 * const found = report._tag === "Read" ? report.found : []
 * A.map(found, (at) => [at.kind, at.name, at.line]) // => [["view", O.some("V"), 2]]
 * ```
 *
 * @category getters
 */
export const readBlocks = (input: { readonly file: string; readonly source: string }): BlocksRead => {
  const parsed = parseSync(input.file, input.source)
  const complaint = A.head(A.map(parsed.errors, (error) => error.message))
  if (O.isSome(complaint)) return BlocksRead.cases.Unread.make({ complaint: complaint.value })
  if (!isNode(parsed.program)) return BlocksRead.cases.Unread.make({ complaint: "it is not a module" })
  const program = parsed.program
  const body = A.filter(A.isArray(program["body"]) ? program["body"] : [], isNode)
  const declarations = A.filter(body, (statement) => statement.type === "ImportDeclaration")
  const bound = A.appendAll(A.map(declarations, bindingsOf), A.map(A.flatMap(body, importEqualsOf), requiredOf))
  const bindings: Bindings = {
    namespaces: A.reduce(bound, R.empty<string, Readonly<Record<string, BlockKind>>>(), (all, one) => ({
      ...all,
      ...one.namespaces
    })),
    names: A.reduce(bound, R.empty<string, BlockKind>(), (all, one) => ({ ...all, ...one.names }))
  }
  const line = linesOf(input.source)
  const found: Array<BlockAt> = []
  // Where each block's call starts, to tell a statement that declares a block from one that holds other code.
  const starts: Array<number> = []
  // Which class or constant has given its name to a block: the first block under it takes its name, and a block
  // written inside another (a view inside a model's `views`) takes the name it gives itself.
  const named: Array<number> = []
  let declared = 0
  // Each node with the name of the nearest class or constant around it, visited once, from a list of its own, in
  // the order written: a node's children go on the list last first, and the list is taken from its end.
  const left: Array<{ readonly node: Node; readonly name: O.Option<string>; readonly scope: number }> = [
    { node: program, name: O.none(), scope: 0 }
  ]
  while (A.isArrayNonEmpty(left)) {
    const { node, name, scope: around } = A.lastNonEmpty(left)
    left.pop()
    const own = declaredName(node)
    if (O.isSome(own)) declared += 1
    const here = O.orElse(own, () => name)
    const scope = O.isSome(own) ? declared : around
    if (node.type === "CallExpression") {
      const kind = kindOfCall(node, bindings)
      if (O.isSome(kind)) {
        starts.push(node.start)
        const first = O.isSome(here) && !A.contains(named, scope)
        if (first) named.push(scope)
        found.push(
          BlockAt.make({
            kind: kind.value,
            name: first ? here : O.orElse(firstText(node), () => here),
            tag: firstText(node),
            line: line(node.start)
          })
        )
      }
    }
    for (const next of A.reverse(children(node))) left.push({ node: next, name: here, scope })
  }
  const alone = A.every(
    body,
    (statement) =>
      holdsNoCode(statement) || A.some(starts, (start) => start >= statement.start && start < statement.end)
  )
  const picked = A.flatMap(declarations, (declaration) =>
    O.match(stringOf(declaration, "source"), {
      onNone: () => A.empty<PickedAt>(),
      onSome: (from) =>
        A.flatMap(specifiersOf(declaration), (specifier) =>
          specifier.type === "ImportSpecifier"
            ? O.toArray(
                O.map(writtenName(specifier, "imported"), (imported) =>
                  PickedAt.make({
                    imported,
                    from,
                    line: line(declaration.start)
                  })
                )
              )
            : []
        )
    })
  )
  return BlocksRead.cases.Read.make({ found, alone, exported: A.flatMap(body, exportedBy), picked })
}
