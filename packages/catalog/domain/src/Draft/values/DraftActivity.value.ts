/**
 * The Activity line written when an import is reopened or removed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * The member and the words recorded when an import is reopened or removed.
 *
 * @category models
 * @since 0.0.0
 */
export class DraftActivity extends S.Opaque<DraftActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Import"),
    by: S.String.pipe(S.annotateKey({ description: "The id of the member who reopened or removed the import" })),
    action: LiteralKit(["ReopenedAnImport", "RemovedAnImport"]).pipe(
      S.annotateKey({ description: "The title shown in Activity" })
    ),
    detail: S.String.pipe(S.annotateKey({ description: "The file and what happened to it, as shown in Activity" }))
  }).annotate({ description: "The Activity line for reopening or removing an import" })
) {}

export declare namespace DraftActivity {
  export interface Encoded {
    readonly kind: "Import"
    readonly by: string
    readonly action: "ReopenedAnImport" | "RemovedAnImport"
    readonly detail: string
  }
}
