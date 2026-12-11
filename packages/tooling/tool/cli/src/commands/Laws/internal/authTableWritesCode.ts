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
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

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
const drizzleTableCtors = HashSet.fromIterable(["sqliteTable", "pgTable"])
const schemaOptionExports = HashSet.fromIterable(["authAdapterOptions", "trialAdapterOptions", "authTables"])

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

interface Bindings {
  readonly tables: HashMap.HashMap<string, string>
  readonly namespaces: HashSet.HashSet<string>
  readonly aliasFns: HashSet.HashSet<string>
  readonly tableCtors: HashSet.HashSet<string>
  readonly strings: HashMap.HashMap<string, string>
}

const emptyBindings: Bindings = {
  tables: HashMap.empty(),
  namespaces: HashSet.empty(),
  aliasFns: HashSet.empty(),
  tableCtors: HashSet.empty(),
  strings: HashMap.empty()
}

const isAuthTableModule = (specifier: string): boolean =>
  Str.startsWith("@inventory/access-host/")(specifier) ||
  A.some(authTableModuleEndings, (ending) => Str.endsWith(ending)(specifier))

const dropBinding = (input: { readonly bindings: Bindings; readonly name: string }): Bindings => ({
  tables: HashMap.remove(input.bindings.tables, input.name),
  namespaces: HashSet.remove(input.bindings.namespaces, input.name),
  aliasFns: HashSet.remove(input.bindings.aliasFns, input.name),
  tableCtors: HashSet.remove(input.bindings.tableCtors, input.name),
  strings: HashMap.remove(input.bindings.strings, input.name)
})

const bindTable = (input: { readonly bindings: Bindings; readonly name: string; readonly table: string }): Bindings => {
  const cleaned = dropBinding({ bindings: input.bindings, name: input.name })
  return { ...cleaned, tables: HashMap.set(cleaned.tables, input.name, input.table) }
}

const bindNamespace = (input: { readonly bindings: Bindings; readonly name: string }): Bindings => {
  const cleaned = dropBinding({ bindings: input.bindings, name: input.name })
  return { ...cleaned, namespaces: HashSet.add(cleaned.namespaces, input.name) }
}

const bindString = (input: {
  readonly bindings: Bindings
  readonly name: string
  readonly value: string
}): Bindings => {
  const cleaned = dropBinding({ bindings: input.bindings, name: input.name })
  return { ...cleaned, strings: HashMap.set(cleaned.strings, input.name, input.value) }
}

