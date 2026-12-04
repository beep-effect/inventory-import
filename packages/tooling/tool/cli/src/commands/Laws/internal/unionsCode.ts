/**
 * What the law for unions (`Unions.check.ts`) reads in one file, from its syntax tree (SF-6; goals/schema-and-unions,
 * step 3). Three forms, each a place at its line:
 *
 * - `Switch`: a `switch` statement, but one on a `_tag`, which `tags:check` refuses already. A union's `.match`,
 *   or a `LiteralKit`'s, says each case and is checked for all of them. Where every case but `default` tests a word, the
 *   file hands back those words and the law keeps the switch only when a schema of some file it reads declares one of
 *   them, as it keeps a compare. Parser cases that coincide with a schema member count too (explorations/ideal-architecture/decisions/2026-12-02-a-switch-counts-only-declared-words.md;
 *   the census's C03). A switch with any other case (a number, a name) is a place whatever its words.
 * - `Compare`: a discriminator compared by hand with a word: `x.kind === "a"` or `!==` (`==` and `!=` too, and `x?.kind`),
 *   for a property named `kind`, `type`, `status`, `state`, `mode`, `variant`, `step` or `outcome`, against a string
 *   or a template with no `${}`, on either side. The file hands back each with its word, and the words its own schemas
 *   declare as members (`LiteralKit([...])`, `S.Literal`, `S.Literals`, `S.tag`, `S.TaggedStruct`'s tag); the law keeps
 *   a compare only when a schema of some file it reads declares the word. Parser readers use ESTree constants where a node type
 *   has the same spelling as a domain member (PLAN.md, step 3).
 * - `Union`: an `S.Union([...])` with a struct or class member that no `S.toTaggedUnion` closes. A member is a struct
 *   or a class when it is written as one there (`S.Struct`, `S.TaggedStruct`, `S.Class`, `S.TaggedClass`,
 *   `S.ErrorClass`, `S.TaggedErrorClass`, each with its `.pipe(…)`), or a name the file declares as one (a class, or a
 *   constant built by one of those). A union is closed when it is the value a `.pipe(…)` holding `S.toTaggedUnion(…)`
 *   is called on, or is handed to `S.toTaggedUnion(tag)(…)`.
 *
 * What it does not see, each passed as no place:
 *
 * - A discriminator read into a name first (`const { kind } = x; kind === "a"`), or compared through a call
 *   (`A.contains(["a"], x.kind)`).
 * - A member imported from another file: whether it is a struct is in that file, so `S.Union([Imported, Other])` is
 *   no place unless one member is written or declared here as a struct.
 * - A union closed in a later statement (`const U = S.Union([...]); const T = U.pipe(S.toTaggedUnion("kind"))`): the
 *   first statement is the place.
 * - `S` under another name (`Schema.Union`): `imports:check` refuses that name, so its place is refused there.
 *
 * The file is read the way the `try` law reads one (`tryCode.ts`): refused at the place being read when the scan before
 * parsing or the parser cannot read it, never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Stopped } from "./budget.ts"
import { Unread, unreadable } from "./budget.ts"
import { bare } from "./idiomsCode.ts"
import { linesOf } from "./lines.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { isNode, nodes, parsedAs, syntaxNodeTypes } from "./tryCode.ts"

const $I = $RepoCliId.create("commands/Laws/internal/unionsCode")

/**
 * Which form a place has: a `switch`, a discriminator compared by hand, or a union of structs left open.
 *
 * @category schemas
 */
export const UnionsForm = LiteralKit(["Switch", "Compare", "Union"]).pipe(
  $I.annoteSchema("UnionsForm", {
    description: "A switch statement, a discriminator compared by hand, or an S.Union of structs with no toTaggedUnion"
  })
)

/**
 * The decoded value of `UnionsForm`.
 *
 * @category models
 */
export type UnionsForm = typeof UnionsForm.Type

/**
 * The encoded value of `UnionsForm`, written out.
 *
 * @category models
 */
