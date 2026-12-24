/**
 * What `auth-table-writes:check` reads in one access-host source file, from its syntax tree: each Drizzle write
 * (`.insert`, `.update`, `.delete`) targeting one of Better Auth's tables, and each raw SQL write (`INSERT INTO`,
 * `REPLACE INTO`, `UPDATE ... SET`, `DELETE FROM`, `TRUNCATE`) targeting one of those tables through a string literal,
 * template literal, tagged `sql` template or static string concatenation.
 *
 * **Details**
 *
 * Drizzle writes are tracked through table bindings imported from the table and schema modules (named imports,
 * namespace imports, destructuring, local `const` aliases, Drizzle `alias(...)` calls, and local `sqliteTable` or
 * `pgTable` declarations), while parameter and local re-declarations shadow an imported binding. Reads
 * (`db.select().from(...)`), writes to application-owned tables (`activity`, `directoryLink`, `accountRecovery`),
 * Better Auth adapter calls (`adapter.delete({ model: ... })`) and prose strings without SQL DML clauses pass.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { boundBy } from "./atomNamesCode.ts"
import { propertyName } from "./identitySyntax.ts"
import { bare } from "./idiomsCode.ts"
import type { Node } from "./tryCode.ts"
import {
  child,
  children,
  identifierName,
  isNode,
  memberProperty,
  nodes,
  sourceOf,
  specifierName,
  syntaxNodeTypes,
  textOf,
  typeIs
} from "./tryCode.ts"

/**
 * Better Auth's seven tables governed by the access-host write boundary.
 *
 * @category constants
 */
export const betterAuthTables: ReadonlyArray<string> = [
  "user",
  "member",
  "organization",
  "team",
  "teamMember",
  "organizationRole",
  "apikey"
]

const protectedTables = HashSet.fromIterable(betterAuthTables)
const drizzleWriteMethods = HashSet.fromIterable(["insert", "update", "delete"])

const authTableModuleEndings: ReadonlyArray<string> = [
  "User.table.ts",
  "User.table.js",
  "User.table",
  "Member.table.ts",
  "Member.table.js",
  "Member.table",
  "Organization.table.ts",
  "Organization.table.js",
  "Organization.table",
  "Team.table.ts",
  "Team.table.js",
  "Team.table",
  "TeamMember.table.ts",
  "TeamMember.table.js",
  "TeamMember.table",
  "OrganizationRole.table.ts",
  "OrganizationRole.table.js",
  "OrganizationRole.table",
  "Apikey.table.ts",
  "Apikey.table.js",
  "Apikey.table",
  "TrialSchema.config.ts",
  "TrialSchema.config.js",
  "TrialSchema.config",
  "AuthDatabase.config.ts",
  "AuthDatabase.config.js",
  "AuthDatabase.config",
  "Auth.relations.ts",
  "Auth.relations.js",
  "Auth.relations"
]

const sqlTableNames =
  "user|member|organization|team|teammember|team_member|organizationrole|organization_role|apikey|api_key"
const sqlTableTarget = `(?:[a-z0-9_"\`[\\]]+\\.)?(?:"(?:${sqlTableNames})"|\`(?:${sqlTableNames})\`|\\[(?:${sqlTableNames})\\]|\\b(?:${sqlTableNames})\\b)`
const sqlAuthWriteSource = `\\b(?:insert(?:\\s+or\\s+\\w+)?\\s+into|replace\\s+into|delete\\s+from|truncate(?:\\s+table)?)\\s+(?:only\\s+)?${sqlTableTarget}|\\bupdate(?:\\s+or\\s+\\w+)?\\s+(?:only\\s+)?${sqlTableTarget}(?:\\s+(?:as\\s+)?(?:"[a-z_][a-z0-9_]*"|[a-z_][a-z0-9_]*))?\\s+set\\b`

type Binding = Data.TaggedEnum<{
  readonly Table: { readonly table: string }
  readonly Namespace: {}
  readonly AliasFn: {}
  readonly TableCtor: {}
  readonly Text: { readonly value: string }
}>

const Binding = Data.taggedEnum<Binding>()

type Scope = HashMap.HashMap<string, Binding>

interface EvalInput {
  readonly node: Node
  readonly scope: Scope
}

