/**
 * What the identity law reads in one file of a package's `src`, from its syntax tree: every declaration that takes a
 * name (a schema class, a tagged error or class, an `S.Opaque` class, a schema const, a service key, a reference, a
 * middleware, a `@alchemy.run/domain` block, a check, a factory handed the composer), how each is named today (by the
 * composer's three verbs, by the composer this package replaces, by a literal written by hand, or not at all), the
 * names the file gives, and the findings no fix may leave: each with its rule, its line, the text it stands on and the
 * line to write instead. Pure: the same text gives the same answer, and nothing is read but what is passed in.
 *
 * Shaped to move into `packages/tooling/tool/cli/src/commands/Laws/internal/identityCode.ts`: `readIdentity` is what
 * `readWaits` is to the waits law. Its input differs from a `ListedSpec`'s `offsets` in two things a syntax tree
 * cannot give: the package (its `package.json` name and folder, for R0's comparison and for a relative import of
 * `internal/identity.ts`) and the names the package's other files already gave (R5). Both are plain values the runner
 * passes in; nothing here reads a second file.
 *
 * The rules, as sharpened from the design panel's sketch (the reasons are in CENSUS.md):
 *
 * - R0 `src/internal/identity.ts` is `export const $I = Identity.make("<package.json name>")` and nothing else; no
 *   other file calls `Identity.make` or imports another package's `internal/identity`. (`readIdentityFile`, and the
 *   package-level part in `identityPackage.ts`.)
 * - R1 A name is a string literal in its place: `$I.id("X")`, `$I.annotate("X", r)`, `$I.annotate(self, "X", r)`,
 *   `$I.named("X", r)`, `factory($I, "X", ...)`. The composer is used under its one name, never aliased, destructured,
 *   indexed or handed anywhere but a factory's first argument; `$I.named(r)("X")` puts the name out of place.
 * - R2 The literal equals the name of what it names: the class, the const, a tagged class's tag, a block's own
 *   literal, a check const with a leading `is` dropped and its first letter capitalised.
 * - R3 Every schema class (at any depth), exported schema const, service key, reference, middleware and block takes
 *   its name from the composer; a literal key or a hand-written `identifier:` is refused everywhere.
 * - R4 An `S.Class`, `S.TaggedClass`, `S.TaggedError`, `S.ErrorClass`, `Model.Class` or `.extend` record is a plain
 *   object with a string-literal `description`, never `$I.named(...)`.
 * - R4b The composer's annotation is the last step of a schema's pipe but for the steps measured to keep the
 *   identifier (`keepsIdentifier`, held by afterAnnotate.test.ts); `.annotate($I.named(...))` is `$I.annotate`.
 * - R5 A name is given once in a package.
 *
 * What it does not see: a composer reached under another name through a module of the file's own, a schema built by
 * a function of the file's own (`makeThing("X")` without the composer: neither a schema nor a factory to it), a
 * `pipe($I, factory("X"))` (refused by R1, as the name is out of its place), a block maker passed through a name of
 * the file's own (as `blocksCode.ts`).
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * The rules of the identity law.
 *
 * @category schemas
 */
export const IdentityRule = LiteralKit(["R0", "R1", "R2", "R3", "R4", "R4b", "R5"]).pipe(
  $I.annotate("IdentityRule", { description: "A rule of the identity law" })
)

/** One rule of the identity law. */
export type IdentityRule = typeof IdentityRule.Type

/** `IdentityRule` as it is written. */
export declare namespace IdentityRule {
  export type Encoded = "R0" | "R1" | "R2" | "R3" | "R4" | "R4b" | "R5"
}

/**
 * What a declaration is, by what declares it.
 *
 * @category schemas
 */
export const DeclarationKind = LiteralKit([
  "class",
  "tagged-class",
  "error",
  "opaque",
  "schema-export",
  "schema-local",
  "service",
  "reference",
  "middleware",
  "block",
  "check",
  "factory"
]).pipe($I.annotate("DeclarationKind", { description: "What declares a name: a class, a schema, a key, a block" }))

/** One kind of declaration. */
export type DeclarationKind = typeof DeclarationKind.Type

/** `DeclarationKind` as it is written. */
export declare namespace DeclarationKind {
  export type Encoded = 
    | "class"
    | "tagged-class"
    | "error"
    | "opaque"
    | "schema-export"
    | "schema-local"
    | "service"
    | "reference"
    | "middleware"
    | "block"
    | "check"
    | "factory"
}

/**
 * How a declaration is named: by the composer's verbs, by the composer this package replaces (`annoteSchema`,
 * `annote`, `annoteError`, `make`, the template tag), by a literal written by hand, or not at all.
 *
 * @category schemas
 */
export const Naming = LiteralKit(["composer", "old-composer", "literal", "none"]).pipe(
  $I.annotate("Naming", { description: "Where a declaration's name comes from" })
)

/** One way of being named. */
export type Naming = typeof Naming.Type

/** `Naming` as it is written. */
export declare namespace Naming {
  export type Encoded = "composer" | "old-composer" | "literal" | "none"
}

/**
 * Whether a declaration's record says what it is: a string literal, an expression, or nothing.
 *
 * @category schemas
 */
export const Described = LiteralKit(["literal", "computed", "missing"]).pipe(
  $I.annotate("Described", { description: "Whether a declaration carries a description, and how it is written" })
)

/** One state of a description. */
export type Described = typeof Described.Type

/** `Described` as it is written. */
export declare namespace Described {
  export type Encoded = "literal" | "computed" | "missing"
}

/** One declaration the file makes, as the census counts it. */
export interface Declaration {
  readonly kind: DeclarationKind
  /** The name the declaration is bound to: its class or const, or a nested block's own literal. */
  readonly name: O.Option<string>
  /** The name written where it is named today, its last segment for a hand-written identifier or key. */
  readonly given: O.Option<string>
  readonly naming: Naming
  readonly described: Described
  readonly line: number
  readonly exported: boolean
  /** Declared inside a function, a method or a getter: built each time it is called. */
  readonly inFunction: boolean
  /** Whether the law requires it to take its name from the composer (R3). */
  readonly covered: boolean
}

/** A place that breaks a rule: its rule, line, text, the line to write instead and whether `identity:fix` may write it. */
export interface IdentityFinding {
  readonly rule: IdentityRule
  readonly line: number
  /** The line it stands on, trimmed. */
  readonly text: string
  /** The line to write instead, trimmed; a sentence in brackets where a person writes it. */
  readonly instead: string
  /** What is wrong, in one sentence. */
  readonly message: string
  /** Whether the line to write follows from the file alone, with no person deciding. */
  readonly mechanical: boolean
}

/** A name a file gives through the composer, with its line. */
export interface Given {
  readonly name: string
  readonly line: number
}

/** What one file gives the law. */
export interface IdentityRead {
  readonly declarations: ReadonlyArray<Declaration>
  readonly findings: ReadonlyArray<IdentityFinding>
  /** The names given through the composer's verbs and factories: what R5 compares across the package. */
  readonly names: ReadonlyArray<Given>
  /** The names given through the composer this package replaces and by hand-written identifiers: research 01's count. */
  readonly oldNames: ReadonlyArray<Given>
  /** The parser's first complaint, when it could not read the file. */
  readonly unread: O.Option<string>
}

/** The package a file belongs to: its `package.json` name and its folder from the root, with no closing slash. */
export interface PackageOf {
  readonly name: string
  readonly root: string
}

/** The steps that may follow the composer's annotation in a pipe and keep its identifier: measured, not assumed. */
export const keepsIdentifier: ReadonlyArray<string> = [
  "annotate",
  "annotateEncoded",
  "annotateKey",
  "withStatics",
  "toTaggedUnion",
  "brand"
]

// ---------------------------------------------------------------------------------------------------------------
// The tree

/** A node of oxc's tree. */
export type Node = Readonly<Record<string, unknown>> & {
  readonly type: string
  readonly start: number
  readonly end: number
}

const isNode = (value: unknown): value is Node =>
  P.isObject(value) && P.isString(value["type"]) && P.isNumber(value["start"]) && P.isNumber(value["end"])

const field: {
  (key: string): (node: Node) => O.Option<Node>
  (node: Node, key: string): O.Option<Node>
} = dual(2, (node: Node, key: string): O.Option<Node> => O.liftPredicate(node[key], isNode))

const list: {
  (key: string): (node: Node) => ReadonlyArray<Node>
  (node: Node, key: string): ReadonlyArray<Node>
} = dual(2, (node: Node, key: string): ReadonlyArray<Node> => {
  const value = node[key]
  return A.isArray(value) ? A.filter(value, isNode) : []
})

/** The values of a list a function gives some of: `Array.filterMap` takes a `Result` in Effect 4, not an `Option`. */
const keepSome: {
  <X, Y>(f: (value: X) => O.Option<Y>): (values: ReadonlyArray<X>) => Array<Y>
  <X, Y>(values: ReadonlyArray<X>, f: (value: X) => O.Option<Y>): Array<Y>
} = dual(2, <X, Y>(values: ReadonlyArray<X>, f: (value: X) => O.Option<Y>): Array<Y> => A.getSomes(A.map(values, f)))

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