export declare namespace UnionsForm {
  export type Encoded = "Switch" | "Compare" | "Union"
}

/** One place: its line, from 1, and its form. */
export interface UnionsPlace {
  readonly line: number
  readonly form: UnionsForm
  /**
   * The words the place rests on: a `Compare`'s word, or the words a `Switch`'s cases test when every case tests one.
   * Such a place is one only where a schema the law reads declares one of them; none, and it is a place as it stands.
   */
  readonly words: ReadonlyArray<string>
}

/** What reading one file gives: its places, or where and why the law stopped. */
export interface UnionsRead {
  /** Each place, in order of line; none when the law stopped. */
  readonly found: ReadonlyArray<UnionsPlace>
  /** The words this file's schemas declare as a member of a union or a `LiteralKit`, in order, each once. */
  readonly declared: ReadonlyArray<string>
  /** Where the law stopped reading and why (`budget.ts`): then nothing else of the file is said. */
  readonly unread: O.Option<{ readonly line: number; readonly unread: Unread }>
}

/** The property names a discriminator goes by (SF-6). */
export const discriminators: ReadonlyArray<string> = [
  "kind",
  "type",
  "status",
  "state",
  "mode",
  "variant",
  "step",
  "outcome"
]

/** The schema calls that build a struct or a class. */
const structCalls: ReadonlyArray<string> = [
  "Struct",
  "TaggedStruct",
  "Class",
  "TaggedClass",
  "ErrorClass",
  "TaggedErrorClass"
]

const comparisons: ReadonlyArray<string> = ["===", "!==", "==", "!="]

const nameOf = (node: unknown): O.Option<string> =>
  isNode(node) &&
  (node.type === syntaxNodeTypes.Identifier || node.type === "IdentifierName") &&
  P.isString(node["name"])
    ? O.some(node["name"])
    : O.none()

/** A member read by name (`a.b`, not `a[b]`): its owner and the name read. */
const memberOf = (node: unknown): O.Option<{ readonly owner: unknown; readonly name: string }> => {
  const member = bare(node)
  return isNode(member) && member.type === "MemberExpression" && member["computed"] !== true
    ? O.map(nameOf(member["property"]), (name) => ({ owner: member["object"], name }))
    : O.none()
}

/** Whether a node is `S.<one of names>`. */
const isSchemaCall = (at: { readonly callee: unknown; readonly names: ReadonlyArray<string> }): boolean =>
  O.exists(
    memberOf(at.callee),
    ({ owner, name }) => A.contains(at.names, name) && O.exists(nameOf(bare(owner)), (o) => o === "S")
  )

/** A call node, with what is inside any `.pipe(…)` on it taken off: `S.Struct({}).pipe(x)` is `S.Struct({})`. */
const unpiped = (node: unknown): unknown => {
  const call = bare(node)
  if (!isNode(call) || call.type !== "CallExpression") return call
  return O.match(memberOf(call["callee"]), {
    onNone: () => call,
    onSome: ({ owner, name }) => (name === "pipe" || name === "annotate" ? unpiped(owner) : call)
  })
}

/** Whether a value is written as a struct or a class: `S.Struct({…})`, `S.Class<X>("X")({…})`, with any `.pipe`. */
const isStructWritten = (node: unknown): boolean => {
  const call = unpiped(node)
  if (!isNode(call)) return false
  if (call.type === "ClassExpression") return true
  if (call.type !== "CallExpression") return false
  // `S.Class<X>("X")({…})`: a call of the call that names the class.
  const callee = bare(call["callee"])
  return (
    isSchemaCall({ callee, names: structCalls }) ||
    (isNode(callee) && callee.type === "CallExpression" && isStructWritten(callee))
  )
}