const tableBindings: ReadonlyArray<readonly [string, Binding]> = A.map(
  betterAuthTables,
  (table): readonly [string, Binding] => [table, Binding.Table({ table })]
)

const namespaceMemberBindings: Scope = HashMap.fromIterable<string, Binding>([
  ...tableBindings,
  ["schema", Binding.Namespace()]
])

const authImportBindings: Scope = HashMap.fromIterable<string, Binding>([
  ...tableBindings,
  ["authAdapterOptions", Binding.Namespace()],
  ["trialAdapterOptions", Binding.Namespace()],
  ["authTables", Binding.Namespace()]
])

const drizzleImportBindings: Scope = HashMap.fromIterable<string, Binding>([
  ["alias", Binding.AliasFn()],
  ["sqliteTable", Binding.TableCtor()],
  ["pgTable", Binding.TableCtor()]
])

const bareNode = (value: unknown): O.Option<Node> => O.liftPredicate(bare(value), isNode)

const isAuthTableModule = (specifier: string): boolean =>
  Str.startsWith("@inventory/access-host/")(specifier) ||
  A.some(authTableModuleEndings, (ending) => Str.endsWith(ending)(specifier))

const importTableFor = (source: string): O.Option<Scope> =>
  isAuthTableModule(source)
    ? O.some(authImportBindings)
    : Str.startsWith("drizzle-orm")(source)
      ? O.some(drizzleImportBindings)
      : O.none()

const updateScope = (input: {
  readonly scope: Scope
  readonly name: string
  readonly binding: O.Option<Binding>
}): Scope =>
  input.binding.pipe(
    O.match({
      onNone: () => HashMap.remove(input.scope, input.name),
      onSome: (binding) => HashMap.set(input.scope, input.name, binding)
    })
  )

