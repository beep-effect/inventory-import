/**
 * `identity:fix`: one file of a package's `src` rewritten to the chosen design wherever no person's judgement is
 * needed, and every place it left alone, each with the reason. Pure: the same text gives the same answer, and nothing
 * is read but what is passed in.
 *
 * It edits by the syntax tree's spans (oxc-parser), never by a pattern over the whole text: each rewrite is a few
 * small edits at the offsets of the nodes it changes, so every comment and every line it does not touch is kept as it
 * was. A rewrite whose edits would overlap another's is dropped and said. A file the fix cannot make whole (a use of
 * the old composer it has no rewrite for, a `$I` of the file's own) is left exactly as it was.
 *
 * What it rewrites:
 *
 * - The composer this package replaces: `$X.create("seg")` lines are deleted; `$I.annoteSchema("X", r)` becomes
 *   `$I.annotate("X", r)`; `` $I`X` `` and `$I.make("X")` become `$I.id("X")`; `$I.annote` and `$I.annoteError` in a
 *   class's record become the plain record (the name is in the class's `$I.id`), and elsewhere `$I.named`;
 *   `$I.annoteKey("S.f", r)` becomes `S.annotateKey(r)`.
 * - A name written by hand: a literal key or identifier argument becomes `$I.id("<its last segment>")`; a record's
 *   `identifier:` moves out of the record into `$I.annotate("X", ...)` (a schema's own `annotate`, as a step of its
 *   pipe) or `$I.named("X", ...)` (any other record).
 * - What is not named and already says what it is: a class with a description and no identifier gets
 *   `$I.id("<class>")`; an exported schema or an `S.Opaque` class whose last annotation is `{ description }` gets
 *   `$I.annotate("<name>", ...)` there; a `@alchemy.run/domain` block's bare record gets
 *   `$I.named("<the block's literal>", ...)`.
 * - The import of the old composer becomes `import { $I } from "<relative path>/internal/identity.ts"`, or that line is
 *   added; `src/internal/identity.ts` itself becomes the one statement.
 *
 * It never chooses a name: a declaration named differently from its class or const keeps the name its code wrote, and
 * the law's R2 hands it to a person. It never writes a description.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import type { Node, PackageOf } from "../law/identityCode.ts"
import { keepsIdentifier } from "../law/identityCode.ts"

// ---------------------------------------------------------------------------------------------------------------
// What goes in and out

/** One file to fix. */
export interface FixInput {
  /** The file, from the repository root. */
  readonly file: string
  readonly source: string
  readonly package: PackageOf
  /** The module `src/internal/identity.ts` takes `Identity.make` from: `@beep/identity/Identity` in a package. */
  readonly identityModule: string
}

/** A place the fix left alone, and why. */
export interface FixLeft {
  readonly line: number
  /** The line it stands on, trimmed. */
  readonly text: string
  readonly reason: string
}

/** One file, fixed. */
export interface FixOutput {
  readonly source: string
  /** How many rewrites were applied: a rewrite is the few edits one place needs. */
  readonly rewrites: number
  /** Whether the fixed file uses the package's composer, so the package needs `src/internal/identity.ts`. */
  readonly usesComposer: boolean
  readonly left: ReadonlyArray<FixLeft>
}

/** One edit at offsets of the original text: the text from `start` to `end` replaced (an insertion when they are equal). */
interface Edit {
  readonly start: number
  readonly end: number
  readonly text: string
}

/** The edits one place needs, applied together or not at all. */
interface Rewrite {
  readonly edits: ReadonlyArray<Edit>
  /** Where it stands, for the note when it is dropped. */
  readonly at: number
  readonly what: string
}

// ---------------------------------------------------------------------------------------------------------------
// The tree (the law's own readers; the law exports only `Node`, so these few are repeated: see the report)

const isNode = (value: unknown): value is Node =>
  P.isObject(value) && P.isString(value["type"]) && P.isNumber(value["start"]) && P.isNumber(value["end"])

const field = (at: { readonly node: Node; readonly key: string }): O.Option<Node> =>
  O.liftPredicate(at.node[at.key], isNode)

const list = (at: { readonly node: Node; readonly key: string }): ReadonlyArray<Node> => {
  const value = at.node[at.key]
  return A.isArray(value) ? A.filter(value, isNode) : []
}

const children = (node: Node): ReadonlyArray<Node> =>
  A.flatMap(R.toEntries(node), ([key, value]) =>
    key === "parent" ? [] : A.isArray(value) ? A.filter(value, isNode) : isNode(value) ? [value] : []
  )

const wrappers: ReadonlyArray<string> = [
  "ParenthesizedExpression",
  "TSNonNullExpression",
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
  "TSInstantiationExpression",
  "ChainExpression"
]

const bare = (node: Node): Node =>
  A.contains(wrappers, node.type)
    ? O.match(field({ node, key: "expression" }), { onNone: () => node, onSome: bare })
    : node

const bareAt = (at: { readonly node: Node; readonly key: string }): O.Option<Node> => O.map(field(at), bare)

const argumentsOf = (call: Node): ReadonlyArray<Node> => A.map(list({ node: call, key: "arguments" }), bare)

const identifierOf = (node: Node): O.Option<string> =>
  (node.type === "Identifier" || node.type === "IdentifierName") && P.isString(node["name"])
    ? O.some(node["name"])
    : O.none()

const textOf = (node: Node): O.Option<string> => {
  if (node.type === "Literal") return O.liftPredicate(node["value"], P.isString)
  if (node.type !== "TemplateLiteral" || !A.isReadonlyArrayEmpty(list({ node, key: "expressions" }))) return O.none()
  return O.flatMap(A.head(list({ node, key: "quasis" })), (quasi) =>
    P.isObject(quasi["value"]) && P.isString(quasi["value"]["cooked"]) ? O.some(quasi["value"]["cooked"]) : O.none()
  )
}

const propertyOf = (member: Node): O.Option<string> =>
  O.flatMap(field({ node: member, key: "property" }), (property) =>
    member["computed"] === true ? textOf(property) : identifierOf(property)
  )

const memberNames = (node: Node): O.Option<{ readonly object: string; readonly property: string }> => {
  const member = bare(node)
  if (member.type !== "MemberExpression") return O.none()
  return O.flatMap(O.flatMap(bareAt({ node: member, key: "object" }), identifierOf), (object) =>
    O.map(propertyOf(member), (property) => ({ object, property }))
  )
}

/** A property of an object literal, by its key. */
const propertyIn = (at: { readonly record: Node; readonly key: string }): O.Option<Node> =>
  A.findFirst(
    list({ node: at.record, key: "properties" }),
    (property) =>
      property.type === "Property" &&
      property["computed"] !== true &&
      O.exists(field({ node: property, key: "key" }), (name) =>
        O.contains(O.orElse(identifierOf(name), () => textOf(name)), at.key)
      )
  )

/** The last segment of a hand-written identifier or key: `Answerer` of `@inventory/catalog-domain/Answer/Answerer`. */
export const lastSegment = (text: string): string =>
  O.getOrElse(A.last(A.filter(Str.split(text, "/"), Str.isNonEmpty)), () => text)

const quoted = (name: string): string => `"${name}"`

// ---------------------------------------------------------------------------------------------------------------
// Paths

const normalised = (path: string): string =>
  A.join(
    A.reduce(Str.split(path, "/"), A.empty<string>(), (parts, part) =>
      part === "." || part === "" ? parts : part === ".." ? A.dropRight(parts, 1) : A.append(parts, part)
    ),
    "/"
  )

const folderOf = (file: string): string => A.join(A.dropRight(Str.split(file, "/"), 1), "/")

/**
 * The relative path from a file to another, as IM-5 writes it inside a package: `./` or `../`, with the extension.
 *
 * @example relativePath({ from: "packages/k/src/a/B.ts", to: "packages/k/src/internal/identity.ts" }) // "../internal/identity.ts"
 */
