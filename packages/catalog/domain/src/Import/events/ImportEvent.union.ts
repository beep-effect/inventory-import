/**
 * Every event the import folds, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { Change } from "../../values/Change.value.ts"
import type { Label } from "../../values/Label.value.ts"
import type { RowKey } from "../../values/RowKey.id.ts"
import type { Step } from "../../values/Step.value.ts"
import type { Columns } from "../values/Columns.value.ts"
import * as ActCounted from "./ActCounted.event.ts"
import * as ColumnMatched from "./ColumnMatched.event.ts"
import * as GroupCounted from "./GroupCounted.event.ts"
import * as ImportConfirmed from "./ImportConfirmed.event.ts"
import * as ImportRemoved from "./ImportRemoved.event.ts"
import * as ImportReopened from "./ImportReopened.event.ts"
import * as ImportStaged from "./ImportStaged.event.ts"
import * as ImportTakenBack from "./ImportTakenBack.event.ts"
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
 * import * as SuggestionRecorded from "./SuggestionRecorded.event.ts"
 *
 * const whoActed = (e: ImportEvent): string => (ImportEvent.guards.ActCounted(e) ? e.actor : e.by)
 *
 * const undo = ActCounted.Event.make({
 *   change: 4,
 *   step: "press-2",
 *   row: "row-7",
 *   label: "Undo",
 *   holds: 2,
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
  ImportTakenBack.Event,
  ImportReopened.Event,
  ImportRemoved.Event
])
  .annotate({ description: "An event the import folds, its own or one a decision records on it" })
  .pipe(S.toTaggedUnion("_tag"))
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
      }
    | {
        readonly _tag: "ActCounted"
        readonly change: Change.Encoded
        readonly step: Step.Encoded
        readonly row: RowKey.Encoded
        readonly label: Label.Encoded
        readonly holds: Change.Encoded
        readonly by: string
        readonly actor: string
        readonly flags: string
        readonly madeOn: number
      }
    | {
        readonly _tag: "GroupCounted"
        readonly change: Change.Encoded
        readonly step: Step.Encoded
        readonly rows: number
        readonly label: Label.Encoded
        readonly by: string
        readonly top: Change.Encoded
      }
    | { readonly _tag: "SuggestionRecorded"; readonly by: string; readonly agent?: string }
    | {
        readonly _tag: "ImportConfirmed"
        readonly change: Change.Encoded
        readonly created: number
        readonly updated: number
        readonly already: number
        readonly notImported: number
        readonly by: string
      }
    | {
        readonly _tag: "ImportTakenBack"
        readonly change: Change.Encoded
        readonly removed: number
        readonly kept: number
        readonly restored: number
        readonly keptReplaced: number
        readonly by: string
      }
    | { readonly _tag: "ImportReopened"; readonly change: Change.Encoded; readonly by: string }
    | { readonly _tag: "ImportRemoved"; readonly change: Change.Encoded; readonly by: string }
}
