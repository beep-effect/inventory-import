/**
 * Every command an upload itself decides, as one union told by its `_tag`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import * as BeginUpload from "./BeginUpload.command.ts"
import * as DiscardUpload from "./DiscardUpload.command.ts"
import * as ExpireUpload from "./ExpireUpload.command.ts"

/**
 * A command an upload itself decides
 *
 * **Details**
 *
 * The cases are told by `_tag`. `StageImport` is not in it: it finishes an upload, but a decision decides it.
 *
 * @category models
 */
export const UploadCommand = S.Union([BeginUpload.Command, DiscardUpload.Command, ExpireUpload.Command]).pipe(
  $I.annotate("UploadCommand", { description: "A command an upload itself decides" }),
  S.toTaggedUnion("_tag")
)
export type UploadCommand = typeof UploadCommand.Type
export declare namespace UploadCommand {
  /**
   * The `UploadCommand` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded = BeginUpload.Command.Encoded | DiscardUpload.Command.Encoded | ExpireUpload.Command.Encoded
}
