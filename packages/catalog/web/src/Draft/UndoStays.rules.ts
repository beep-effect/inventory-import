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
import * as Str from "effect/String"

import * as English from "@beep/locale/English"
import type { WordsShape } from "@beep/locale/Words"

import { ReviewScreen, reviewScreen } from "../Review/ReviewScreen.catalog.ts"
import { inFileOrder, rowPlaceOf } from "./LeftOver.rules.ts"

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
 * order. The message uses the name recorded when the other person decided the row. Older decisions can have no name.
 *
 * @category formatting
 */
export const staysAfterUndoFor =
  (reader: WordsShape) =>
  (input: {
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
    const say = reader.say(reviewScreen)
    const c = ReviewScreen.cases
    return A.map(inFileOrder(changed), ([row, own]) => {
      const place = rowPlaceOf(row)
      const sentence = R.get(after.namesByChange, String(own.change)).pipe(
        O.match({
          onNone: () => c.RowChangedAndStays.make({ place }),
          onSome: (name) => c.RowChangedByAndStays.make({ place, name })
        }),
        say
      )
      // A toast can name several rows. Add the separator only when combining their sentences.
      return Str.replace(/\.$/, "")(sentence)
    })
  }

/**
 * Say which rows stay after a group undo, in English.
 *
 * **Details**
 *
 * When Dana changes row 14 after the step being undone, the message names Dana and tells the reviewer that row 14 stays.
 *
 * @category predicates
 */
export const staysAfterUndo = staysAfterUndoFor(English.words)
