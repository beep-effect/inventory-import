/**
 * What the words law (`Words.check.ts`) reads in one file, from its syntax tree: the names its module declares at the
 * top, exported or not, that end `Words` or `Sentence` (explorations/module-taxonomy, 2026-11-29 "four smaller
 * conventions" and 2026-11-30 "the words law reads values only"). Each name is one place, at the line of its name:
 *
 * - A value named `...Words` is a table of constants, and sits in a `.data.ts` file. A table is an object literal or an
 *   array literal with no function in it, at any depth, through `as const`, `satisfies` or a type written on its name,
 *   or a schema's `make` given one object literal (`ReviewWords.make({})`, `defaultReviewWords`). A namespace's `make`
 *   (`Atom.make({ … })`, read from an `import * as X`) is no table: it is an atom, or another kind of value.
 *   Refused: a function named `...Words` (`function-words`: it builds a sentence, so it is `...Sentence`), wherever it
 *   is; a value named `...Words` that is no table (`value-words`: an atom, a schema, a decoder, a template, another
 *   value's name, or a name taken out of a destructured value, which the law cannot see is a table); and a table
 *   outside a `.data.ts` (`table-outside-data`).
 * - A function named `...Sentence` sits in a `.rules.ts` file (`sentence-outside-rules`). A function is a function
 *   declaration, an arrow, a function expression, `dual(…)`, or `Effect.fn(…)` / `Effect.fnUntraced(…)` (called or
 *   curried). A schema or a guard named `...Sentence` (`FormSentence`, `isFieldSentence = S.is(…)`) is no function by
 *   its syntax, and passes.
 *
 * Not read, each passed as no place: a type alias, an interface and a class (a schema class is a table's shape, and
 * passes wherever it is: `ReviewWords`, `SourceWords`); a name declared inside a function (a local `heldWords`, a
 * parameter); a re-export and an import (the place is where the value is declared); a property named `words`; a name
 * with `Words` or `Sentence` in its middle (`sourceWordsFor`, `rowsWord`); a `declare const`; an `enum`; and a
 * function's overload signatures (its body is the one place). The file's own name is not read either
 * (`internal/authWords.ts` is a file name, not a declaration).
 *
 * The file is read the way the other laws read one (`tryCode.ts`): refused at the place being read when the scan before
 * parsing or the parser cannot read it, never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Stopped } from "./budget.ts"
import { Unread, unreadable } from "./budget.ts"
import { bare, isNamed } from "./idiomsCode.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { child, isNode, nameOf, nodes, parsedAs } from "./tryCode.ts"

const $I = $RepoCliId.create("commands/Laws/internal/wordsCode")

/**
 * The kinds of place the law refuses: a function named `...Words`, a value named `...Words` that is no table, a table
 * named `...Words` outside a `.data.ts`, and a function named `...Sentence` outside a `.rules.ts`.
 *
 * @category schemas
 */
export const WordsKind = LiteralKit([
  "function-words",
  "value-words",
  "table-outside-data",
  "sentence-outside-rules"
]).pipe($I.annoteSchema("WordsKind", { description: "What a name ending Words or Sentence breaks" }))

/**
 * The decoded value of `WordsKind`.
 *
 * @category models
 */
export type WordsKind = typeof WordsKind.Type

/**
 * `WordsKind` as it is written.
 *
 * @category models
 */
export declare namespace WordsKind {
  export type Encoded = "function-words" | "value-words" | "table-outside-data" | "sentence-outside-rules"
}

/** One place: its line, from 1, the name declared there, and its kind. */
export interface WordsAt {
  readonly line: number
  readonly name: string
  readonly kind: WordsKind
}

/** What reading one file gives: the places, or where and why the law stopped. */
export interface WordsRead {
  /** The places, by line; none when the law stopped. */
  readonly found: ReadonlyArray<WordsAt>
  /** Where the law stopped reading and why (`budget.ts`): then nothing else of the file is said. */
  readonly unread: O.Option<{ readonly line: number; readonly unread: Unread }>
}

/** Whether a file is a `.data.ts`: where a table of words sits. */
export const isDataFile = (file: string): boolean => Str.endsWith(".data.ts")(file)

/** Whether a file is a `.rules.ts`: where a sentence builder sits. */
export const isRulesFile = (file: string): boolean => Str.endsWith(".rules.ts")(file)

/** A member's name after a dot, or "" for a computed member. */
const propertyName = (member: Node): string =>
  member["computed"] === true ? "" : O.match(child(member, "property"), { onNone: () => "", onSome: nameOf })

