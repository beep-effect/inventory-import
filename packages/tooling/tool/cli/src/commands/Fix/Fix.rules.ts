/**
 * The one applier of span edits: which edits meet, which rewrites of a pass are written and which are left, and the
 * text with the written ones in. The one thing not to break: a rewrite is written whole or not at all, and no two edits
 * written in one pass meet, so every edit lands at the offsets of the text its fix read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type { Rewrite, SpanEdit } from "./Fix.schema.ts"
import { Acceptance, Deferral } from "./Fix.schema.ts"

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
  const leftInserts = left.start === left.end
  const rightInserts = right.start === right.end
  if (leftInserts && rightInserts) return false
  if (leftInserts) return right.start < left.start && left.start < right.end
  if (rightInserts) return left.start < right.start && right.start < left.end
  return left.start < right.end && right.start < left.end
})

/** Whether two edits of one rewrite meet: a bug of the fix that made it. */
const selfOverlapping = (rewrite: Rewrite): boolean =>
  A.some(rewrite.edits, (left, index) => A.some(A.drop(rewrite.edits, index + 1), (right) => overlapping(left, right)))

/**
 * The rewrites of one pass that are written, and the ones left with why.
 *
 * **When to use**
 *
 * Once a pass, over the rewrites of every law for one file, before `appliedTo` writes the edits of the ones written.
 *
 * **Details**
 *
 * The rewrites are taken in the order given, which the caller sets: by law, then by offset. Each is written whole
 * unless one of its edits meets an edit of a rewrite written before it, and is then `Overlapped`, for the next pass to
 * propose again on the new text. A rewrite two of whose own edits meet is `SelfOverlapping` and is never written.
 *
 * **Gotchas**
 *
 * The first rewrite given wins a place two laws both rewrite, so the order of the laws is part of the result.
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
 * const pass = accepted([first, second])
 * A.map(pass.applied, (rewrite) => rewrite.law) // => ["lets:check"]
 * A.map(pass.deferred, (deferral) => deferral._tag) // => ["Overlapped"]
 * ```
 *
 * @category getters
 */
export const accepted = (rewrites: ReadonlyArray<Rewrite>): Acceptance => {
  const walked = A.reduce(rewrites, { applied: A.empty<Rewrite>(), deferred: A.empty<Deferral>() }, (pass, rewrite) => {
    if (selfOverlapping(rewrite)) {
      return { ...pass, deferred: A.append(pass.deferred, Deferral.cases.SelfOverlapping.make({ rewrite })) }
    }
    const meets = A.some(pass.applied, (written) =>
      A.some(written.edits, (left) => A.some(rewrite.edits, (right) => overlapping(left, right)))
    )
    return meets
      ? { ...pass, deferred: A.append(pass.deferred, Deferral.cases.Overlapped.make({ rewrite })) }
      : { ...pass, applied: A.append(pass.applied, rewrite) }
  })
  return Acceptance.make(walked)
}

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
 * It does not refuse edits that meet: `accepted` does, and only its `applied` rewrites are given here. Of two edits that
 * meet, the later writes only past the end of the earlier. An offset past the end of the text is read as its end.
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
