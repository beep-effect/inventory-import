/**
 * What `process-exits:check` reads in one file, from its syntax tree: each place that ends the process itself or sets
 * the status it ends with. An expected failure reaches its status
 * through Effect instead: the typed failure carries `[Runtime.errorExitCode]` and `runMain`'s default teardown applies
 * it. The tree is read, not the text, so a program held in a string for a child process, a word in a comment and a doc
 * example are no place.
 *
 * **Details**
 *
 * The process is read through its bindings, scope by scope:
 *
 * - the global `process`, and `globalThis.process` or `global.process`, unless a declaration in an enclosing scope
 *   shadows the name;
 * - an import of `process` or `node:process`, default or namespace, under any name, and its `exit` imported by name
 *   under any name;
 * - `require("node:process")` and `await import("node:process")`, and a `const` that names any of these, or names its
 *   `exit` (`const quit = process.exit`, `const { exit } = process`).
 *
 * The places, each said at its start:
 *
 * - a read of the exit function off the process, `process.exit` or `process["exit"]`, called or handed on;
 * - the exit function taken by name (an import specifier or a destructured property), and each call of that name or
 *   its use as an argument;
 * - a write to `exitCode` on the process: an assignment of any operator, an assignment through a pattern, and `++` or
 *   `--`.
 *
 * What passes: a read of `process.exitCode`, a child process's own `exitCode`, an object of the same name declared in
 * scope, `process.kill` (a signal, such as the crash fixture's own `SIGKILL`) and every string.
 *
 * Not read, each passed as no place: a member computed from a value that is not a literal (`process[name]`), the
 * process handed to a function and used there under a parameter's name, and a write through `Reflect.set` or
 * `Object.assign`. None is written today.
 *
 * decision: 2026-12-05-process-exits-scope
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"
import { bare } from "./idiomsCode.ts"
import type { Node } from "./tryCode.ts"
import { children, identifierName, isNode, nodes, preorder, syntaxNodeTypes, textOf, typeIs } from "./tryCode.ts"

/**
 * What a name stands for, as far as the process exits law cares
 *
 * **Details**
 *
 * The process, its exit function, the global object, `require`, or anything else.
 */
const Meaning = LiteralKit(["Process", "Exit", "GlobalObject", "Require", "Other"]).pipe(
  $I.annotate("Meaning", { description: "What a name stands for, as far as the process exits law cares" })
)

type Meaning = typeof Meaning.Type

/** The names in reach at a place, each with what it stands for; a name not held is a global the law does not read. */
type Scope = HashMap.HashMap<string, Meaning>

/**
 * The module names the process is imported from.
 *
 * @category constants
 */
export const processModules: ReadonlyArray<string> = ["process", "node:process"]

/** What the globals stand for before any declaration shadows one. */
const globals: Scope = HashMap.make<ReadonlyArray<readonly [string, Meaning]>>(
  ["process", "Process"],
  ["globalThis", "GlobalObject"],
  ["global", "GlobalObject"],
  ["require", "Require"]
)

/** The text of a string literal or of a template literal with no expression. */
const literalText = (value: unknown): O.Option<string> => {
  const node = bare(value)
  return isNode(node) ? textOf(node) : O.none()
}

/** The name a member reads: `a.b` and `a["b"]` read `b`; a member computed from anything else reads no name. */
const propertyName = (member: Node): O.Option<string> =>
  member["computed"] === true ? literalText(member["property"]) : identifierName(member["property"])

/** The name a property of a pattern or an object takes: its key, written or as a literal. */
const keyName = (property: Node): O.Option<string> =>
  property["computed"] === true
    ? literalText(property["key"])
    : O.orElse(identifierName(property["key"]), () => literalText(property["key"]))

/** Whether a node is a module name the process is imported from. */
const isProcessModule = (value: unknown): boolean =>
  O.exists(literalText(value), (text) => A.contains(processModules, text))