/** Whether a callee is `name` or `x.name`. */
const calls = (input: { readonly callee: unknown; readonly name: string }): boolean => {
  const callee = bare(input.callee)
  return (
    isNamed(callee, [input.name]) ||
    (isNode(callee) && callee.type === "MemberExpression" && propertyName(callee) === input.name)
  )
}

/** Whether a call is `Effect.fn(…)` or `Effect.fnUntraced(…)`, called or curried (`Effect.fn("name")(function* …)`). */
const callsEffectFn = (call: Node): boolean => {
  const callee = bare(call["callee"])
  if (!isNode(callee)) return false
  if (callee.type === "CallExpression") return callsEffectFn(callee)
  return (
    callee.type === "MemberExpression" &&
    isNamed(bare(callee["object"]), ["Effect"]) &&
    A.contains(["fn", "fnUntraced"], propertyName(callee))
  )
}

/**
 * Whether a value is a function by its syntax: an arrow, a function expression, `dual(…)`, or `Effect.fn(…)` and
 * `Effect.fnUntraced(…)`.
 *
 * @example isFunctionValue(arrow) // true
 */
export const isFunctionValue = (value: unknown): boolean => {
  const node = bare(value)
  if (!isNode(node)) return false
  if (node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression") return true
  return node.type === "CallExpression" && (calls({ callee: node["callee"], name: "dual" }) || callsEffectFn(node))
}

/** Whether a literal holds constants only: no function, no method, no getter or setter, at any depth. */
const holdsConstants = (value: unknown): boolean => {
  const node = bare(value)
  if (!isNode(node)) return true
  if (isFunctionValue(node)) return false
  if (node.type === "ObjectExpression")
    return A.every(nodes(node["properties"]), (property) =>
      property.type === "Property"
        ? property["method"] !== true && property["kind"] === "init" && holdsConstants(property["value"])
        : holdsConstants(property["argument"])
    )
  if (node.type === "ArrayExpression") return A.every(nodes(node["elements"]), holdsConstants)
  return true
}

/** The names a module imports whole (`import * as Atom from …`): a `make` of one of them is no schema's. */
const namespacesOf = (body: ReadonlyArray<Node>): ReadonlyArray<string> =>
  A.flatMap(body, (statement) =>
    statement.type === "ImportDeclaration"
      ? A.flatMap(nodes(statement["specifiers"]), (specifier) =>
          specifier.type === "ImportNamespaceSpecifier"
            ? O.match(child(specifier, "local"), { onNone: () => [], onSome: (local) => [nameOf(local)] })
            : []
        )
      : []
  )

/**
 * Whether a value is a table of constants: an object or an array literal with no function in it, or a schema's `make`
 * given one object literal; never a namespace's `make` (`Atom.make`).
 */
const isTable = (input: { readonly value: unknown; readonly namespaces: ReadonlyArray<string> }): boolean => {
  const node = bare(input.value)
  if (!isNode(node)) return false
  if (node.type === "ObjectExpression" || node.type === "ArrayExpression") return holdsConstants(node)
  if (node.type !== "CallExpression") return false
  const callee = bare(node["callee"])
  const args = nodes(node["arguments"])
  return (
    isNode(callee) &&
    callee.type === "MemberExpression" &&
    propertyName(callee) === "make" &&
    O.exists(O.liftPredicate(bare(callee["object"]), isNode), (made) => {
      const name = made.type === "Identifier" ? nameOf(made) : ""
      return Str.isNonEmpty(name) && !A.contains(input.namespaces, name)
    }) &&
    A.length(args) === 1 &&
    A.every(args, (arg) => {
      const given = bare(arg)
      return isNode(given) && given.type === "ObjectExpression" && holdsConstants(given)
    })
  )
}

/** The names a destructuring binds, each with where its name starts. */
const boundIn = (pattern: unknown): ReadonlyArray<{ readonly name: string; readonly start: number }> => {
  if (!isNode(pattern)) return []
  switch (pattern.type) {
    case "Identifier":
      return [{ name: nameOf(pattern), start: pattern.start }]
    case "ObjectPattern":
      return A.flatMap(nodes(pattern["properties"]), (property) =>
        property.type === "RestElement" ? boundIn(property["argument"]) : boundIn(property["value"])
      )
    case "ArrayPattern":
      return A.flatMap(nodes(pattern["elements"]), boundIn)
    case "AssignmentPattern":
      return boundIn(pattern["left"])
    case "RestElement":
      return boundIn(pattern["argument"])
    default:
      return []
  }
}

/** What a declared name holds, as the law reads it: a function, a table of constants, or any other value. */
const DeclaredValue = LiteralKit(["function", "table", "other"])
type DeclaredValue = typeof DeclaredValue.Type

/** What one name breaks, given what it holds, or none when it passes. */
const kindOf = (input: {
  readonly file: string
  readonly name: string
  readonly value: DeclaredValue
}): O.Option<WordsKind> => {
  const { file, name, value } = input
  if (Str.endsWith("Words")(name))
    return DeclaredValue.match(value, {
      function: (): O.Option<WordsKind> => O.some("function-words"),
      other: (): O.Option<WordsKind> => O.some("value-words"),
      table: (): O.Option<WordsKind> => (isDataFile(file) ? O.none() : O.some("table-outside-data"))
    })
  return Str.endsWith("Sentence")(name) && DeclaredValue.is.function(value) && !isRulesFile(file)
    ? O.some("sentence-outside-rules")
    : O.none()
}

/** The declaration a top-level statement holds: an export's declaration, or the statement itself. */
const heldBy = (statement: Node): O.Option<Node> =>
  statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
    ? child(statement, "declaration")
    : O.some(statement)

/** A place before its line is known: where its name starts, the name and its kind. */
interface Placed {
  readonly start: number
  readonly name: string
  readonly kind: WordsKind
}

/** The places one top-level declaration holds. */
const placesOf =
  (at: { readonly file: string; readonly namespaces: ReadonlyArray<string> }) =>
  (declaration: Node): ReadonlyArray<Placed> => {
    const placed = (named: {
      readonly name: string
      readonly start: number
      readonly value: DeclaredValue
    }): ReadonlyArray<Placed> =>
      O.match(kindOf({ file: at.file, name: named.name, value: named.value }), {
        onNone: (): ReadonlyArray<Placed> => [],
        onSome: (kind) => [{ start: named.start, name: named.name, kind }]
      })
    if (declaration.type === "FunctionDeclaration")
      return O.match(child(declaration, "id"), {
        onNone: () => [],
        onSome: (id) => placed({ name: nameOf(id), start: id.start, value: "function" })
      })
    if (declaration.type !== "VariableDeclaration" || declaration["declare"] === true) return []
    return A.flatMap(nodes(declaration["declarations"]), (declarator) => {
      const id = child(declarator, "id")
      if (O.isNone(id)) return []
      const init = declarator["init"]
      if (id.value.type === "Identifier")
        return placed({
          name: nameOf(id.value),
          start: id.value.start,
          value: isFunctionValue(init)
            ? "function"
            : isTable({ value: init, namespaces: at.namespaces })
              ? "table"
              : "other"
        })
      // A name taken out of a destructured value: the law cannot see what it holds.
      return A.flatMap(boundIn(id.value), ({ name, start }) => placed({ name, start, value: "other" }))
    })
  }

const byLine: Order.Order<WordsAt> = Order.mapInput(Order.Number, (found: WordsAt) => found.line)

/**
 * Every place in a module's tree: each name it declares at the top that ends `Words` or `Sentence` and breaks the
 * rule, in the order of their lines.
 *
 * @example wordsOf({ file: "a.screen.tsx", program, source: "const aWords = { a: 'A' }" }) // [{ line: 1, name: "aWords", kind: "table-outside-data" }]
 */
export const wordsOf = (input: {
  readonly file: string
  readonly program: Node
  readonly source: string
}): ReadonlyArray<WordsAt> => {
  const body = nodes(input.program["body"])
  const lineAt = linesOf(input.source)
  const places = A.flatMap(
    A.getSomes(A.map(body, heldBy)),
    placesOf({ file: input.file, namespaces: namespacesOf(body) })
  )
  return A.sort(
    A.map(places, ({ kind, name, start }) => ({ line: lineAt(start), name, kind })),
    byLine
  )
}

/**
 * Every place in `source` that breaks the words rule, or where and why it was not read.
 *
 * @example readWords({ file: "a.rules.ts", source: "export const aWords = (n: number) => `${n}`" }).found // [{ line: 1, name: "aWords", kind: "function-words" }]
 */
export const readWords = (input: { readonly file: string; readonly source: string }): WordsRead => {
  const { file, source } = input
  const lineAt = linesOf(source)
  const unreadAt = (stopped: Stopped): WordsRead => ({
    found: [],
    unread: O.some({ line: lineAt(stopped.at), unread: stopped.unread })
  })
  // The scan before parsing answers at its own edge: a place it stopped, or nothing.
  const refused = O.fromUndefinedOr(unreadable(source))
  if (O.isSome(refused)) return unreadAt(refused.value)
  const whole = parsedAs({ file, source })
  if (O.isSome(whole.failed)) return unreadAt(whole.failed.value)
  if (O.isNone(whole.program)) return unreadAt({ at: 0, unread: Unread.cases.Unparsed.make({ message: "no program" }) })
  return { found: wordsOf({ file, program: whole.program.value, source }), unread: O.none() }
}