/** An expression with what only wraps it taken off: `S.Class` of `S.Class<X>`. */
const bare = (node: Node): Node =>
  A.contains(wrappers, node.type) ? O.match(field(node, "expression"), { onNone: () => node, onSome: bare }) : node

const bareAt: {
  (key: string): (node: Node) => O.Option<Node>
  (node: Node, key: string): O.Option<Node>
} = dual(2, (node: Node, key: string): O.Option<Node> => O.map(field(node, key), bare))

const argumentsOf = (call: Node): ReadonlyArray<Node> => A.map(list(call, "arguments"), bare)

const argumentAt: {
  (index: number): (call: Node) => O.Option<Node>
  (call: Node, index: number): O.Option<Node>
} = dual(2, (call: Node, index: number): O.Option<Node> => A.get(argumentsOf(call), index))

const identifierOf = (node: Node): O.Option<string> =>
  (node.type === "Identifier" || node.type === "IdentifierName") && P.isString(node["name"])
    ? O.some(node["name"])
    : O.none()

/** The text a node writes out: a string, or a template with nothing put into it. */
const textOf = (node: Node): O.Option<string> => {
  if (node.type === "Literal") return O.liftPredicate(node["value"], P.isString)
  if (node.type !== "TemplateLiteral" || !A.isReadonlyArrayEmpty(list(node, "expressions"))) return O.none()
  return O.flatMap(A.head(list(node, "quasis")), (quasi) =>
    P.isObject(quasi["value"]) && P.isString(quasi["value"]["cooked"]) ? O.some(quasi["value"]["cooked"]) : O.none()
  )
}

/** A member's name, after a dot or in brackets as a string. */
const propertyOf = (member: Node): O.Option<string> =>
  O.flatMap(field(member, "property"), (property) =>
    member["computed"] === true ? textOf(property) : identifierOf(property)
  )

/** `object.property` with the object a bare identifier: both names. */
const memberNames = (node: Node): O.Option<{ readonly object: string; readonly property: string }> => {
  const member = bare(node)
  if (member.type !== "MemberExpression") return O.none()
  return O.flatMap(O.flatMap(bareAt(member, "object"), identifierOf), (object) =>
    O.map(propertyOf(member), (property) => ({ object, property }))
  )
}

/** The identifier a chain of members and calls starts from: `$KernelId` of `$KernelId.create("A").annoteSchema`. */
const rootOf = (node: Node): O.Option<string> => {
  const at = bare(node)
  if (at.type === "Identifier") return identifierOf(at)
  if (at.type === "MemberExpression") return O.flatMap(bareAt(at, "object"), rootOf)
  if (at.type === "CallExpression") return O.flatMap(bareAt(at, "callee"), rootOf)
  if (at.type === "TaggedTemplateExpression") return O.flatMap(bareAt(at, "tag"), rootOf)
  return O.none()
}

/** The member a chain starts from, `S.Struct` of `S.Struct({}).pipe(...)`: its module's name and its own. */
const chainRoot = (node: Node): O.Option<{ readonly object: string; readonly property: string }> => {
  const at = bare(node)
  if (at.type === "CallExpression") return O.flatMap(bareAt(at, "callee"), chainRoot)
  if (at.type !== "MemberExpression") return O.none()
  return O.orElse(memberNames(at), () => O.flatMap(bareAt(at, "object"), chainRoot))
}

/** The line, from 1, of each offset. */
const linesOf = (source: string): ((offset: number) => number) => {
  // Each line's first offset: the one before it, its length and its newline.
  const starts = A.scan(Str.split(source, "\n"), 0, (start, line) => start + line.length + 1)
  return (offset) => O.getOrElse(A.findLastIndex(starts, (start) => start <= offset), () => 0) + 1
}

// ---------------------------------------------------------------------------------------------------------------
// The file's imports

interface Imported {
  readonly module: string
  /** The name taken out of the module, or none for the module whole (`* as`, or its default). */
  readonly imported: O.Option<string>
}

const importsOf = (program: Node): HashMap.HashMap<string, Imported> =>
  HashMap.fromIterable(
    A.flatMap(list(program, "body"), (statement): ReadonlyArray<readonly [string, Imported]> => {
      if (statement.type !== "ImportDeclaration" || statement["importKind"] === "type") return []
      return O.match(O.flatMap(field(statement, "source"), textOf), {
        onNone: () => [],
        onSome: (module) =>
          A.flatMap(list(statement, "specifiers"), (specifier): ReadonlyArray<readonly [string, Imported]> => {
            if (specifier["importKind"] === "type") return []
            const local = O.flatMap(field(specifier, "local"), identifierOf)
            const imported =
              specifier.type === "ImportSpecifier"
                ? O.flatMap(field(specifier, "imported"), (name) => O.orElse(identifierOf(name), () => textOf(name)))
                : O.none()
            return O.match(local, { onNone: () => [], onSome: (name) => [[name, { module, imported }] as const] })
          })
      })
    })
  )

const schemaModule = "effect/Schema"
const contextModule = "effect/Context"
const modelModule = "effect/schema/Model"
const middlewareModules: ReadonlyArray<string> = ["effect/http-api/HttpApiMiddleware", "effect/rpc/RpcMiddleware"]
const functionModule = "effect/Function"
const domainModules: ReadonlyArray<string> = ["@alchemy.run/domain", "@alchemy.run/domain/index"]

/**
 * The library's block makers that take a name and a record (`blocksCode.ts`'s, less two): `Relation` takes neither (its
 * name is the key it is written under in a model's `relations`), and `RequestContext` takes a key, read as a service's.
 */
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

/** The schema class makers whose first call takes the identifier, and where the second call keeps the record. */
const classMakers: Readonly<Record<string, { readonly kind: DeclarationKind; readonly record: number }>> = {
  Class: { kind: "class", record: 1 },
  ErrorClass: { kind: "class", record: 1 },
  TaggedClass: { kind: "tagged-class", record: 2 },
  TaggedError: { kind: "error", record: 2 },
  TaggedErrorClass: { kind: "error", record: 2 }
}

/** The checks that take an annotation record as their last argument. */
const checkMaker = (name: string): boolean => name === "makeFilter" || /^is[A-Z]/.test(name)

/** The old composer: `$I` bound in the file, or a package's `$<Name>Id`. */
const isOldComposer = (name: string): boolean => name === "$I" || /^\$[A-Z][A-Za-z0-9]*Id$/.test(name)

/** The old composer's verbs that give a name: research 01's count. */
const oldVerbs: ReadonlyArray<string> = ["annoteSchema", "annote", "annoteError", "make"]

/** Whether a module is the identity package's: by its name, or the experiment's own file. */
const isIdentityModule = (module: string): boolean =>
  module === "@beep/identity" || module === "@beep/identity/Identity" || /(^|\/)Identity(\.ts)?$/.test(module)

/** Whether an import names a package's `internal/identity`. */
const isIdentityFileImport = (module: string): boolean => /(^|\/)internal\/identity(\.ts)?$/.test(module)

/** A path joined and normalised: `a/b/../c` is `a/c`. */
const normalised = (path: string): string =>
  A.join(
    A.reduce(Str.split(path, "/"), A.empty<string>(), (parts, part) =>
      part === "." || part === "" ? parts : part === ".." ? A.dropRight(parts, 1) : A.append(parts, part)
    ),
    "/"
  )

/** The folder of a path from the root. */
const folderOf = (file: string): string => A.join(A.dropRight(Str.split(file, "/"), 1), "/")

// ---------------------------------------------------------------------------------------------------------------
// How a slot is named

/** How one slot (an identifier argument, a key, a record, a step of a pipe) names what it is in. */
interface Slot {
  readonly naming: Naming
  readonly given: O.Option<string>
  /** The node naming it: a call of the composer, a literal, a record. */
  readonly node: O.Option<Node>
  /** The literal holding the name, for R1 and the line to write. */
  readonly nameNode: O.Option<Node>
  readonly described: Described
}

const unnamed: Slot = {
  naming: "none",
  given: O.none(),
  node: O.none(),
  nameNode: O.none(),
  described: "missing"
}

/** The last segment of a hand-written identifier or key: `Answerer` of `@inventory/catalog-domain/Answer/Answerer`. */
const lastSegment = (text: string): string =>
  O.getOrElse(A.last(A.filter(Str.split(text, "/"), Str.isNonEmpty)), () => text)

/** A property of an object literal, by its key. */
const propertyIn: {
  (key: string): (object: Node) => O.Option<Node>
  (object: Node, key: string): O.Option<Node>
} = dual(2, (object: Node, key: string): O.Option<Node> =>
  A.findFirst(
    list(object, "properties"),
    (property) =>
      property.type === "Property" &&
      property["computed"] !== true &&
      O.exists(field(property, "key"), (name) => O.contains(O.orElse(identifierOf(name), () => textOf(name)), key))
  )
)