const sqlWriteMatches = (rawSql: string): ReadonlyArray<RegExpMatchArray> => {
  const normalized = pipe(rawSql, Str.replace(/\/\*[\s\S]*?\*\//g, " "), Str.replace(/--[^\n]*/g, " "))
  const pattern = new RegExp(sqlAuthWriteSource, "gi")
  return pipe(normalized, Str.matchAll(pattern), A.fromIterable)
}

const quasiText = (quasi: Node): string => {
  const value = quasi["value"]
  if (!P.isObject(value)) return ""
  if (P.isString(value["cooked"])) return value["cooked"]
  return P.isString(value["raw"]) ? value["raw"] : ""
}

const evalMember = ({ node, scope }: EvalInput): O.Option<Binding> =>
  resolveExpression({ value: node["object"], scope }).pipe(
    O.filter(Binding.$is("Namespace")),
    O.flatMap(() => memberProperty(node)),
    O.flatMap((name) => HashMap.get(namespaceMemberBindings, name))
  )

const evalCall = ({ node, scope }: EvalInput): O.Option<Binding> => {
  const firstArg = A.head(nodes(node["arguments"]))
  const callee = resolveExpression({ value: node["callee"], scope })
  if (O.isNone(firstArg) || O.isNone(callee)) return O.none()
  if (Binding.$is("AliasFn")(callee.value)) {
    return resolveExpression({ value: firstArg.value, scope }).pipe(O.filter(Binding.$is("Table")))
  }
  if (Binding.$is("TableCtor")(callee.value)) {
    return bareNode(firstArg.value).pipe(
      O.flatMap(textOf),
      O.filter((table) => HashSet.has(protectedTables, table)),
      O.map((table) => Binding.Table({ table }))
    )
  }
  return O.none()
}

const evalBinary = ({ node, scope }: EvalInput): O.Option<Binding> => {
  if (node["operator"] !== "+") return O.none()
  const left = resolveExpression({ value: node["left"], scope }).pipe(O.filter(Binding.$is("Text")))
  const right = resolveExpression({ value: node["right"], scope }).pipe(O.filter(Binding.$is("Text")))
  return O.isSome(left) && O.isSome(right)
    ? O.some(Binding.Text({ value: `${left.value.value}${right.value.value}` }))
    : O.none()
}

const evalTemplate = (input: { readonly template: Node; readonly scope: Scope }): string => {
  const quasis = nodes(input.template["quasis"])
  const expressions = nodes(input.template["expressions"])
  const parts = A.map(quasis, (quasi, index) => {
    const head = quasiText(quasi)
    const expr = A.get(expressions, index)
    if (O.isNone(expr)) return head
    const piece = resolveExpression({ value: expr.value, scope: input.scope }).pipe(
      O.map((binding) =>
        Binding.$match(binding, {
          Table: ({ table }) => table,
          Text: ({ value }) => value,
          Namespace: () => " __expr__ ",
          AliasFn: () => " __expr__ ",
          TableCtor: () => " __expr__ "
        })
      ),
      O.getOrElse(() => " __expr__ ")
    )
    return `${head}${piece}`
  })
  return A.join(parts, "")
}

const expressionHandlers: Record<string, (input: EvalInput) => O.Option<Binding>> = {
  [syntaxNodeTypes.Identifier]: ({ node, scope }) =>
    identifierName(node).pipe(O.flatMap((name) => HashMap.get(scope, name))),
  [syntaxNodeTypes.Literal]: ({ node }) => textOf(node).pipe(O.map((value) => Binding.Text({ value }))),
  TemplateLiteral: ({ node, scope }) => O.some(Binding.Text({ value: evalTemplate({ template: node, scope }) })),
  TaggedTemplateExpression: ({ node, scope }) =>
    child(node, "quasi").pipe(O.map((quasi) => Binding.Text({ value: evalTemplate({ template: quasi, scope }) }))),
  BinaryExpression: evalBinary,
  MemberExpression: evalMember,
  CallExpression: evalCall
}

const resolveExpression = (input: { readonly value: unknown; readonly scope: Scope }): O.Option<Binding> =>
  bareNode(input.value).pipe(
    O.flatMap((node) =>
      R.get(expressionHandlers, node.type).pipe(O.flatMap((read) => read({ node, scope: input.scope })))
    )
  )

const shadowValues = (input: { readonly scope: Scope; readonly values: ReadonlyArray<unknown> }): Scope =>
  A.reduce(input.values, input.scope, (scope, raw) => {
    const node = bare(raw)
    if (!isNode(node)) return scope
    const pattern = node.type === "TSParameterProperty" ? bare(node["parameter"]) : node
    if (!isNode(pattern)) return scope
    return A.reduce(boundBy(pattern), scope, (next, id) =>
      identifierName(id).pipe(O.match({ onNone: () => next, onSome: (name) => HashMap.remove(next, name) }))
    )
  })

const specifierBinding = (input: {
  readonly fromAuth: boolean
  readonly table: O.Option<Scope>
  readonly specifier: Node
}): O.Option<Binding> => {
  if (input.specifier.type === "ImportNamespaceSpecifier") {
    return input.fromAuth ? O.some(Binding.Namespace()) : O.none()
  }
  if (input.specifier.type !== "ImportSpecifier") return O.none()
  return input.table.pipe(
    O.flatMap((entries) => HashMap.get(entries, child(input.specifier, "imported").pipe(specifierName)))
  )
}

const applyImport = ({ node, scope }: EvalInput): Scope => {
  if (node["importKind"] === "type") return scope
  const source = sourceOf(node)
  const fromAuth = isAuthTableModule(source)
  const table = importTableFor(source)
  return A.reduce(nodes(node["specifiers"]), scope, (next, specifier) => {
    if (specifier["importKind"] === "type") return next
    return identifierName(specifier["local"]).pipe(
      O.match({
        onNone: () => next,
        onSome: (name) => updateScope({ scope: next, name, binding: specifierBinding({ fromAuth, table, specifier }) })
      })
    )
  })
}

const declaratorBinding = (input: { readonly init: unknown; readonly scope: Scope }): O.Option<Binding> =>
  resolveExpression({ value: input.init, scope: input.scope }).pipe(
    O.filter((binding) =>
      Binding.$is("Text")(binding) ? A.isReadonlyArrayEmpty(sqlWriteMatches(binding.value)) : true
    )
  )

const applyNamespaceProperty = (input: { readonly scope: Scope; readonly property: Node }): Scope => {
  if (input.property.type !== syntaxNodeTypes.Property) {
    return shadowValues({ scope: input.scope, values: [input.property] })
  }
  const local = identifierName(bare(input.property["value"]))
  if (O.isNone(local)) return shadowValues({ scope: input.scope, values: [input.property["value"]] })
  const binding = propertyName(input.property).pipe(O.flatMap((key) => HashMap.get(namespaceMemberBindings, key)))
  return updateScope({ scope: input.scope, name: local.value, binding })
}

const applyDeclarator = (input: { readonly scope: Scope; readonly declarator: Node }): Scope => {
  const id = bare(input.declarator["id"])
  if (!isNode(id)) return input.scope
  const init = input.declarator["init"]
  if (id.type === syntaxNodeTypes.Identifier) {
    return identifierName(id).pipe(
      O.match({
        onNone: () => input.scope,
        onSome: (name) =>
          updateScope({ scope: input.scope, name, binding: declaratorBinding({ init, scope: input.scope }) })
      })
    )
  }
  const fromNamespace = resolveExpression({ value: init, scope: input.scope }).pipe(O.exists(Binding.$is("Namespace")))
  if (id.type === "ObjectPattern" && fromNamespace) {
    return A.reduce(nodes(id["properties"]), input.scope, (scope, property) =>
      applyNamespaceProperty({ scope, property })
    )
  }
  return shadowValues({ scope: input.scope, values: [id] })
}

const shadowNodeId = ({ node, scope }: EvalInput): Scope => shadowValues({ scope, values: [node["id"]] })

const applyVarDecl = ({ node, scope }: EvalInput): Scope =>
  A.reduce(nodes(node["declarations"]), scope, (next, declarator) => applyDeclarator({ scope: next, declarator }))

const declarationHandlers: Record<string, (input: EvalInput) => Scope> = {
  ImportDeclaration: applyImport,
  VariableDeclaration: applyVarDecl,
  FunctionDeclaration: shadowNodeId,
  ClassDeclaration: shadowNodeId,
  TSEnumDeclaration: shadowNodeId,
  TSModuleDeclaration: shadowNodeId
}

const applyStatement = (input: { readonly scope: Scope; readonly statement: Node }): Scope => {
  const target = typeIs(input.statement, ["ExportNamedDeclaration", "ExportDefaultDeclaration"])
    ? bareNode(input.statement["declaration"])
    : O.some(input.statement)
  return target.pipe(
    O.flatMap((node) =>
      R.get(declarationHandlers, node.type).pipe(O.map((apply) => apply({ node, scope: input.scope })))
    ),
    O.getOrElse(() => input.scope)
  )
}

const enterBlock = ({ node, scope }: EvalInput): Scope =>
  A.reduce(nodes(node["body"]), scope, (next, statement) => applyStatement({ scope: next, statement }))

const enterFunction = ({ node, scope }: EvalInput): Scope => {
  const own: ReadonlyArray<unknown> = node.type === "FunctionExpression" ? [node["id"]] : []
  return shadowValues({ scope, values: A.appendAll(own, nodes(node["params"])) })
}

const enterForLoop = ({ node, scope }: EvalInput): Scope =>
  isNode(node["left"]) && node["left"].type === "VariableDeclaration"
    ? shadowValues({ scope, values: A.map(nodes(node["left"]["declarations"]), (d) => d["id"]) })
    : scope

const scopeHandlers: Record<string, (input: EvalInput) => Scope> = {
  Program: enterBlock,
  BlockStatement: enterBlock,
  StaticBlock: enterBlock,
  TSModuleBlock: enterBlock,
  FunctionDeclaration: enterFunction,
  FunctionExpression: enterFunction,
  ArrowFunctionExpression: enterFunction,
  CatchClause: ({ node, scope }) => shadowValues({ scope, values: [node["param"]] }),
  ForStatement: ({ node, scope }) =>
    isNode(node["init"]) ? applyStatement({ scope, statement: node["init"] }) : scope,
  ForInStatement: enterForLoop,
  ForOfStatement: enterForLoop
}

interface WriteSite {
  readonly offset: number
  readonly deleted: O.Option<string>
}
const drizzleWriteAt = ({ node, scope }: EvalInput): ReadonlyArray<WriteSite> => {
  const callee = bare(node["callee"])
  if (!isNode(callee) || callee.type !== "MemberExpression") return []
  if (!memberProperty(callee).pipe(O.exists((method) => HashSet.has(drizzleWriteMethods, method)))) return []
  const target = A.head(nodes(node["arguments"])).pipe(
    O.flatMap((arg) => resolveExpression({ value: arg, scope })),
    O.filter(Binding.$is("Table"))
  )
  return O.isSome(target)
    ? [
        {
          offset: node.start,
          deleted: memberProperty(callee).pipe(
            O.filter((method) => method === "delete"),
            O.map(() => target.value.table)
          )
        }
      ]
    : []
}

const isSqlStringContainer = (node: Node): boolean =>
  node.type === syntaxNodeTypes.Literal ||
  node.type === "TemplateLiteral" ||
  node.type === "TaggedTemplateExpression" ||
  (node.type === "BinaryExpression" && node["operator"] === "+")

const nestedChildrenOf = (input: { readonly node: Node; readonly evaluatedSql: boolean }): ReadonlyArray<Node> => {
  const { node, evaluatedSql } = input
  if (!evaluatedSql) return children(node)
  if (node.type === "TaggedTemplateExpression") {
    const tag = child(node, "tag").pipe(O.toArray)
    const exprs = child(node, "quasi").pipe(
      O.match({
        onNone: A.empty<Node>,
        onSome: (quasi) => nodes(quasi["expressions"])
      })
    )
    return A.appendAll(tag, exprs)
  }
  return node.type === "TemplateLiteral" ? nodes(node["expressions"]) : []
}

const sqlSite = ({ offset, statement }: { readonly offset: number; readonly statement: string }): WriteSite => {
  const deleted = Str.match(
    Str.toLowerCase(statement),
    /^delete\s+from\s+(?:only\s+)?(?:[^.]+\.)?["`\[]?(apikey|member|organization)["`\]]?$/
  ).pipe(O.flatMap((parts) => A.get(parts, 1)))
  return { offset, deleted }
}

const walkNode = ({ node, scope }: EvalInput): ReadonlyArray<WriteSite> => {
  const inside = R.get(scopeHandlers, node.type).pipe(
    O.match({
      onNone: () => scope,
      onSome: (enter) => enter({ node, scope })
    })
  )
  const drizzleOffsets = node.type === "CallExpression" ? drizzleWriteAt({ node, scope: inside }) : []
  const sqlText = isSqlStringContainer(node)
    ? resolveExpression({ value: node, scope: inside }).pipe(O.filter(Binding.$is("Text")))
    : O.none()
  const sqlOffsets = sqlText.pipe(
    O.match({
      onNone: A.empty<WriteSite>,
      onSome: ({ value }) =>
        A.map(sqlWriteMatches(value), (match) => sqlSite({ offset: node.start, statement: match[0] }))
    })
  )
  const nextChildren = nestedChildrenOf({ node, evaluatedSql: O.isSome(sqlText) })
  const childOffsets = A.flatMap(nextChildren, (next) => walkNode({ node: next, scope: inside }))
  return A.appendAll(A.appendAll(drizzleOffsets, sqlOffsets), childOffsets)
}

/**
 * The offsets of every Drizzle or raw SQL write to Better Auth's tables in a file's syntax tree.
 *
 * **Example** (Finding a Drizzle update on Better Auth's member table)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { authTableWritePlaces } from "./authTableWritesCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = 'import { member } from "./Member.table.ts"\ndb.update(member)'
 * const program = O.getOrThrow(parsedAs({ file: "fixture.ts", source }).program)
 * authTableWritePlaces(program)
 * // => [43]
 * ```
 *
 * @category getters
 */
export const authTableWritePlaces = (program: Node): ReadonlyArray<number> =>
  A.sort(
    A.map(walkNode({ node: program, scope: HashMap.empty() }), (site) => site.offset),
    Order.Number
  )

/** The departure exception counts each table once. Missing or extra places already fail
 * the listed law. When the total is right a duplicate or another operation also breaks
 * the table constraint, so report the offending place for that violation too.
 * @category getters
 */
export const departureWritePlaces = (program: Node): ReadonlyArray<number> => {
  const sites = walkNode({ node: program, scope: HashMap.empty() })
  const offsets = A.map(sites, (site) => site.offset)
  const required = ["apikey", "member", "organization"]
  if (sites.length !== required.length) return offsets
  const invalid = A.filter(sites, (site) =>
    O.match(site.deleted, {
      onNone: () => true,
      onSome: (table) =>
        !A.contains(required, table) || A.filter(sites, (other) => O.contains(other.deleted, table)).length !== 1
    })
  )
  return A.appendAll(
    offsets,
    A.map(invalid, (site) => site.offset)
  )
}
