/**
 * Holds the type-assertion ban and its approved library typing gaps. oxlint refuses assertions everywhere outside
 * the published kit, registry files and the sole unsafeAssert implementation. The first two lists retain their
 * counts in assertions.json; retired own entries are receipts and must hold zero assertions. The helper holds
 * exactly one compiler claim. Each unsafe call has a literal reason counted by file in unsafe-asserts.json, exact
 * against source and held against the base `atBase` selects: an approval at or below its count there passes, and one
 * that is new there or raises its count passes only when its line names an answered decision,
 * `{ "count": n, "decision": "<file>" }`, written from the repository's root.
 *
 * **Details**
 *
 * The decision is a file git's index holds as a file at stage 0 (a link, a folder, a file never added and one still
 * unmerged are refused, each in its sentence), in a decisions log: the root's, an exploration's or a goal's. Read as
 * the index holds it, its frontmatter says `type: Decision`, a title, a date and `state: answered`, and its text, each
 * HTML comment taken out, names the entry's source file path whole, as the ledger's key writes it, and contains its
 * exact reason. A literal `<!--` anywhere, code included, hides what follows it to its `-->` or `--!>`, or to the
 * text's end; `<!-->` and `<!--->` are empty, as HTML reads them. A mark that names nothing stands where a comment
 * was, in prose and in code alike: the comment hides what it holds, and it neither joins the words on its two sides
 * nor closes a path, so a path or a reason with a comment inside it, or a path with one right against it, is not read
 * there. The path stands whole where no letter, mark or digit of any script, no invisible format character, no
 * comment's mark, `_`, `.`, `/` or `-` stands just before it, and none of those but `.`, nor a `.` before one of them,
 * stands just after it: a file is not named by a longer name that starts with it, nor a path by a longer path that
 * ends with it. A Markdown link's target names the path only when it is
 * written from the repository's root; a relative target, one opening with `../` or `./`, has a `/` or `.` just before
 * the path, so the path must stand whole elsewhere in the text, as the link's text for one. Both are read in Unicode's
 * composed form with every run of whitespace, as JavaScript's `\s` reads it (the non-breaking space and U+2028 and
 * U+FEFF among it), as one space; case, punctuation, typographic quotes and every other invisible character stay
 * exact. A base with no part anywhere holds no approval, so every entry is new against it.
 *
 * The law does not hold what the decision means, and review does: the reason is matched as contained text, so a
 * shorter reason that is a phrase of the decision's text passes, as does a decision that names the path and the
 * reason while it rejects the claim; an entry already let in is not judged again, so its `decision` may later name a
 * superseded or missing file, and a plain count may be rewritten as a record naming any file without being read. The
 * pull request that adds an approval names it with its decision in its body. A `decision` on any other line is not
 * read, nor is that of an entry that only moved with a rename git sees. No comment may silence either assertion rule.
 * `cast` of effect/Function, the same claim made as a call that oxlint does not see, is refused outside the hashed
 * kit.
 *
 * decision: an-unsafe-assert-approval-names-its-decision
 * decision: an-approvals-decision-names-the-file-and-the-reason
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as PathFilter from "effect/PathFilter"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { jsoncOf, readEntries, readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { decisionOf, field } from "../Decisions/Decisions.rules.ts"
import type { DecisionState } from "../Decisions/Decisions.schema.ts"
import { silencings } from "./internal/directives.ts"
import { hashedKitFiles } from "./internal/kit.ts"
import type { AtBase } from "./internal/ledger.ts"
import {
  atBase,
  atBaseIs,
  joinParts,
  joinedAt,
  ledgerAgainst,
  ledgerPartsIn,
  ledgerShard,
  readLedger,
  standingOf,
  standingWords
} from "./internal/ledger.ts"
import type { Node } from "./internal/tryCode.ts"
import { children, isNode, parsedAs, syntaxNodeTypes } from "./internal/tryCode.ts"

/**
 * The configuration oxlint runs the ban with, from the root.
 *
 * @category constants
 */
export const assertionsConfig = ".oxlintrc.assertions.jsonc"

/**
 * The sole file allowed to make a compiler claim with a type assertion.
 *
 * @category constants
 */
export const unsafeAssertFile = "packages/foundation/typing/unsafe-assert/src/unsafeAssert.ts"
/**
 * Approved library typing gaps, each exact reason counted within its source file.
 *
 * @category constants
 */
export const unsafeAssertionsLedger = ledgerShard("unsafe-asserts")

/** A number of calls an approval holds: one at least, since a reason at none comes off. */
const UnsafeCount = S.Int.check(S.isGreaterThanOrEqualTo(1))

/** What an approval is: its count alone, or its count with the decision that let it in. */
const UnsafeApprovalKind = LiteralKit(["Counted", "Decided"])

/** An approval written as its count alone. */
class Counted extends S.Opaque<Counted, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Counted").pipe(S.annotateKey({ description: "An approval that is its count alone" })),
    count: UnsafeCount.pipe(S.annotateKey({ description: "The calls with this reason the file holds" }))
  }).pipe($I.annotate("Counted", { description: "An unsafe-assert approval written as its count" }))
) {}

/** An approval with the decision file, from the root, that let it in. */
class Decided extends S.Opaque<Decided, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Decided").pipe(S.annotateKey({ description: "An approval that names its decision" })),
    count: UnsafeCount.pipe(S.annotateKey({ description: "The calls with this reason the file holds" })),
    decision: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The decision file that let the approval in, from the root" })
    )
  }).pipe($I.annotate("Decided", { description: "An unsafe-assert approval with the decision that gave it" }))
) {}

/** A decided approval as its part writes it: its count and its decision, with no kind. */
class DecidedWritten extends S.Opaque<DecidedWritten, { readonly brand: unique symbol }>()(
  S.Struct({
    count: UnsafeCount.pipe(S.annotateKey({ description: "The calls with this reason the file holds" })),
    decision: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The decision file that let the approval in, from the root" })
    )
  }).pipe($I.annotate("DecidedWritten", { description: "A decided approval as its part writes it" }))
) {}

/**
 * One approval of a reason: written as its count alone, or as `{ "count": n, "decision": "<file>" }`, so every part
 * written before an approval could name its decision reads as it did; decoded into its kind.
 */
const UnsafeApproval = UnsafeApprovalKind.mapMembers(() =>
  Tuple.make(
    UnsafeCount.pipe(
      S.decodeTo(
        Counted,
        SchemaTransformation.transform({
          decode: (count) => ({ kind: "Counted", count }),
          encode: (approval) => approval.count
        })
      ),
      S.annotateKey({ description: "An approval's count, written as the number alone" })
    ),
    DecidedWritten.pipe(
      S.decodeTo(
        Decided,
        SchemaTransformation.transform({
          decode: (line) => ({ kind: "Decided", count: line.count, decision: line.decision }),
          encode: (approval) => DecidedWritten.make({ count: approval.count, decision: approval.decision })
        })
      ),
      S.annotateKey({ description: "An approval's count with the decision that let it in" })
    )
  )
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("UnsafeApproval", {
    description: "An unsafe-assert approval: its count, or its count with the decision that let it in"
  })
)
type UnsafeApproval = typeof UnsafeApproval.Type