/** The word a string, or a template with no `${}`, says. */
const wordOf = (node: unknown): O.Option<string> => {
  const value = bare(node)
  if (!isNode(value)) return O.none()
  if (value.type === syntaxNodeTypes.Literal) return O.liftPredicate(value["value"], P.isString)
  if (value.type !== "TemplateLiteral" || !A.isReadonlyArrayEmpty(nodes(value["expressions"]))) return O.none()
  return O.flatMap(A.head(nodes(value["quasis"])), (quasi) =>
    P.isObject(quasi["value"]) ? O.liftPredicate(quasi["value"]["cooked"], P.isString) : O.none()
  )
}

/** The calls whose words are a union's members: `S.Literal`, `S.Literals`, `S.tag` and `S.TaggedStruct`'s tag. */
const wordCalls: ReadonlyArray<string> = ["Literal", "Literals", "tag", "TaggedStruct"]

/** Whether a call is `LiteralKit(…)`. */
const isLiteralKit = (call: Node): boolean => O.exists(nameOf(bare(call["callee"])), (name) => name === "LiteralKit")

/**
 * The words a call declares as members: each string of `LiteralKit([...])`'s list, of `S.Literals([...])`, and the
 * string handed to `S.Literal`, `S.tag` or first to `S.TaggedStruct`.
 */
const declaredBy = (call: Node): ReadonlyArray<string> => {
  if (!isLiteralKit(call) && !isSchemaCall({ callee: call["callee"], names: wordCalls })) return []
  return A.flatMap(nodes(call["arguments"]), (argument) =>
    argument.type === "ArrayExpression"
      ? A.filterMap(nodes(argument["elements"]), (element) => Result.fromOption(wordOf(element), () => undefined))
      : A.fromOption(wordOf(argument))
  )
}

/** Whether a node reads a discriminator by name: `x.kind`, `x?.kind`. */
const isDiscriminator = (node: unknown): boolean =>
  O.exists(memberOf(node), ({ name }) => A.contains(discriminators, name))

/**
 * The words a `switch`'s cases test, when every case but `default` tests one; none when any case tests something else.
 *
 * @example caseWords(switch with `case "a":` and `case "b":`) // ["a", "b"]
 */
const caseWords = (node: Node): ReadonlyArray<string> => {
  const tests = A.filterMap(nodes(node["cases"]), (one) =>
    isNode(one["test"]) ? Result.succeed(one["test"]) : Result.failVoid
  )
  const words = A.getSomes(A.map(tests, wordOf))
  return A.length(words) === A.length(tests) ? words : A.empty<string>()
}

/** Whether a `switch` decides on a `_tag`, which `tags:check` holds. */
const onTag = (node: Node): boolean => O.exists(memberOf(node["discriminant"]), ({ name }) => name === "_tag")

const byLine: Order.Order<UnionsPlace> = Order.mapInput(Order.Number, (place: UnionsPlace) => place.line)

/**
 * Every place in `source` that tells a union's cases by hand or leaves a union of structs open, or where and why it was
 * not read.
 *
 * @example readUnions({ file: "src/a.ts", source: "if (x.kind === \"a\") {}" }).found // [{ line: 1, form: "Compare" }]
 */