/** Whether a record says what it is. */
const describedIn = (record: O.Option<Node>): Described =>
  O.match(record, {
    onNone: () => "missing",
    onSome: (node) => {
      if (node.type !== "ObjectExpression") return "computed"
      return O.match(O.flatMap(propertyIn(node, "description"), bareAt("value")), {
        onNone: () =>
          A.some(list(node, "properties"), (property) => property.type === "SpreadElement") ? "computed" : "missing",
        onSome: (value) => (O.isSome(textOf(value)) ? "literal" : "computed")
      })
    }
  })

/** A record written by hand: named by its `identifier:` when it has one. */
const recordSlot = (record: Node): Slot =>
  O.match(O.flatMap(O.flatMap(propertyIn(record, "identifier"), bareAt("value")), textOf), {
    onNone: () => ({ ...unnamed, described: describedIn(O.some(record)) }),
    onSome: (text) => ({
      naming: "literal",
      given: O.some(lastSegment(text)),
      node: O.some(record),
      nameNode: O.flatMap(propertyIn(record, "identifier"), bareAt("value")),
      described: describedIn(O.some(record))
    })
  })

/** The parts of the file a slot is read against: which names are the composer, the modules, the imports. */
interface Context {
  readonly imports: HashMap.HashMap<string, Imported>
  /** The composer's local name, when the file imports it from `internal/identity`. */
  readonly composer: O.Option<string>
}

const moduleOf: {
  (context: Context): (name: string) => O.Option<string>
  (name: string, context: Context): O.Option<string>
} = dual(2, (name: string, context: Context): O.Option<string> =>
  O.map(HashMap.get(context.imports, name), (imported) => imported.module)
)

const isModule: {
  (modules: ReadonlyArray<string>, context: Context): (name: string) => boolean
  (name: string, modules: ReadonlyArray<string>, context: Context): boolean
} = dual(3, (name: string, modules: ReadonlyArray<string>, context: Context): boolean =>
  O.exists(HashMap.get(context.imports, name), (imported) => O.isNone(imported.imported) && A.contains(modules, imported.module))
)

/** Whether a name is the new composer: imported from `internal/identity`. */
const isComposer: {
  (context: Context): (name: string) => boolean
  (name: string, context: Context): boolean
} = dual(2, (name: string, context: Context): boolean => O.contains(context.composer, name))

/** A call of one of the composer's verbs: its verb, or none. */
const composerVerb: {
  (context: Context): (node: Node) => O.Option<string>
  (node: Node, context: Context): O.Option<string>
} = dual(2, (node: Node, context: Context): O.Option<string> => {
  const call = bare(node)
  if (call.type !== "CallExpression") return O.none()
  return O.flatMap(O.flatMap(bareAt(call, "callee"), memberNames), ({ object, property }) =>
    isComposer(object, context) && A.contains(["id", "annotate", "named"], property) ? O.some(property) : O.none()
  )
})

/** Where the name stands in a call of a verb: `annotate` takes it second when it takes the schema first. */
const nameArgumentOf = (input: { readonly call: Node; readonly verb: string }): O.Option<Node> =>
  argumentAt(input.call, input.verb === "annotate" && A.length(argumentsOf(input.call)) >= 3 ? 1 : 0)

/** The record a verb was given: the argument after the name. */
const recordArgumentOf = (input: { readonly call: Node; readonly verb: string }): O.Option<Node> =>
  input.verb === "id"
    ? O.none()
    : argumentAt(input.call, input.verb === "annotate" && A.length(argumentsOf(input.call)) >= 3 ? 2 : 1)

/** How a slot is named, read from its node. */
const slotOf: {
  (context: Context): (node: Node) => Slot
  (node: Node, context: Context): Slot
} = dual(2, (node: Node, context: Context): Slot => {
  const at = bare(node)
  const verb = composerVerb(at, context)
  if (O.isSome(verb)) {
    const nameNode = nameArgumentOf({ call: at, verb: verb.value })
    return {
      naming: "composer",
      given: O.flatMap(nameNode, textOf),
      node: O.some(at),
      nameNode,
      described: verb.value === "id" ? "missing" : describedIn(recordArgumentOf({ call: at, verb: verb.value }))
    }
  }
  if (at.type === "TaggedTemplateExpression" && O.exists(rootOf(at), isOldComposer)) {
    const quasi = O.flatMap(field(at, "quasi"), textOf)
    return { naming: "old-composer", given: quasi, node: O.some(at), nameNode: O.none(), described: "missing" }
  }
  if (at.type === "CallExpression" && O.exists(rootOf(at), isOldComposer)) {
    const verbName = O.flatMap(bareAt(at, "callee"), (callee) => (callee.type === "MemberExpression" ? propertyOf(callee) : O.none()))
    if (O.exists(verbName, (name) => A.contains(oldVerbs, name)))
      return {
        naming: "old-composer",
        given: O.flatMap(argumentAt(at, 0), textOf),
        node: O.some(at),
        nameNode: argumentAt(at, 0),
        described: describedIn(argumentAt(at, 1))
      }
  }
  const text = textOf(at)
  if (O.isSome(text))
    return { naming: "literal", given: O.some(lastSegment(text.value)), node: O.some(at), nameNode: O.some(at), described: "missing" }
  if (at.type === "ObjectExpression") return recordSlot(at)
  return unnamed
})

// ---------------------------------------------------------------------------------------------------------------
// The steps of a schema's chain

/** One step of a schema's chain: its name, and how it names the schema when it does. */
interface Step {
  readonly name: string
  readonly slot: Slot
  readonly node: Node
}

/** The name of a step's callee: `brand` of `S.brand("X")`, `withStatics` of `withStatics(...)`, `annoteSchema`. */
const stepName = (step: Node): string => {
  const at = bare(step)
  if (at.type !== "CallExpression") return at.type
  return O.getOrElse(
    O.flatMap(bareAt(at, "callee"), (callee) =>
      callee.type === "MemberExpression" ? propertyOf(callee) : identifierOf(callee)
    ),
    () => "call"
  )
}

/** A step given to a pipe: named when it is a verb, an old verb, or `S.annotate({ identifier })`. */
const stepOf: {
  (context: Context): (node: Node) => Step
  (node: Node, context: Context): Step
} = dual(2, (node: Node, context: Context): Step => {
  const name = stepName(node)
  const at = bare(node)
  const verb = composerVerb(at, context)
  if (O.isSome(verb) || (at.type === "CallExpression" && O.exists(rootOf(at), isOldComposer)))
    return { name, slot: slotOf(at, context), node: at }
  if (name === "annotate" && at.type === "CallExpression")
    return { name, slot: O.match(argumentAt(at, 0), { onNone: () => unnamed, onSome: slotOf(context) }), node: at }
  return { name, slot: unnamed, node: at }
})

/** The base of a chain and its steps in order, innermost first. */
interface Chain {
  readonly base: Node
  readonly steps: ReadonlyArray<Step>
}

const chainOf: {
  (context: Context): (node: Node) => Chain
  (node: Node, context: Context): Chain
} = dual(2, (node: Node, context: Context): Chain => {
  const at = bare(node)
  if (at.type !== "CallExpression") return { base: at, steps: [] }
  const callee = O.getOrElse(bareAt(at, "callee"), () => at)
  const args = argumentsOf(at)
  // `$I.annotate(schema, "X", r)`: the schema is the chain, the call its last step.
  const verb = composerVerb(at, context)
  if (O.contains(verb, "annotate") && A.length(args) >= 3)
    return O.match(A.head(args), {
      onNone: () => ({ base: at, steps: [] }),
      onSome: (self) => {
        const inner = chainOf(self, context)
        return { base: inner.base, steps: A.append(inner.steps, { name: "annotate", slot: slotOf(at, context), node: at }) }
      }
    })
  // `pipe(schema, ...steps)` from effect/Function.
  if (
    O.exists(identifierOf(callee), (name) =>
      O.exists(HashMap.get(context.imports, name), (imported) => imported.module === functionModule)
    ) &&
    O.exists(identifierOf(callee), (name) => name === "pipe" || O.exists(HashMap.get(context.imports, name), (i) => O.contains(i.imported, "pipe")))
  )
    return O.match(A.head(args), {
      onNone: () => ({ base: at, steps: [] }),
      onSome: (self) => {
        const inner = chainOf(self, context)
        return { base: inner.base, steps: A.appendAll(inner.steps, A.map(A.drop(args, 1), stepOf(context))) }
      }
    })
  if (callee.type !== "MemberExpression") return { base: at, steps: [] }
  const method = propertyOf(callee)
  const object = O.getOrElse(bareAt(callee, "object"), () => callee)
  // A call on a module (`S.Struct(...)`) or on the composer is the base; a call on any other name steps from it.
  const onModule = O.exists(identifierOf(object), (name) =>
    O.exists(HashMap.get(context.imports, name), (imported) => O.isNone(imported.imported)) || isComposer(name, context)
  )
  if (onModule) return { base: at, steps: [] }
  const inner = object.type === "Identifier" ? { base: object, steps: [] } : chainOf(object, context)
  if (O.contains(method, "pipe")) return { base: inner.base, steps: A.appendAll(inner.steps, A.map(args, stepOf(context))) }
  return {
    base: inner.base,
    steps: A.append(inner.steps, {
      name: O.getOrElse(method, () => "call"),
      slot: O.contains(method, "annotate")
        ? O.match(A.head(args), { onNone: () => unnamed, onSome: slotOf(context) })
        : unnamed,
      node: at
    })
  }
})

