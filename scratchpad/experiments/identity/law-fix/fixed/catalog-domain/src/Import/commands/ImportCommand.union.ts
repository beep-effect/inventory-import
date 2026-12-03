/**
 * Every command the import itself decides, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import type { Change } from "../../values/Change.value.ts"
import type { ImportKey } from "../../values/ImportKey.id.ts"
import type { Columns } from "../values/Columns.value.ts"
import type { Digest } from "../values/Digest.value.ts"
import * as AuthorizeConfirmPlanExpiry from "./AuthorizeConfirmPlanExpiry.command.ts"
import * as ConfirmImport from "./ConfirmImport.command.ts"
import * as MarkItemsTakenBack from "./MarkItemsTakenBack.command.ts"
import * as MarkItemsWritten from "./MarkItemsWritten.command.ts"
import * as MatchColumn from "./MatchColumn.command.ts"
import * as RecordSuggestion from "./RecordSuggestion.command.ts"
import * as RemoveImport from "./RemoveImport.command.ts"
import * as ReopenImport from "./ReopenImport.command.ts"
import * as StageImport from "./StageImport.command.ts"
import * as TakeBackImport from "./TakeBackImport.command.ts"

/**
 * **Details**
 *
 * The cases are told by `_tag`. A decision's commands are not in it: they act on the import, but a decision decides
 * them.
 *
 * **Example** (Tell a command's case)
 *
 * ```ts
 * import { ImportKey } from "../../values/ImportKey.id.ts"
 * import { ImportCommand } from "./ImportCommand.union.ts"
 * import * as RecordSuggestion from "./RecordSuggestion.command.ts"
 *
 * const command: ImportCommand = RecordSuggestion.Command.make({ importId: ImportKey.make("import-1") })
 *
 * ImportCommand.guards.RecordSuggestion(command) // => true
 * ImportCommand.isAnyOf(["TakeBackImport", "ReopenImport", "RemoveImport"])(command) // => false
 * ```
 *
 * @category models
 * @since 0.0.0
 */
export const ImportCommand = S.Union([
  StageImport.Command,
  MatchColumn.Command,
  RecordSuggestion.Command,
  ConfirmImport.Command,
  MarkItemsWritten.Command,
  AuthorizeConfirmPlanExpiry.Command,
  TakeBackImport.Command,
  MarkItemsTakenBack.Command,
  ReopenImport.Command,
  RemoveImport.Command
])
  .pipe($I.annotate("ImportCommand", { description: "A command the import itself decides" }), S.toTaggedUnion("_tag"))
/**
 * A command the import decides, as `ImportCommand` decodes it.
 *
 * @category models
 * @since 0.0.0
 */
export type ImportCommand = typeof ImportCommand.Type
/** `ImportCommand` on the wire. */
export declare namespace ImportCommand {
  export type Encoded =
    | {
        readonly _tag: "StageImport"
        readonly importId: ImportKey.Encoded
        readonly fileName: string
        readonly rows: number
        readonly columns: Columns.Encoded
      }
    | {
        readonly _tag: "MatchColumn"
        readonly importId: ImportKey.Encoded
        readonly columns: Columns.Encoded
        readonly saw: number
        readonly opening: number
      }
    | { readonly _tag: "RecordSuggestion"; readonly importId: ImportKey.Encoded }
    | {
        readonly _tag: "ConfirmImport"
        readonly importId: ImportKey.Encoded
        readonly seen: Change.Encoded
        readonly planAt: Change.Encoded
        readonly shown: Digest.Encoded
        readonly plan: Digest.Encoded
        readonly planId: string
        readonly created: number
        readonly updated: number
        readonly already: number
        readonly notImported: number
      }
    | MarkItemsWritten.Command.Encoded
    | MarkItemsTakenBack.Command.Encoded
    | AuthorizeConfirmPlanExpiry.Command.Encoded
    | {
        readonly _tag: "TakeBackImport"
        readonly importId: ImportKey.Encoded
        readonly seen: Change.Encoded
        readonly kept: number
        readonly keptReplaced: number
      }
    | { readonly _tag: "ReopenImport"; readonly importId: ImportKey.Encoded; readonly seen: Change.Encoded }
    | { readonly _tag: "RemoveImport"; readonly importId: ImportKey.Encoded; readonly seen: Change.Encoded }
}