export const relativePath = (at: { readonly from: string; readonly to: string }): string => {
  const from = A.filter(Str.split(normalised(folderOf(at.from)), "/"), Str.isNonEmpty)
  const to = A.filter(Str.split(normalised(at.to), "/"), Str.isNonEmpty)
  const common = A.length(
    A.takeWhile(A.zip(from, to), ([left, right]) => left === right)
  )
  // One `..` for each folder of the file below the folder the two share (`replicate` gives at least one).
  const up = A.map(A.drop(from, common), () => "..")
  const down = A.drop(to, common)
  return A.isReadonlyArrayEmpty(up) ? `./${A.join(down, "/")}` : A.join(A.appendAll(up, down), "/")
}

// ---------------------------------------------------------------------------------------------------------------
// src/internal/identity.ts

/**
 * The text of a package's `src/internal/identity.ts`: its header, the import of `Identity` and the one statement.
 *
 * @example identityFileText({ packageName: "@inventory/kernel", identityModule: "@beep/identity/Identity" })
 */
export const identityFileText = (at: { readonly packageName: string; readonly identityModule: string }): string =>
  `/**
 * The composer of \`${at.packageName}\`: every name the package gives starts \`${at.packageName}/\`.
 *
 * @packageDocumentation
 */
import * as Identity from "${at.identityModule}"

/**
 * The package's one composer.
 *
 * @category identity
 */
export const $I = Identity.make("${at.packageName}")
`

// ---------------------------------------------------------------------------------------------------------------
// Edits

const overlaps = (at: { readonly left: Edit; readonly right: Edit }): boolean => {
  const { left, right } = at
  if (left.start === left.end && right.start === right.end) return false
  if (left.start === left.end) return right.start < left.start && left.start < right.end
  if (right.start === right.end) return left.start < right.start && right.start < left.end
  return left.start < right.end && right.start < left.end
}

const byStart = Order.combine(
  Order.mapInput(Order.Number, (edit: { readonly edit: Edit; readonly order: number }) => edit.edit.start),
  Order.combine(
    // An insertion before a replacement that starts at the same offset.
    Order.mapInput(Order.Number, (edit: { readonly edit: Edit; readonly order: number }) => edit.edit.end - edit.edit.start),
    Order.mapInput(Order.Number, (edit: { readonly edit: Edit; readonly order: number }) => edit.order)
  )
)

/** The text with the edits applied, each at offsets of the original. */
const applied = (at: { readonly source: string; readonly edits: ReadonlyArray<Edit> }): string => {
  const sorted = A.sort(
    A.map(at.edits, (edit, order) => ({ edit, order })),
    byStart
  )
  const end = A.reduce(sorted, { text: "", cursor: 0 }, (state, { edit }) => ({
    text: `${state.text}${Str.slice(state.cursor, Math.max(state.cursor, edit.start))(at.source)}${edit.text}`,
    cursor: Math.max(state.cursor, edit.end)
  }))
  return `${end.text}${Str.slice(end.cursor)(at.source)}`
}

// ---------------------------------------------------------------------------------------------------------------
// The modules a file reads names from

interface Imported {
  readonly module: string
  /** The name taken out of the module, or none for the module whole. */
  readonly imported: O.Option<string>
}

const schemaModule = "effect/Schema"
const contextModule = "effect/Context"
const modelModule = "effect/schema/Model"
const middlewareModules: ReadonlyArray<string> = ["effect/http-api/HttpApiMiddleware", "effect/rpc/RpcMiddleware"]
const functionModule = "effect/Function"
const domainModules: ReadonlyArray<string> = ["@alchemy.run/domain", "@alchemy.run/domain/index"]

/** The block makers that take a name and a record (the law's list). */
const blockMakers: ReadonlyArray<string> = [
  "View",
  "Query",
  "Projection",
  "Stream",
  "Policy",
  "Saga",
  "ExternalSystem",
  "Api",
  "Rewrite",
  "Compaction",
  "Command",
  "Model",
  "Aggregate",
  "Decision",
  "Event",
  "Rejection"
]

/** The schema class makers, and which argument of the second call is the record. */
const classMakers: Readonly<Record<string, number>> = {
  Class: 1,
  ErrorClass: 1,
  TaggedClass: 2,
  TaggedError: 2,
  TaggedErrorClass: 2
}

const schemaMakers: ReadonlyArray<string> = [
  "suspend",
  "declare",
  "declareConstructor",
  "fromJsonString",
  "toType",
  "toEncoded",
  "flip"
]
const schemaMethods: ReadonlyArray<string> = ["annotate", "annotateKey", "check", "mapFields", "mapMembers"]

/** Whether a module is the identity package's, old or new, or a package's `internal/identity`. */
/** Whether an import names some package's `internal/identity`, by the end of its path. */
const isIdentityFileImport = (module: string): boolean => /(^|\/)internal\/identity(\.ts)?$/.test(module)
const isOldIdentityModule = (module: string): boolean =>
  module === "@beep/identity" || Str.startsWith("@beep/identity/")(module)

/** The old composer's verbs and what each becomes. */
const oldVerbs: ReadonlyArray<string> = ["annoteSchema", "annote", "annoteError", "annoteKey", "make"]

/** A record that is an annotation: it says what it is, or is the argument of an annotating call. */
const annotationCallee = /^(annotate|annotateKey|annotateEncoded|declare|makeFilter|refine|is[A-Z].*)$/

// ---------------------------------------------------------------------------------------------------------------
// Fixing one file

/**
 * One file of a package's `src` rewritten to the chosen design wherever no person's judgement is needed, with every
 * place left alone and why. `src/internal/identity.ts` becomes the one statement.
 *
 * @example fixIdentity({ file: "packages/k/src/A.ts", source, package: { name: "@inventory/k", root: "packages/k" }, identityModule: "@beep/identity/Identity" })
 */