/** Whether a value is a schema that is not a class: a chain from Effect's schema module, a `LiteralKit`, or named. */
const isSchemaValue: {
  (context: Context): (node: Node) => boolean
  (node: Node, context: Context): boolean
} = dual(2, (node: Node, context: Context): boolean => {
  const chain = chainOf(node, context)
  const fromSchema = O.exists(
    chainRoot(chain.base),
    ({ object, property }) =>
      isModule(object, [schemaModule], context) &&
      (/^[A-Z]/.test(property) || A.contains(schemaMakers, property))
  )
  const literalKit =
    chain.base.type === "CallExpression" &&
    O.exists(O.flatMap(bareAt(chain.base, "callee"), identifierOf), (name) => name === "LiteralKit")
  const named = A.some(chain.steps, (step) => step.slot.naming !== "none")
  const schemaStep = A.some(chain.steps, (step) =>
    O.exists(
      O.flatMap(bareAt(step.node, "callee"), memberNames),
      ({ object }) => isModule(object, [schemaModule], context)
    )
  )
  // A method only a schema has here: `.annotate({ ... })` with a record, `.mapFields`, `.mapMembers`, `.check`.
  const schemaMethod = A.some(
    chain.steps,
    (step) =>
      A.contains(schemaMethods, step.name) &&
      step.node.type === "CallExpression" &&
      O.exists(bareAt(step.node, "callee"), (callee) => callee.type === "MemberExpression") &&
      (step.name !== "annotate" || O.exists(argumentAt(step.node, 0), (record) => record.type === "ObjectExpression"))
  )
  return fromSchema || literalKit || named || schemaStep || schemaMethod
})

/** The schema module's makers whose names start small: each gives a schema. */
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

/** The naming of a chain: its outermost named step, and the steps after it. */
const namedIn = (chain: Chain): { readonly slot: Slot; readonly after: ReadonlyArray<Step> } => {
  const index = A.findLastIndex(chain.steps, (step) => step.slot.naming !== "none")
  return O.match(index, {
    onNone: () => ({
      slot: { ...unnamed, described: describedFromSteps(chain.steps) },
      after: []
    }),
    onSome: (at) => ({
      slot: O.getOrElse(O.map(A.get(chain.steps, at), (step) => step.slot), () => unnamed),
      after: A.drop(chain.steps, at + 1)
    })
  })
}

/** A chain with no name may still say what it is: `.annotate({ description })`. */
const describedFromSteps = (steps: ReadonlyArray<Step>): Described =>
  A.some(steps, (step) => step.name === "annotate" && step.slot.described === "literal")
    ? "literal"
    : A.some(steps, (step) => step.name === "annotate" && step.slot.described === "computed")
      ? "computed"
      : "missing"

// ---------------------------------------------------------------------------------------------------------------
// The words

const quoted = (name: string): string => `"${name}"`

/** What a check const's name gives: `isEven` is `Even`, `notNegative` is `NotNegative`. */
export const checkName = (constName: string): string =>
  /^is[A-Z]/.test(constName) ? Str.slice(2)(constName) : Str.capitalize(constName)

/** The line an offset stands on, and its text. */
interface Placed {
  readonly line: number
  readonly text: string
  /** The offset the line starts at. */
  readonly from: number
}

