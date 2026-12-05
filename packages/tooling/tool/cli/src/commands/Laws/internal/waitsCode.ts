/**
 * What the law for real waits (`Waits.check.ts`) reads in one file, from its syntax tree: in a test, each `Effect.sleep`
 * (called or handed on) and each call of `setTimeout`, bare or through `globalThis`, `window` or `self` (`x.setTimeout`
 * or `x["setTimeout"]`); in source, each `DateTime.nowUnsafe`. A test is what the other laws call one (`isTest`): a
 * file under a `test`, `tests` or `__tests__` folder, its support and fixtures included, or a name ending `.test` or
 * `.spec` and a JavaScript or TypeScript extension (`.test.ts`, `.spec.tsx`, `.slow.test.ts`, `.test.mjs`). The tree is read, not the text, so a word in a comment or a string is no place:
 * `vi.useFakeTimers({ toFake: ["setTimeout"] })` passes, and so does vi's own `vi.advanceTimersByTime`.
 *
 * What it does not see, each passed as no place (whether to refuse any of them is Benjamin's decision):
 *
 * - `Effect.sleep` or `DateTime.nowUnsafe` picked out of its module by name (a bare `sleep(1)`), or reached through
 *   the module under another name (`E.sleep`): `imports:check` refuses both imports.
 * - A timer under another name: `const t = setTimeout; t(f)`, `(0, setTimeout)(f)`, or `node:timers/promises`'s
 *   `setTimeout` imported as another name (`import { setTimeout as delay } ...; await delay(10)`; imported as
 *   `setTimeout`, it is seen).
 * - `setTimeout` reached through a longer path than one global object (`globalThis.window.setTimeout(f)`).
 * - `setInterval`, and every other timer of the platform's.
 * - `Bun.sleep` and `Bun.sleepSync`.
 * - `Effect.delay`, and every wait a `Schedule` drives (`Effect.retry`, `Effect.repeat` or `Effect.schedule` with
 *   `Schedule.spaced` and the like), which is real time in a test on the live clock.
 * - The live clock itself: `it.live` and `TestClock.withLive` are no place.
 * - `vi.useFakeTimers({ shouldAdvanceTime: true })`, whose fake timers move with the real clock.
 * - A wait in the code under test: only what the test file itself writes is read, never what the code it calls waits
 *   on, in our source or in a library.
 * - In source, a read of the wall clock other than `DateTime.nowUnsafe`: `Date.now()`, `new Date()` with no argument
 *   and `performance.now()`. In a test, a read of the wall clock (`DateTime.nowUnsafe` included) is no place at all.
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

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"
import type { Stopped } from "./budget.ts"
import { LawRead, Unread, unreadable } from "./budget.ts"
import { bare, isTest } from "./idiomsCode.ts"
import { linesOf } from "./lines.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { isNode, parsedAs, syntaxNodeTypes } from "./tryCode.ts"

/**
 * What kind of place waits in real time, or reads the wall clock
 *
 * **Details**
 *
 * The kinds of place the law refuses: a real wait in a test (`Effect.sleep`), a real timer in a test (`setTimeout`),
 * and a read of the wall clock in source (`DateTime.nowUnsafe`).
 *
 * @category models
 */
export const WaitKind = LiteralKit(["Sleep", "Timer", "WallClock"]).pipe(
  $I.annotate("WaitKind", { description: "What kind of place waits in real time, or reads the wall clock" })
)

/**
 * The decoded value of `WaitKind`.
 *
 * @category models
 */
export type WaitKind = typeof WaitKind.Type

/**
 * `WaitKind` as it is written.
 *
 * @category models
 */
export declare namespace WaitKind {
  /**
   * The encoded form accepted by the `WaitKind` schema.
   *
   * @category models
   */
  export type Encoded = "Sleep" | "Timer" | "WallClock"
}

/**
 * One place: its line, from 1, and its kind.
 *
 * @category models
 */
export interface WaitAt {
  readonly line: number
  readonly kind: WaitKind
}

/** What reading one file gives: the places, by line, or where and why the law stopped (`budget.ts`). */
export type WaitsRead = LawRead<WaitAt>

