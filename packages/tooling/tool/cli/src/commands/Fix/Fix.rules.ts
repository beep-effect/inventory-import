/**
 * The one applier of span edits: which edits meet, which rewrites of a pass are written and which are left, and the
 * text with the written ones in. The one thing not to break: a rewrite is written whole or not at all, no two edits
 * written in one pass meet, and none lies past the end of the text, so every edit lands at the offsets of the text its
 * fix read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type { Rewrite, SpanEdit } from "./Fix.schema.ts"
import { Acceptance, Deferral } from "./Fix.schema.ts"

/**
 * Whether an offset lies strictly inside a span: after its start and before its end.
 *
 * @category predicates
 */
export const strictlyInside: {
  /**
   * Data-last. Finding an offset at the start of a span outside it.
   *
   * **Example** (Finding an offset at the start of a span outside it)
   *
   * ```ts
   * import { strictlyInside } from "./Fix.rules.ts"
   *
   * strictlyInside({ start: 2, end: 6 })(2) // => false
   * ```
   */
  (span: { readonly start: number; readonly end: number }): (offset: number) => boolean
  /**
   * Data-first. Finding an offset inside a span.
   *
   * **Example** (Finding an offset inside a span)
   *
   * ```ts
   * import { strictlyInside } from "./Fix.rules.ts"
   *
   * strictlyInside(4, { start: 2, end: 6 }) // => true
   * ```
   */
  (offset: number, span: { readonly start: number; readonly end: number }): boolean
} = dual(
  2,
  (offset: number, span: { readonly start: number; readonly end: number }): boolean =>
    span.start < offset && offset < span.end
)

/**
 * Whether two edits of one text touch the same characters, so writing both would write some of them twice.
 *
 * **Details**
 *
 * Two insertions never meet, even at one offset: both are written, in the order they were given. An insertion meets a
 * replacement only strictly inside it; at its start or its end it stands beside it. Two replacements meet when their
 * spans share a character.
 *
 * @category predicates
 */
export const overlapping: {
  /**
   * Data-last. Checking an insertion against a replacement around it.
   *
   * **Example** (Checking an insertion against a replacement around it)
   *
   * ```ts
   * import { SpanEdit } from "./Fix.schema.ts"
   * import { overlapping } from "./Fix.rules.ts"
   *
   * const replaced = SpanEdit.make({ start: 0, end: 4, text: "let" })
   * overlapping(replaced)(SpanEdit.make({ start: 2, end: 2, text: "x" })) // => true
   * ```
   */
  (right: SpanEdit): (left: SpanEdit) => boolean
  /**
   * Data-first. Two insertions at one offset.
   *
   * **Example** (Two insertions at one offset)
   *
   * ```ts
   * import { SpanEdit } from "./Fix.schema.ts"
   * import { overlapping } from "./Fix.rules.ts"
   *
   * const first = SpanEdit.make({ start: 3, end: 3, text: "a" })
   * overlapping(first, SpanEdit.make({ start: 3, end: 3, text: "b" })) // => false
   * ```
   */
  (left: SpanEdit, right: SpanEdit): boolean
} = dual(2, (left: SpanEdit, right: SpanEdit): boolean => {
  if (left.start === left.end) return right.start !== right.end && strictlyInside(left.start, right)
  if (right.start === right.end) return strictlyInside(right.start, left)
  return left.start < right.end && right.start < left.end
})

/** Whether two edits of one rewrite meet: a fault of the fix that made it. */
const selfOverlapping = (rewrite: Rewrite): boolean =>
  A.some(rewrite.edits, (left, index) => A.some(A.drop(rewrite.edits, index + 1), (right) => overlapping(left, right)))

/**
 * Whether an edit of a rewrite lies outside a text `length` characters long, ending past its end or before the edit
 * starts: a fault of its fix.
 */
const endsPast =
  (length: number) =>
  (rewrite: Rewrite): boolean =>
    A.some(rewrite.edits, (edit) => !Num.between(edit.end, { minimum: edit.start, maximum: length }))

/** Why a rewrite is a fault of its fix, if it is one, for a text `length` characters long. */
const faultOf =
  (length: number) =>
  (rewrite: Rewrite): O.Option<Deferral> => {
    if (selfOverlapping(rewrite)) return O.some(Deferral.cases.SelfOverlapping.make({ rewrite }))
    if (endsPast(length)(rewrite)) return O.some(Deferral.cases.OutOfText.make({ rewrite }))
    return O.none()
  }

/** Whether a rewrite meets one already written: then it waits for a later pass. */
const meetsWritten =
  (written: ReadonlyArray<Rewrite>) =>
  (rewrite: Rewrite): boolean =>
    A.some(written, (taken) =>
      A.some(taken.edits, (left) => A.some(rewrite.edits, (right) => overlapping(left, right)))
    )

/**
 * The rewrites of one pass that are written, and the ones left with why.
 *
 * **When to use**
 *
 * Once a pass, over the rewrites of every law for one file, before `appliedTo` writes the edits of the ones written.
 *
 * **Details**
 *
 * `length` is the length of the text the fixes read. The rewrites are taken in the order given, which the caller sets:
 * by law, then by offset. A rewrite two of whose own edits meet is `SelfOverlapping`, and one with an edit that ends
 * before it starts or past the end of the text is `OutOfText`: each a fault of its fix, never written. Every other
 * rewrite is written whole unless one of its edits meets an edit of a rewrite written before it, and is then
 * `Overlapped`, for the next pass to propose again on the new text.
 *
 * **Gotchas**
 *
 * The first rewrite given wins a place two laws both rewrite, so the order of the laws is part of the result.
 *
 * @category getters
 */
