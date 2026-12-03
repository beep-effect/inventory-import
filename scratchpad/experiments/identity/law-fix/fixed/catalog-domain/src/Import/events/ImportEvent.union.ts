/**
 * Every event the import folds, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import type { Change } from "../../values/Change.value.ts"
import type { Columns } from "../values/Columns.value.ts"
import * as ActCounted from "./ActCounted.event.ts"
import * as ColumnMatched from "./ColumnMatched.event.ts"
import * as ConfirmPlanFenced from "./ConfirmPlanFenced.event.ts"
import * as GroupCounted from "./GroupCounted.event.ts"
import * as ImportConfirmed from "./ImportConfirmed.event.ts"
import * as ImportRemoved from "./ImportRemoved.event.ts"
import * as ImportReopened from "./ImportReopened.event.ts"
import * as ImportStaged from "./ImportStaged.event.ts"
import * as ImportTakenBack from "./ImportTakenBack.event.ts"
import * as ItemsTakenBack from "./ItemsTakenBack.event.ts"
import * as ItemsWritten from "./ItemsWritten.event.ts"
import * as SuggestionRecorded from "./SuggestionRecorded.event.ts"

/**
 * **Details**
 *
 * The cases are told by `_tag`: its own commands' events, and `ActCounted` and `GroupCounted`, which only a decision
 * records.
 *
 * **Example** (Say who acted)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as ActCounted from "./ActCounted.event.ts"
 * import { ImportEvent } from "./ImportEvent.union.ts"
 * import * as ItemsWritten from "./ItemsWritten.event.ts"
 * import * as SuggestionRecorded from "./SuggestionRecorded.event.ts"
 *
 * const whoActed = (e: ImportEvent): string =>
 *   ImportEvent.guards.ItemsWritten(e) ? "server" : ImportEvent.guards.ActCounted(e) ? e.actor : e.by
 *
 * const undo = ActCounted.Event.make({
 *   change: 4,
 *   step: "press-2",
 *   row: "row-7",
 *   label: "Undo",
 *   holds: O.some(2),
 *   by: "member-1",
 *   actor: "member-2",
 *   flags: "",
 *   madeOn: 0
 * })
 *
 * whoActed(undo) // => "member-2"
 * whoActed(SuggestionRecorded.Event.make({ by: "member-1", agent: O.none() })) // => "member-1"
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const ImportEvent = S.Union([
  ImportStaged.Event,
  ColumnMatched.Event,
  ActCounted.Event,
  GroupCounted.Event,
  SuggestionRecorded.Event,
  ImportConfirmed.Event,
  ItemsWritten.Event,
  ConfirmPlanFenced.Event,
  ImportTakenBack.Event,
  ItemsTakenBack.Event,
  ImportReopened.Event,
  ImportRemoved.Event
])
  .pipe($I.annotate("ImportEvent", { description: "An event the import folds, its own or one a decision records on it" }), S.toTaggedUnion("_tag"))
/**
 * An event the import folds, as `ImportEvent` decodes it.
 *
 * @category models
 * @since 0.0.0
 */
export type ImportEvent = typeof ImportEvent.Type
/** `ImportEvent` on the wire. */
export declare namespace ImportEvent {
  export type Encoded =
    | {
        readonly _tag: "ImportStaged"
        readonly organizationId: string
        readonly fileName: string
        readonly rows: number
        readonly columns: Columns.Encoded
        readonly by: string
      }
    | {
        readonly _tag: "ColumnMatched"
        readonly change: Change.Encoded
        readonly matching: number
        readonly columns: Columns.Encoded
        readonly by: string
        readonly byName?: string
      }
    | ActCounted.Event.Encoded
    | GroupCounted.Event.Encoded
    | { readonly _tag: "SuggestionRecorded"; readonly by: string; readonly agent?: string }
    | {
        readonly _tag: "ImportConfirmed"
        readonly change: Change.Encoded
        readonly plan: string
        readonly created: number
        readonly updated: number
        readonly already: number
        readonly notImported: number
        readonly by: string
      }
    | ItemsWritten.Event.Encoded
    | { readonly _tag: "ConfirmPlanFenced"; readonly plan: string }
    | {
        readonly _tag: "ImportTakenBack"
        readonly change: Change.Encoded
        readonly removed: number
        readonly kept: number
        readonly restored: number
        readonly keptReplaced: number
        readonly by: string
        readonly since?: Change.Encoded
      }
    | ItemsTakenBack.Event.Encoded
    | { readonly _tag: "ImportReopened"; readonly change: Change.Encoded; readonly by: string }
    | { readonly _tag: "ImportRemoved"; readonly change: Change.Encoded; readonly by: string }
}