const placedIn = (source: string): ((offset: number) => Placed) => {
  const lineAt = linesOf(source)
  const lines = Str.split(source, "\n")
  const starts = A.scan(lines, 0, (start, line) => start + line.length + 1)
  return (offset) => {
    const line = lineAt(offset)
    return { line, text: O.getOrElse(A.get(lines, line - 1), () => ""), from: O.getOrElse(A.get(starts, line - 1), () => 0) }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Reading one file

/** What one file is read with, besides its text. */
export interface IdentityInput {
  /** The file, from the root. */
  readonly file: string
  readonly source: string
  readonly package: PackageOf
  /** The names the package's files read before this one gave, each with where: `file:line`. */
  readonly seen: HashMap.HashMap<string, string>
}

/** Where a node stands for the declarations: what it is bound to, whether it is exported, whether in a function. */
interface Scope {
  readonly binding: O.Option<string>
  readonly exported: boolean
  readonly inFunction: boolean
  readonly top: boolean
}

const functionTypes: ReadonlyArray<string> = [
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
  "MethodDefinition",
  "PropertyDefinition",
  "StaticBlock"
]

/** The names a file exports from its own declarations: `export const X`, `export class X`, `export { X, Y as Z }`. */
const exportedNames = (program: Node): HashSet.HashSet<string> =>
  HashSet.fromIterable(
    A.flatMap(list(program, "body"), (statement): ReadonlyArray<string> => {
      if (statement.type === "ExportDefaultDeclaration")
        return O.match(O.flatMap(bareAt(statement, "declaration"), identifierOf), { onNone: () => [], onSome: A.of })
      if (statement.type !== "ExportNamedDeclaration" || statement["exportKind"] === "type") return []
      if (O.isSome(field(statement, "source"))) return []
      const declared = O.match(field(statement, "declaration"), {
        onNone: () => [],
        onSome: (declaration): ReadonlyArray<string> =>
          declaration.type === "VariableDeclaration"
            ? A.flatMap(list(declaration, "declarations"), (declarator) =>
                O.match(O.flatMap(field(declarator, "id"), identifierOf), { onNone: () => [], onSome: A.of })
              )
            : O.match(O.flatMap(field(declaration, "id"), identifierOf), { onNone: () => [], onSome: A.of })
      })
      const listed = A.flatMap(list(statement, "specifiers"), (specifier) =>
        specifier["exportKind"] === "type"
          ? []
          : O.match(O.flatMap(field(specifier, "local"), identifierOf), { onNone: () => [], onSome: A.of })
      )
      return A.appendAll(declared, listed)
    })
  )

/** One thing a walk of the file found. */
type Seen =
  | { readonly _tag: "Declared"; readonly declaration: Declaration; readonly findings: ReadonlyArray<IdentityFinding>; readonly records: ReadonlyArray<number> }
  | { readonly _tag: "Finding"; readonly finding: IdentityFinding }
  | { readonly _tag: "Record"; readonly start: number; readonly finding: IdentityFinding }
  | { readonly _tag: "Name"; readonly given: Given; readonly old: boolean }

/**
 * Every declaration a file makes, every name it gives, and every place that breaks a rule of the identity law, or the
 * parser's first complaint.
 *
 * @example readIdentity({ file: "packages/k/src/A.ts", source, package: { name: "@inventory/k", root: "packages/k" }, seen: HashMap.empty() })
 */
export const readIdentity = (input: IdentityInput): IdentityRead => {
  const { file, source } = input
  const parsed = parseSync(file, source)
  const firstError = A.head(parsed.errors)
  const program: unknown = parsed.program
  if (O.isSome(firstError) || !isNode(program))
    return {
      declarations: [],
      findings: [],
      names: [],
      oldNames: [],
      unread: O.some(O.match(firstError, { onNone: () => "no program", onSome: (error) => error.message }))
    }
  const imports = importsOf(program)
  const composerImport = A.findFirst(HashMap.toEntries(imports), ([, imported]) => isIdentityFileImport(imported.module))
  const context: Context = { imports, composer: O.map(composerImport, ([local]) => local) }
  const exported = exportedNames(program)
  const placed = placedIn(source)
  const isIdentityFile = file === `${input.package.root}/src/internal/identity.ts`

  const finding = (at: {
    readonly node: Node
    readonly rule: IdentityRule
    readonly message: string
    readonly replace: O.Option<{ readonly node: Node; readonly with: string }>
    readonly instead?: string
    readonly mechanical: boolean
  }): IdentityFinding => {
    const where = placed(at.node.start)
    const written = O.match(at.replace, {
      onNone: () => at.instead ?? "[a person writes it]",
      onSome: (replacement) => {
        const start = placed(replacement.node.start)
        const end = placed(replacement.node.end)
        // A replacement on one line is said as the whole line; across lines, as the text that replaces it.
        if (start.line !== end.line || start.line !== where.line) return replacement.with
        return Str.trim(
          `${Str.slice(0, replacement.node.start - where.from)(where.text)}${replacement.with}${Str.slice(replacement.node.end - where.from)(where.text)}`
        )
      }
    })
    return {
      rule: at.rule,
      line: where.line,
      text: Str.trim(where.text),
      instead: at.instead !== undefined && O.isNone(at.replace) ? at.instead : Str.trim(written),
      message: at.message,
      mechanical: at.mechanical
    }
  }

  const sourceOf = (node: Node): string => Str.slice(node.start, node.end)(source)

  /** The R2, R3 and R4 findings of one declaration, from how it is named. */
  const judged = (at: {
    readonly declaration: Declaration
    readonly slot: Slot
    readonly node: Node
    /** Where `$I.id("X")` or `$I.annotate("X", ...)` goes when the declaration is not named: a sentence. */
    readonly verb: "id" | "annotate" | "named"
    readonly tag: O.Option<Node>
  }): ReadonlyArray<IdentityFinding> => {
    const { declaration, slot } = at
    const expected = declaration.name
    const name = O.getOrElse(expected, () => "")
    const findings: Array<IdentityFinding> = []
    const call = (written: string) =>
      at.verb === "id" ? `$I.id(${quoted(written)})` : `$I.${at.verb}(${quoted(written)}, { description: "…" })`
    if (slot.naming === "composer") {
      // A name that is not a literal is R1's, said once where the verb is called (generalSeen).
      if (O.isNone(slot.given)) return findings
      if (O.isSome(expected) && !O.contains(slot.given, name))
        findings.push(
          finding({
            node: O.getOrElse(slot.nameNode, () => at.node),
            rule: "R2",
            message: `the name ${quoted(O.getOrElse(slot.given, () => ""))} is not the name of what it names, ${name}`,
            replace: O.map(slot.nameNode, (node) => ({ node, with: quoted(name) })),
            mechanical: false
          })
        )
    } else if (declaration.covered) {
      const differs = O.isSome(slot.given) && O.isSome(expected) && !O.contains(slot.given, name)
      const noName = O.isNone(expected)
      const needsDescription =
        slot.naming === "none" &&
        at.verb !== "id" &&
        declaration.described === "missing" &&
        declaration.kind !== "service" &&
        declaration.kind !== "reference" &&
        declaration.kind !== "middleware"
      const why =
        slot.naming === "old-composer"
          ? "takes its name from the composer this package replaces"
          : slot.naming === "literal"
            ? "has a name written by hand"
            : "is not named"
      const decided = noName
        ? "; it has no name of its own to take one from"
        : differs
          ? `; the name written, ${quoted(O.getOrElse(slot.given, () => ""))}, is not ${name}`
          : declaration.inFunction
            ? "; it is built inside a function, so every call makes one more of the same name"
            : needsDescription
              ? "; it has no description to give with its name"
              : ""
      findings.push(
        finding({
          node: O.getOrElse(slot.node, () => at.node),
          rule: "R3",
          message: `${declaration.kind} ${name || "(no name)"} ${why}: it takes its name from the composer${decided}`,
          replace: O.flatMap(slot.node, (node) =>
            slot.naming === "old-composer" || slot.naming === "literal"
              ? O.some({ node, with: replacementFor({ slot, node, declaration, verb: at.verb }) })
              : O.none()
          ),
          instead: call(name),
          mechanical: !noName && !differs && !declaration.inFunction && !needsDescription
        })
      )
    }
    // A tagged class's tag names it too.
    O.match(at.tag, {
      onNone: () => undefined,
      onSome: (tag) => {
        if (O.isSome(expected) && O.exists(textOf(tag), (text) => text !== name))
          findings.push(
            finding({
              node: tag,
              rule: "R2",
              message: `the tag ${quoted(O.getOrElse(textOf(tag), () => ""))} is not the name of the class, ${name}`,
              replace: O.some({ node: tag, with: quoted(name) }),
              mechanical: false
            })
          )
      }
    })
    return findings
  }

  /** The text that replaces a name written the old way or by hand, in the place it stands. */
  const replacementFor = (at: {
    readonly slot: Slot
    readonly node: Node
    readonly declaration: Declaration
    readonly verb: "id" | "annotate" | "named"
  }): string => {
    const name = O.getOrElse(at.declaration.name, () => O.getOrElse(at.slot.given, () => "…"))
    if (at.verb === "id") return `$I.id(${quoted(name)})`
    // An old verb's record, or a hand-written record less its identifier, goes to the composer as it is.
    const record =
      at.node.type === "ObjectExpression"
        ? O.some(withoutIdentifier(at.node))
        : O.map(argumentAt(at.node, 1), sourceOf)
    const written = O.getOrElse(record, () => `{ description: "…" }`)
    if (at.node.type === "ObjectExpression" && at.verb === "annotate") return `$I.annotate(${quoted(name)}, ${written})`
    return `$I.${at.verb}(${quoted(name)}, ${written})`
  }

  /** A record's text less its `identifier:` property. */
  const withoutIdentifier = (record: Node): string =>
    O.match(propertyIn(record, "identifier"), {
      onNone: () => sourceOf(record),
      onSome: (property) => {
        const rest = A.filter(list(record, "properties"), (other) => other.start !== property.start)
        return A.isReadonlyArrayEmpty(rest) ? `{ description: "…" }` : `{ ${A.join(A.map(rest, sourceOf), ", ")} }`
      }
    })

  /** A class's heritage, read as a declaration. */
  const classSeen = (at: { readonly node: Node; readonly scope: Scope }): ReadonlyArray<Seen> => {
    const { node, scope } = at
    const name = O.orElse(O.flatMap(field(node, "id"), identifierOf), () => scope.binding)
    const isExported = scope.top && O.exists(name, (n) => HashSet.has(exported, n))
    return O.match(bareAt(node, "superClass"), {
      onNone: () => [],
      onSome: (heritage) => {
        if (heritage.type !== "CallExpression") return []
        const inner = O.filter(bareAt(heritage, "callee"), (callee) => callee.type === "CallExpression")
        return O.match(inner, {
          onNone: () => [],
          onSome: (first) => {
            const maker = O.flatMap(bareAt(first, "callee"), memberNames)
            return O.match(maker, {
              onNone: () => [],
              onSome: ({ object, property }) => {
                const base = { name, exported: isExported, inFunction: scope.inFunction, covered: true }
                // S.Class, S.TaggedClass, S.TaggedError, Model.Class, X.extend: the identifier in the first call.
                const schemaMaker =
                  isModule(object, [schemaModule], context) && R.has(classMakers, property)
                    ? R.get(classMakers, property)
                    : isModule(object, [modelModule], context) && property === "Class"
                      ? O.some({ kind: "class" as const, record: 1 })
                      : property === "extend" && !isModule(object, [schemaModule], context)
                        ? O.some({ kind: "class" as const, record: 1 })
                        : O.none()
                if (O.isSome(schemaMaker)) {
                  const idSlot = O.match(argumentAt(first, 0), { onNone: () => unnamed, onSome: slotOf(context) })
                  const recordNode = argumentAt(heritage, schemaMaker.value.record)
                  const recordSlotRead = O.match(recordNode, { onNone: () => unnamed, onSome: slotOf(context) })
                  const slot = idSlot.naming !== "none" ? idSlot : recordSlotRead
                  const described = O.match(recordNode, {
                    onNone: () => "missing" as const,
                    onSome: (record) => (recordSlotRead.naming === "old-composer" ? recordSlotRead.described : describedIn(O.some(record)))
                  })
                  const declaration: Declaration = {
                    ...base,
                    kind: schemaMaker.value.kind,
                    given: slot.given,
                    naming: slot.naming === "none" && recordSlotRead.naming !== "none" ? recordSlotRead.naming : slot.naming,
                    described,
                    line: placed(node.start).line
                  }
                  const tag = schemaMaker.value.record === 2 ? argumentAt(heritage, 0) : O.none()
                  const findings = A.appendAll(
                    judged({ declaration, slot, node: heritage, verb: "id", tag }),
                    recordFindings({ declaration, record: recordNode, recordSlot: recordSlotRead, idSlot, heritage })
                  )
                  return [
                    {
                      _tag: "Declared",
                      declaration,
                      findings,
                      records: O.match(recordNode, { onNone: () => [], onSome: (record) => [record.start] })
                    }
                  ]
                }
                // S.Opaque<X>()(schema): the schema's chain names it.
                if (isModule(object, [schemaModule], context) && property === "Opaque") {
                  const chain = O.map(argumentAt(heritage, 0), chainOf(context))
                  const read = O.match(chain, { onNone: () => ({ slot: unnamed, after: [] }), onSome: namedIn })
                  const declaration: Declaration = {
                    ...base,
                    kind: "opaque",
                    given: read.slot.given,
                    naming: read.slot.naming,
                    described: read.slot.naming === "none" ? read.slot.described : read.slot.described,
                    line: placed(node.start).line
                  }
                  return [
                    {
                      _tag: "Declared",
                      declaration,
                      findings: A.appendAll(
                        judged({ declaration, slot: read.slot, node: heritage, verb: "annotate", tag: O.none() }),
                        lastFindings({ chain, after: read.after, slot: read.slot })
                      ),
                      records: recordsIn(chain)
                    }
                  ]
                }
                // Context.Service<X, S>()(key), a middleware's Service<X>()(key, options).
                // A request context is a service key too: `Domain.RequestContext<X>()(key, schema)`.
                const service =
                  (isModule(object, [contextModule], context) && property === "Service") ||
                  (isModule(object, domainModules, context) && property === "RequestContext")
                const middleware = isModule(object, middlewareModules, context) && property === "Service"
                if (service || middleware) {
                  const slot = O.match(argumentAt(heritage, 0), { onNone: () => unnamed, onSome: slotOf(context) })
                  const declaration: Declaration = {
                    ...base,
                    kind: service ? "service" : "middleware",
                    given: slot.given,
                    naming: slot.naming,
                    described: "missing",
                    line: placed(node.start).line
                  }
                  return [
                    {
                      _tag: "Declared",
                      declaration,
                      findings: judged({ declaration, slot, node: heritage, verb: "id", tag: O.none() }),
                      records: []
                    }
                  ]
                }
                return []
              }
            })
          }
        })
      }
    })
  }

  /** The records of a chain that name it: read by the declaration, not again by the hand-written identifier rule. */
  const recordsIn = (chain: O.Option<Chain>): ReadonlyArray<number> =>
    O.match(chain, {
      onNone: () => [],
      onSome: (read) =>
        A.flatMap(read.steps, (step) =>
          O.match(step.slot.node, {
            onNone: () => [],
            onSome: (node) => (node.type === "ObjectExpression" ? [node.start] : [])
          })
        )
    })

  /** R4 on a class's record: plain, with a literal description. */
  const recordFindings = (at: {
    readonly declaration: Declaration
    readonly record: O.Option<Node>
    readonly recordSlot: Slot
    readonly idSlot: Slot
    readonly heritage: Node
  }): ReadonlyArray<IdentityFinding> => {
    const { declaration, record } = at
    if (at.recordSlot.naming === "composer")
      return [
        finding({
          node: O.getOrElse(record, () => at.heritage),
          rule: "R4",
          message: "a class's record is plain, { description }: its name is in $I.id",
          replace: O.flatMap(record, (node) =>
            O.map(recordArgumentOf({ call: node, verb: "named" }), (inner) => ({ node, with: sourceOf(inner) }))
          ),
          mechanical: true
        })
      ]
    // An old composer's record is the R3 finding's to replace; a hand-written identifier in the record is R3's too.
    if (at.recordSlot.naming === "old-composer") return []
    if (declaration.described === "literal") return []
    return [
      finding({
        node: O.getOrElse(record, () => at.heritage),
        rule: "R4",
        message:
          declaration.described === "computed"
            ? `${declaration.kind} ${O.getOrElse(declaration.name, () => "")}'s description is not a string literal`
            : `${declaration.kind} ${O.getOrElse(declaration.name, () => "")} has no description`,
        replace: O.none(),
        instead: `{ description: "…" }`,
        mechanical: false
      })
    ]
  }

  /** R4b: nothing that drops the identifier follows the composer's annotation, and `.annotate($I.named)` is refused. */
  const lastFindings = (at: {
    readonly chain: O.Option<Chain>
    readonly after: ReadonlyArray<Step>
    readonly slot: Slot
  }): ReadonlyArray<IdentityFinding> => {
    const named = keepSome(O.match(at.chain, { onNone: () => [], onSome: (chain) => chain.steps }), (step) =>
      step.name === "annotate" && step.node.type === "CallExpression" && O.exists(argumentAt(step.node, 0), (arg) => O.contains(composerVerb(arg, context), "named"))
        ? O.some(step)
        : O.none()
    )
    const viaNamed = A.map(named, (step) =>
      finding({
        node: step.node,
        rule: "R4b",
        message: ".annotate($I.named(...)) drops a schema's statics: write .pipe($I.annotate(...))",
        replace: O.none(),
        instead: O.getOrElse(
          O.map(argumentAt(step.node, 0), (arg) => `.pipe(${Str.replace("$I.named(", "$I.annotate(")(sourceOf(arg))})`),
          () => "[a person writes it]"
        ),
        mechanical: true
      })
    )
    if (at.slot.naming === "none") return viaNamed
    const dropping = A.filter(at.after, (step) => !A.contains(keepsIdentifier, step.name))
    return A.appendAll(
      viaNamed,
      A.map(dropping, (step) =>
        finding({
          node: step.node,
          rule: "R4b",
          message: `${step.name} after the composer's annotation drops the identifier: the annotation is the last step`,
          replace: O.none(),
          instead: `[move ${step.name} before the annotation]`,
          mechanical: true
        })
      )
    )
  }

  /** A const's initialiser, read as a declaration: a schema, a reference, a check or a factory. */
  const constSeen = (at: { readonly init: Node; readonly scope: Scope; readonly name: string }): ReadonlyArray<Seen> => {
    const { init, scope, name } = at
    const isExported = scope.top && HashSet.has(exported, name)
    const base = { name: O.some(name), exported: isExported, inFunction: scope.inFunction, line: placed(init.start).line }
    const call = init.type === "CallExpression" ? O.some(init) : O.none()
    const callee = O.flatMap(call, bareAt("callee"))
    const member = O.flatMap(callee, memberNames)
    // Context.Reference<T>(key, options)
    if (O.exists(member, ({ object, property }) => isModule(object, [contextModule], context) && property === "Reference")) {
      const slot = O.match(O.flatMap(call, argumentAt(0)), { onNone: () => unnamed, onSome: slotOf(context) })
      const declaration: Declaration = { ...base, kind: "reference", given: slot.given, naming: slot.naming, described: "missing", covered: true }
      return [{ _tag: "Declared", declaration, findings: judged({ declaration, slot, node: init, verb: "id", tag: O.none() }), records: [] }]
    }
    // A check: S.makeFilter(f, record), S.isPattern(re, record).
    if (O.exists(member, ({ object, property }) => isModule(object, [schemaModule], context) && checkMaker(property))) {
      const record = O.flatMap(call, (node) => A.last(argumentsOf(node)))
      const slot = O.match(record, { onNone: () => unnamed, onSome: slotOf(context) })
      const declaration: Declaration = {
        ...base,
        name: O.some(checkName(name)),
        kind: "check",
        given: slot.given,
        naming: slot.naming,
        described: slot.described,
        covered: false
      }
      return [
        {
          _tag: "Declared",
          declaration,
          findings: judged({ declaration, slot, node: init, verb: "named", tag: O.none() }),
          // A check is not covered: its hand-written identifier is refused where it is written.
          records: []
        }
      ]
    }
    // A factory handed the composer: factory($I, "X", ...).
    if (O.exists(O.flatMap(call, argumentAt(0)), (first) => O.exists(identifierOf(first), isComposer(context)))) {
      const nameNode = O.flatMap(call, argumentAt(1))
      const slot: Slot = {
        naming: "composer",
        given: O.flatMap(nameNode, textOf),
        node: call,
        nameNode,
        described: "literal"
      }
      const declaration: Declaration = { ...base, kind: "factory", given: slot.given, naming: "composer", described: "literal", covered: false }
      return [{ _tag: "Declared", declaration, findings: judged({ declaration, slot, node: init, verb: "annotate", tag: O.none() }), records: [] }]
    }
    if (!isSchemaValue(init, context)) return []
    const chain = chainOf(init, context)
    const read = namedIn(chain)
    const declaration: Declaration = {
      ...base,
      kind: isExported ? "schema-export" : "schema-local",
      given: read.slot.given,
      naming: read.slot.naming,
      described: read.slot.described,
      covered: isExported
    }
    return [
      {
        _tag: "Declared",
        declaration,
        findings: A.appendAll(
          judged({ declaration, slot: read.slot, node: init, verb: "annotate", tag: O.none() }),
          lastFindings({ chain: O.some(chain), after: read.after, slot: read.slot })
        ),
        records: declaration.covered ? recordsIn(O.some(chain)) : []
      }
    ]
  }

  /** A block of @alchemy.run/domain: its maker, under a namespace, a picked name or its own module. */
  const isBlockCall = (call: Node): boolean =>
    // `RequestContext<X>()` is the first call of a service key, read with the class (classSeen).
    !A.isReadonlyArrayEmpty(argumentsOf(call)) &&
    O.exists(bareAt(call, "callee"), (callee) => {
      const picked = O.flatMap(identifierOf(callee), (name) => HashMap.get(imports, name))
      if (O.exists(picked, (imported) => A.contains(domainModules, imported.module) && O.exists(imported.imported, (n) => A.contains(blockMakers, n))))
        return true
      return O.exists(memberNames(callee), ({ object, property }) =>
        (isModule(object, domainModules, context) && A.contains(blockMakers, property)) ||
        (property === "make" &&
          O.exists(moduleOf(object, context), (module) => A.some(blockMakers, (maker) => module === `@alchemy.run/domain/${maker}`)))
      )
    })

  const blockSeen = (at: { readonly call: Node; readonly scope: Scope }): ReadonlyArray<Seen> => {
    const { call, scope } = at
    const literal = argumentAt(call, 0)
    const own = O.flatMap(literal, textOf)
    const record = A.length(argumentsOf(call)) >= 3 ? A.last(argumentsOf(call)) : O.none()
    const slot = O.match(record, { onNone: () => unnamed, onSome: slotOf(context) })
    const name = O.orElse(own, () => scope.binding)
    const declaration: Declaration = {
      kind: "block",
      name,
      given: slot.given,
      naming: slot.naming,
      described: slot.naming === "none" ? describedIn(record) : slot.described,
      line: placed(call.start).line,
      exported: scope.top && O.exists(scope.binding, (n) => HashSet.has(exported, n)),
      inFunction: scope.inFunction,
      covered: true
    }
    // The block's own literal is its name: the library forces it, and a block file declares its class under the
    // block's kind (`class Event extends Domain.Event("GroupDecided", ...)`), so the class name is not compared.
    const findings = judged({ declaration, slot, node: call, verb: "named", tag: O.none() })
    return [
      {
        _tag: "Declared",
        declaration,
        findings,
        records: O.match(record, { onNone: () => [], onSome: (node) => (slot.naming === "literal" ? [node.start] : []) })
      }
    ]
  }

  /** R1 and R0 on one node, wherever it stands; and the names given. */
  const generalSeen = (at: { readonly node: Node; readonly parent: O.Option<Node> }): ReadonlyArray<Seen> => {
    const { node, parent } = at
    const found: Array<Seen> = []
    // A name given through a verb, or through the composer this package replaces.
    const verb = composerVerb(node, context)
    if (O.isSome(verb)) {
      const nameNode = nameArgumentOf({ call: node, verb: verb.value })
      O.match(O.flatMap(nameNode, textOf), {
        onNone: () => undefined,
        onSome: (name) => found.push({ _tag: "Name", given: { name, line: placed(node.start).line }, old: false })
      })
    }
    if (node.type === "CallExpression" && O.isNone(verb) && O.exists(rootOf(node), isOldComposer)) {
      const slot = slotOf(node, context)
      if (slot.naming === "old-composer")
        O.match(slot.given, {
          onNone: () => undefined,
          onSome: (name) => found.push({ _tag: "Name", given: { name, line: placed(node.start).line }, old: true })
        })
    }
    if (node.type === "TaggedTemplateExpression" && O.exists(rootOf(node), isOldComposer))
      O.match(O.flatMap(field(node, "quasi"), textOf), {
        onNone: () => undefined,
        onSome: (name) => found.push({ _tag: "Name", given: { name, line: placed(node.start).line }, old: true })
      })
    // A factory handed the composer gives a name too.
    const isPipe = O.exists(O.flatMap(bareAt(node, "callee"), identifierOf), (name) => name === "pipe")
    if (
      node.type === "CallExpression" &&
      !isPipe &&
      O.exists(argumentAt(node, 0), (first) => O.exists(identifierOf(first), isComposer(context)))
    ) {
      const second = argumentAt(node, 1)
      O.match(O.flatMap(second, textOf), {
        onNone: () =>
          found.push({
            _tag: "Finding",
            finding: finding({
              node,
              rule: "R1",
              message: "a factory takes the composer first and the name second, as a string literal: factory($I, \"X\", ...)",
              replace: O.none(),
              mechanical: false
            })
          }),
        onSome: (name) => found.push({ _tag: "Name", given: { name, line: placed(node.start).line }, old: false })
      })
    }
    // `$I.named(record)("X")`: the name out of its place.
    if (node.type === "CallExpression" && O.exists(bareAt(node, "callee"), (callee) => O.contains(composerVerb(callee, context), "named"))) {
      found.push({
        _tag: "Finding",
        finding: finding({
          node,
          rule: "R1",
          message: "the name goes first in the call: $I.named(\"X\", { description })",
          replace: O.none(),
          mechanical: true,
          instead: O.getOrElse(
            O.map(O.flatMap(argumentAt(node, 0), textOf), (name) =>
              `$I.named(${quoted(name)}, ${O.getOrElse(O.map(O.flatMap(bareAt(node, "callee"), argumentAt(0)), sourceOf), () => "{}")})`
            ),
            () => "[a person writes it]"
          )
        })
      })
    }
    // A verb whose name is not a literal: the declaration reads it when the call names one; a call nested elsewhere is read here.
    const pipeableNamed = O.contains(verb, "named") && A.length(argumentsOf(node)) === 1
    if (
      O.isSome(verb) &&
      !pipeableNamed &&
      O.isNone(O.flatMap(nameArgumentOf({ call: node, verb: verb.value }), textOf)) &&
      A.length(argumentsOf(node)) >= 1
    )
      found.push({
        _tag: "Finding",
        finding: finding({
          node,
          rule: "R1",
          message: "a name is a string literal in its place, never a value or a template with a hole",
          replace: O.none(),
          mechanical: false
        })
      })
    // The composer's own name used anywhere but a verb's object or a factory's first argument.
    if (node.type === "Identifier" && O.exists(identifierOf(node), (name) => name === "$I" && isComposer(name, context))) {
      const allowed = O.exists(parent, (above) => {
        if (above.type === "MemberExpression")
          return above["computed"] !== true && O.exists(propertyOf(above), (p) => A.contains(["id", "annotate", "named", "packageName"], p))
        if (above.type === "CallExpression") return O.exists(argumentAt(above, 0), (first) => first.start === node.start) && !O.exists(bareAt(above, "callee"), (c) => O.exists(identifierOf(c), (n) => n === "pipe"))
        return above.type === "ImportSpecifier" || above.type === "ExportSpecifier"
      })
      if (!allowed)
        found.push({
          _tag: "Finding",
          finding: finding({
            node,
            rule: "R1",
            message: "the composer is used as $I.id, $I.annotate, $I.named or a factory's first argument, never aliased, destructured, indexed or piped",
            replace: O.none(),
            mechanical: false
          })
        })
    }
    // R0: Identity.make outside identity.ts.
    if (!isIdentityFile && node.type === "CallExpression") {
      const callee = O.getOrElse(bareAt(node, "callee"), () => node)
      const makes =
        O.exists(memberNames(callee), ({ object, property }) =>
          property === "make" && O.exists(HashMap.get(imports, object), (i) => O.isNone(i.imported) && isIdentityModule(i.module))
        ) ||
        O.exists(identifierOf(callee), (name) =>
          O.exists(HashMap.get(imports, name), (i) => O.contains(i.imported, "make") && isIdentityModule(i.module))
        )
      if (makes)
        found.push({
          _tag: "Finding",
          finding: finding({
            node,
            rule: "R0",
            message: "only src/internal/identity.ts calls Identity.make: import $I from it",
            replace: O.none(),
            instead: `import { $I } from "<path to src/internal/identity.ts>"`,
            mechanical: false
          })
        })
    }
    // R0 and R1 on imports: no other package's identity, no alias of $I.
    if (node.type === "ImportDeclaration") {
      const module = O.getOrElse(O.flatMap(field(node, "source"), textOf), () => "")
      if (isIdentityFileImport(module)) {
        const own = `${input.package.root}/src/internal/identity`
        const resolved = Str.startsWith(".")(module) ? normalised(`${folderOf(file)}/${module}`) : module
        if (Str.replace(/\.ts$/, "")(resolved) !== own)
          found.push({
            _tag: "Finding",
            finding: finding({
              node,
              rule: "R0",
              message: `${module} is not this package's internal/identity.ts: a package names only its own declarations`,
              replace: O.none(),
              mechanical: false
            })
          })
        A.forEach(list(node, "specifiers"), (specifier) => {
          const local = O.flatMap(field(specifier, "local"), identifierOf)
          const imported = O.flatMap(field(specifier, "imported"), identifierOf)
          if (specifier.type !== "ImportSpecifier" || !O.contains(imported, "$I") || !O.contains(local, "$I"))
            found.push({
              _tag: "Finding",
              finding: finding({
                node: specifier,
                rule: "R1",
                message: "the composer is imported as { $I }, under its one name",
                replace: O.some({ node: specifier, with: "$I" }),
                mechanical: true
              })
            })
        })
      }
    }
    // A hand-written identifier, wherever it is written: the declarations' own records are taken off later.
    if (node.type === "ObjectExpression") {
      const value = O.flatMap(O.flatMap(propertyIn(node, "identifier"), bareAt("value")), textOf)
      const annotationLike =
        O.isSome(propertyIn(node, "description")) ||
        O.isSome(propertyIn(node, "title")) ||
        O.exists(parent, (above) => above.type === "CallExpression" && /^(annotate|annotateKey|annotateEncoded|declare|makeFilter|is[A-Z].*)$/.test(stepName(above)))
      if (O.isSome(value) && annotationLike)
        found.push({
          _tag: "Record",
          start: node.start,
          finding: finding({
            node,
            rule: "R3",
            message: `a hand-written identifier, ${quoted(value.value)}: a name comes from the composer`,
            replace: O.none(),
            instead: `$I.named(${quoted(lastSegment(value.value))}, ${withoutIdentifier(node)})`,
            mechanical: false
          })
        })
    }
    return found
  }

  const walk = (at: { readonly node: Node; readonly scope: Scope; readonly parent: O.Option<Node> }): ReadonlyArray<Seen> => {
    const { node, scope } = at
    const own: Array<Seen> = [...generalSeen({ node, parent: at.parent })]
    const inner: Scope = { binding: O.none(), exported: false, inFunction: scope.inFunction || A.contains(functionTypes, node.type), top: false }
    const visitIn = (childScope: Scope) => (child: Node) => walk({ node: child, scope: childScope, parent: O.some(node) })
    if (node.type === "Program")
      return A.flatMap(children(node), visitIn({ ...scope, top: true }))
    if (node.type === "ExportNamedDeclaration" || node.type === "ExportDefaultDeclaration")
      return A.appendAll(own, A.flatMap(children(node), visitIn(scope)))
    if (node.type === "VariableDeclaration")
      return A.appendAll(own, A.flatMap(children(node), visitIn(scope)))
    if (node.type === "VariableDeclarator") {
      const name = O.flatMap(field(node, "id"), identifierOf)
      const init = bareAt(node, "init")
      const declared = O.match(O.all({ name, init }), {
        onNone: () => [],
        onSome: ({ init: value, name: bound }) =>
          value.type === "ClassExpression" || (value.type === "CallExpression" && isBlockCall(value))
            ? []
            : constSeen({ init: value, scope, name: bound })
      })
      const bound: Scope = { ...inner, binding: name, top: scope.top, inFunction: scope.inFunction }
      return A.appendAll(
        A.appendAll(own, declared),
        A.flatMap(children(node), (child) => visitIn(O.exists(init, (i) => i.start === bare(child).start) ? bound : inner)(child))
      )
    }
    if (node.type === "ClassDeclaration" || node.type === "ClassExpression") {
      const named = O.orElse(O.flatMap(field(node, "id"), identifierOf), () => scope.binding)
      const classScope: Scope = { ...scope, binding: named }
      return A.appendAll(
        A.appendAll(own, classSeen({ node, scope: classScope })),
        A.flatMap(children(node), (child) =>
          visitIn(
            O.exists(bareAt(node, "superClass"), (s) => s.start === bare(child).start)
              ? { ...inner, binding: named, inFunction: scope.inFunction }
              : inner
          )(child)
        )
      )
    }
    if (node.type === "CallExpression" && isBlockCall(node))
      return A.appendAll(A.appendAll(own, blockSeen({ call: node, scope })), A.flatMap(children(node), visitIn(inner)))
    // What only wraps an expression keeps its binding.
    if (A.contains(wrappers, node.type))
      return A.appendAll(own, A.flatMap(children(node), visitIn(scope)))
    return A.appendAll(own, A.flatMap(children(node), visitIn(inner)))
  }

  const seen = walk({ node: program, scope: { binding: O.none(), exported: false, inFunction: false, top: true }, parent: O.none() })
  const declared = keepSome(seen, (item) => (item._tag === "Declared" ? O.some(item) : O.none()))
  const records = HashSet.fromIterable(A.flatMap(declared, (item) => item.records))
  const loose = keepSome(seen, (item) =>
    item._tag === "Finding" ? O.some(item.finding) : item._tag === "Record" && !HashSet.has(records, item.start) ? O.some(item.finding) : O.none()
  )
  const names = keepSome(seen, (item) => (item._tag === "Name" && !item.old ? O.some(item.given) : O.none()))
  const oldNames = A.appendAll(
    keepSome(seen, (item) => (item._tag === "Name" && item.old ? O.some(item.given) : O.none())),
    keepSome(seen, (item) => {
      if (item._tag !== "Record") return O.none()
      const name = /"([^"]+)"/.exec(item.finding.message)
      return name === null ? O.none() : O.some({ name: lastSegment(name[1] ?? ""), line: item.finding.line })
    })
  )
  // R5: a name given twice in this file, or given already in the package.
  const twice = keepSome(names, (given) => {
    const earlier = A.findFirst(names, (other) => other.name === given.name && other.line < given.line)
    const before = O.orElse(
      HashMap.get(input.seen, given.name),
      () => O.map(earlier, (other) => `${file}:${other.line}`)
    )
    return O.map(before, (where) => ({
      rule: "R5" as const,
      line: given.line,
      text: Str.trim(O.getOrElse(A.get(Str.split(source, "\n"), given.line - 1), () => "")),
      instead: "[a name of its own, or one declaration where there are two]",
      message: `the name ${quoted(given.name)} is given already, at ${where}: a name is given once in a package`,
      mechanical: false
    }))
  })
  const byLine = Order.mapInput(Order.Number, (found: IdentityFinding) => found.line)
  return {
    declarations: A.map(declared, (item) => item.declaration),
    findings: A.sort(A.appendAll(A.appendAll(A.flatMap(declared, (item) => item.findings), loose), twice), byLine),
    names,
    oldNames,
    unread: O.none()
  }
}

