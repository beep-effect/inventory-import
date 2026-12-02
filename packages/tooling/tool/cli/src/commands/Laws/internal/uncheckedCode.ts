/**
 * What the law for unchecked values (`Unchecked.check.ts`) reads in one file, from its syntax tree: each property
 * named `disableChecks` in an object literal (`X.make({ … }, { disableChecks: true })`, whatever its value), but one
 * inside a schema's decode. That is the value of a property named `decode` in an object literal handed to a call of
 * `SchemaTransformation`'s (`SchemaTransformation.transform({ decode: … })`), or to `S.decodeTo` or `S.decode`
 * (`S.decodeTo(To, { decode: SchemaGetter.transform(…), encode: … })`): there the value was just decoded by the
 * schema the transformation starts from (Benjamin, 2026-12-01, "inside a schema's decode"). The tree is read, not the
 * text, so the word in a comment or a string is no place.
 *
 * What it does not see, each passed as no place:
 *
 * - An options object built elsewhere and handed on (`const unchecked = { disableChecks: true }; X.make(v,
 *   unchecked)`): the property is seen where the object is written, so the place is that line.
 * - A property whose name is computed (`{ ["disable" + "Checks"]: true }`) or spread from another object.
 * - A decode reached by another name (`SchemaTransformation` or `S` under another name, such as `Schema.decodeTo`):
 *   `imports:check` refuses both names, so its place is refused here and the import there.
 * - A `decode` written as a function declared elsewhere and named in the object (`{ decode: toItem }`): only what is
 *   written inside the object's `decode` is in a decode; the function's own body is a place.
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

import type { Stopped } from "./budget.ts"
import { Unread, unreadable } from "./budget.ts"
import { bare } from "./idiomsCode.ts"
import { linesOf } from "./lines.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { isNode, nodes, parsedAs } from "./tryCode.ts"

/** What reading one file gives: the lines of its places, or where and why the law stopped. */
export interface UncheckedRead {
  /** The lines, from 1, of each place, in order; none when the law stopped. */
  readonly found: ReadonlyArray<number>
  /** Where the law stopped reading and why (`budget.ts`): then nothing else of the file is said. */
  readonly unread: O.Option<{ readonly line: number; readonly unread: Unread }>
}

const nameOf = (node: unknown): O.Option<string> =>
  isNode(node) && (node.type === "Identifier" || node.type === "IdentifierName") && P.isString(node["name"])
    ? O.some(node["name"])
    : O.none()

/** A property's key: a name, or a string written as the key (`{ "decode": … }`); none when computed. */
const keyOf = (property: Node): O.Option<string> => {
  if (property["computed"] === true) return O.none()
  const key = property["key"]
  return isNode(key) && key.type === "Literal" && P.isString(key["value"]) ? O.some(key["value"]) : nameOf(key)
}

/** Whether a node is an object literal's property with this key. */
const isPropertyNamed = (input: { readonly node: Node; readonly key: string }): boolean =>
  input.node.type === "Property" && O.exists(keyOf(input.node), (name) => name === input.key)

/** Whether a call decodes through a schema: any of `SchemaTransformation`'s, `S.decodeTo` or `S.decode`. */
const isDecodeCall = (call: Node): boolean => {
  const callee = bare(call["callee"])
  if (!isNode(callee) || callee.type !== "MemberExpression" || callee["computed"] === true) return false
  const owner = nameOf(bare(callee["object"]))
  const member = nameOf(callee["property"])
  return (
    O.exists(owner, (name) => name === "SchemaTransformation") ||
    (O.exists(owner, (name) => name === "S") && O.exists(member, (name) => name === "decodeTo" || name === "decode"))
  )
}

/** Where each decode written in a call's object literals starts and ends. */
const decodesOf = (call: Node): ReadonlyArray<{ readonly start: number; readonly end: number }> =>
  A.flatMap(nodes(call["arguments"]), (argument) =>
    argument.type === "ObjectExpression"
      ? A.filterMap(nodes(argument["properties"]), (property) => {
          const value = property["value"]
          return isPropertyNamed({ node: property, key: "decode" }) && isNode(value)
            ? Result.succeed({ start: value.start, end: value.end })
            : Result.failVoid
        })
      : []
  )

const byLine: Order.Order<number> = Order.Number

/**
 * Every place in `source` that builds a value with its checks turned off outside a schema's decode, or where and why it
 * was not read.
 *
 * @example readUnchecked({ file: "src/a.ts", source: "X.make(v, { disableChecks: true })" }).found // [1]
 */
export const readUnchecked = (input: { readonly file: string; readonly source: string }): UncheckedRead => {
  const { file, source } = input
  const lineAt = linesOf(source)
  const unreadAt = (stopped: Stopped): UncheckedRead => ({
    found: [],
    unread: O.some({ line: lineAt(stopped.at), unread: stopped.unread })
  })
  // The scan before parsing answers at its own edge: a place it stopped, or nothing.
  const refused = O.fromUndefinedOr(unreadable(source))
  if (O.isSome(refused)) return unreadAt(refused.value)
  const whole = parsedAs({ file, source })
  if (O.isSome(whole.failed)) return unreadAt(whole.failed.value)
  if (O.isNone(whole.program)) return unreadAt({ at: 0, unread: Unread.cases.Unparsed.make({ message: "no program" }) })
  const all = nodesOf(whole.program.value)
  const decodes = A.flatMap(
    A.filter(all, (node) => node.type === "CallExpression" && isDecodeCall(node)),
    decodesOf
  )
  const inDecode = (node: Node) => A.some(decodes, (range) => range.start <= node.start && node.end <= range.end)
  const found = A.filterMap(all, (node) =>
    isPropertyNamed({ node, key: "disableChecks" }) && !inDecode(node)
      ? Result.succeed(lineAt(node.start))
      : Result.failVoid
  )
  return { found: A.sort(found, byLine), unread: O.none() }
}