/** What an expression stands for in `scope`. */
const meaningOf = (input: { readonly value: unknown; readonly scope: Scope }): Meaning => {
  const node = bare(input.value)
  if (!isNode(node)) return "Other"
  return Match.value(node.type).pipe(
    Match.when("Identifier", () =>
      identifierName(node).pipe(
        O.flatMap((name) => HashMap.get(input.scope, name)),
        O.getOrElse((): Meaning => "Other")
      )
    ),
    Match.when("MemberExpression", (): Meaning => {
      const owner = meaningOf({ value: node["object"], scope: input.scope })
      const name = O.getOrElse(propertyName(node), () => "")
      if (Meaning.is.GlobalObject(owner) && name === "process") return "Process"
      if (Meaning.is.Process(owner) && name === "exit") return "Exit"
      if (Meaning.is.Process(owner) && name === "default") return "Process"
      return "Other"
    }),
    Match.when("CallExpression", (): Meaning =>
      Meaning.is.Require(meaningOf({ value: node["callee"], scope: input.scope })) &&
      O.exists(A.head(nodes(node["arguments"])), isProcessModule)
        ? "Process"
        : "Other"
    ),
    Match.when("AwaitExpression", (): Meaning => {
      const argument = bare(node["argument"])
      return isNode(argument) && argument.type === "ImportExpression" && isProcessModule(argument["source"])
        ? "Process"
        : "Other"
    }),
    Match.orElse((): Meaning => "Other")
  )
}

/** Every name a binding pattern declares: `a`, `{ a, b: c }`, `[a, ...b]`, `a = 1`. */
const patternNames = (value: unknown): ReadonlyArray<string> => {
  const node = bare(value)
  if (!isNode(node)) return []
  return Match.value(node.type).pipe(
    Match.when("Identifier", () => A.fromOption(identifierName(node))),
    Match.when("ObjectPattern", () =>
      A.flatMap(nodes(node["properties"]), (property) =>
        patternNames(property.type === "RestElement" ? property["argument"] : property["value"])
      )
    ),
    Match.when("ArrayPattern", () => A.flatMap(nodes(node["elements"]), patternNames)),
    Match.when("RestElement", () => patternNames(node["argument"])),
    Match.when("AssignmentPattern", () => patternNames(node["left"])),
    Match.when("TSParameterProperty", () => patternNames(node["parameter"])),
    Match.orElse(() => [])
  )
}

/** The properties of an object pattern that take `exit` off the process: `const { exit, exit: quit } = process`. */
const exitProperties = (input: { readonly declarator: Node; readonly scope: Scope }): ReadonlyArray<Node> => {
  const id = bare(input.declarator["id"])
  return isNode(id) &&
    id.type === "ObjectPattern" &&
    Meaning.is.Process(meaningOf({ value: input.declarator["init"], scope: input.scope }))
    ? A.filter(
        nodes(id["properties"]),
        (property) => property.type === syntaxNodeTypes.Property && O.contains(keyName(property), "exit")
      )
    : []
}

/** What each name of one declarator stands for, read in `scope`. */
const declaratorMeanings = (input: {
  readonly declarator: Node
  readonly scope: Scope
}): ReadonlyArray<readonly [string, Meaning]> => {
  const id = bare(input.declarator["id"])
  if (isNode(id) && id.type === syntaxNodeTypes.Identifier)
    return identifierName(id).pipe(
      A.fromOption,
      A.map((name) => [name, meaningOf({ value: input.declarator["init"], scope: input.scope })] as const)
    )
  const exits = A.flatMap(exitProperties(input), (property) => patternNames(property["value"]))
  return A.map(patternNames(id), (name) => [name, A.contains(exits, name) ? "Exit" : "Other"] as const)
}

/** The names one import declaration binds, each with what it stands for; a type-only import binds no value. */
const importMeanings = (declaration: Node): ReadonlyArray<readonly [string, Meaning]> => {
  if (declaration["importKind"] === "type") return []
  const fromProcess = isProcessModule(declaration["source"])
  return A.flatMap(nodes(declaration["specifiers"]), (specifier) =>
    identifierName(specifier["local"]).pipe(
      A.fromOption,
      A.map((name): readonly [string, Meaning] => {
        if (!fromProcess || specifier["importKind"] === "type") return [name, "Other"]
        if (specifier.type !== "ImportSpecifier") return [name, "Process"]
        const imported = O.orElse(identifierName(specifier["imported"]), () => literalText(specifier["imported"]))
        if (O.contains(imported, "exit")) return [name, "Exit"]
        return [name, O.contains(imported, "default") ? "Process" : "Other"]
      })
    )
  )
}

/** Whether a declaration binds its names in its block: a function, a class, an enum, a namespace, a `let` or `const`. */
const isLexical = (declared: Node): boolean =>
  typeIs(declared, ["FunctionDeclaration", "ClassDeclaration", "TSEnumDeclaration", "TSModuleDeclaration"]) ||
  (declared.type === "VariableDeclaration" && declared["kind"] !== "var")