export const readUnions = (input: { readonly file: string; readonly source: string }): UnionsRead => {
  const { file, source } = input
  const lineAt = linesOf(source)
  const unreadAt = (stopped: Stopped): UnionsRead => ({
    found: [],
    declared: [],
    unread: O.some({ line: lineAt(stopped.at), unread: stopped.unread })
  })
  // The scan before parsing answers at its own edge: a place it stopped, or nothing.
  const refused = O.fromUndefinedOr(unreadable(source))
  if (O.isSome(refused)) return unreadAt(refused.value)
  const whole = parsedAs({ file, source })
  if (O.isSome(whole.failed)) return unreadAt(whole.failed.value)
  if (O.isNone(whole.program)) return unreadAt({ at: 0, unread: Unread.cases.Unparsed.make({ message: "no program" }) })
  const all = nodesOf(whole.program.value)

  // The names this file declares as a struct or a class.
  const structNames: ReadonlyArray<string> = A.filterMap(all, (node) => {
    if (node.type === "ClassDeclaration") return Result.fromOption(nameOf(node["id"]), () => undefined)
    if (node.type === "VariableDeclarator" && isStructWritten(node["init"]))
      return Result.fromOption(nameOf(node["id"]), () => undefined)
    return Result.failVoid
  })
  const isStructMember = (node: unknown): boolean =>
    isStructWritten(node) || O.exists(nameOf(bare(node)), (name) => A.contains(structNames, name))

  // Where each union closed by `S.toTaggedUnion` starts and ends.
  const closed: ReadonlyArray<{ readonly start: number; readonly end: number }> = A.filterMap(all, (node) => {
    if (node.type !== "CallExpression") return Result.failVoid
    const callee = bare(node["callee"])
    // `S.toTaggedUnion(tag)(U)`
    if (
      isNode(callee) &&
      callee.type === "CallExpression" &&
      isSchemaCall({ callee: callee["callee"], names: ["toTaggedUnion"] })
    ) {
      return O.match(A.head(nodes(node["arguments"])), {
        onNone: () => Result.failVoid,
        onSome: (first) => {
          const union = bare(first)
          return isNode(union) ? Result.succeed({ start: union.start, end: union.end }) : Result.failVoid
        }
      })
    }
    // `U.pipe(…, S.toTaggedUnion(tag), …)`
    return O.match(memberOf(callee), {
      onNone: () => Result.failVoid,
      onSome: ({ owner, name }) => {
        const on = bare(owner)
        return name === "pipe" &&
          isNode(on) &&
          A.some(nodes(node["arguments"]), (argument) => {
            const step = bare(argument)
            return (
              isNode(step) &&
              step.type === "CallExpression" &&
              isSchemaCall({ callee: step["callee"], names: ["toTaggedUnion"] })
            )
          })
          ? Result.succeed({ start: on.start, end: on.end })
          : Result.failVoid
      }
    })
  })
  const isClosed = (node: Node) => A.some(closed, (range) => range.start === node.start && range.end === node.end)

  const found = A.filterMap(all, (node): Result.Result<UnionsPlace, void> => {
    if (node.type === "SwitchStatement" && !onTag(node))
      return Result.succeed({ line: lineAt(node.start), form: UnionsForm.Enum.Switch, words: caseWords(node) })
    if (
      node.type === "BinaryExpression" &&
      A.contains(comparisons, node["operator"]) &&
      ((isDiscriminator(node["left"]) && O.isSome(wordOf(node["right"]))) ||
        (isDiscriminator(node["right"]) && O.isSome(wordOf(node["left"]))))
    )
      return Result.succeed({
        line: lineAt(node.start),
        form: UnionsForm.Enum.Compare,
        words: A.fromOption(O.orElse(wordOf(node["right"]), () => wordOf(node["left"])))
      })
    if (
      node.type === "CallExpression" &&
      isSchemaCall({ callee: node["callee"], names: ["Union"] }) &&
      !isClosed(node)
    ) {
      const members = O.match(A.head(nodes(node["arguments"])), {
        onNone: () => A.empty<Node>(),
        onSome: (first) => (first.type === "ArrayExpression" ? nodes(first["elements"]) : A.empty<Node>())
      })
      // A primitive has no property to use as a tag. Imported schemas may still be structs.
      const candidates = A.filter(
        members,
        (member) =>
          !isSchemaCall({
            callee: member,
            names: ["String", "Number", "Boolean", "BigInt", "Symbol", "Null", "Undefined"]
          })
      )
      return candidates.length > 1 && A.some(candidates, isStructMember)
        ? Result.succeed({ line: lineAt(node.start), form: UnionsForm.Enum.Union, words: A.empty<string>() })
        : Result.failVoid
    }
    return Result.failVoid
  })
  const declared = A.sort(
    A.dedupe(
      A.flatMap(
        A.filter(all, (node) => node.type === "CallExpression"),
        declaredBy
      )
    ),
    Order.String
  )
  return { found: A.sort(found, byLine), declared, unread: O.none() }
}
