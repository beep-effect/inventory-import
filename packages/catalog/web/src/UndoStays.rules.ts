/**
 * What the screen says once a group's undo has landed: each row of the group another person changed after it, which
 * keeps that decision whole (explorations/alchemy-domain, "Group undo, changed row" and "A warning before a group's
 * undo": said after the undo only, never before).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { inFileOrder, rowLabel } from "./internal/leftOver.ts"

/** The groups in force before the undo: each one's change and its rows. */
interface Before {
  readonly groups: ReadonlyArray<{
    readonly change: number
    readonly parts: ReadonlyArray<{ readonly rows: ReadonlyArray<string> }>
  }>
}

/** Each row's own decision after the undo, and the names recorded at each press. */
interface After {
  readonly own: Readonly<Record<string, { readonly change: number; readonly by: string }>>
  readonly namesByChange: Readonly<Record<string, string>>
}

/**
 * One sentence for each row of the undone group whose own decision another person made after the group, in the file's
 * order: "Row 14 was changed by Dana Whitfield and stays", with the name recorded at that person's press. Where no name
 * was recorded (a change saved before names were kept), only the name is dropped: "Row 14 was changed and stays"
 * (Benjamin, 2026-11-30, as for the match notice).
 *
 * @example staysAfterUndo({ before, after, undone: 5, me: "member-ana" }) // ["Row 14 was changed by Dana Whitfield and stays"]
 */
export const staysAfterUndo = (input: {
  readonly before: Before
  readonly after: After
  readonly undone: number
  readonly me: string
}): ReadonlyArray<string> => {
  const { after, undone, me } = input
  const rows = O.match(
    A.findFirst(input.before.groups, (group) => group.change === undone),
    { onNone: () => [], onSome: (group) => A.flatMap(group.parts, (part) => part.rows) }
  )
  const changed = R.filter(after.own, (own, row) => A.contains(rows, row) && own.change > undone && own.by !== me)
  return A.map(inFileOrder(changed), ([row, own]) =>
    O.match(R.get(after.namesByChange, String(own.change)), {
      onNone: () => `${rowLabel(row)} was changed and stays`,
      onSome: (name) => `${rowLabel(row)} was changed by ${name} and stays`
    })
  )
}