export const accepted: {
  /**
   * Data-last. Refusing an edit past the end of the text.
   *
   * **Example** (Refusing an edit past the end of the text)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { Rewrite, SpanEdit } from "./Fix.schema.ts"
   * import { accepted } from "./Fix.rules.ts"
   *
   * const past = Rewrite.make({
   *   law: "semis:check",
   *   at: 12,
   *   what: "a semicolon",
   *   edits: [SpanEdit.make({ start: 12, end: 12, text: ";" })]
   * })
   * const pass = accepted(9)([past])
   * A.map(pass.deferred, (deferral) => deferral._tag) // => ["OutOfText"]
   * ```
   */
  (length: number): (rewrites: ReadonlyArray<Rewrite>) => Acceptance
  /**
   * Data-first. Leaving a rewrite that meets one already written.
   *
   * **Example** (Leaving a rewrite that meets one already written)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { Rewrite, SpanEdit } from "./Fix.schema.ts"
   * import { accepted } from "./Fix.rules.ts"
   *
   * const first = Rewrite.make({
   *   law: "lets:check",
   *   at: 0,
   *   what: "let for var",
   *   edits: [SpanEdit.make({ start: 0, end: 3, text: "let" })]
   * })
   * const second = Rewrite.make({
   *   law: "consts:check",
   *   at: 0,
   *   what: "const for var",
   *   edits: [SpanEdit.make({ start: 0, end: 3, text: "const" })]
   * })
   * const pass = accepted([first, second], 9)
   * A.map(pass.deferred, (deferral) => deferral._tag) // => ["Overlapped"]
   * ```
   */
  (rewrites: ReadonlyArray<Rewrite>, length: number): Acceptance
} = dual(2, (rewrites: ReadonlyArray<Rewrite>, length: number): Acceptance => {
  const walked = A.reduce(rewrites, { applied: A.empty<Rewrite>(), deferred: A.empty<Deferral>() }, (pass, rewrite) => {
    const deferral = O.orElse(faultOf(length)(rewrite), () =>
      meetsWritten(pass.applied)(rewrite) ? O.some(Deferral.cases.Overlapped.make({ rewrite })) : O.none()
    )
    return O.match(deferral, {
      onNone: () => ({ applied: A.append(pass.applied, rewrite), deferred: pass.deferred }),
      onSome: (left) => ({ applied: pass.applied, deferred: A.append(pass.deferred, left) })
    })
  })
  return Acceptance.make(walked)
})

/** An edit with the place it was given in, so edits that start at one offset keep the order they came in. */
interface Placed {
  readonly edit: SpanEdit
  readonly order: number
}

/** By start; an insertion before a replacement that starts at the same offset; edits alike in both in their order. */
const byStart: Order.Order<Placed> = Order.combine(
  Order.mapInput(Order.Number, (placed: Placed) => placed.edit.start),
  Order.combine(
    Order.mapInput(Order.Number, (placed: Placed) => placed.edit.end - placed.edit.start),
    Order.mapInput(Order.Number, (placed: Placed) => placed.order)
  )
)

/**
 * The text with each edit written in, every edit at offsets of the text as it was given.
 *
 * **Details**
 *
 * The edits are written from the start of the text to its end, whatever order they come in. An insertion is written
 * before a replacement that starts at the same offset, and edits that start at one offset and are alike in length keep
 * the order they were given.
 *
 * **Gotchas**
 *
 * It refuses nothing: `accepted` refuses edits that meet or lie past the end of the text, and only its `applied`
 * rewrites are given here.
 *
 * @category converting
 */
export const appliedTo: {
  /**
   * Data-last. Writing an insertion and a replacement at one offset.
   *
   * **Example** (Writing an insertion and a replacement at one offset)
   *
   * ```ts
   * import { SpanEdit } from "./Fix.schema.ts"
   * import { appliedTo } from "./Fix.rules.ts"
   *
   * const edits = [SpanEdit.make({ start: 0, end: 3, text: "let" }), SpanEdit.make({ start: 0, end: 0, text: "export " })]
   * appliedTo(edits)("var a = 1") // => "export let a = 1"
   * ```
   */
  (edits: ReadonlyArray<SpanEdit>): (source: string) => string
  /**
   * Data-first. Writing no edit.
   *
   * **Example** (Writing no edit)
   *
   * ```ts
   * import { appliedTo } from "./Fix.rules.ts"
   *
   * appliedTo("var a = 1", []) // => "var a = 1"
   * ```
   */
  (source: string, edits: ReadonlyArray<SpanEdit>): string
} = dual(2, (source: string, edits: ReadonlyArray<SpanEdit>): string => {
  const sorted = A.sort(
    A.map(edits, (edit, order): Placed => ({ edit, order })),
    byStart
  )
  const written = A.reduce(sorted, { text: "", cursor: 0 }, (state, { edit }) => ({
    text: `${state.text}${Str.slice(state.cursor, Math.max(state.cursor, edit.start))(source)}${edit.text}`,
    cursor: Math.max(state.cursor, edit.end)
  }))
  return `${written.text}${Str.slice(written.cursor)(source)}`
})
