/**
 * The Activity line staging writes beside the draft's start. The one thing not to break: it names the member by id;
 * the adapter looks up the member's name when it writes the line.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The line written when the file is staged. The adapter looks up the member's name when writing it.
 *
 * @category models
 * @since 0.0.0
 */
export class DraftUploadActivity extends S.Opaque<DraftUploadActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("upload"),
    by: S.String.pipe(S.annotateKey({ description: "The member who staged the file" })),
    action: S.Literal("Uploaded a file").pipe(S.annotateKey({ description: "The title shown in Activity" })),
    detail: S.String.pipe(S.annotateKey({ description: "The staged file name and row count shown in Activity" }))
  }).pipe($I.annotate("DraftUploadActivity", { description: "The Activity line for a staged upload" }))
) {}
/**
 * The encoded side of `DraftUploadActivity`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftUploadActivity {
  export interface Encoded {
    readonly kind: "upload"
    readonly by: string
    readonly action: "Uploaded a file"
    readonly detail: string
  }
}