/** One part of the unsafe-asserts ledger: file, then exact reason, then its approval. */
const UnsafeLedger = S.fromJsonString(S.Record(S.String, S.Record(S.String, UnsafeApproval))).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/** What one part of the unsafe-asserts ledger holds, in words. */
const unsafeLedgerWhat =
  'file -> string-literal reason -> positive count, or { "count": n, "decision": "<an answered decision file, from the root>" }'

/** Where a decision that lets an approval in sits: the root's `decisions/`, a packet's or a goal's. */
const ApprovingDecisionPath = S.String.check(
  S.isPattern(/^(?:(?:explorations|goals)\/[^/.][^/]*\/)?decisions\/[^/]+\.md$/, {
    expected: "a file of decisions/, explorations/<packet>/decisions/ or goals/<goal>/decisions/"
  })
).pipe(
  $I.annotate("ApprovingDecisionPath", {
    description: "A decision file an unsafe-assert approval may name, from the root"
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/**
 * What the decision an approval names says of it, read only for an approval that is new against the base or raises
 * its count there: none named, a file outside a decisions folder, nothing in the tree, something git's index holds no
 * entry for (never added, or a folder), a file git holds unmerged (a conflict not yet settled), a link git tracks, a
 * file that is not a decision, a decision open or superseded, an answered one whose text lacks the entry's path or
 * its reason (`path` and `reason` say which it holds), or an answered one that holds both.
 */
type DecisionStanding = Data.TaggedEnum<{
  readonly Unnamed: {}
  readonly Outside: { readonly decision: string }
  readonly Missing: { readonly decision: string }
  readonly Untracked: { readonly decision: string }
  readonly Unmerged: { readonly decision: string }
  readonly Linked: { readonly decision: string }
  readonly NotDecision: { readonly decision: string }
  readonly Unanswered: { readonly decision: string; readonly state: DecisionState }
  readonly Unbound: { readonly decision: string; readonly path: boolean; readonly reason: boolean }
  readonly Answered: {}
}>

/** The constructors and matcher of `DecisionStanding`. */
const DecisionStanding = Data.taggedEnum<DecisionStanding>()

/**
 * A specifier that names the unsafe-assert module: the package, a path through its folder, or its file, TypeScript's
 * `.js` spelling included, so a source import cannot bypass the package's accounting.
 */
const UnsafeModuleSpecifier = S.String.check(
  S.isPattern(/(?:^@beep\/unsafe-assert$|(?:^|\/)unsafe-assert(?:\/|$)|\/unsafeAssert(?:\.[cm]?[jt]s)?$)/)
).pipe(
  $I.annotate("UnsafeModuleSpecifier", { description: "A specifier that names the unsafe-assert module" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** The root and its descendants, in depth-first order with the last child visited first. */
function* walk(root: Node): Generator<readonly [node: Node, parent: Node | undefined]> {
  const pending: Array<readonly [Node, Node | undefined]> = [[root, undefined]]
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    const [node] = next
    yield next
    for (const child of children(node)) pending.push([child, node])
  }
}

/** Every node under `root` and its parent by object identity. */
const walked = (root: Node): { readonly nodes: ReadonlyArray<Node>; readonly parents: WeakMap<Node, Node> } => {
  const entries = A.fromIterable(walk(root))
  return {
    nodes: A.map(entries, ([node]) => node),
    parents: new WeakMap(
      A.flatMap(entries, ([node, parent]) => (parent === undefined ? [] : [[node, parent] as const]))
    )
  }
}

export type UnsafeCall = Data.TaggedEnum<{
  readonly Literal: { readonly reason: string }
  readonly Indirect: {}
}>

/**
 * The constructors and guards of `UnsafeCall`.
 *
 * **Details**
 *
 * One use of the unsafe helper: a direct call with a nonempty string-literal reason, or an indirect use (an alias, a
 * value handed on, a re-export, a reason that is not a literal) that names no reason the ledger can count.
 *
 * @category models
 */
export const UnsafeCall = Data.taggedEnum<UnsafeCall>()
const indirectCall: UnsafeCall = UnsafeCall.Indirect()

/** The parents of a walked tree's nodes. */
interface ParentsOf {
  readonly get: (node: Node) => Node | undefined
}

/** A use of a name the unsafe helper goes by: the identifier, its parent, and the names and namespaces it has. */
interface UseRead {
  readonly node: Node
  readonly parent: Node
  readonly name: unknown
  readonly names: ReadonlyArray<string>
  readonly namespaces: ReadonlyArray<string>
  readonly parents: ParentsOf
}

/** A value re-export of the unsafe module, named or with `export *`. */
const exportsUnsafeModule = (node: Node): boolean =>
  (node.type === "ExportAllDeclaration" || node.type === "ExportNamedDeclaration") &&
  isNode(node["source"]) &&
  UnsafeModuleSpecifier.is(node["source"]["value"]) &&
  node["exportKind"] !== "type"

/** Whether a node is a call of `require`. */
const isRequireCall = (parent: Node): boolean =>
  parent.type === "CallExpression" && isNode(parent["callee"]) && parent["callee"]["name"] === "require"

/** The unsafe module loaded by `import(...)` or `require(...)`. */
const importsUnsafeModule = ({ node, parent }: { readonly node: Node; readonly parent: Node }): boolean =>
  node.type === syntaxNodeTypes.Literal &&
  UnsafeModuleSpecifier.is(node["value"]) &&
  (parent.type === "ImportExpression" || isRequireCall(parent))

/** An import, a type query, a type reference or a type-only export: where a name is no value use. */
const isTypeOrImport = (ancestor: Node): boolean =>
  ancestor.type === "ImportDeclaration" ||
  ancestor.type === "TSTypeQuery" ||
  ancestor.type === "TSTypeReference" ||
  ancestor["exportKind"] === "type"

/** Whether a node stands under an import or a type, climbing from its parent. */
const underTypeOrImport = ({ parent, parents }: { readonly parent: Node; readonly parents: ParentsOf }): boolean => {
  let ancestor: Node | undefined = parent
  while (ancestor !== undefined) {
    if (isTypeOrImport(ancestor)) return true
    ancestor = parents.get(ancestor)
  }
  return false
}

/** Whether a member's property is `unsafeAssert`, by name when not computed or by its literal. */
const isUnsafeAssertProperty = (member: Node): boolean => {
  const property = member["property"]
  return (
    isNode(property) &&
    ((property["name"] === "unsafeAssert" && member["computed"] !== true) || property["value"] === "unsafeAssert")
  )
}

/** Whether a use is a namespace's object of a member. */
const isNamespaceObject = ({ node, parent, name, namespaces }: UseRead): boolean =>
  A.some(namespaces, (known) => known === name) && parent.type === "MemberExpression" && parent["object"] === node

/** A namespace's own call of the helper: `U.unsafeAssert(...)` or `U["unsafeAssert"](...)`. */
const namespaceCall = (use: UseRead): boolean => {
  if (!isNamespaceObject(use)) return false
  const { parent, parents } = use
  const call = parents.get(parent)
  return isUnsafeAssertProperty(parent) && call?.type === "CallExpression" && call["callee"] === parent
}

/** Uses of a helper's name that hand nothing on: a declared name, a property's name or key, a call, a namespace's call. */
const harmlessUses: ReadonlyArray<(use: UseRead) => boolean> = [
  ({ node, parent }) => parent["id"] === node,
  ({ node, parent }) =>
    parent.type === "MemberExpression" && parent["property"] === node && parent["computed"] !== true,
  ({ node, parent }) =>
    parent.type === syntaxNodeTypes.Property &&
    parent["key"] === node &&
    parent["value"] !== node &&
    parent["computed"] !== true,
  ({ node, parent, name, names }) =>
    parent.type === "CallExpression" && parent["callee"] === node && A.some(names, (known) => known === name),
  namespaceCall
]

/** Whether a member's property is named `unsafeAssert`, by name or by its literal. */
const namesUnsafeAssert = (property: unknown): boolean =>
  isNode(property) && (property["name"] === "unsafeAssert" || property["value"] === "unsafeAssert")

/** Whether a callee is the helper, under a name it was imported as or on a namespace. */
const callsHelper = ({
  callee,
  names,
  namespaces
}: {
  readonly callee: Node
  readonly names: ReadonlyArray<string>
  readonly namespaces: ReadonlyArray<string>
}): boolean => {
  const direct = callee.type === syntaxNodeTypes.Identifier && A.some(names, (name) => name === callee["name"])
  const object = callee["object"]
  const member =
    callee.type === "MemberExpression" &&
    isNode(object) &&
    A.some(namespaces, (name) => name === object["name"]) &&
    namesUnsafeAssert(callee["property"])
  return direct || member
}

/** A call of the helper: with a nonempty literal reason, or indirect when its reason is anything else. */
const callOf = (node: Node): UnsafeCall => {
  const args = node["arguments"]
  const reason = A.isArray(args) ? args[1] : undefined
  return isNode(reason) &&
    reason.type === syntaxNodeTypes.Literal &&
    P.isString(reason["value"]) &&
    Str.isNonEmpty(Str.trim(reason["value"]))
    ? UnsafeCall.Literal({ reason: reason["value"] })
    : indirectCall
}

/**
 * Reads calls to the unsafe helper, following named import aliases and namespace imports.
 *
 * @category getters
 */
export const unsafeCalls = (input: { readonly file: string; readonly source: string }): ReadonlyArray<UnsafeCall> => {
  const read = parsedAs(input)
  if (O.isNone(read.program)) return []
  const { nodes, parents } = walked(read.program.value)
  const specifiers = A.flatMap(nodes, (node) =>
    node.type === "ImportDeclaration" && isNode(node["source"]) && UnsafeModuleSpecifier.is(node["source"]["value"])
      ? children(node)
      : []
  )
  const localName = (specifier: Node): ReadonlyArray<string> =>
    isNode(specifier["local"]) && P.isString(specifier["local"]["name"]) ? [specifier["local"]["name"]] : []
  const namespaces = A.flatMap(specifiers, (specifier) =>
    specifier.type === "ImportNamespaceSpecifier" ? localName(specifier) : []
  )
  const names = A.prepend(
    A.flatMap(specifiers, (specifier) =>
      specifier.type === "ImportSpecifier" &&
      isNode(specifier["imported"]) &&
      specifier["imported"]["name"] === "unsafeAssert"
        ? localName(specifier)
        : []
    ),
    "unsafeAssert"
  )
  // A helper value may not escape into a wrapper, assignment or re-export, where its calls could evade accounting.
  // Type references describe the function rather than invoking it and are outside this value-use restriction.
  const indirect = A.filter(nodes, (node) => {
    const parent = parents.get(node)
    if (parent === undefined) return false
    if (exportsUnsafeModule(node) || importsUnsafeModule({ node, parent })) return true
    if (node.type !== syntaxNodeTypes.Identifier) return false
    const name = node["name"]
    if (!A.some(A.appendAll(names, namespaces), (known) => known === name)) return false
    if (underTypeOrImport({ parent, parents })) return false
    const use: UseRead = { node, parent, name, names, namespaces, parents }
    return !A.some(harmlessUses, (harmless) => harmless(use))
  })
  const calls = A.filterMap(nodes, (node) => {
    const callee = node["callee"]
    if (node.type !== "CallExpression" || !isNode(callee)) return Result.failVoid
    if (!callsHelper({ callee, names, namespaces })) return Result.failVoid
    return Result.succeed(callOf(node))
  })
  return A.appendAll(
    calls,
    A.map(indirect, () => indirectCall)
  )
}

// `cast` of effect/Function is the same claim as `x as T` written as a call, with its target type inferred from where
// it is used, so oxlint's rule never sees it and nothing names a reason. Outside the hashed kit it is refused.
const isFunctionModule = (specifier: unknown): boolean => specifier === "effect/Function" || specifier === "effect"

const nameOf = (node: unknown): O.Option<string> =>
  isNode(node) ? O.filter(O.some(node["name"] ?? node["value"]), P.isString) : O.none()

/**
 * The lines where `source` reaches `cast` of effect/Function: a named import (under any alias), a re-export, or a
 * namespace import's `.cast`, `["cast"]` or `{ cast }`.
 *
 * **Example** (Finding a cast imported from Effect)
 *
 * ```ts
 * import { castUses } from "./Assertions.check.ts"
 *
 * castUses({ file: "a.ts", source: 'import { cast } from "effect/Function"' }) // => [1]
 * ```
 *
 * @category getters
 */
export const castUses = (input: { readonly file: string; readonly source: string }): ReadonlyArray<number> => {
  const read = parsedAs(input)
  if (O.isNone(read.program)) return []
  const { nodes, parents } = walked(read.program.value)
  const namespaces = A.flatMap(nodes, functionNamespaces)
  const found = A.filter(
    nodes,
    (node) => reachesCastDirectly(node, parents.get(node)) || reachesCastThrough(node, namespaces)
  )
  return A.dedupe(A.map(found, (node) => Str.split("\n")(Str.slice(0, node.start)(input.source)).length))
}

const isCast = (node: unknown): boolean => O.contains(nameOf(node), "cast")

const fromFunction = (node: Node): boolean => isNode(node["source"]) && isFunctionModule(node["source"]["value"])

/** The names a file gives effect/Function as a namespace (`import * as F`). */
const functionNamespaces = (node: Node): ReadonlyArray<string> =>
  node.type === "ImportDeclaration" && fromFunction(node)
    ? A.flatMap(children(node), (specifier) =>
        specifier.type === "ImportNamespaceSpecifier" ? O.toArray(nameOf(specifier["local"])) : []
      )
    : []

/** A specifier of `cast` in an import or a named re-export from effect/Function. */
const namesCastIn = ({ node, parent }: { readonly node: Node; readonly parent: Node }): boolean => {
  if (node.type === "ImportSpecifier") return parent.type === "ImportDeclaration" && isCast(node["imported"])
  return node.type === "ExportSpecifier" && parent.type === "ExportNamedDeclaration" && isCast(node["local"])
}

/** A named import of `cast`, under any alias, or a re-export of it, named or with `export *`. */
const reachesCastDirectly: {
  (parent: Node | undefined): (node: Node) => boolean
  (node: Node, parent: Node | undefined): boolean
} = dual(2, (node: Node, parent: Node | undefined): boolean => {
  if (node.type === "ExportAllDeclaration") return fromFunction(node) && node["exportKind"] !== "type"
  if (parent === undefined || !fromFunction(parent)) return false
  return namesCastIn({ node, parent })
})

/** A namespace's `.cast`, `["cast"]`, or `{ cast }` taken from it. */
const reachesCastThrough: {
  (namespaces: ReadonlyArray<string>): (node: Node) => boolean
  (node: Node, namespaces: ReadonlyArray<string>): boolean
} = dual(2, (node: Node, namespaces: ReadonlyArray<string>): boolean => {
  const isNamespace = (value: unknown) =>
    isNode(value) &&
    value.type === syntaxNodeTypes.Identifier &&
    O.exists(nameOf(value), (name) => A.contains(namespaces, name))
  if (node.type === "MemberExpression") return isNamespace(node["object"]) && isCast(node["property"])
  const id = node["id"]
  return (
    node.type === "VariableDeclarator" &&
    isNamespace(node["init"]) &&
    isNode(id) &&
    A.some(children(id), (property) => isCast(property["key"]))
  )
})

const isCode = (file: string) => Str.match(/\.[cm]?[jt]sx?$/)(file).pipe(O.isSome)
const ownFiles = PathFilter.select(["**", "!.agents/**", "!.codex/**", "!vendor/**"], {
  dot: true
})

/** An override that turns the rule off for the files it lists, and nothing else. */
// literal-case: oxlint's own configuration words (rule levels, options, plugins, globs), as its profile holds them
class Override extends S.Opaque<Override, { readonly brand: unique symbol }>()(
  S.Struct({
    files: S.Array(S.String).pipe(S.annotateKey({ description: "The files the rule is off for, from the root" })),
    // literal-case: oxlint configuration value
    rules: S.Struct({ "typescript/consistent-type-assertions": S.Literal("off") }).pipe(
      S.annotateKey({ description: "The rule, off, and no other" })
    )
  }).pipe(
    $I.annotate("Override", {
      description: "An override that turns the rule off for the files it lists, and nothing else."
    })
  )
) {}

/**
 * The vendored kit's list: both rules off, since its files are beep-effect's as published (`bun run beep vendor check`) and
 * one of them writes `x!`.
 */
// literal-case: oxlint's own configuration words (rule levels, options, plugins, globs), as its profile holds them
class KitOverride extends S.Opaque<KitOverride, { readonly brand: unique symbol }>()(
  S.Struct({
    files: S.Array(S.String).pipe(
      S.annotateKey({ description: "The kit's files the rules are off for, from the root" })
    ),
    rules: S.Struct({
      // literal-case: oxlint configuration value
      "typescript/consistent-type-assertions": S.Literal("off"),
      // literal-case: oxlint configuration value
      "typescript/no-non-null-assertion": S.Literal("off")
    }).pipe(S.annotateKey({ description: "The two rules, off, and no other" }))
  }).pipe(
    $I.annotate("KitOverride", {
      description:
        "The vendored kit's list: both rules off, since its files are beep-effect's as published and one of them writes `x!`."
    })
  )
) {}

/**
 * The configuration as it must be: the one rule, an error with no assertion style allowed, every other rule off, the
 * folders not read as written here, and three lists. A path added to `ignorePatterns`, a rule changed or a fourth list
 * would let a file go unread, so any of them refuses the whole.
 */
// literal-case: oxlint's own configuration words (rule levels, options, plugins, globs), as its profile holds them
const Profile = jsoncOf(
  S.Struct({
    $schema: S.optionalKey(S.String).pipe(S.annotateKey({ description: "oxlint's own schema, for an editor" })),
    // literal-case: oxlint configuration value
    plugins: S.Tuple([S.Literal("typescript")]).pipe(S.annotateKey({ description: "The one plugin the rule is in" })),
    // literal-case: oxlint configuration value
    categories: S.Struct({ correctness: S.Literal("off") }).pipe(
      S.annotateKey({ description: "The rules on by default, off: each package's own lint runs them" })
    ),
    rules: S.Struct({
      "typescript/consistent-type-assertions": S.Tuple([
        // literal-case: oxlint configuration value
        S.Literal("error"),
        // literal-case: oxlint configuration value
        S.Struct({ assertionStyle: S.Literal("never") })
      ]),
      // literal-case: oxlint configuration value
      "typescript/no-non-null-assertion": S.Literal("error")
    }).pipe(
      S.annotateKey({ description: "No `x as T` and no `x!` (Benjamin, 2026-11-26): both errors, no style allowed" })
    ),
    ignorePatterns: S.Tuple([
      // literal-case: file glob in the oxlint configuration
      S.Literal(".agents/**"),
      // literal-case: file glob in the oxlint configuration
      S.Literal(".codex/**"),
      // literal-case: file glob in the oxlint configuration
      S.Literal("vendor/**"),
      // literal-case: file glob in the oxlint configuration
      S.Literal("**/node_modules/**"),
      // literal-case: file glob in the oxlint configuration
      S.Literal("**/dist/**"),
      // literal-case: file glob in the oxlint configuration
      S.Literal("**/.wrangler/**"),
      // literal-case: file glob in the oxlint configuration
      S.Literal("**/.turbo/**"),
      // literal-case: file glob in the oxlint configuration
      S.Literal(".claude/**")
    ]).pipe(S.annotateKey({ description: "What is not read: what is no source of ours" })),
    overrides: S.Tuple([
      KitOverride,
      Override,
      S.Struct({
        files: S.Tuple([S.Literal(unsafeAssertFile)]),
        // literal-case: oxlint configuration value
        rules: S.Struct({ "typescript/consistent-type-assertions": S.Literal("off") })
      })
    ]).pipe(
      S.annotateKey({
        description: "The three lists: the vendored kit, the registry's components, the sole compiler-claim helper"
      })
    )
  }).pipe($I.annotate("AssertionsProfile", { description: "The type-assertion ban's configuration, as it must be" }))
).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/** Whether a directive turns the rule off: it names it, under either plugin's spelling. */
const silences = (rules: ReadonlyArray<string>) =>
  A.some(
    rules,
    (name) => Str.endsWith("consistent-type-assertions")(name) || Str.endsWith("no-non-null-assertion")(name)
  )

/**
 * Whether `source` holds a type assertion: `x as T` with any type but `const`, or `<T>x`.
 *
 * **Example** (Whether source holds a type assertion: x as T with any type but const, or <T>x)
 *
 * ```ts
 * import { holdsAssertion } from "./Assertions.check.ts"
 *
 * holdsAssertion({ file: "a.ts", source: "export const a = [1] as const" }) // => false
 * ```
 *
 * @category predicates
 */
export const holdsAssertion = (input: { readonly file: string; readonly source: string }): boolean =>
  countAssertions(input) > 0

/**
 * How many type assertions `source` holds: `x as T` with any type but `const`, and `<T>x`.
 *
 * **Example** (How many type assertions source holds: x as T with any type but const, and <T>x)
 *
 * ```ts
 * import { countAssertions } from "./Assertions.check.ts"
 *
 * countAssertions({ file: "a.ts", source: "export const a = (1 as number) as unknown" }) // => 2
 * ```
 *
 * @category getters
 */
export const countAssertions = (input: { readonly file: string; readonly source: string }): number => {
  const read = parsedAs(input)
  if (O.isNone(read.program)) return 0
  const asConst = (node: Node) => {
    const type = node["typeAnnotation"]
    return (
      isNode(type) &&
      type.type === "TSTypeReference" &&
      isNode(type["typeName"]) &&
      type["typeName"]["name"] === "const"
    )
  }
  return Iterable.reduce(walk(read.program.value), 0, (count, [node]) =>
    node.type === "TSTypeAssertion" || (node.type === "TSAsExpression" && !asConst(node)) ? count + 1 : count
  )
}

/**
 * The type-assertion ban's lists only shrink and name only files that still hold one
 *
 * **Details**
 *
 * What `laws assertions` finds: the lists hold, or each way they do not.
 *
 * @category models
 */
export const AssertionsFinding = S.TaggedUnion({
  Clean: {
    listed: S.Int.pipe(S.annotateKey({ description: "How many files the lists name" }))
  },
  Refused: {},
  Unreadable: {
    why: S.String.pipe(S.annotateKey({ description: "Why the configuration or git's list could not be read" }))
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose number of assertions moved" })),
    words: S.String.pipe(S.annotateKey({ description: "How it moved, and what to do" }))
  },
  Uncounted: {
    file: S.String.pipe(
      S.annotateKey({ description: "A listed file with no number held, or a number for no listed file" })
    )
  },
  Ledger: {
    said: S.String.pipe(S.annotateKey({ description: "What the ledger says against the files and against main" }))
  },
  Silenced: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line of the comment, as file:line" })),
    directive: S.String.pipe(S.annotateKey({ description: "The comment's directive, as written" }))
  },
  Cast: {
    place: S.String.pipe(S.annotateKey({ description: "The file and line that reaches `cast`, as file:line" }))
  }
}).pipe(
  $I.annotate("AssertionsFinding", {
    description: "The type-assertion ban's lists only shrink and name only files that still hold one"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    assertionsSentence: schema.match({
      Clean: ({ listed }) =>
        out(`assertions:check OK  the type-assertion ban's lists name ${listed} files, each still holding one`),
      Refused: () => err(`assertions:check FAIL  the type-assertion ban's lists (${assertionsConfig}) do not hold:`),
      Unreadable: ({ why }) => err(`  ${why}`),
      Standing: ({ file, words }) => err(`  ${file}  ${words}`),
      Uncounted: ({ file }) =>
        err(
          `  ${file}  is in one of the lists of ${assertionsConfig} or in its ledger but not both: the two name the same files`
        ),
      Ledger: ({ said }) => err(`  ${said}`),
      Silenced: ({ directive, place }) =>
        err(`  ${place}  a comment that turns the type-assertion rule off (${directive}): no comment does. Remove it`),
      Cast: ({ place }) =>
        err(
          `  ${place}  reaches \`cast\` of effect/Function, a type assertion no rule sees: decode, narrow, or use unsafeAssert with a reason in ${unsafeAssertionsLedger}`
        )
    })
  }))
)

export type AssertionsFinding = typeof AssertionsFinding.Type

export declare namespace AssertionsFinding {
  /**
   * Narrows `AssertionsFinding` to records whose `_tag` is `"Clean"`. Read the decoded payload from `listed`.
   *
   * @category models
   */
  export type Clean = Extract<AssertionsFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `AssertionsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `AssertionsFinding` in its serialized form, with `listed`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
      readonly listed: number
    }
  }
  /**
   * Narrows `AssertionsFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<AssertionsFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `AssertionsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `AssertionsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `AssertionsFinding` to records whose `_tag` is `"Unreadable"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unreadable = Extract<AssertionsFinding, { readonly _tag: "Unreadable" }>
  /**
   * The wire representation of the `Unreadable` case of `AssertionsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unreadable {
    /**
     * The `Unreadable` case of `AssertionsFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unreadable"
      readonly why: string
    }
  }
  /**
   * Narrows `AssertionsFinding` to records whose `_tag` is `"Standing"`.
   *
   * @category models
   */
  export type Standing = Extract<AssertionsFinding, { readonly _tag: "Standing" }>
  /**
   * The wire representation of the `Standing` case of `AssertionsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Standing {
    /**
     * The `Standing` case of `AssertionsFinding` in its serialized form, with `file`, `words`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Standing"
      readonly file: string
      readonly words: string
    }
  }
  /**
   * Narrows `AssertionsFinding` to records whose `_tag` is `"Uncounted"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type Uncounted = Extract<AssertionsFinding, { readonly _tag: "Uncounted" }>
  /**
   * The wire representation of the `Uncounted` case of `AssertionsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Uncounted {
    /**
     * The `Uncounted` case of `AssertionsFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Uncounted"
      readonly file: string
    }
  }
  /**
   * Narrows `AssertionsFinding` to records whose `_tag` is `"Ledger"`. Read the decoded payload from `said`.
   *
   * @category models
   */
  export type Ledger = Extract<AssertionsFinding, { readonly _tag: "Ledger" }>
  /**
   * The wire representation of the `Ledger` case of `AssertionsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Ledger {
    /**
     * The `Ledger` case of `AssertionsFinding` in its serialized form, with `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ledger"
      readonly said: string
    }
  }
  /**
   * Narrows `AssertionsFinding` to records whose `_tag` is `"Silenced"`.
   *
   * @category models
   */
  export type Silenced = Extract<AssertionsFinding, { readonly _tag: "Silenced" }>
  /**
   * The wire representation of the `Silenced` case of `AssertionsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Silenced {
    /**
     * The `Silenced` case of `AssertionsFinding` in its serialized form, with `place`, `directive`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Silenced"
      readonly place: string
      readonly directive: string
    }
  }
  /**
   * Narrows `AssertionsFinding` to records whose `_tag` is `"Cast"`. Read the decoded payload from `place`.
   *
   * @category models
   */
  export type Cast = Extract<AssertionsFinding, { readonly _tag: "Cast" }>
  /**
   * The wire representation of the `Cast` case of `AssertionsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Cast {
    /**
     * The `Cast` case of `AssertionsFinding` in its serialized form, with `place`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Cast"
      readonly place: string
    }
  }
  /**
   * The encoded form accepted by the `AssertionsFinding` schema.
   *
   * @category models
   */
  export type Encoded =
    | Clean.Encoded
    | Refused.Encoded
    | Unreadable.Encoded
    | Standing.Encoded
    | Uncounted.Encoded
    | Ledger.Encoded
    | Silenced.Encoded
    | Cast.Encoded
}

/**
 * The assertions law's ledger file, relative to the repository root.
 *
 * @category constants
 */
export const assertionsLedger = ledgerShard("assertions")

/**
 * Reads the configuration's lists and every code file git would commit, holding each listed file to the ledger at
 * `ledgerPath` (`assertionsLedger`; a test hands its own).
 *
 * @category programs
 */
export const assertions = Effect.fn("Assertions.assertions")(function* (
  ledgerPath: string
): Effect.fn.Return<ReadonlyArray<AssertionsFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const refused = (problems: ReadonlyArray<AssertionsFinding>) =>
    A.prepend<AssertionsFinding, AssertionsFinding>(problems, AssertionsFinding.cases.Refused.make({}))
  const text = yield* repo.text(repo.join(repo.root, assertionsConfig))
  const config = Profile.decodeOption(text, { onExcessProperty: "error" })
  if (O.isNone(config)) {
    return refused([
      AssertionsFinding.cases.Unreadable.make({
        why: `${assertionsConfig} is not the profile this law holds: one rule, an error, assertionStyle never, the folders not read as written in the law, and three lists`
      })
    ])
  }
  const ledger = yield* readLedger(ledgerPath)
  if (Result.isFailure(ledger)) return refused([AssertionsFinding.cases.Ledger.make({ said: ledger.failure })])
  const lists = A.map(config.value.overrides, (override) => override.files)
  const listed = A.flatten(A.take(lists, 2))
  // Each listed file at its number of assertions, which only falls; a file in one of the two and not the other is
  // refused, since then nothing holds it.
  const countFile = Effect.fnUntraced(function* (file: string): Effect.fn.Return<number, RepoError> {
    const path = repo.join(repo.root, file)
    return (yield* repo.exists(path)) ? countAssertions({ file, source: yield* repo.text(path) }) : 0
  })
  const standings = yield* Effect.forEach(
    listed,
    Effect.fnUntraced(function* (file): Effect.fn.Return<ReadonlyArray<AssertionsFinding>, RepoError> {
      const now = yield* countFile(file)
      return O.match(standingOf(ledger.success, { file, now }), {
        onNone: () => A.of<AssertionsFinding>(AssertionsFinding.cases.Uncounted.make({ file })),
        onSome: (standing) =>
          O.match(standingWords(standing, ledgerPath), {
            onNone: () => A.empty<AssertionsFinding>(),
            onSome: (words) => A.of<AssertionsFinding>(AssertionsFinding.cases.Standing.make({ file, words }))
          })
      })
    }),
    { concurrency: 1 }
  )
  const counted = yield* Effect.forEach(
    A.filter(R.keys(ledger.success), (file) => !A.contains(listed, file)),
    Effect.fnUntraced(function* (file): Effect.fn.Return<ReadonlyArray<AssertionsFinding>, RepoError> {
      const now = yield* countFile(file)
      return now === 0 ? [] : [AssertionsFinding.cases.Uncounted.make({ file })]
    }),
    { concurrency: 1 }
  )
  const git = yield* repo.run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--deduplicate"])
  if (git.code !== 0) {
    const said = yield* readLine(git.stderr)
    return refused([AssertionsFinding.cases.Unreadable.make({ why: `git could not list the files: ${said}` })])
  }
  const entries = yield* readEntries(git.stdout)
  const code = yield* Effect.filter(
    A.filter(entries, (file) => isCode(file) && !PathFilter.excludes(ownFiles, file)),
    (file) => repo.exists(repo.join(repo.root, file)),
    { concurrency: 1 }
  )
  const silenced = yield* Effect.forEach(
    code,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (source) =>
        A.map(silencings({ text: source, silences }), ({ directive, line }) =>
          AssertionsFinding.cases.Silenced.make({ place: `${file}:${line}`, directive })
        )
      ),
    { concurrency: 1 }
  )
  const kit = yield* hashedKitFiles()
  const casts = yield* Effect.forEach(
    A.filter(code, (file) => !A.contains(kit, file)),
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (source) =>
        A.map(castUses({ file, source }), (line) => AssertionsFinding.cases.Cast.make({ place: `${file}:${line}` }))
      ),
    { concurrency: 1 }
  )
  const against = yield* ledgerAgainst({
    path: ledgerPath,
    now: ledger.success,
    files: A.dedupe(A.appendAll(code, R.keys(ledger.success)))
  })
  const unsafeProblems = yield* unsafeLedgerProblems(code)
  const helperText = yield* repo.text(repo.join(repo.root, unsafeAssertFile))
  const helperProblems =
    countAssertions({ file: unsafeAssertFile, source: helperText }) === 1
      ? []
      : ["unsafeAssert must hold exactly its one compiler claim"]
  const problems = A.flatten<ReadonlyArray<ReadonlyArray<AssertionsFinding>>>([
    A.map(against, (said) => AssertionsFinding.cases.Ledger.make({ said })),
    A.flatten(standings),
    A.flatten(counted),
    A.map(A.appendAll(unsafeProblems, helperProblems), (said) => AssertionsFinding.cases.Ledger.make({ said })),
    A.flatten(silenced),
    A.flatten(casts)
  ])
  return A.isReadonlyArrayNonEmpty(problems)
    ? refused(problems)
    : A.of<AssertionsFinding>(AssertionsFinding.cases.Clean.make({ listed: listed.length + 1 }))
})

/** The unsafe approvals as a part of their ledger holds them. */
type UnsafeApprovals = Readonly<Record<string, Readonly<Record<string, UnsafeApproval>>>>

const decodeUnsafe = (text: string): O.Option<UnsafeApprovals> =>
  UnsafeLedger.decodeOption(text, { onExcessProperty: "error" })

/** Each reason of an approval with its count. */
const countsOf = (reasons: Readonly<Record<string, UnsafeApproval>>): Readonly<Record<string, number>> =>
  R.map(reasons, (approval) => approval.count)

/** The modes git gives a file of text in its index; a link is 120000 and a submodule 160000. */
const indexFileModes: ReadonlyArray<string> = ["100644", "100755"]

/**
 * A text in Unicode's composed form (NFC), with every run of whitespace as JavaScript's `\s` reads it made one space:
 * spaces, tabs, line breaks, the non-breaking space (U+00A0), the line and paragraph separators (U+2028, U+2029), the
 * byte-order mark (U+FEFF) and the other Unicode spaces. Nothing else changes: no case folded, no punctuation, backtick
 * or typographic quote taken out or swapped, and a space is never removed, so "a b" stays apart from "ab". A decision
 * is wrapped near 120 columns, a list item's wrapped line is indented two spaces, and an editor may put a non-breaking
 * space or a decomposed accent in, so a reason may be written any of those ways there.
 */
const collapsedSpace = (text: string): string => Str.replace(/\s+/gu, " ")(Str.normalize("NFC")(text))

/** Whether `text`, its whitespace collapsed, contains `phrase`, its whitespace collapsed the same way. */
const holdsWords: {
  (phrase: string): (text: string) => boolean
  (text: string, phrase: string): boolean
} = dual(2, (text: string, phrase: string): boolean => Str.includes(collapsedSpace(phrase))(collapsedSpace(text)))

/**
 * The mark left where an HTML comment was: the object replacement character (U+FFFC), which no path and no reason
 * holds. It is no space, so the words on a comment's two sides are never read joined or as two words a space apart,
 * and it carries a path on, so a comment right against a path never closes it.
 */
const commentMark = "\uFFFC"

/**
 * A text with the mark in place of each HTML comment: `<!--` to its `-->` or `--!>`, or to the text's end when it is
 * never closed, and `<!-->` and `<!--->`, which HTML reads as empty comments. The law does not tell prose, where the
 * page shows nothing of a comment, from code, where it shows the comment as written: in both, what the comment holds
 * is not read and nothing is read across it.
 */
const uncommented = Str.replace(/<!--(?:-?>|[\s\S]*?(?:--!?>|$))/gu, commentMark)

/**
 * What carries a path on, but `.`: a letter, a mark or a digit of any script, an invisible format character (a
 * zero-width space, a soft hyphen: the page shows nothing between it and the path), a comment's mark, `_`, `/` or
 * `-`.
 */
const pathCharacters = String.raw`\p{L}\p{M}\p{N}\p{Cf}${commentMark}_/-`

/** What, just before a path, makes it part of a longer one: one of those, or a `.`. */
const carriesPathOn = `[.${pathCharacters}]`

/**
 * What, just after a path, carries it on: one of those, or a `.` before one of them, so a sentence's full stop closes
 * the path while a longer extension does not.
 */
const goesOnAfter = String.raw`[${pathCharacters}]|\.[${pathCharacters}]`

/** A text with each character a regular expression reads as syntax escaped, as the `u` flag allows and no other. */
const literally = Str.replace(/[\\^$.*+?()[\]{}|/]/gu, "\\$&")

/**
 * Whether `text` names `path` whole somewhere: at a place with nothing just before it that carries the path on (a
 * letter, mark or digit of any script, a format character, a comment's mark, `_`, `.`, `/` or `-`) and nothing just
 * after it that does (the same but `.`, or a `.` before one of them), so a backtick, a quote, a space, a
 * comma, a colon, a sentence's full stop or the text's end may close it, while a file is not named by a longer name
 * that starts with it, nor a path by a longer path that ends with it. Every place is tried, places that overlap
 * included, by one regular expression made from the path as literal text, read once over the text. An empty path
 * names nothing. Both sides are read as `holdsWords` reads them.
 *
 * @category predicates
 */
export const holdsPath: {
  /**
   * Data-last. Rejecting a longer path with the same prefix.
   *
   * **Example** (Rejecting a longer path with the same prefix)
   *
   * ```ts
   * import { holdsPath } from "./Assertions.check.ts"
   *
   * holdsPath("src/reader.ts")("src/reader.tsx is approved") // => false
   * ```
   */
  (path: string): (text: string) => boolean
  /**
   * Data-first. Matching the approved source file as a whole.
   *
   * **Example** (Matching the approved source file as a whole)
   *
   * ```ts
   * import { holdsPath } from "./Assertions.check.ts"
   *
   * holdsPath("Approved: src/reader.ts.", "src/reader.ts") // => true
   * ```
   */
  (text: string, path: string): boolean
} = dual(2, (text: string, path: string): boolean => {
  const name = collapsedSpace(path)
  if (Str.isEmpty(name)) return false
  const whole = new RegExp(`(?<!${carriesPathOn})${literally(name)}(?!${goesOnAfter})`, "u")
  return whole.test(collapsedSpace(text))
})

/** One entry of git's index: its mode, its object and its stage. */
interface IndexEntry {
  readonly mode: string
  readonly object: string
  readonly stage: string
}

/**
 * The index's entries at exactly the decision's path. Each entry is "<mode> <object> <stage>\t<path>", split at its
 * first tab, since a path may hold one; a folder's files are listed under it, never at its own path.
 */
const entriesAt = ({
  entries,
  decision
}: {
  readonly entries: ReadonlyArray<string>
  readonly decision: string
}): ReadonlyArray<IndexEntry> =>
  A.filterMap(entries, (one) => {
    const tab = Str.indexOf("\t")(one)
    if (O.isNone(tab) || Str.slice(tab.value + 1)(one) !== decision) return Result.failVoid
    const [mode = "", object = "", stage = ""] = Str.split(" ")(Str.slice(0, tab.value)(one))
    return Result.succeed({ mode, object, stage })
  })

/** A decision with no stage-0 entry: unmerged when git holds its conflict, else untracked or missing from the tree. */
const unstagedStanding = Effect.fn("Assertions.unstagedStanding")(function* ({
  atPath,
  decision
}: {
  readonly atPath: ReadonlyArray<IndexEntry>
  readonly decision: string
}): Effect.fn.Return<DecisionStanding, RepoError, Repo> {
  if (A.isReadonlyArrayNonEmpty(atPath)) return DecisionStanding.Unmerged({ decision })
  const repo = yield* Repo
  const there = yield* repo.exists(repo.join(repo.root, decision))
  return there ? DecisionStanding.Untracked({ decision }) : DecisionStanding.Missing({ decision })
})

/** What a committed decision's text says: not a decision, not answered, or whether it holds the path and reason. */
const standingOfText = ({
  text,
  decision,
  file,
  reason
}: {
  readonly text: string
  readonly decision: string
  readonly file: string
  readonly reason: string
}): DecisionStanding => {
  const read = O.filter(decisionOf({ file: decision, text }), () => O.contains(field("type")(text), "Decision"))
  if (O.isNone(read)) return DecisionStanding.NotDecision({ decision })
  const { state } = read.value
  if (state !== "answered") return DecisionStanding.Unanswered({ decision, state })
  const seen = uncommented(text)
  const path = holdsPath(seen, file)
  const said = holdsWords(seen, reason)
  return path && said ? DecisionStanding.Answered() : DecisionStanding.Unbound({ decision, path, reason: said })
}

/**
 * What the decision `approval` names says of it: the file's place, then the stage-0 entry git's index holds at that
 * path exactly, its frontmatter, read from that entry with the reader `decisions list` uses, and its text, its HTML
 * comments taken out with a mark in their place (`uncommented`),
 * which must name `file` whole (the ledger's key, from the root: the entry's path now; `holdsPath`) and contain
 * `reason` word for word, whitespace and Unicode form apart (`holdsWords`). A decision
 * comes in as git's index holds it, since CI reads only what is committed: a file never added, a folder, a link or a
 * file with only the stages of a conflict is no decision here, even when what the working tree holds reads as one. A
 * file git ignores counts once it is added by force, since the index then holds it.
 */
const decisionStandingOf = Effect.fn("Assertions.decisionStandingOf")(function* ({
  approval,
  file,
  reason
}: {
  readonly approval: UnsafeApproval
  readonly file: string
  readonly reason: string
}): Effect.fn.Return<DecisionStanding, RepoError, Repo> {
  const repo = yield* Repo
  if (UnsafeApproval.guards.Counted(approval)) return DecisionStanding.Unnamed()
  const { decision } = approval
  if (!ApprovingDecisionPath.is(decision)) return DecisionStanding.Outside({ decision })
  const listed = yield* repo.run("git", ["--literal-pathspecs", "ls-files", "-z", "-s", "--", decision], {
    cwd: repo.root
  })
  const entries = listed.code === 0 ? yield* readEntries(listed.stdout) : []
  const atPath = entriesAt({ entries, decision })
  // Only a stage-0 entry is the file as git will commit it; stages 1 to 3 are the sides of a conflict not yet settled.
  const entry = A.findFirst(atPath, (one) => one.stage === "0")
  if (O.isNone(entry)) return yield* unstagedStanding({ atPath, decision })
  const { mode, object } = entry.value
  if (!A.contains(indexFileModes, mode)) return DecisionStanding.Linked({ decision })
  const shown = yield* repo.run("git", ["cat-file", "blob", object], { cwd: repo.root })
  if (shown.code !== 0) return DecisionStanding.Untracked({ decision })
  return standingOfText({ text: shown.stdout, decision, file, reason })
})

/** What an answered decision lacks of an entry, its path, its reason or both, and what to add to it. */
const unboundWords = ({
  path,
  said,
  file
}: {
  readonly path: boolean
  readonly said: boolean
  readonly file: string
}): { readonly lacks: string; readonly add: string } => {
  if (!path && !said)
    return {
      lacks: `holds neither the path ${file} nor the reason`,
      add: `the path ${file} and the reason, word for word`
    }
  return path
    ? { lacks: "does not hold the reason word for word", add: "the reason, word for word" }
    : { lacks: `does not hold the path ${file}`, add: `the path ${file}` }
}

/**
 * Why an approval that is new against the base, or raised there, is refused: what is wrong with the decision it
 * names, and the line to write, or what to add to the decision; none when it names an answered decision that holds
 * the entry's path and reason.
 */
const approvalRefusal = (input: {
  readonly file: string
  readonly reason: string
  readonly was: number
  readonly count: number
  readonly standing: DecisionStanding
}): O.Option<string> => {
  const { count, file, reason, was } = input
  const change =
    was === 0 ? "is a new approval against base" : `raises its approval from ${was} to ${count} against base`
  const head = `${file} unsafeAssert reason ${reason} ${change}`
  const write = `A new or raised approval comes in only with Benjamin's answered decision: write it as { "count": ${count}, "decision": "<that decision file, from the root>" }`
  const asStaged = "the law reads the file as staged, so git add it after an edit"
  return DecisionStanding.$match(input.standing, {
    Answered: () => O.none(),
    Unnamed: () => O.some(`${head} and names no decision. ${write}`),
    Outside: ({ decision }) => {
      const rooted =
        Str.startsWith("./")(decision) || Str.startsWith("/")(decision)
          ? ": write it from the repository's root, with no ./ or leading /"
          : ""
      return O.some(
        `${head} and names ${decision}, which is not in a decisions folder (decisions/, explorations/<packet>/decisions/ or goals/<goal>/decisions/)${rooted}. ${write}`
      )
    },
    Missing: ({ decision }) => O.some(`${head} and names ${decision}, which is not in the tree. ${write}`),
    Untracked: ({ decision }) =>
      O.some(
        `${head} and names ${decision}, which is not a file git tracks (a decision comes in committed: git add it). ${write}`
      ),
    Unmerged: ({ decision }) =>
      O.some(
        `${head} and names ${decision}, which git holds unmerged, a conflict not yet settled: settle it and git add it. ${write}`
      ),
    Linked: ({ decision }) => O.some(`${head} and names ${decision}, which git holds as a link, not a file. ${write}`),
    NotDecision: ({ decision }) =>
      O.some(
        `${head} and names ${decision}, whose frontmatter is not a decision's (type: Decision, a title, a date and a state); ${asStaged}. ${write}`
      ),
    Unanswered: ({ decision, state }) =>
      O.some(`${head} and names ${decision}, whose state is ${state}, not answered; ${asStaged}. ${write}`),
    Unbound: ({ decision, path, reason: said }) => {
      const { lacks, add } = unboundWords({ path, said, file })
      const reading = said
        ? "an HTML comment is not read"
        : "a line break or an indent there counts as one space, and an HTML comment is not read"
      return O.some(
        `${head} and names ${decision}, answered, whose text ${lacks}. Add to ${decision}: ${add} (${reading}); ${asStaged}`
      )
    }
  })
}

/**
 * Each approval added or raised since the base, every part of the ledger there joined (`joinedAt`), that names no
 * answered decision. An approval at or below its count there passes in either form, and its `decision` is not read.
 * A base with no part anywhere holds none, so every entry is new against it.
 */
const unsafeBaseProblems = Effect.fn("Assertions.unsafeBaseProblems")(function* ({
  base,
  ledger
}: {
  readonly base: AtBase
  readonly ledger: UnsafeApprovals
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  if (atBaseIs.Refused(base)) return [base.problem]
  if (atBaseIs.NoBase(base)) return []
  const joined = yield* joinedAt(decodeUnsafe)({ commit: base.commit, shard: unsafeAssertionsLedger })
  if (Result.isFailure(joined)) return [joined.failure]
  // A base with no part anywhere holds no approval, so each entry is new there and needs its decision.
  const before = O.getOrElse(joined.success, (): UnsafeApprovals => ({}))
  const byFile = yield* Effect.forEach(
    R.toEntries(ledger),
    ([file, reasons]) => {
      const was = O.getOrElse(R.get(base.renamed, file), () => file)
      const held = R.get(before, was).pipe(
        O.getOrElse(() => ({})),
        countsOf
      )
      return Effect.forEach(
        R.toEntries(reasons),
        ([reason, approval]) => {
          const wasCount = O.getOrElse(R.get(held, reason), () => 0)
          if (approval.count <= wasCount) return Effect.succeed(O.none<string>())
          return Effect.map(decisionStandingOf({ approval, file, reason }), (standing) =>
            approvalRefusal({ file, reason, was: wasCount, count: approval.count, standing })
          )
        },
        { concurrency: 1 }
      )
    },
    { concurrency: 1 }
  )
  return A.getSomes(A.flatten(byFile))
})

const unsafeCallCounts = ({
  file,
  calls
}: {
  readonly file: string
  readonly calls: ReadonlyArray<UnsafeCall>
}): { readonly counts: Record<string, number>; readonly invalid: ReadonlyArray<string> } => {
  const reasons = A.filterMap(
    calls,
    Filter.fromPredicateOption((call) =>
      UnsafeCall.$match(call, { Indirect: () => O.none<string>(), Literal: ({ reason }) => O.some(reason) })
    )
  )
  return {
    counts: R.map(
      A.groupBy(reasons, (reason) => reason),
      (group) => group.length
    ),
    invalid: A.flatMap(
      calls,
      UnsafeCall.$match({
        Indirect: () => [
          `${file} unsafeAssert requires a direct call with a nonempty string-literal reason; helper values cannot be aliased or re-exported`
        ],
        Literal: () => []
      })
    )
  }
}

/**
 * Holds each exact reason against source and the base ledger; an approval grows in the same change only with the
 * answered decision it names.
 */
const unsafeLedgerProblems = Effect.fn("Assertions.unsafeLedgerProblems")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const parts = yield* ledgerPartsIn({ root: repo.root, shard: unsafeAssertionsLedger })
  const decoded = Result.flatMap(parts, (found) =>
    joinParts({ decode: decodeUnsafe, what: unsafeLedgerWhat })({
      shard: unsafeAssertionsLedger,
      ...found
    })
  )
  if (Result.isFailure(decoded)) return [decoded.failure]
  const ledger = decoded.success
  const examined = yield* Effect.forEach(
    files,
    (file) =>
      repo.text(repo.join(repo.root, file)).pipe(
        Effect.map((source) => {
          const calls = unsafeCalls({ file, source })
          return O.liftPredicate(calls, A.isReadonlyArrayNonEmpty).pipe(
            O.map((calls) => ({ file, total: calls.length, ...unsafeCallCounts({ file, calls }) }))
          )
        })
      ),
    { concurrency: 1 }
  )
  const called = A.getSomes(examined)
  const actual = R.fromEntries(A.map(called, ({ file, counts }) => [file, counts] as const))
  const total = A.reduce(called, 0, (sum, file) => sum + file.total)
  const mismatches = A.flatMap(A.dedupe(A.appendAll(R.keys(actual), R.keys(ledger))), (file) => {
    const now = O.getOrElse(R.get(actual, file), () => ({}))
    const approved = R.get(ledger, file).pipe(
      O.getOrElse(() => ({})),
      countsOf
    )
    return [
      ...(R.size(approved) === 0 && R.has(ledger, file) ? [`${file} has an empty unsafe approval: remove it`] : []),
      ...A.flatMap(A.dedupe(A.appendAll(R.keys(now), R.keys(approved))), (reason) => {
        const count = O.getOrElse(R.get(now, reason), () => 0)
        const held = O.getOrElse(R.get(approved, reason), () => 0)
        return count === held
          ? []
          : [
              `${file} unsafeAssert reason ${reason}: source has ${count}, ledger has ${held}; unlisted and stale approvals are refused`
            ]
      })
    ]
  })
  const problems = [
    ...A.flatMap(called, ({ invalid }) => invalid),
    ...(total >= 15 ? [`unsafeAssert has ${total} calls: fewer than 15 are allowed`] : []),
    ...mismatches
  ]
  const base = yield* atBase(unsafeAssertionsLedger, files)
  const sinceBase = yield* unsafeBaseProblems({ base, ledger })
  return A.appendAll(problems, sinceBase)
})