const sqlWriteMatches = (rawSql: string): ReadonlyArray<RegExpExecArray> => {
  const normalized = pipe(rawSql, Str.replace(/\/\*[\s\S]*?\*\//g, " "), Str.replace(/--[^\n]*/g, " "))
  const pattern = new RegExp(sqlAuthWriteSource, "gi")
  return pipe(normalized, Str.matchAll(pattern), A.fromIterable)
}

const sqlWriteOffsets = (input: { readonly text: string; readonly at: number }): ReadonlyArray<number> => {
  const matches = sqlWriteMatches(input.text)
  return A.map(matches, () => input.at)
}

const quasiText = (quasi: Node): string => {
  const value = quasi["value"]
  if (!P.isObject(value)) return ""
  if (P.isString(value["cooked"])) return value["cooked"]
  return P.isString(value["raw"]) ? value["raw"] : ""
}

const isNamespaceExpr = (input: { readonly value: unknown; readonly bindings: Bindings }): boolean => {
  const node = bare(input.value)
  if (!isNode(node)) return false
  if (node.type === syntaxNodeTypes.Identifier) {
    return identifierName(node).pipe(O.exists((name) => HashSet.has(input.bindings.namespaces, name)))
  }
  if (node.type === "MemberExpression") {
    return (
      memberProperty(node).pipe(O.contains("schema")) &&
      isNamespaceExpr({ value: node["object"], bindings: input.bindings })
    )
  }
  return false
}

const resolveTableExpr = (input: { readonly value: unknown; readonly bindings: Bindings }): O.Option<string> => {
  const node = bare(input.value)
  if (!isNode(node)) return O.none()
  return Match.value(node.type).pipe(
    Match.when("Identifier", () =>
      identifierName(node).pipe(O.flatMap((name) => HashMap.get(input.bindings.tables, name)))
    ),
    Match.when("MemberExpression", () =>
      isNamespaceExpr({ value: node["object"], bindings: input.bindings })
        ? memberProperty(node).pipe(O.filter((name) => HashSet.has(protectedTables, name)))
        : O.none()
    ),
    Match.when("CallExpression", () => resolveTableCall({ call: node, bindings: input.bindings })),
    Match.orElse(O.none<string>)
  )
}

const resolveTableCall = (input: { readonly call: Node; readonly bindings: Bindings }): O.Option<string> => {
  const callee = bare(input.call["callee"])
  if (!isNode(callee)) return O.none()
  const args = nodes(input.call["arguments"])
  const firstArg = A.head(args)
  if (O.isNone(firstArg)) return O.none()
  const calleeName = identifierName(callee)
  if (calleeName.pipe(O.exists((name) => HashSet.has(input.bindings.aliasFns, name)))) {
    return resolveTableExpr({ value: firstArg.value, bindings: input.bindings })
  }
  if (calleeName.pipe(O.exists((name) => HashSet.has(input.bindings.tableCtors, name)))) {
    return textOf(firstArg.value).pipe(O.filter((name) => HashSet.has(protectedTables, name)))
  }
  return O.none()
}

const evalTemplateText = (input: { readonly template: Node; readonly bindings: Bindings }): string => {
  const quasis = nodes(input.template["quasis"])
  const expressions = nodes(input.template["expressions"])
  const parts = A.map(quasis, (quasi, index) => {
    const head = quasiText(quasi)
    const expr = A.get(expressions, index)
    if (O.isNone(expr)) return head
    const piece = resolveTableExpr({ value: expr.value, bindings: input.bindings }).pipe(
      O.orElse(() => evalSqlText({ value: expr.value, bindings: input.bindings })),
      O.getOrElse(() => " __expr__ ")
    )
    return `${head}${piece}`
  })
  return A.join(parts, "")
}

const evalSqlText = (input: { readonly value: unknown; readonly bindings: Bindings }): O.Option<string> => {
  const node = bare(input.value)
  if (!isNode(node)) return O.none()
  return Match.value(node.type).pipe(
    Match.when("Literal", () => textOf(node)),
    Match.when("Identifier", () =>
      identifierName(node).pipe(O.flatMap((name) => HashMap.get(input.bindings.strings, name)))
    ),
    Match.when("TemplateLiteral", () => O.some(evalTemplateText({ template: node, bindings: input.bindings }))),
    Match.when("TaggedTemplateExpression", () =>
      child(node, "quasi").pipe(O.map((quasi) => evalTemplateText({ template: quasi, bindings: input.bindings })))
    ),
    Match.when("BinaryExpression", () => {
      if (node["operator"] !== "+") return O.none()
      const left = evalSqlText({ value: node["left"], bindings: input.bindings })
      const right = evalSqlText({ value: node["right"], bindings: input.bindings })
      return O.isSome(left) && O.isSome(right) ? O.some(`${left.value}${right.value}`) : O.none()
    }),
    Match.orElse(O.none<string>)
  )
}

const propertyKey = (property: Node): O.Option<string> => {
  const literal = child(property, "key").pipe(O.flatMap(textOf))
  if (property["computed"] === true) return literal
  return identifierName(property["key"]).pipe(O.orElse(() => literal))
}

const collectBoundNames = (value: unknown): ReadonlyArray<string> => {
  const node = bare(value)
  if (!isNode(node)) return []
  return Match.value(node.type).pipe(
    Match.when("Identifier", () => identifierName(node).pipe(A.fromOption)),
    Match.when("ObjectPattern", () => {
      const properties = nodes(node["properties"])
      return A.flatMap(properties, (prop) =>
        collectBoundNames(prop.type === "RestElement" ? prop["argument"] : prop["value"])
      )
    }),
    Match.when("ArrayPattern", () => {
      const elements = nodes(node["elements"])
      return A.flatMap(elements, collectBoundNames)
    }),
    Match.when("RestElement", () => collectBoundNames(node["argument"])),
    Match.when("AssignmentPattern", () => collectBoundNames(node["left"])),
    Match.when("TSParameterProperty", () => collectBoundNames(node["parameter"])),
    Match.orElse(A.empty<string>)
  )
}

const shadowValues = (input: { readonly bindings: Bindings; readonly values: ReadonlyArray<unknown> }): Bindings => {
  const names = A.flatMap(input.values, collectBoundNames)
  return A.reduce(names, input.bindings, (bindings, name) => dropBinding({ bindings, name }))
}

const applyImport = (input: { readonly bindings: Bindings; readonly declaration: Node }): Bindings => {
  if (input.declaration["importKind"] === "type") return input.bindings
  const source = sourceOf(input.declaration)
  const fromAuthTables = isAuthTableModule(source)
  const fromDrizzle = Str.startsWith("drizzle-orm")(source)
  const specifiers = nodes(input.declaration["specifiers"])
  return A.reduce(specifiers, input.bindings, (bindings, specifier) => {
    const local = identifierName(specifier["local"])
    if (O.isNone(local) || specifier["importKind"] === "type") return bindings
    if (fromAuthTables && specifier.type === "ImportNamespaceSpecifier") {
      return bindNamespace({ bindings, name: local.value })
    }
    if (specifier.type !== "ImportSpecifier") return dropBinding({ bindings, name: local.value })
    const importedNode = child(specifier, "imported")
    const imported = specifierName(importedNode)
    if (fromAuthTables && HashSet.has(protectedTables, imported)) {
      return bindTable({ bindings, name: local.value, table: imported })
    }
    if (fromAuthTables && HashSet.has(schemaOptionExports, imported)) {
      return bindNamespace({ bindings, name: local.value })
    }
    if (fromDrizzle && imported === "alias") {
      return { ...dropBinding({ bindings, name: local.value }), aliasFns: HashSet.add(bindings.aliasFns, local.value) }
    }
    if (fromDrizzle && HashSet.has(drizzleTableCtors, imported)) {
      return {
        ...dropBinding({ bindings, name: local.value }),
        tableCtors: HashSet.add(bindings.tableCtors, local.value)
      }
    }
    return dropBinding({ bindings, name: local.value })
  })
}

const applyDeclarator = (input: { readonly bindings: Bindings; readonly declarator: Node }): Bindings => {
  const id = bare(input.declarator["id"])
  const init = input.declarator["init"]
  if (!isNode(id)) return input.bindings
  if (id.type === syntaxNodeTypes.Identifier) {
    const name = identifierName(id)
    if (O.isNone(name)) return input.bindings
    const table = resolveTableExpr({ value: init, bindings: input.bindings })
    if (O.isSome(table)) return bindTable({ bindings: input.bindings, name: name.value, table: table.value })
    if (isNamespaceExpr({ value: init, bindings: input.bindings })) {
      return bindNamespace({ bindings: input.bindings, name: name.value })
    }
    const text = evalSqlText({ value: init, bindings: input.bindings })
    if (O.isSome(text) && pipe(text.value, sqlWriteMatches, A.isReadonlyArrayEmpty)) {
      return bindString({ bindings: input.bindings, name: name.value, value: text.value })
    }
    return dropBinding({ bindings: input.bindings, name: name.value })
  }
  if (id.type === "ObjectPattern" && isNamespaceExpr({ value: init, bindings: input.bindings })) {
    const properties = nodes(id["properties"])
    return A.reduce(properties, input.bindings, (bindings, prop) => {
      if (prop.type !== syntaxNodeTypes.Property) return shadowValues({ bindings, values: [prop] })
      const key = propertyKey(prop)
      const local = identifierName(bare(prop["value"]))
      if (O.isSome(key) && O.isSome(local) && HashSet.has(protectedTables, key.value)) {
        return bindTable({ bindings, name: local.value, table: key.value })
      }
      if (O.isSome(key) && O.isSome(local) && key.value === "schema") {
        return bindNamespace({ bindings, name: local.value })
      }
      return shadowValues({ bindings, values: [prop["value"]] })
    })
  }
  return shadowValues({ bindings: input.bindings, values: [id] })
}

const applyStatement = (input: { readonly bindings: Bindings; readonly statement: Node }): Bindings => {
  const unwrapped = typeIs(input.statement, ["ExportNamedDeclaration", "ExportDefaultDeclaration"])
    ? bare(input.statement["declaration"])
    : input.statement
  if (!isNode(unwrapped)) return input.bindings
  if (unwrapped.type === "ImportDeclaration") return applyImport({ bindings: input.bindings, declaration: unwrapped })
  if (unwrapped.type === "VariableDeclaration") {
    const declarators = nodes(unwrapped["declarations"])
    return A.reduce(declarators, input.bindings, (bindings, declarator) => applyDeclarator({ bindings, declarator }))
  }
  if (typeIs(unwrapped, ["FunctionDeclaration", "ClassDeclaration", "TSEnumDeclaration", "TSModuleDeclaration"])) {
    return shadowValues({ bindings: input.bindings, values: [unwrapped["id"]] })
  }
  return input.bindings
}

const bindingsInScope = (input: { readonly node: Node; readonly bindings: Bindings }): Bindings => {
  const { node, bindings } = input
  if (typeIs(node, ["Program", "BlockStatement", "StaticBlock", "TSModuleBlock"])) {
    const body = nodes(node["body"])
    return A.reduce(body, bindings, (next, statement) => applyStatement({ bindings: next, statement }))
  }
  if (typeIs(node, ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"])) {
    const own = node.type === "FunctionExpression" ? [node["id"]] : []
    const params = nodes(node["params"])
    return shadowValues({ bindings, values: [...own, ...params] })
  }
  if (node.type === "CatchClause") return shadowValues({ bindings, values: [node["param"]] })
  if (node.type === "ForStatement" && isNode(node["init"])) {
    return applyStatement({ bindings, statement: node["init"] })
  }
  if (typeIs(node, ["ForInStatement", "ForOfStatement"]) && isNode(node["left"])) {
    const declarations = nodes(node["left"]["declarations"])
    return node["left"].type === "VariableDeclaration"
      ? shadowValues({ bindings, values: A.map(declarations, (d) => d["id"]) })
      : bindings
  }
  return bindings
}

const drizzleWriteAt = (input: { readonly call: Node; readonly bindings: Bindings }): ReadonlyArray<number> => {
  const callee = bare(input.call["callee"])
  if (!isNode(callee) || callee.type !== "MemberExpression") return []
  if (!memberProperty(callee).pipe(O.exists((method) => HashSet.has(drizzleWriteMethods, method)))) return []
  const args = nodes(input.call["arguments"])
  const target = A.head(args).pipe(O.flatMap((arg) => resolveTableExpr({ value: arg, bindings: input.bindings })))
  return O.isSome(target) ? [input.call.start] : []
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
  if (node.type === "TemplateLiteral") return nodes(node["expressions"])
  if (node.type === "BinaryExpression") return []
  return []
}

const walkNode = (input: { readonly node: Node; readonly bindings: Bindings }): ReadonlyArray<number> => {
  const { node, bindings } = input
  const inside = bindingsInScope({ node, bindings })
  const drizzleOffsets = node.type === "CallExpression" ? drizzleWriteAt({ call: node, bindings: inside }) : []
  const sqlText = isSqlStringContainer(node) ? evalSqlText({ value: node, bindings: inside }) : O.none()
  const sqlOffsets = sqlText.pipe(
    O.match({
      onNone: A.empty<number>,
      onSome: (text) => sqlWriteOffsets({ text, at: node.start })
    })
  )
  const nextChildren = nestedChildrenOf({ node, evaluatedSql: O.isSome(sqlText) })
  const childOffsets = A.flatMap(nextChildren, (next) => walkNode({ node: next, bindings: inside }))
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
export const authTableWritePlaces = (program: Node): ReadonlyArray<number> => {
  const offsets = walkNode({ node: program, bindings: emptyBindings })
  return A.sort(offsets, Order.Number)
}
