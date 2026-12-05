/**
 * What a match took back, read from the model's review and dismissed per member in this browser.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { perKey } from "@beep/browser/PerKey"
import type { WordsShape } from "@beep/locale/Words"

import type { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import type { ColumnsAt } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
import { FieldColumn } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import type { TakenBack } from "@inventory/catalog-domain/Import/values/TakenBack.value"
import { member } from "@inventory/client/Member.atoms"
import { readerWording } from "@inventory/client/Reader.atoms"
import { hasRole } from "@inventory/kernel/Role"

import { dismissalsKey } from "../Draft/Dismissals.rules.ts"
import { takeBackDismissalsOf } from "../Draft/Draft.atoms.ts"
import { decidedAgain, inFileOrder, matchSentence } from "../Draft/LeftOver.rules.ts"
import { MemberRef } from "../Draft/values/MemberRef.value.ts"
import { importReviewOf } from "../Import/Imports.atoms.ts"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"
import { takenPartsSentence } from "./TakeBack.rules.ts"

// Match notice ids keep the suffix that existing browser dismissals use.
const dismissalKind = {
  Accept: "accept",
  Stored: "stored",
  Twin: "twin",
  Undo: "undo"
} satisfies R.ReadonlyRecord<TakenBackKind, string>

/** One line per matching, field and kind of decision, until its rows are decided again or the line is dismissed. */
const matchNoticesOf = (input: {
  readonly review: {
    readonly columnsAt: ColumnsAt
    readonly decisions: ReadonlyArray<DecisionRow>
    readonly namesByChange: Readonly<Record<string, string>>
    readonly takenBack: ReadonlyArray<TakenBack>
  }
  readonly dismissed: ReadonlyArray<string>
  readonly canDecide: boolean
  readonly words: WordsShape
}): ReadonlyArray<{ readonly key: string; readonly text: string }> => {
  const { review, dismissed, canDecide, words } = input
  const decisions = R.fromEntries(A.map(review.decisions, (decision) => [decision.row, decision] as const))
  const matches = HashMap.fromIterable(A.map(review.columnsAt, (entry) => [entry.matching, entry] as const))
  const groups = A.groupBy(
    review.takenBack,
    ({ matching, field, kind }) => `matching:${matching}:${field}:${dismissalKind[kind]}`
  )
  return A.flatMap(R.toEntries(groups), ([key, parts]) => {
    if (A.contains(dismissed, key)) return []
    const part = A.headNonEmpty(parts)
    const match = HashMap.get(matches, part.matching)
    const change = O.map(match, (entry) => entry.change)
    const affected = A.filter(
      parts,
      ({ rowId }) =>
        !O.exists(R.get<string, DecisionRow>(decisions, rowId), (saved) =>
          O.exists(change, (at) => saved.holds > at && decidedAgain(saved.decision, part))
        )
    )
    const ordered = inFileOrder(R.fromEntries(A.map(affected, ({ rowId }) => [rowId, true] as const)))
    const rows = A.map(ordered, ([rowId]) => rowId)
    if (A.isReadonlyArrayEmpty(rows)) return []
    const by = O.flatMap(change, (change) => R.get(review.namesByChange, String(change)))
    const before = matches.pipe(
      HashMap.get(part.matching - 1),
      O.map((entry) => entry.columns[part.field])
    )
    const movedTo = O.flatMap(O.all({ before, match }), ({ before, match }) =>
      FieldColumn.guards.Column(before)
        ? A.findFirst(fields, (field) => {
            const after = match.columns[field]
            return field !== part.field && FieldColumn.guards.Column(after) && after.index === before.index
          })
        : O.none()
    )
    // A match saved before names were recorded has none: the same words, without it.
    const lead = matchSentence({
      by,
      field: part.field,
      matched: movedTo,
      reads: O.map(match, (entry) => FieldColumn.guards.Column(entry.columns[part.field])),
      words
    })
    const text = takenPartsSentence({
      lead,
      kind: part.kind,
      count: rows.length,
      rows,
      words
    })
    const c = ReviewScreen.cases
    const after = words.say((canDecide ? c.MatchReadAgain : c.MatchReadNow).make({}), reviewScreen)
    return [{ key, text: `${text} ${after}` }]
  })
}

/**
 * The notices for this member and import, including matches made before this screen opened.
 *
 * @category constructors
 */
export const modelMatchNoticesOf = perKey((id: ImportId) =>
  Atom.readable((get) => {
    const actor = get(member)
    const review = AsyncResult.value(get(importReviewOf(id)))
    return O.match(O.all({ actor, review }), {
      onNone: A.empty,
      onSome: ({ actor, review }) =>
        matchNoticesOf({
          review,
          dismissed: O.match(get(takeBackDismissalsOf(dismissalsKey({ actor: MemberRef.of(actor), id }))), {
            onNone: A.empty,
            onSome: (keys) => keys
          }),
          canDecide: hasRole(actor.role, "editor"),
          words: get(readerWording)
        })
    })
  })
)

/**
 * Dismiss this notice for this member and import. Other members' notices remain in their own browser state.
 *
 * @category constructors
 */
export const dismissModelMatchNoticeOf = perKey((id: ImportId) =>
  Atom.writable(
    () => undefined,
    (ctx, notice: string) => {
      O.map(ctx.get(member), (actor) => {
        const dismissed = takeBackDismissalsOf(dismissalsKey({ actor: MemberRef.of(actor), id }))
        ctx.set(
          dismissed,
          ctx.get(dismissed).pipe(
            O.match({
              onNone: () => [notice],
              onSome: (keys) => A.dedupe([...keys, notice])
            }),
            O.some
          )
        )
      })
    }
  )
)
