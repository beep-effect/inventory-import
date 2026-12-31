/**
 * Keep pending and cancelled changes accessible on both Match and Review.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { Change, Command, Draft } from "@inventory/catalog-local/Draft"
import { OfflineMatch } from "@inventory/catalog-web/Match/OfflineMatch.screen"
import { inventoryCopy } from "@inventory/catalog-web/Review/OfflineComparison.rules"
import type { OfflineReviewProps } from "@inventory/catalog-web/Review/OfflineReview.screen"
import { OfflineReview } from "@inventory/catalog-web/Review/OfflineReview.screen"
import { Button } from "@inventory/ui/components/button"

import { comparison, leaveCell, send, sharing, typeInCell } from "./Offline.runtime.ts"
import type { Operation } from "./Owner.browser.ts"
import { operation } from "./Owner.browser.ts"
import { mayUndo } from "./SharedWords.rules.ts"
import { importOf } from "./Sharing.rules.ts"

/**
 * The committed draft and any press still awaiting a durable result.
 *
 * @category models
 */
export interface LocalDraftProps {
  readonly draft: Draft
  readonly busy: boolean
  readonly retry: O.Option<Operation>
  readonly editable: boolean
  /** Whether the server offers this browser a copy of the inventory. */
  readonly feed: boolean
}

// A cell keeps the functions of its first drawing as long as it is on the page. Made outside the component, these keep
// the draft's id and revision, where a function made inside it would keep the whole draft for each edited row.
const applyTo =
  (at: { readonly id: Draft["source"]["id"]; readonly revision: Draft["revision"] }) =>
  (change: Change): void =>
    send(operation(Command.cases.Apply.make({ ...at, change })))
const editOf =
  (apply: (change: Change) => void): OfflineReviewProps["edit"] =>
  (change) =>
    apply(Change.cases.Edit.make(change))

/**
 * An undone manual mapping returns to Match. Redo can restore the same selection there.
 *
 * @category constructors
 */
export function LocalDraft({ draft, busy, retry, editable, feed }: LocalDraftProps) {
  const last = useAtomValue(comparison)
  const shared = useAtomValue(sharing)
  const { table, choices, decisions } = Draft.inputs(draft)
  const at = { id: draft.source.id, revision: draft.revision }
  const apply = applyTo(at)
  const disabled = busy || !editable
  const redoHere = O.exists(A.head(draft.redo), (next) => Change.guards.Edit(next.change) === draft.reviewing)
  const history = (
    <>
      <Button
        variant="outline"
        disabled={disabled || !mayUndo({ draft, shared })}
        onClick={() => send(operation(Command.cases.Undo.make(at)))}
      >
        Undo
      </Button>
      <Button
        variant="outline"
        disabled={disabled || !redoHere}
        onClick={() => send(operation(Command.cases.Redo.make(at)))}
      >
        Redo
      </Button>
    </>
  )
  if (!draft.reviewing)
    return (
      <OfflineMatch
        table={table}
        choices={choices}
        revision={draft.revision}
        history={history}
        busy={busy}
        editable={editable}
        choose={(choice) => apply(Change.cases.Match.make({ choice }))}
        onContinue={() => send(operation(Command.cases.Continue.make(at)))}
      />
    )
  return (
    <OfflineReview
      table={table}
      choices={choices}
      decisions={decisions}
      copy={inventoryCopy({ offered: feed, last })}
      shared={O.exists(shared, (record) => O.isSome(importOf(record)))}
      unsaved={O.flatMap(retry, ({ command }) =>
        Command.guards.Apply(command) && Change.guards.Edit(command.change)
          ? O.some({ row: command.change.row, value: command.change.patch.value })
          : O.none()
      )}
      busy={busy}
      editable={editable}
      history={history}
      edit={editOf(apply)}
      onType={typeInCell}
      onLeave={leaveCell}
    />
  )
}