/**
 * R0 on `src/internal/identity.ts`: imports, then `export const $I = Identity.make("<the package.json name>")`, and
 * nothing else.
 *
 * @example readIdentityFile({ source: `export const $I = Identity.make("@inventory/k")`, packageName: "@inventory/k" })
 */
export const readIdentityFile = (input: { readonly source: string; readonly packageName: string }): ReadonlyArray<IdentityFinding> => {
  const parsed = parseSync("identity.ts", input.source)
  const program: unknown = parsed.program
  const instead = `export const $I = Identity.make(${quoted(input.packageName)})`
  const lineAt = linesOf(input.source)
  const textAt = (node: Node) =>
    Str.trim(O.getOrElse(A.head(Str.split(Str.slice(node.start, node.end)(input.source), "\n")), () => ""))
  /** A refusal at a statement, or at the top of the file when there is none to point at. */
  const refuse = (at: { readonly message: string; readonly node: O.Option<Node> }): IdentityFinding => ({
    rule: "R0",
    line: O.match(at.node, { onNone: () => 1, onSome: (node) => lineAt(node.start) }),
    text: O.match(at.node, { onNone: () => "", onSome: textAt }),
    instead,
    message: at.message,
    mechanical: true
  })
  if (!isNode(program) || !A.isReadonlyArrayEmpty(parsed.errors))
    return [refuse({ message: "src/internal/identity.ts does not parse", node: O.none() })]
  const statements = A.filter(list(program, "body"), (statement) => statement.type !== "ImportDeclaration")
  const identityImports = HashMap.filter(importsOf(program), (imported) => isIdentityModule(imported.module))
  const oneStatement = `src/internal/identity.ts is one statement: export const $I = Identity.make("<package.json name>")`
  const one = (statement: Node): ReadonlyArray<IdentityFinding> => {
    const declarator = O.flatMap(
      O.filter(field(statement, "declaration"), (d) => d.type === "VariableDeclaration" && d["kind"] === "const"),
      (d) => (A.length(list(d, "declarations")) === 1 ? A.head(list(d, "declarations")) : O.none())
    )
    const call = O.filter(O.flatMap(declarator, bareAt("init")), (init) => init.type === "CallExpression")
    const isMake = O.exists(
      O.flatMap(call, bareAt("callee")),
      (callee) =>
        O.exists(memberNames(callee), ({ object, property }) => property === "make" && HashMap.has(identityImports, object)) ||
        O.exists(identifierOf(callee), (name) =>
          O.exists(HashMap.get(identityImports, name), (i) => O.contains(i.imported, "make"))
        )
    )
    const named$I = O.exists(O.flatMap(declarator, field("id")), (id) => O.contains(identifierOf(id), "$I"))
    const oneArgument = A.length(O.match(call, { onNone: () => [], onSome: argumentsOf })) === 1
    if (statement.type !== "ExportNamedDeclaration" || !named$I || !isMake || !oneArgument)
      return [refuse({ message: oneStatement, node: O.some(statement) })]
    const literal = O.flatMap(O.flatMap(call, argumentAt(0)), textOf)
    if (O.contains(literal, input.packageName)) return []
    return [
      refuse({
        message: O.match(literal, {
          onNone: () => "the package name is a string literal",
          onSome: (written) => `the composer names ${quoted(written)}, and package.json names ${quoted(input.packageName)}`
        }),
        node: O.some(statement)
      })
    ]
  }
  if (A.length(statements) !== 1)
    return [refuse({ message: `${oneStatement}; it has ${A.length(statements)}`, node: A.get(statements, 1) })]
  return A.flatMap(statements, one)
}
