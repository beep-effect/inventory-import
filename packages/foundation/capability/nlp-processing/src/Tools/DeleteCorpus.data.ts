/**
 * The `DeleteCorpus` tool: deletes a corpus session and releases its in-memory index.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { AiToolError } from "./_schemas.schema.ts"

class DeleteCorpusParameters extends S.Opaque<DeleteCorpusParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    corpusId: S.String.check(S.isMinLength(1)).annotateKey({
      description: "Corpus identifier returned by CreateCorpus"
    })
  }).pipe(
    $I.annotate("DeleteCorpusParameters", {
      description: "Inputs required to delete a previously created corpus session."
    })
  )
) {}

class DeleteCorpusSuccess extends S.Opaque<DeleteCorpusSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    corpusId: S.String.annotateKey({ description: "The corpus asked for" }),
    deleted: S.Boolean.annotateKey({ description: "Whether a corpus was deleted" })
  }).pipe($I.annotate("DeleteCorpusSuccess", { description: "Deletion outcome for a corpus session." }))
) {}

/**
 * The agent-facing tool contract for deleting a managed corpus session and releasing its in-memory index state.
 *
 * **When to use**
 *
 * When a temporary corpus is no longer needed, or a caller must discard learned documents before recreating the
 * corpus id.
 *
 * @category constants
 */
export const DeleteCorpus = Tool.make("DeleteCorpus", {
  description: "Delete a corpus session and release its in-memory index state.",
  failure: AiToolError,
  failureMode: "return",
  parameters: DeleteCorpusParameters,
  success: S.toEncoded(DeleteCorpusSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, false).pipe(
    Context.add(Tool.Destructive, true),
    Context.add(Tool.Idempotent, false),
    Context.add(Tool.OpenWorld, false)
  )
)