export const fixIdentity = (input: FixInput): FixOutput => {
  const { file, source } = input
  const identityPath = `${input.package.root}/src/internal/identity.ts`
  if (file === identityPath) {
    const text = identityFileText({ packageName: input.package.name, identityModule: input.identityModule })
    return { source: text, rewrites: text === source ? 0 : 1, usesComposer: false, left: [] }
  }

  const lines = Str.split(source, "\n")
  const starts = A.scan(lines, 0, (start, line) => start + line.length + 1)
  const lineOf = (offset: number): number =>
    O.getOrElse(A.findLastIndex(starts, (start) => start <= offset), () => 0) + 1
  const textAt = (offset: number): string => Str.trim(O.getOrElse(A.get(lines, lineOf(offset) - 1), () => ""))
  const unchanged = (left: ReadonlyArray<FixLeft>): FixOutput => ({ source, rewrites: 0, usesComposer: false, left })

  const parsed = parseSync(file, source)
  const program: unknown = parsed.program
  if (!A.isReadonlyArrayEmpty(parsed.errors) || !isNode(program))
    return unchanged([{ line: 1, text: "", reason: "the file does not parse" }])

  const sourceOf = (node: Node): string => Str.slice(node.start, node.end)(source)
  // Each node's parent, by the node's kind and span (a call and its callee start at the same offset).
  const keyOf = (node: Node): string => `${node.type}:${node.start}:${node.end}`
  const edges = (node: Node): ReadonlyArray<readonly [string, Node]> =>
    A.flatMap(children(node), (child) => A.prepend(edges(child), [keyOf(child), node] as const))
  const parents: HashMap.HashMap<string, Node> = HashMap.fromIterable(edges(program))
  const parentOf = (node: Node): O.Option<Node> => HashMap.get(parents, keyOf(node))
  const body = list({ node: program, key: "body" })

  // The file's imports, by local name.
  const importStatements = A.filter(body, (statement) => statement.type === "ImportDeclaration")
  const imports: HashMap.HashMap<string, Imported> = HashMap.fromIterable(
    A.flatMap(importStatements, (statement): ReadonlyArray<readonly [string, Imported]> => {
      if (statement["importKind"] === "type") return []
      return O.match(O.flatMap(field({ node: statement, key: "source" }), textOf), {
        onNone: () => [],
        onSome: (module) =>
          A.flatMap(list({ node: statement, key: "specifiers" }), (specifier): ReadonlyArray<readonly [string, Imported]> => {
            if (specifier["importKind"] === "type") return []
            const local = O.flatMap(field({ node: specifier, key: "local" }), identifierOf)
            const imported =
              specifier.type === "ImportSpecifier"
                ? O.flatMap(field({ node: specifier, key: "imported" }), (name) =>
                    O.orElse(identifierOf(name), () => textOf(name))
                  )
                : O.none()
            return O.match(local, { onNone: () => [], onSome: (name) => [[name, { module, imported }] as const] })
          })
      })
    })
  )
  const isModule = (at: { readonly name: string; readonly modules: ReadonlyArray<string> }): boolean =>
    O.exists(
      HashMap.get(imports, at.name),
      (imported) => O.isNone(imported.imported) && A.contains(at.modules, imported.module)
    )
  const schemaName = A.findFirst(HashMap.toEntries(imports), ([, imported]) =>
    imported.module === schemaModule && O.isNone(imported.imported)
  )

  // The new composer, when the file imports it already: `import { $I } from ".../internal/identity.ts"`.
  // A file of `src/internal/` reaches it as `./identity.ts`, so the path is resolved, not matched by its end.
  const ownIdentity = `${input.package.root}/src/internal/identity`
  const isOwnIdentity = (module: string): boolean =>
    Str.startsWith(".")(module)
      ? Str.replace(/\.ts$/, "")(normalised(`${folderOf(file)}/${module}`)) === ownIdentity
      : isIdentityFileImport(module)
  const isNewImport = (statement: Node): boolean =>
    O.exists(O.flatMap(field({ node: statement, key: "source" }), textOf), isOwnIdentity) &&
    A.every(list({ node: statement, key: "specifiers" }), (specifier) =>
      specifier.type === "ImportSpecifier" &&
      O.exists(O.flatMap(field({ node: specifier, key: "imported" }), identifierOf), (name) => name === "$I")
    )
  const newImport = A.findFirst(importStatements, isNewImport)
  const composer = O.isSome(newImport) ? O.some("$I") : O.none<string>()
  const isComposer = (name: string): boolean => O.contains(composer, name)

  // The old composer's imports: every name taken from the identity package, or from `internal/identity` other than `$I`.
  const oldImports = A.filter(importStatements, (statement) => {
    if (statement["importKind"] === "type" || isNewImport(statement)) return false
    return O.exists(O.flatMap(field({ node: statement, key: "source" }), textOf), (module) =>
      isOwnIdentity(module) || isIdentityFileImport(module) || isOldIdentityModule(module)
    )
  })
  const oldImportNames = A.flatMap(oldImports, (statement) =>
    A.getSomes(A.map(list({ node: statement, key: "specifiers" }), (specifier) =>
      O.flatMap(field({ node: specifier, key: "local" }), identifierOf)
    ))
  )
  const composerLike = (name: string): boolean => /^\$[A-Za-z0-9]*$/.test(name)

  /** The root identifier of a chain of `.create(...)` calls on an old composer: `$KernelId` of `$KernelId.create("A")`. */
  const createRoot = (node: Node, names: ReadonlyArray<string>): O.Option<Node> => {
    const at = bare(node)
    if (at.type === "Identifier") return O.exists(identifierOf(at), (name) => A.contains(names, name)) ? O.some(at) : O.none()
    if (at.type !== "CallExpression") return O.none()
    return O.flatMap(bareAt({ node: at, key: "callee" }), (callee) =>
      callee.type === "MemberExpression" && O.contains(propertyOf(callee), "create")
        ? O.flatMap(bareAt({ node: callee, key: "object" }), (object) => createRoot(object, names))
        : O.none()
    )
  }

  // `const $I = $KernelId.create("Role")`: the file's own composers, at the top of the file, deleted by the fix.
  const aliases = A.getSomes(
    A.map(body, (statement) => {
      if (statement.type !== "VariableDeclaration") return O.none()
      const declarators = list({ node: statement, key: "declarations" })
      if (A.length(declarators) !== 1) return O.none()
      return O.flatMap(A.head(declarators), (declarator) =>
        O.flatMap(O.flatMap(field({ node: declarator, key: "id" }), identifierOf), (name) =>
          O.flatMap(bareAt({ node: declarator, key: "init" }), (init) =>
            init.type === "CallExpression" && O.isSome(createRoot(init, oldImportNames))
              ? O.some({ name, statement, declarator, root: createRoot(init, oldImportNames) })
              : O.none()
          )
        )
      )
    })
  )
  const oldNames = A.appendAll(oldImportNames, A.map(aliases, (alias) => alias.name))
  const isOld = (name: string): boolean => A.contains(oldNames, name)

  const rewrites: Array<Rewrite> = []
  const left: Array<FixLeft> = []
  // Nodes a rule has taken, by their start: another rule leaves them alone.
  const taken = MutableHashSet.empty<number>()
  // The identifiers of the old composer a rewrite replaced, by their start.
  const rootsDone = MutableHashSet.empty<number>()

  const leave = (at: { readonly node: Node; readonly reason: string }): void => {
    left.push({ line: lineOf(at.node.start), text: textAt(at.node.start), reason: at.reason })
  }
  const rewrite = (at: { readonly node: Node; readonly what: string; readonly edits: ReadonlyArray<Edit> }): void => {
    rewrites.push({ at: at.node.start, what: at.what, edits: at.edits })
  }
  const replace = (node: Node, text: string): Edit => ({ start: node.start, end: node.end, text })
  const insert = (offset: number, text: string): Edit => ({ start: offset, end: offset, text })
  const typeArgumentsGone = (call: Node): ReadonlyArray<Edit> =>
    O.match(field({ node: call, key: "typeArguments" }), { onNone: () => [], onSome: (types) => [replace(types, "")] })

  /** The edit that takes a property out of a record, with its comma and the space after it; comments are kept. */
  const propertyGone = (property: Node): Edit => {
    const after = Str.slice(property.end)(source)
    const comma = /^[ \t]*,[ \t]*(\r?\n[ \t]*)?/.exec(after)
    if (comma !== null) return { start: property.start, end: property.end + comma[0].length, text: "" }
    const before = Str.slice(0, property.start)(source)
    const previous = /,\s*$/.exec(before)
    return previous !== null
      ? { start: previous.index, end: property.end, text: "" }
      : { start: property.start, end: property.end, text: "" }
  }


  /**
   * `x.annotate(r)` as the composer's step of a pipe, `r` less the edits inside it: on a plain `x`,
   * `x.pipe($I.annotate("X", r))`; on `x.pipe(a, b)`, `x.pipe(a, b, $I.annotate("X", r))`, since a second `.pipe`
   * after a first is what the language service's `unnecessaryPipeChain` refuses.
   */
  const methodToStep = (at: {
    readonly call: Node
    readonly record: Node
    readonly name: string
    readonly inside: ReadonlyArray<Edit>
  }): ReadonlyArray<Edit> => {
    const { call, record, name, inside } = at
    const callee = bareAt({ node: call, key: "callee" })
    const property = O.flatMap(callee, (c) => field({ node: c, key: "property" }))
    const piped = O.filter(O.flatMap(callee, (c) => bareAt({ node: c, key: "object" })), (object) =>
      object.type === "CallExpression" &&
      O.exists(bareAt({ node: object, key: "callee" }), (c) => c.type === "MemberExpression" && O.contains(propertyOf(c), "pipe")) &&
      !A.isReadonlyArrayEmpty(argumentsOf(object))
    )
    const prefix = `$I.annotate(${quoted(name)}, `
    // The record's text when it moves, its own edits made on the text that moves.
    const moved = (): string =>
      applied({
        source: sourceOf(record),
        edits: A.map(inside, (edit) => ({ start: edit.start - record.start, end: edit.end - record.start, text: edit.text }))
      })
    // `x.annotate(r).pipe(a)`: the step goes first in the pipe that follows.
    const following = O.filter(
      O.flatMap(parentOf(call), (member) =>
        member.type === "MemberExpression" &&
        O.exists(bareAt({ node: member, key: "object" }), (object) => object.start === call.start && object.end === call.end) &&
        O.contains(propertyOf(member), "pipe")
          ? parentOf(member)
          : O.none()
      ),
      (next) => next.type === "CallExpression" && !A.isReadonlyArrayEmpty(argumentsOf(next))
    )
    if (O.isNone(piped) && O.isSome(following))
      return O.match(A.head(list({ node: following.value, key: "arguments" })), {
        onNone: () => [],
        onSome: (firstArg) => [
          { start: O.getOrElse(O.flatMap(callee, (c) => bareAt({ node: c, key: "object" })), () => call).end, end: call.end, text: "" },
          insert(firstArg.start, `${prefix}${moved()}), `)
        ]
      })
    return O.match(piped, {
      onNone: () =>
        O.match(property, {
          onNone: () => [],
          onSome: (prop) => A.appendAll([replace(prop, "pipe"), insert(record.start, prefix)], A.append(inside, insert(record.end, ")")))
        }),
      onSome: (pipeCall) =>
        O.match(A.last(list({ node: pipeCall, key: "arguments" })), {
          onNone: () => [],
          onSome: (lastArg) => [insert(lastArg.end, `, ${prefix}${moved()})`), { start: pipeCall.end, end: call.end, text: "" }]
        })
    })
  }

  // -------------------------------------------------------------------------------------------------------------
  // Chains of schema steps

  interface Step {
    readonly name: string
    readonly node: Node
    /** `x.annotate(r)` is a method; `S.annotate(r)` in a pipe is an argument. */
    readonly form: "method" | "argument"
  }

  const stepName = (node: Node): string => {
    const at = bare(node)
    if (at.type !== "CallExpression") return at.type
    return O.getOrElse(
      O.flatMap(bareAt({ node: at, key: "callee" }), (callee) =>
        callee.type === "MemberExpression" ? propertyOf(callee) : identifierOf(callee)
      ),
      () => "call"
    )
  }

  const chainOf = (node: Node): { readonly base: Node; readonly steps: ReadonlyArray<Step> } => {
    const at = bare(node)
    if (at.type !== "CallExpression") return { base: at, steps: [] }
    const callee = O.getOrElse(bareAt({ node: at, key: "callee" }), () => at)
    const args = argumentsOf(at)
    const isPipe = O.exists(identifierOf(callee), (name) =>
      O.exists(HashMap.get(imports, name), (imported) => imported.module === functionModule && O.contains(imported.imported, "pipe"))
    )
    if (isPipe)
      return O.match(A.head(args), {
        onNone: () => ({ base: at, steps: [] }),
        onSome: (self) => {
          const inner = chainOf(self)
          return {
            base: inner.base,
            steps: A.appendAll(inner.steps, A.map(A.drop(args, 1), (arg) => ({ name: stepName(arg), node: arg, form: "argument" as const })))
          }
        }
      })
    if (callee.type !== "MemberExpression") return { base: at, steps: [] }
    const method = O.getOrElse(propertyOf(callee), () => "call")
    const object = O.getOrElse(bareAt({ node: callee, key: "object" }), () => callee)
    const onModule = O.exists(identifierOf(object), (name) =>
      O.exists(HashMap.get(imports, name), (imported) => O.isNone(imported.imported)) || isComposer(name) || isOld(name)
    )
    if (onModule) return { base: at, steps: [] }
    const inner = object.type === "Identifier" ? { base: object, steps: [] } : chainOf(object)
    if (method === "pipe")
      return {
        base: inner.base,
        steps: A.appendAll(inner.steps, A.map(args, (arg) => ({ name: stepName(arg), node: arg, form: "argument" as const })))
      }
    return { base: inner.base, steps: A.append(inner.steps, { name: method, node: at, form: "method" as const }) }
  }

  /** The member a chain starts from: `S.Struct` of `S.Struct({}).pipe(...)`. */
  const chainRoot = (node: Node): O.Option<{ readonly object: string; readonly property: string }> => {
    const at = bare(node)
    if (at.type === "CallExpression") return O.flatMap(bareAt({ node: at, key: "callee" }), chainRoot)
    if (at.type !== "MemberExpression") return O.none()
    return O.orElse(memberNames(at), () => O.flatMap(bareAt({ node: at, key: "object" }), chainRoot))
  }

  const rootName = (node: Node): O.Option<string> => {
    const at = bare(node)
    if (at.type === "Identifier") return identifierOf(at)
    if (at.type === "MemberExpression") return O.flatMap(bareAt({ node: at, key: "object" }), rootName)
    if (at.type === "CallExpression") return O.flatMap(bareAt({ node: at, key: "callee" }), rootName)
    if (at.type === "TaggedTemplateExpression") return O.flatMap(bareAt({ node: at, key: "tag" }), rootName)
    return O.none()
  }

  const hasIdentifier = (record: Node): boolean =>
    record.type === "ObjectExpression" && O.isSome(propertyIn({ record, key: "identifier" }))

  /** Whether a node is a call of a composer, old or new, or the old template tag. */
  const byComposer = (node: Node): boolean => {
    const at = bare(node)
    if (at.type === "TaggedTemplateExpression") return O.exists(rootName(at), isOld)
    return at.type === "CallExpression" && O.exists(rootName(at), (name) => isOld(name) || isComposer(name))
  }

  /** Whether the base of a chain names the schema already: `$I.annotate(self, "X", r)`. */
  const baseNamed = (node: Node): boolean => byComposer(node)

  /** Whether a step names the schema already: a verb, an old verb, or an annotation record with an identifier. */
  const namesIt = (node: Node): boolean => {
    const at = bare(node)
    if (byComposer(at)) return true
    if (at.type !== "CallExpression" || !annotationCallee.test(stepName(at))) return false
    return A.some(argumentsOf(at), (arg) => hasIdentifier(arg) || byComposer(arg))
  }

  const isSchemaValue = (node: Node): boolean => {
    const chain = chainOf(node)
    const fromSchema = O.exists(chainRoot(chain.base), ({ object, property }) =>
      isModule({ name: object, modules: [schemaModule] }) && (/^[A-Z]/.test(property) || A.contains(schemaMakers, property))
    )
    const literalKit =
      chain.base.type === "CallExpression" &&
      O.exists(O.flatMap(bareAt({ node: chain.base, key: "callee" }), identifierOf), (name) => name === "LiteralKit")
    const named = baseNamed(chain.base) || A.some(chain.steps, (step) => namesIt(step.node))
    const schemaStep = A.some(chain.steps, (step) =>
      O.exists(O.flatMap(bareAt({ node: step.node, key: "callee" }), memberNames), ({ object }) =>
        isModule({ name: object, modules: [schemaModule] })
      )
    )
    const schemaMethod = A.some(
      chain.steps,
      (step) =>
        step.form === "method" &&
        A.contains(schemaMethods, step.name) &&
        (step.name !== "annotate" || A.some(argumentsOf(step.node), (arg) => arg.type === "ObjectExpression"))
    )
    return fromSchema || literalKit || named || schemaStep || schemaMethod
  }

  /** The record of an annotating step: `r` of `x.annotate(r)` or of `S.annotate(r)`. */
  const annotateRecord = (step: Step): O.Option<Node> => {
    if (step.name !== "annotate" || step.node.type !== "CallExpression") return O.none()
    const args = argumentsOf(step.node)
    if (A.length(args) !== 1) return O.none()
    if (step.form === "argument" && !O.exists(O.flatMap(bareAt({ node: step.node, key: "callee" }), memberNames), ({ object }) => isModule({ name: object, modules: [schemaModule] })))
      return O.none()
    return O.filter(A.head(args), (record) => record.type === "ObjectExpression")
  }

  /** The edits that turn an annotating step into the composer's, with the name. */
  const annotateEdits = (at: { readonly step: Step; readonly record: Node; readonly name: string }): ReadonlyArray<Edit> => {
    const { step, record, name } = at
    if (step.form === "method") return methodToStep({ call: step.node, record, name, inside: [] })
    return O.match(bareAt({ node: step.node, key: "callee" }), {
      onNone: () => [],
      onSome: (callee) => [replace(callee, "$I.annotate"), insert(record.start, `${quoted(name)}, `)]
    })
  }

  /** An exported schema or an `S.Opaque` class with no name: its last `{ description }` annotation takes the name. */
  const nameChain = (at: { readonly value: Node; readonly name: string; readonly where: Node }): void => {
    const chain = chainOf(at.value)
    if (baseNamed(chain.base) || A.some(chain.steps, (step) => namesIt(step.node))) return
    const index = A.findLastIndex(chain.steps, (step) => O.isSome(annotateRecord(step)))
    O.match(index, {
      onNone: () => leave({ node: at.where, reason: `${at.name} has no name and no description: a person writes the description` }),
      onSome: (i) => {
        const after = A.drop(chain.steps, i + 1)
        const step = A.getUnsafe(chain.steps, i)
        const record = annotateRecord(step)
        if (!A.every(after, (later) => A.contains(keepsIdentifier, later.name)))
          return leave({
            node: step.node,
            reason: `${at.name}'s description is on a step followed by ${A.join(A.map(A.filter(after, (later) => !A.contains(keepsIdentifier, later.name)), (later) => later.name), ", ")}, which drops an identifier: a person moves it`
          })
        O.match(record, {
          onNone: () => undefined,
          onSome: (node) => {
            if (O.isNone(propertyIn({ record: node, key: "description" })))
              return leave({ node, reason: `${at.name}'s annotation has no description: a person writes it` })
            MutableHashSet.add(taken, node.start)
            rewrite({ node, what: `name ${at.name}`, edits: annotateEdits({ step, record: node, name: at.name }) })
          }
        })
      }
    })
  }

  // -------------------------------------------------------------------------------------------------------------
  // The rules

  /** A call of the old composer, or its template tag. */
  const oldRule = (node: Node, parent: O.Option<Node>): void => {
    if (MutableHashSet.has(taken, node.start)) return
    if (node.type === "TaggedTemplateExpression") {
      const root = O.flatMap(bareAt({ node, key: "tag" }), (tag) => createRoot(tag, oldNames))
      if (O.isNone(root)) return
      MutableHashSet.add(taken, node.start)
      return O.match(O.flatMap(field({ node, key: "quasi" }), textOf), {
        onNone: () => leave({ node, reason: "a template with a hole names nothing the law can read: a person writes the name" }),
        onSome: (name) => {
          MutableHashSet.add(rootsDone, root.value.start)
          rewrite({ node, what: `$I.id(${quoted(name)})`, edits: [replace(node, `$I.id(${quoted(name)})`)] })
        }
      })
    }
    if (node.type !== "CallExpression") return
    const callee = O.getOrElse(bareAt({ node, key: "callee" }), () => node)
    if (callee.type !== "MemberExpression") return
    const root = O.flatMap(bareAt({ node: callee, key: "object" }), (object) => createRoot(object, oldNames))
    if (O.isNone(root)) return
    const verb = O.getOrElse(propertyOf(callee), () => "")
    if (verb === "create") return // A `create` the aliases did not take is left whole: the root stays, and the file with it.
    MutableHashSet.add(taken, node.start)
    const args = argumentsOf(node)
    if (!A.contains(oldVerbs, verb)) return leave({ node, reason: `the old composer's ${verb} has no counterpart: a person rewrites it` })
    const done = (what: string, edits: ReadonlyArray<Edit>): void => {
      MutableHashSet.add(rootsDone, root.value.start)
      rewrite({ node, what, edits })
    }
    if (verb === "make")
      return O.match(A.head(args), {
        onNone: () => leave({ node, reason: "make with no name" }),
        onSome: (name) => done("$I.id", [replace(node, `$I.id(${sourceOf(name)})`)])
      })
    if (A.length(args) < 2) return leave({ node, reason: `${verb} with no record: a person writes the description` })
    const record = A.getUnsafe(args, 1)
    if (verb === "annoteSchema") return done("$I.annotate", [replace(callee, "$I.annotate"), ...typeArgumentsGone(node)])
    if (verb === "annoteKey")
      return O.match(schemaName, {
        onNone: () => leave({ node, reason: "annoteKey becomes S.annotateKey, and the file does not import effect/Schema whole" }),
        onSome: ([s]) => done("S.annotateKey", [{ start: node.start, end: record.start, text: `${s}.annotateKey(` }])
      })
    // annote and annoteError outside a class's record: `.annotate(old)` is `.pipe($I.annotate(...))`, `S.annotate(old)`
    // is `$I.annotate(...)`, and anything else takes the record `$I.named` makes.
    const holder = O.filter(
      parent,
      (above) =>
        above.type === "CallExpression" &&
        A.length(argumentsOf(above)) === 1 &&
        O.exists(A.head(argumentsOf(above)), (arg) => arg.start === node.start)
    )
    const holderCallee = O.flatMap(holder, (above) => bareAt({ node: above, key: "callee" }))
    const holderMember = O.flatMap(holderCallee, memberNames)
    if (O.exists(holderMember, ({ object, property }) => property === "annotate" && isModule({ name: object, modules: [schemaModule] })))
      return O.match(holder, {
        onNone: () => undefined,
        onSome: (above) =>
          done("$I.annotate", [
            { start: above.start, end: O.getOrElse(A.head(args), () => node).start, text: "$I.annotate(" },
            { start: node.end, end: above.end, text: "" }
          ])
      })
    if (O.exists(holderCallee, (c) => c.type === "MemberExpression" && O.contains(propertyOf(c), "annotate")))
      return O.match(O.flatMap(holderCallee, (c) => field({ node: c, key: "property" })), {
        onNone: () => undefined,
        onSome: (property) => done(".pipe($I.annotate)", [replace(property, "pipe"), replace(callee, "$I.annotate"), ...typeArgumentsGone(node)])
      })
    return done("$I.named", [replace(callee, "$I.named"), ...typeArgumentsGone(node)])
  }

  /** A record with a hand-written `identifier:` (a literal, or the old composer's `make`). */
  const recordRule = (node: Node, parent: O.Option<Node>): void => {
    if (MutableHashSet.has(taken, node.start) || node.type !== "ObjectExpression") return
    const property = propertyIn({ record: node, key: "identifier" })
    const value = O.flatMap(property, (p) => bareAt({ node: p, key: "value" }))
    const oldMake = O.filter(value, (v) =>
      v.type === "CallExpression" &&
      O.exists(O.flatMap(bareAt({ node: v, key: "callee" }), (c) => (c.type === "MemberExpression" ? propertyOf(c) : O.none())), (verb) => verb === "make") &&
      O.isSome(O.flatMap(bareAt({ node: v, key: "callee" }), (c) => O.flatMap(bareAt({ node: c, key: "object" }), (object) => createRoot(object, oldNames))))
    )
    const given = O.orElse(
      O.map(O.flatMap(value, textOf), lastSegment),
      () => O.flatMap(O.flatMap(oldMake, (call) => A.head(argumentsOf(call))), textOf)
    )
    if (O.isNone(given) || O.isNone(property)) return
    const call = O.filter(parent, (above) => above.type === "CallExpression")
    const calleeName = O.getOrElse(O.map(call, stepName), () => "")
    const annotationLike =
      O.isSome(propertyIn({ record: node, key: "description" })) ||
      O.isSome(propertyIn({ record: node, key: "title" })) ||
      annotationCallee.test(calleeName)
    if (!annotationLike) return
    MutableHashSet.add(taken, node.start)
    const name = given.value
    // Inside a function too (a callback of `mapMembers`, a class built per call): the name moves to the composer as
    // written, and where it is not the declaration's own, the law's R2 hands it to a person.
    const markMake = (): void =>
      O.match(oldMake, {
        onNone: () => undefined,
        onSome: (make) => {
          MutableHashSet.add(taken, make.start)
          O.match(O.flatMap(bareAt({ node: make, key: "callee" }), (c) => O.flatMap(bareAt({ node: c, key: "object" }), (object) => createRoot(object, oldNames))), {
            onNone: () => undefined,
            onSome: (root) => {
              MutableHashSet.add(rootsDone, root.start)
            }
          })
        }
      })
    if (O.isNone(propertyIn({ record: node, key: "description" })))
      return leave({ node, reason: `the record naming ${name} has no description of its own: a person writes it` })
    if (O.isNone(call)) return leave({ node, reason: `the record naming ${name} is not an argument of a call: a person moves the name` })
    const above = call.value
    if (!A.some(argumentsOf(above), (arg) => arg.start === node.start)) return leave({ node, reason: `the record naming ${name} is not an argument of its call` })
    const gone = propertyGone(property.value)
    const calleeNode = O.getOrElse(bareAt({ node: above, key: "callee" }), () => above)
    const member = memberNames(calleeNode)
    if (calleeName === "annotateKey") return leave({ node, reason: `a key's record names ${name}: a key takes no identifier, a person decides` })
    if (calleeName === "annotate" && A.length(argumentsOf(above)) === 1) {
      if (O.exists(member, ({ object }) => isModule({ name: object, modules: [schemaModule] }))) {
        markMake()
        return rewrite({ node, what: `$I.annotate(${quoted(name)})`, edits: [replace(calleeNode, "$I.annotate"), insert(node.start, `${quoted(name)}, `), gone] })
      }
      if (calleeNode.type === "MemberExpression") {
        markMake()
        return rewrite({
          node,
          what: `.pipe($I.annotate(${quoted(name)}))`,
          edits: methodToStep({ call: above, record: node, name, inside: [gone] })
        })
      }
    }
    markMake()
    rewrite({ node, what: `$I.named(${quoted(name)})`, edits: [insert(node.start, `$I.named(${quoted(name)}, `), gone, insert(node.end, ")")] })
  }

  /** A class: a schema class, an `S.Opaque`, a service, a middleware or a request context. */
  const classRule = (node: Node, scope: Scope): void => {
    const name = O.orElse(O.flatMap(field({ node, key: "id" }), identifierOf), () => scope.binding)
    const heritage = O.filter(bareAt({ node, key: "superClass" }), (h) => h.type === "CallExpression")
    if (O.isNone(heritage) || O.isNone(name)) return
    const outer = heritage.value
    const first = O.filter(bareAt({ node: outer, key: "callee" }), (callee) => callee.type === "CallExpression")
    if (O.isNone(first)) return
    const maker = O.flatMap(bareAt({ node: first.value, key: "callee" }), memberNames)
    if (O.isNone(maker)) return
    const { object, property } = maker.value
    const isSchemaClass =
      (isModule({ name: object, modules: [schemaModule] }) && R.has(classMakers, property)) ||
      (isModule({ name: object, modules: [modelModule] }) && property === "Class") ||
      (property === "extend" && !isModule({ name: object, modules: [schemaModule] }))
    const className = name.value

    if (isSchemaClass) {
      const recordIndex = O.getOrElse(R.get(classMakers, property), () => 1)
      const record = A.get(argumentsOf(outer), recordIndex)
      const idArg = A.head(argumentsOf(first.value))
      // The name the record gives, when it gives one: the old composer's, `$I.named`'s or a hand-written identifier.
      const recordGiven = O.flatMap(record, (r) => {
        if (r.type === "ObjectExpression")
          return O.map(O.flatMap(O.flatMap(propertyIn({ record: r, key: "identifier" }), (p) => bareAt({ node: p, key: "value" })), textOf), lastSegment)
        if (r.type === "CallExpression" && O.exists(rootName(r), (n) => isOld(n) || isComposer(n)))
          return O.flatMap(A.head(argumentsOf(r)), textOf)
        return O.none()
      })
      // The record: plain, its name moved to the class's identifier.
      O.match(record, {
        onNone: () => undefined,
        onSome: (r) => {
          if (r.type === "CallExpression") {
            const rootNode = O.flatMap(bareAt({ node: r, key: "callee" }), (c) =>
              c.type === "MemberExpression" ? O.flatMap(bareAt({ node: c, key: "object" }), (o) => createRoot(o, oldNames)) : O.none()
            )
            const isNamed = O.exists(O.flatMap(bareAt({ node: r, key: "callee" }), memberNames), ({ object: o, property: p }) => isComposer(o) && p === "named")
            if (O.isNone(rootNode) && !isNamed) return
            MutableHashSet.add(taken, r.start)
            const inner = A.get(argumentsOf(r), 1)
            return O.match(inner, {
              onNone: () => leave({ node: r, reason: `${className}'s record names it and gives no description: a person writes { description }` }),
              onSome: (plain) => {
                O.match(rootNode, { onNone: () => undefined, onSome: (root) => { MutableHashSet.add(rootsDone, root.start) } })
                rewrite({
                  node: r,
                  what: `${className}'s record made plain`,
                  edits: [
                    { start: r.start, end: plain.start, text: "" },
                    { start: plain.end, end: r.end, text: "" }
                  ]
                })
              }
            })
          }
          if (r.type === "ObjectExpression" && hasIdentifier(r)) {
            MutableHashSet.add(taken, r.start)
            if (A.length(list({ node: r, key: "properties" })) < 2)
              return leave({ node: r, reason: `${className}'s record holds only its identifier: a person writes the description` })
            O.match(propertyIn({ record: r, key: "identifier" }), {
              onNone: () => undefined,
              onSome: (p) => rewrite({ node: r, what: `${className}'s identifier out of its record`, edits: [propertyGone(p)] })
            })
          }
        }
      })
      // The identifier: `$I.id("<name>")` in the first call.
      const idName = O.getOrElse(recordGiven, () => className)
      O.match(idArg, {
        onNone: () => {
          if (scope.inFunction) return leave({ node, reason: `${className} is built inside a function: a person decides its name` })
          rewrite({ node: first.value, what: `$I.id(${quoted(idName)})`, edits: [insert(first.value.end - 1, `$I.id(${quoted(idName)})`)] })
        },
        onSome: (id) => {
          const text = textOf(id)
          if (O.isSome(text)) {
            if (scope.inFunction) return leave({ node: id, reason: `${className} is built inside a function: a person decides its name` })
            MutableHashSet.add(taken, id.start)
            return rewrite({ node: id, what: `$I.id`, edits: [replace(id, `$I.id(${quoted(lastSegment(text.value))})`)] })
          }
          if (byComposer(id)) return
          leave({ node: id, reason: `${className}'s identifier is an expression: a person writes the name` })
        }
      })
      return
    }

    if (isModule({ name: object, modules: [schemaModule] }) && property === "Opaque") {
      if (scope.inFunction) return
      return O.match(A.head(argumentsOf(outer)), {
        onNone: () => undefined,
        onSome: (value) => nameChain({ value, name: className, where: node })
      })
    }

    const isKey =
      (isModule({ name: object, modules: [contextModule] }) && property === "Service") ||
      (isModule({ name: object, modules: domainModules }) && property === "RequestContext") ||
      (isModule({ name: object, modules: middlewareModules }) && property === "Service")
    if (!isKey) return
    O.match(A.head(argumentsOf(outer)), {
      onNone: () => undefined,
      onSome: (key) => {
        const text = textOf(key)
        if (O.isNone(text)) return
        if (scope.inFunction) return leave({ node: key, reason: `${className} is built inside a function: a person decides its key` })
        MutableHashSet.add(taken, key.start)
        rewrite({ node: key, what: `$I.id`, edits: [replace(key, `$I.id(${quoted(lastSegment(text.value))})`)] })
      }
    })
  }

  /** A const: a reference, or an exported schema with no name. */
  const constRule = (at: { readonly name: string; readonly init: Node; readonly scope: Scope; readonly exported: boolean }): void => {
    const { init, name, scope } = at
    const member = O.flatMap(
      O.filter(O.some(init), (i) => i.type === "CallExpression"),
      (call) => O.flatMap(bareAt({ node: call, key: "callee" }), memberNames)
    )
    if (O.exists(member, ({ object, property }) => isModule({ name: object, modules: [contextModule] }) && property === "Reference")) {
      return O.match(A.head(argumentsOf(init)), {
        onNone: () => undefined,
        onSome: (key) => {
          const text = textOf(key)
          if (O.isNone(text)) return
          if (scope.inFunction) return leave({ node: key, reason: `${name} is built inside a function: a person decides its key` })
          MutableHashSet.add(taken, key.start)
          rewrite({ node: key, what: "$I.id", edits: [replace(key, `$I.id(${quoted(lastSegment(text.value))})`)] })
        }
      })
    }
    if (!at.exported || !scope.top || scope.inFunction) return
    if (init.type === "ClassExpression" || !isSchemaValue(init)) return
    nameChain({ value: init, name, where: init })
  }

  /** A block of `@alchemy.run/domain`, whose bare record takes `$I.named` with the block's own literal. */
  const isBlockCall = (call: Node): boolean =>
    !A.isReadonlyArrayEmpty(argumentsOf(call)) &&
    O.exists(bareAt({ node: call, key: "callee" }), (callee) => {
      const picked = O.flatMap(identifierOf(callee), (n) => HashMap.get(imports, n))
      if (O.exists(picked, (imported) => A.contains(domainModules, imported.module) && O.exists(imported.imported, (n) => A.contains(blockMakers, n))))
        return true
      return O.exists(memberNames(callee), ({ object, property }) =>
        (isModule({ name: object, modules: domainModules }) && A.contains(blockMakers, property)) ||
        (property === "make" &&
          O.exists(HashMap.get(imports, object), (imported) => A.some(blockMakers, (maker) => imported.module === `@alchemy.run/domain/${maker}`)))
      )
    })

  const blockRule = (call: Node, scope: Scope): void => {
    const args = argumentsOf(call)
    // A block's name is its own literal; a decision has none (it takes its command), and is named by its class.
    const own = O.orElse(O.flatMap(A.head(args), textOf), () => scope.binding)
    if (O.isNone(own)) return leave({ node: call, reason: "a block with no literal and no class to take a name from: a person writes it" })
    if (A.length(args) < 3) return leave({ node: call, reason: `block ${own.value} has no record: a person writes { description }` })
    const record = A.getUnsafe(args, A.length(args) - 1)
    if (MutableHashSet.has(taken, record.start) || record.type !== "ObjectExpression" || hasIdentifier(record)) return
    if (scope.inFunction) return leave({ node: call, reason: `block ${own.value} is built inside a function: a person decides` })
    if (O.isNone(propertyIn({ record, key: "description" })))
      return leave({ node: record, reason: `block ${own.value}'s record has no description: a person writes it` })
    MutableHashSet.add(taken, record.start)
    rewrite({
      node: record,
      what: `$I.named(${quoted(own.value)})`,
      edits: [insert(record.start, `$I.named(${quoted(own.value)}, `), insert(record.end, ")")]
    })
  }

  /** `.annotate($I.named("X", r))` on a schema: `.pipe($I.annotate("X", r))`, which keeps the statics. */
  const namedRule = (node: Node): void => {
    if (node.type !== "CallExpression") return
    const callee = O.getOrElse(bareAt({ node, key: "callee" }), () => node)
    if (callee.type !== "MemberExpression" || !O.contains(propertyOf(callee), "annotate")) return
    const object = bareAt({ node: callee, key: "object" })
    if (O.exists(O.flatMap(object, identifierOf), (n) => HashMap.has(imports, n) || isComposer(n))) return
    const args = argumentsOf(node)
    if (A.length(args) !== 1) return
    const arg = A.getUnsafe(args, 0)
    const inner = O.filter(O.some(arg), (a) => a.type === "CallExpression")
    const isNamed = O.exists(O.flatMap(O.flatMap(inner, (a) => bareAt({ node: a, key: "callee" })), memberNames), ({ object: o, property: p }) => isComposer(o) && p === "named")
    if (!isNamed) return
    O.match(O.flatMap(inner, (a) => bareAt({ node: a, key: "callee" })), {
      onNone: () => undefined,
      onSome: (innerCallee) =>
        O.match(field({ node: callee, key: "property" }), {
          onNone: () => undefined,
          onSome: (prop) => {
            MutableHashSet.add(taken, arg.start)
            rewrite({ node, what: ".pipe($I.annotate)", edits: [replace(prop, "pipe"), replace(innerCallee, "$I.annotate")] })
          }
        })
    })
  }

  // -------------------------------------------------------------------------------------------------------------
  // The walk

  interface Scope {
    readonly top: boolean
    readonly inFunction: boolean
    readonly binding: O.Option<string>
  }

  const functionTypes: ReadonlyArray<string> = [
    "FunctionDeclaration",
    "FunctionExpression",
    "ArrowFunctionExpression",
    "MethodDefinition",
    "PropertyDefinition",
    "StaticBlock"
  ]

  const exported = HashSet.fromIterable(
    A.flatMap(body, (statement): ReadonlyArray<string> => {
      if (statement.type !== "ExportNamedDeclaration" || statement["exportKind"] === "type") return []
      if (O.isSome(field({ node: statement, key: "source" }))) return []
      const declared = O.match(field({ node: statement, key: "declaration" }), {
        onNone: () => [],
        onSome: (declaration): ReadonlyArray<string> =>
          declaration.type === "VariableDeclaration"
            ? A.getSomes(A.map(list({ node: declaration, key: "declarations" }), (d) => O.flatMap(field({ node: d, key: "id" }), identifierOf)))
            : A.getSomes([O.flatMap(field({ node: declaration, key: "id" }), identifierOf)])
      })
      const listed = A.getSomes(A.map(list({ node: statement, key: "specifiers" }), (s) => O.flatMap(field({ node: s, key: "local" }), identifierOf)))
      return A.appendAll(declared, listed)
    })
  )

  const aliasStatements = HashSet.fromIterable(A.map(aliases, (alias) => alias.statement.start))

  const visit = (node: Node, parent: O.Option<Node>, scope: Scope): void => {
    if (node.type === "ImportDeclaration" || HashSet.has(aliasStatements, node.start)) return
    const inner: Scope = { top: false, inFunction: scope.inFunction || A.contains(functionTypes, node.type), binding: O.none() }
    if (node.type === "ClassDeclaration" || node.type === "ClassExpression") classRule(node, scope)
    if (node.type === "VariableDeclarator")
      O.match(O.all({ name: O.flatMap(field({ node, key: "id" }), identifierOf), init: bareAt({ node, key: "init" }) }), {
        onNone: () => undefined,
        onSome: ({ name, init }) => constRule({ name, init, scope, exported: HashSet.has(exported, name) })
      })
    if (node.type === "CallExpression" && isBlockCall(node)) blockRule(node, scope)
    if (node.type === "ObjectExpression") recordRule(node, parent)
    if (node.type === "CallExpression" || node.type === "TaggedTemplateExpression") oldRule(node, parent)
    namedRule(node)
    const keep = node.type === "Program" || node.type === "ExportNamedDeclaration" || node.type === "VariableDeclaration" || node.type === "ExportDefaultDeclaration"
    const binding =
      node.type === "VariableDeclarator" ? O.flatMap(field({ node, key: "id" }), identifierOf) : O.none<string>()
    A.forEach(children(node), (child) =>
      visit(
        child,
        O.some(bare(node)),
        keep
          ? { ...scope, top: node.type === "Program" ? true : scope.top }
          : node.type === "VariableDeclarator"
            ? { ...inner, binding, top: scope.top, inFunction: scope.inFunction }
            : node.type === "ClassDeclaration" || node.type === "ClassExpression"
              ? { ...inner, binding: O.orElse(O.flatMap(field({ node, key: "id" }), identifierOf), () => scope.binding) }
              : A.contains(wrappers, node.type)
              ? scope
              : inner
      )
    )
  }
  visit(program, O.none(), { top: true, inFunction: false, binding: O.none() })

  // -------------------------------------------------------------------------------------------------------------
  // The rewrites that fit together

  const chosen = A.reduce(
    rewrites,
    { kept: A.empty<Rewrite>(), dropped: A.empty<Rewrite>() },
    (state, candidate) => {
      const clash = A.some(state.kept, (other) =>
        A.some(other.edits, (one) => A.some(candidate.edits, (two) => overlaps({ left: one, right: two })))
      )
      return clash
        ? { kept: state.kept, dropped: A.append(state.dropped, candidate) }
        : { kept: A.append(state.kept, candidate), dropped: state.dropped }
    }
  )
  const accepted = chosen.kept
  A.forEach(chosen.dropped, (candidate) => {
    left.push({ line: lineOf(candidate.at), text: textAt(candidate.at), reason: `${candidate.what} overlaps another rewrite: a person writes it` })
  })
  const usesComposer = A.some(accepted, (r) => A.some(r.edits, (edit) => Str.includes("$I")(edit.text))) || O.isSome(newImport)

  // Every use of the old composer must be one a rewrite replaced, or the file is left as it was.
  const stray: Array<Node> = []
  const aliasIds = HashSet.fromIterable(A.getSomes(A.map(aliases, (alias) => O.map(field({ node: alias.declarator, key: "id" }), (id) => id.start))))
  const findStray = (node: Node, parent: O.Option<Node>): void => {
    if (node.type === "ImportDeclaration") return
    if (node.type === "Identifier" && O.exists(identifierOf(node), isOld)) {
      const isProperty = O.exists(parent, (above) =>
        (above.type === "MemberExpression" && O.exists(field({ node: above, key: "property" }), (p) => p.start === node.start) && above["computed"] !== true) ||
        (above.type === "Property" && O.exists(field({ node: above, key: "key" }), (k) => k.start === node.start) && above["computed"] !== true)
      )
      if (!isProperty && !HashSet.has(aliasIds, node.start) && !MutableHashSet.has(rootsDone, node.start)) {
        // An alias's own `create` chain is deleted with its line.
        const inAlias = A.some(aliases, (alias) => alias.statement.start <= node.start && node.start < alias.statement.end)
        if (!inAlias) stray.push(node)
      }
    }
    A.forEach(children(node), (child) => findStray(child, O.some(node)))
  }
  findStray(program, O.none())
  // A rewrite that was dropped leaves its old call standing.
  if (!A.isReadonlyArrayEmpty(stray) || (!A.isReadonlyArrayEmpty(chosen.dropped) && !A.isReadonlyArrayEmpty(oldNames)))
    return unchanged(
      A.append(left, {
        line: O.getOrElse(O.map(A.head(stray), (s) => lineOf(s.start)), () => 1),
        text: O.getOrElse(O.map(A.head(stray), (s) => textAt(s.start)), () => ""),
        reason: "the file is left as it was: a use of the old composer has no rewrite, and its import cannot go"
      })
    )

  // A `$I` of the file's own, other than the old composer's: the composer's name is taken.
  const ownI = A.some(body, (statement) =>
    !HashSet.has(aliasStatements, statement.start) &&
    statement.type !== "ImportDeclaration" &&
    Str.includes("$I")(sourceOf(statement)) &&
    /(const|let|var|function|class)\s+\$I\b/.test(sourceOf(statement))
  )
  if (ownI && !isOld("$I") && usesComposer)
    return unchanged(A.append(left, { line: 1, text: "", reason: "the file binds a $I of its own: a person renames it" }))
  // An old import with names that are not composers stays: a person splits it.
  const mixed = A.filter(oldImports, (statement) =>
    A.some(list({ node: statement, key: "specifiers" }), (specifier) =>
      !O.exists(O.flatMap(field({ node: specifier, key: "local" }), identifierOf), composerLike)
    )
  )
  if (!A.isReadonlyArrayEmpty(mixed))
    return unchanged(A.append(left, { line: lineOf(A.getUnsafe(mixed, 0).start), text: textAt(A.getUnsafe(mixed, 0).start), reason: "an import of the identity package takes more than a composer: a person splits it" }))

  // The lines of the file's own composers go, with the blank lines after them and a comment just before.
  const lineGone = (statement: Node): Edit => {
    // The line's end and the blank lines after it.
    const after = /^(?:[ \t]*\r?\n)+/.exec(Str.slice(statement.end)(source))
    // A comment on the line just above, never the module's header.
    const comment = A.findFirst(
      parsed.comments,
      (c) =>
        c.end <= statement.start &&
        /^[ \t]*\r?\n[ \t]*$/.test(Str.slice(c.end, statement.start)(source)) &&
        !Str.includes("@packageDocumentation")(c.value)
    )
    const start = O.match(comment, { onNone: () => statement.start, onSome: (c) => c.start })
    const end = statement.end + (after === null ? 0 : after[0].length)
    return { start, end, text: "" }
  }
  const aliasEdits = A.map(aliases, (alias) => lineGone(alias.statement))

  // The import: the old one replaced, or a new line in the relative layer.
  const importPath = relativePath({ from: file, to: `${input.package.root}/src/internal/identity.ts` })
  const importLine = `import { $I } from "${importPath}"`
  const importEdits: ReadonlyArray<Edit> = (() => {
    if (O.isSome(newImport)) return A.map(oldImports, (statement) => lineGone(statement))
    if (!A.isReadonlyArrayEmpty(oldImports)) {
      const [firstOld, ...rest] = oldImports
      return A.appendAll(
        firstOld === undefined ? [] : [usesComposer ? replace(firstOld, importLine) : lineGone(firstOld)],
        A.map(rest, lineGone)
      )
    }
    if (!usesComposer) return []
    const relatives = A.filter(importStatements, (statement) =>
      O.exists(O.flatMap(field({ node: statement, key: "source" }), textOf), Str.startsWith("."))
    )
    const later = A.findFirst(relatives, (statement) =>
      O.exists(O.flatMap(field({ node: statement, key: "source" }), textOf), (module) => module > importPath)
    )
    if (O.isSome(later)) return [insert(later.value.start, `${importLine}\n`)]
    const last = A.last(importStatements)
    if (O.isSome(last)) return [insert(last.value.end, A.isReadonlyArrayEmpty(relatives) ? `\n\n${importLine}` : `\n${importLine}`)]
    const header = A.findFirst(parsed.comments, (c) => Str.includes("@packageDocumentation")(c.value))
    return O.match(header, {
      onNone: () => [insert(0, `${importLine}\n\n`)],
      onSome: (c) => [insert(c.end, `\n\n${importLine}`)]
    })
  })()

  const edits = A.appendAll(A.flatMap(accepted, (r) => r.edits), A.appendAll(aliasEdits, importEdits))
  const fixed = applied({ source, edits })
  return {
    source: fixed,
    rewrites: A.length(accepted) + A.length(aliases) + (A.isReadonlyArrayEmpty(importEdits) ? 0 : 1),
    usesComposer,
    left
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Fixing one package

/** One file of a package's `src`: its path from the root and its text. */
export interface SourceFile {
  readonly file: string
  readonly source: string
}

/** A place left alone, with its file. */
export interface FiledLeft extends FixLeft {
  readonly file: string
}

/**
 * Every file of one package's `src` fixed, and `src/internal/identity.ts` written when a fixed file uses the composer.
 *
 * @example fixPackage({ package: { name: "@inventory/k", root: "packages/k" }, files: [], identityModule: "@beep/identity/Identity" })
 */
export const fixPackage = (input: {
  readonly package: PackageOf
  readonly files: ReadonlyArray<SourceFile>
  readonly identityModule: string
}): { readonly files: ReadonlyArray<SourceFile & { readonly rewrites: number }>; readonly left: ReadonlyArray<FiledLeft> } => {
  const identityPath = `${input.package.root}/src/internal/identity.ts`
  const fixed = A.map(input.files, ({ file, source }) => ({
    file,
    out: fixIdentity({ file, source, package: input.package, identityModule: input.identityModule })
  }))
  const needed = A.some(fixed, ({ out }) => out.usesComposer)
  const hasIdentity = A.some(input.files, ({ file }) => file === identityPath)
  const files = A.map(fixed, ({ file, out }) => ({ file, source: out.source, rewrites: out.rewrites }))
  const withIdentity =
    needed && !hasIdentity
      ? A.append(files, {
          file: identityPath,
          source: identityFileText({ packageName: input.package.name, identityModule: input.identityModule }),
          rewrites: 1
        })
      : files
  return {
    files: withIdentity,
    left: A.flatMap(fixed, ({ file, out }) => A.map(out.left, (one) => ({ ...one, file })))
  }
}
