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
import * as ActWithdrawn from "./ActWithdrawn.event.ts"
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
import * as SuggestionPassEnded from "./SuggestionPassEnded.event.ts"
import * as SuggestionRecorded from "./SuggestionRecorded.event.ts"

/**
 * An event the import folds, its own or one a decision records on it
 *
 * **Details**
 *
 * The `_tag` distinguishes events from the import's commands from {@link ActCounted.Event} and
 * {@link GroupCounted.Event}, which only a decision records.
 *
 * **Example** (Distinguishing the actor of an undo from the original author)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
 * import * as ActCounted from "@inventory/catalog-domain/Import/events/ActCounted.event"
 * import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
 * import * as SuggestionRecorded from "@inventory/catalog-domain/Import/events/SuggestionRecorded.event"
 *
 * type Recorded = S.Schema.Type<(typeof Import.definition.events)[number]>
 * const whoActed = (event: Recorded): string =>
 *   S.is(ActCounted.Event)(event) ? event.actor : "by" in event ? event.by : "server"
 *
 * const undo = ActCounted.Event.make({
 *   change: 4,
 *   step: "press-2",
 *   row: RowId.make("row-7"),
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
 * @see {@link ImportEvent.Encoded} for the cases tagged `ImportStaged` and `ColumnMatched` among others
 * @category models
 */
export const ImportEvent = S.Union([
  ImportStaged.Event,
  ColumnMatched.Event,
  ActWithdrawn.Event,
  ActCounted.Event,
  GroupCounted.Event,
  SuggestionRecorded.Event,
  SuggestionPassEnded.Event,
  ImportConfirmed.Event,
  ItemsWritten.Event,
  ConfirmPlanFenced.Event,
  ImportTakenBack.Event,
  ItemsTakenBack.Event,
  ImportReopened.Event,
  ImportRemoved.Event
]).pipe(
  $I.annotate("ImportEvent", { description: "An event the import folds, its own or one a decision records on it" }),
  S.toTaggedUnion("_tag")
)
export type ImportEvent = typeof ImportEvent.Type
export declare namespace ImportEvent {
  /**
   * The `ImportEvent` shape as it is encoded.
   *
   * @see {@link ImportEvent} for the schema that checks the cases tagged `ImportStaged` and `ColumnMatched` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "ImportStaged"
        readonly organizationId: string
        readonly fileName: string
        readonly rows: number
        readonly columns: Columns.Encoded
        readonly by: string
        readonly operator?: string
      }
    | {
        readonly _tag: "ColumnMatched"
        readonly change: Change.Encoded
        readonly matching: number
        readonly columns: Columns.Encoded
        readonly by: string
        readonly byName?: string
        readonly operator?: string
      }
    | ActWithdrawn.Event.Encoded
    | ActCounted.Event.Encoded
    | GroupCounted.Event.Encoded
    | SuggestionRecorded.Event.Encoded
    | SuggestionPassEnded.Event.Encoded
    | {
        readonly _tag: "ImportConfirmed"
        readonly change: Change.Encoded
        readonly plan: string
        readonly created: number
        readonly updated: number
        readonly already: number
        readonly notImported: number
        readonly by: string
        readonly operator?: string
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
        readonly operator?: string
      }
    | ItemsTakenBack.Event.Encoded
    | {
        readonly _tag: "ImportReopened"
        readonly change: Change.Encoded
        readonly by: string
        readonly operator?: string
      }
    | {
        readonly _tag: "ImportRemoved"
        readonly change: Change.Encoded
        readonly by: string
        readonly operator?: string
      }
}