/** The declarations a statement makes in its own block: `let`, `const`, a function, a class, an enum, a namespace. */
const lexicalDeclarations = (statement: Node): ReadonlyArray<Node> => {
  const declared = typeIs(statement, ["ExportNamedDeclaration", "ExportDefaultDeclaration"])
    ? bare(statement["declaration"])
    : statement
  return isNode(declared) && isLexical(declared) ? [declared] : []
}

/** Whether a node opens a function's scope. */
const isFunctionNode = (node: Node): boolean =>
  typeIs(node, ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"])

/** Every `var` declaration under a node that belongs to its function: nested functions are not entered. */
const hoistedVars = (node: Node): ReadonlyArray<Node> =>
  A.flatMap(children(node), (child) =>
    isFunctionNode(child)
      ? []
      : A.appendAll(child.type === "VariableDeclaration" && child["kind"] === "var" ? [child] : [], hoistedVars(child))
  )

/** `scope` with the names of `declarations` added in order, each read in the scope the ones before it make. */
const declaring = (input: { readonly scope: Scope; readonly declarations: ReadonlyArray<Node> }): Scope =>
  A.reduce(input.declarations, input.scope, (scope, declaration) =>
    A.reduce(
      Match.value(declaration.type).pipe(
        Match.when("VariableDeclaration", () =>
          A.flatMap(nodes(declaration["declarations"]), (declarator) => declaratorMeanings({ declarator, scope }))
        ),
        Match.when("ImportDeclaration", () => importMeanings(declaration)),
        Match.orElse(() => A.map(patternNames(declaration["id"]), (name) => [name, "Other"] as const))
      ),
      scope,
      (next, [name, meaning]) => HashMap.set(next, name, meaning)
    )
  )

/** `scope` with each name of `values` added as standing for something the law does not read. */
const shadowing = (input: { readonly scope: Scope; readonly values: ReadonlyArray<unknown> }): Scope =>
  A.reduce(A.flatMap(input.values, patternNames), input.scope, (next, name) => HashMap.set(next, name, "Other"))

/** The statements of a block, a program or the cases of a `switch`. */
const blockStatements = (node: Node): ReadonlyArray<Node> =>
  node.type === "SwitchStatement"
    ? A.flatMap(nodes(node["cases"]), (part) => nodes(part["consequent"]))
    : nodes(node["body"])

/** The scope inside a node: the names it declares added to `scope`, or `scope` itself for a node that opens none. */
const scopeInside = (input: { readonly node: Node; readonly scope: Scope }): Scope => {
  const { node, scope } = input
  if (node.type === "Program") {
    const imports = A.filter(nodes(node["body"]), (statement) => statement.type === "ImportDeclaration")
    const lexical = A.flatMap(nodes(node["body"]), lexicalDeclarations)
    return declaring({ scope, declarations: [...imports, ...hoistedVars(node), ...lexical] })
  }
  if (isFunctionNode(node)) {
    const own = node.type === "FunctionExpression" ? [node["id"]] : []
    const withParameters = shadowing({ scope, values: [...own, ...nodes(node["params"])] })
    return declaring({ scope: withParameters, declarations: isNode(node["body"]) ? hoistedVars(node["body"]) : [] })
  }
  return Match.value(node.type).pipe(
    Match.whenOr("BlockStatement", "StaticBlock", "TSModuleBlock", "SwitchStatement", () =>
      declaring({ scope, declarations: A.flatMap(blockStatements(node), lexicalDeclarations) })
    ),
    Match.when("ForStatement", () =>
      declaring({ scope, declarations: A.flatMap(isNode(node["init"]) ? [node["init"]] : [], lexicalDeclarations) })
    ),
    Match.whenOr("ForInStatement", "ForOfStatement", () => {
      const left = node["left"]
      return isNode(left) && left.type === "VariableDeclaration" && left["kind"] !== "var"
        ? shadowing({ scope, values: A.map(nodes(left["declarations"]), (declarator) => declarator["id"]) })
        : scope
    }),
    Match.when("CatchClause", () => shadowing({ scope, values: [node["param"]] })),
    Match.when("ClassExpression", () => shadowing({ scope, values: [node["id"]] })),
    Match.orElse(() => scope)
  )
}

/** The members an assignment writes, through any pattern on its left. */
const writtenMembers = (value: unknown): ReadonlyArray<Node> => {
  const node = bare(value)
  if (!isNode(node)) return []
  return Match.value(node.type).pipe(
    Match.when("MemberExpression", () => [node]),
    Match.when("ObjectPattern", () =>
      A.flatMap(nodes(node["properties"]), (property) =>
        writtenMembers(property.type === "RestElement" ? property["argument"] : property["value"])
      )
    ),
    Match.when("ArrayPattern", () => A.flatMap(nodes(node["elements"]), writtenMembers)),
    Match.when("RestElement", () => writtenMembers(node["argument"])),
    Match.when("AssignmentPattern", () => writtenMembers(node["left"])),
    Match.orElse(() => [])
  )
}

/** The members of `written` that are the process's `exitCode`, each said at its start. */
const statusWrites = (input: { readonly written: ReadonlyArray<Node>; readonly scope: Scope }): ReadonlyArray<number> =>
  A.flatMap(input.written, (member) =>
    Meaning.is.Process(meaningOf({ value: member["object"], scope: input.scope })) &&
    O.contains(propertyName(member), "exitCode")
      ? [member.start]
      : []
  )

/** Whether a value is a name that stands for the exit function in `scope`. */
const isExitName = (input: { readonly value: unknown; readonly scope: Scope }): boolean => {
  const node = bare(input.value)
  return (
    isNode(node) &&
    node.type === syntaxNodeTypes.Identifier &&
    Meaning.is.Exit(meaningOf({ value: node, scope: input.scope }))
  )
}

/** The places one node makes in `scope`, not counting its children. */
const placesAt = (input: { readonly node: Node; readonly scope: Scope }): ReadonlyArray<number> => {
  const { node, scope } = input
  return Match.value(node.type).pipe(
    Match.when("MemberExpression", () => (Meaning.is.Exit(meaningOf({ value: node, scope })) ? [node.start] : [])),
    Match.whenOr("CallExpression", "NewExpression", () =>
      A.flatMap([node["callee"], ...nodes(node["arguments"])], (value) => {
        const named = bare(value)
        return isNode(named) && isExitName({ value: named, scope }) ? [named.start] : []
      })
    ),
    Match.when("AssignmentExpression", () => statusWrites({ written: writtenMembers(node["left"]), scope })),
    Match.when("UpdateExpression", () => statusWrites({ written: writtenMembers(node["argument"]), scope })),
    Match.whenOr("ForInStatement", "ForOfStatement", () =>
      statusWrites({ written: writtenMembers(node["left"]), scope })
    ),
    Match.when("VariableDeclarator", () =>
      A.map(exitProperties({ declarator: node, scope }), (property) => property.start)
    ),
    Match.when("ImportDeclaration", () =>
      A.flatMap(importMeanings(node), ([name, meaning]) =>
        Meaning.is.Exit(meaning)
          ? A.flatMap(nodes(node["specifiers"]), (specifier) =>
              O.contains(identifierName(specifier["local"]), name) ? [specifier.start] : []
            )
          : []
      )
    ),
    Match.orElse(() => [])
  )
}

/** The places under a node, read in the scope around it. */
const placesUnder = (input: { readonly node: Node; readonly scope: Scope }): ReadonlyArray<number> => {
  const inside = scopeInside(input)
  return A.appendAll(
    placesAt({ node: input.node, scope: input.scope }),
    A.flatMap(children(input.node), (child) => placesUnder({ node: child, scope: inside }))
  )
}

/**
 * Whether a node is a name or a text that says `exit` or `exitCode`. Every place needs one: a member or a pattern's
 * property has it as its key, and another name stands for the exit function only once such a key, or an import, gave
 * it that meaning.
 */
const saysExit = (node: Node): boolean =>
  identifierName(node).pipe(
    O.orElse(() => textOf(node)),
    O.exists((said) => said === "exit" || said === "exitCode")
  )

/**
 * The offsets of every place in a file's tree that ends the process itself or writes the status it ends with.
 *
 * **Details**
 *
 * Few files say `exit` or `exitCode` at all, so the scopes are read only in a tree that does. The tree is asked, not
 * the text: it holds each name as the program reads it, so one written with an escape is found too.
 *
 * **Example** (Finding a status written on an imported process)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { processExitPlaces } from "./processExitsCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = 'import proc from "node:process"\nproc.exitCode = 2\nconst read = proc.exitCode'
 * const program = O.getOrThrow(parsedAs({ file: "fixture.ts", source }).program)
 * processExitPlaces(program)
 * // => [32]
 * ```
 *
 * @category getters
 */
export const processExitPlaces = (program: Node): ReadonlyArray<number> =>
  Iterable.some(preorder([program], children), saysExit)
    ? A.sort(A.dedupe(placesUnder({ node: program, scope: globals })), Order.Number)
    : []
