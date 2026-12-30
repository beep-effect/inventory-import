/**
 * Every command the import itself decides, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import type { Change } from "../../values/Change.value.ts"
import type { ImportKey } from "../../values/ImportKey.id.ts"
import type { Step } from "../../values/Step.value.ts"
import type { Columns } from "../values/Columns.value.ts"
import type { Digest } from "../values/Digest.value.ts"
import * as AuthorizeConfirmPlanExpiry from "./AuthorizeConfirmPlanExpiry.command.ts"
import * as ConfirmImport from "./ConfirmImport.command.ts"
import * as EndSuggestionPass from "./EndSuggestionPass.command.ts"
import * as ExpireSuggestionPass from "./ExpireSuggestionPass.command.ts"
import * as MarkItemsTakenBack from "./MarkItemsTakenBack.command.ts"
import * as MarkItemsWritten from "./MarkItemsWritten.command.ts"
import * as MatchColumn from "./MatchColumn.command.ts"
import * as RecordSuggestion from "./RecordSuggestion.command.ts"
import * as RemoveImport from "./RemoveImport.command.ts"
import * as ReopenImport from "./ReopenImport.command.ts"
import * as TakeBackImport from "./TakeBackImport.command.ts"
import * as WithdrawAct from "./WithdrawAct.command.ts"

/**
 * A command the import itself decides
 *
 * **Details**
 *
 * The cases are told by `_tag`. A decision's commands are not in it: they act on the import, but a decision decides
 * them.
 *
 * **Example** (Identifying the import a suggestion command addresses)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
 * import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
 *
 * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
 * const command = RecordSuggestion.Command.make({ importId })
 *
 * A.some(Import.definition.commands, (candidate) => candidate.tag === command._tag) // => true
 * Import.definition.keyOf?.(command) // => importId
 * ```
 *
 * @see {@link ImportCommand.Encoded} for the cases tagged `MatchColumn` and `RecordSuggestion` among others
 * @category models
 */
export const ImportCommand = S.Union([
  MatchColumn.Command,
  WithdrawAct.Command,
  RecordSuggestion.Command,
  EndSuggestionPass.Command,
  ExpireSuggestionPass.Command,
  ConfirmImport.Command,
  MarkItemsWritten.Command,
  AuthorizeConfirmPlanExpiry.Command,
  TakeBackImport.Command,
  MarkItemsTakenBack.Command,
  ReopenImport.Command,
  RemoveImport.Command
]).pipe($I.annotate("ImportCommand", { description: "A command the import itself decides" }), S.toTaggedUnion("_tag"))
export type ImportCommand = typeof ImportCommand.Type
export declare namespace ImportCommand {
  /**
   * The `ImportCommand` shape as it is encoded.
   *
   * @see {@link ImportCommand} for the schema that checks the cases tagged `MatchColumn` and `RecordSuggestion` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "MatchColumn"
        readonly importId: ImportKey.Encoded
        readonly columns: Columns.Encoded
        readonly saw: number
        readonly opening: number
        readonly step?: Step.Encoded | undefined
      }
    | WithdrawAct.Command.Encoded
    | { readonly _tag: "RecordSuggestion"; readonly importId: ImportKey.Encoded }
    | EndSuggestionPass.Command.Encoded
    | ExpireSuggestionPass.Command.Encoded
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