/** The names the global object goes by, through which `setTimeout` is reached too. */
const globalObjects: ReadonlyArray<string> = ["globalThis", "window", "self"]

const nameOf = (node: unknown): O.Option<string> =>
  isNode(node) &&
  (node.type === syntaxNodeTypes.Identifier || node.type === "IdentifierName") &&
  P.isString(node["name"])
    ? O.some(node["name"])
    : O.none()

/** A member's name: an identifier after a dot, or a string in brackets (`x["setTimeout"]`). */
const propertyOf = (member: Node): O.Option<string> => {
  const property = member["property"]
  if (member["computed"] !== true) return nameOf(property)
  return isNode(property) && property.type === syntaxNodeTypes.Literal && P.isString(property["value"])
    ? O.some(property["value"])
    : O.none()
}

/** Whether a node is `object.property`, its object one of `objects` by name. */
const isMemberOf = (input: {
  readonly node: unknown
  readonly objects: ReadonlyArray<string>
  readonly property: string
}): boolean => {
  const { node, objects, property } = input
  return (
    isNode(node) &&
    node.type === "MemberExpression" &&
    O.exists(nameOf(bare(node["object"])), (name) => A.contains(objects, name)) &&
    O.exists(propertyOf(node), (name) => name === property)
  )
}

/** Whether a call's callee is `setTimeout`: bare, or a member of the global object. */
const callsSetTimeout = (call: Node): boolean => {
  const callee = bare(call["callee"])
  return (
    O.exists(nameOf(callee), (name) => name === "setTimeout") ||
    isMemberOf({ node: callee, objects: globalObjects, property: "setTimeout" })
  )
}

/** What a node is, as a place, in a test or in source. */
const kindOf = (input: { readonly node: Node; readonly test: boolean }): O.Option<WaitKind> => {
  const { node, test } = input
  if (!test)
    return isMemberOf({ node, objects: ["DateTime"], property: "nowUnsafe" })
      ? O.some(WaitKind.Enum.WallClock)
      : O.none()
  if (isMemberOf({ node, objects: ["Effect"], property: "sleep" })) return O.some(WaitKind.Enum.Sleep)
  return node.type === "CallExpression" && callsSetTimeout(node) ? O.some(WaitKind.Enum.Timer) : O.none()
}

const byLine: Order.Order<WaitAt> = Order.mapInput(Order.Number, (found: WaitAt) => found.line)

/**
 * Every place in `source` that waits in real time (in a test) or reads the wall clock (in source), or where and why it
 * was not read.
 *
 * **Example** (Locating an elapsed-time wait in a test)
 *
 * ```ts
 * import { LawRead } from "./budget.ts"
 * import { readWaits } from "./waitsCode.ts"
 *
 * const report = readWaits({ file: "test/a.test.ts", source: "Effect.sleep(1)" })
 * const findings = LawRead.$is("Read")(report) ? report.found : []
 * findings // => [{ line: 1, kind: "Sleep" }]
 * ```
 */
export const readWaits = (input: { readonly file: string; readonly source: string }): WaitsRead => {
  const { file, source } = input
  const lineAt = linesOf(source)
  const unreadAt = (stopped: Stopped): WaitsRead =>
    LawRead.Stopped({ line: lineAt(stopped.at), unread: stopped.unread })
  // The scan before parsing answers at its own edge: a place it stopped, or nothing.
  const refused = O.fromUndefinedOr(unreadable(source))
  if (O.isSome(refused)) return unreadAt(refused.value)
  const whole = parsedAs({ file, source })
  if (O.isSome(whole.failed)) return unreadAt(whole.failed.value)
  if (O.isNone(whole.program)) return unreadAt({ at: 0, unread: Unread.cases.Unparsed.make({ message: "no program" }) })
  const test = isTest(file)
  const found = A.flatMap(nodesOf(whole.program.value), (node): ReadonlyArray<WaitAt> =>
    O.match(kindOf({ node, test }), {
      onNone: () => [],
      onSome: (kind) => [{ line: lineAt(node.start), kind }]
    })
  )
  return LawRead.Read({ found: A.sort(found, byLine) })
}
