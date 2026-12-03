/**
 * The Activity line written when an import is reopened or removed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The member and the words recorded when an import is reopened or removed.
 *
 * @category models
 * @since 0.0.0
 */
export class DraftActivity extends S.Opaque<DraftActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("import"),
    by: S.String.pipe(S.annotateKey({ description: "The id of the member who reopened or removed the import" })),
    action: LiteralKit(["Reopened an import", "Removed an import"]).pipe(
      S.annotateKey({ description: "The title shown in Activity" })
    ),
    detail: S.String.pipe(S.annotateKey({ description: "The file and what happened to it, as shown in Activity" }))
  }).pipe($I.annotate("DraftActivity", { description: "The Activity line for reopening or removing an import" }))
) {}

/**
 * The encoded side of `DraftActivity`.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftActivity {
  export interface Encoded {
    readonly kind: "import"
    readonly by: string
    readonly action: "Reopened an import" | "Removed an import"
    readonly detail: string
  }
}
