/**
 * What a store reads of a take-back of an import, as `TakeBackPreviewStore` hands it: no confirm, a confirm in force
 * whose items are being written, or the count of what a take-back would do. The one thing not to break: a preview that
 * counts nothing because a confirm is unfinished is its own case, never a count of zero.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { TakeBackPreviewRead } from "./TakeBackPreviewRead.value.ts"

/**
 * No confirm of the import is stored, a confirm in force is being written, or a take-back's reach is counted
 *
 * **Details**
 *
 * Which of the three a stored preview is.
 *
 * @see {@link StoredTakeBackPreviewKind.Encoded} for the input alternatives including `"NotConfirmed"` and `"StillWriting"`
 * @category models
 */
export const StoredTakeBackPreviewKind = LiteralKit(["NotConfirmed", "StillWriting", "Counted"]).pipe(
  $I.annotate("StoredTakeBackPreviewKind", {
    description:
      "No confirm of the import is stored, a confirm in force is being written, or a take-back's reach is counted"
  })
)
export type StoredTakeBackPreviewKind = typeof StoredTakeBackPreviewKind.Type
export declare namespace StoredTakeBackPreviewKind {
  /**
   * The `StoredTakeBackPreviewKind` shape as it is encoded.
   *
   * @see {@link StoredTakeBackPreviewKind} for the schema that distinguishes the cases including `"NotConfirmed"` and `"StillWriting"`
   * @category models
   */
  export type Encoded = "NotConfirmed" | "StillWriting" | "Counted"
}

/**
 * No confirm of the import is stored for the organization, so there is nothing to take back
 *
 * @see {@link NotConfirmedPreview.Encoded} for the `kind` field
 * @category models
 */
export class NotConfirmedPreview extends S.Opaque<NotConfirmedPreview, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("NotConfirmed") }).pipe(
    $I.annotate("NotConfirmedPreview", {
      description: "No confirm of the import is stored for the organization, so there is nothing to take back"
    })
  )
) {}
export declare namespace NotConfirmedPreview {
  /**
   * The `NotConfirmedPreview` shape as it is encoded.
   *
   * @see {@link NotConfirmedPreview} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "NotConfirmed"
  }
}

/**
 * A confirm in force is still having its items written, so what a take-back would do cannot be counted yet
 *
 * @see {@link StillWritingPreview.Encoded} for the `kind` and `preview` fields
 * @category models
 */
export class StillWritingPreview extends S.Opaque<StillWritingPreview, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("StillWriting"),
    preview: TakeBackPreviewRead.pipe(
      S.annotateKey({
        description:
          "The confirms in force and the items earlier take-backs kept, with nothing counted to remove or put back"
      })
    )
  }).pipe(
    $I.annotate("StillWritingPreview", {
      description:
        "A confirm in force is still having its items written, so what a take-back would do cannot be counted yet"
    })
  )
) {}
export declare namespace StillWritingPreview {
  /**
   * The `StillWritingPreview` shape as it is encoded.
   *
   * @see {@link StillWritingPreview} for the schema that checks the `kind` and `preview` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "StillWriting"
    readonly preview: TakeBackPreviewRead.Encoded
  }
}

/**
 * Every confirm in force has its items written, and what a take-back would do is counted
 *
 * @see {@link CountedPreview.Encoded} for the `kind` and `preview` fields
 * @category models
 */
export class CountedPreview extends S.Opaque<CountedPreview, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Counted"),
    preview: TakeBackPreviewRead.pipe(S.annotateKey({ description: "What a take-back would do now" }))
  }).pipe(
    $I.annotate("CountedPreview", {
      description: "Every confirm in force has its items written, and what a take-back would do is counted"
    })
  )
) {}
export declare namespace CountedPreview {
  /**
   * The `CountedPreview` shape as it is encoded.
   *
   * @see {@link CountedPreview} for the schema that checks the `kind` and `preview` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Counted"
    readonly preview: TakeBackPreviewRead.Encoded
  }
}

/**
 * What a store reads of a take-back of an import, read with the union's own `match` and `guards`.
 *
 * **Details**
 *
 * `shown` is the preview a stored answer carries, counted or not: none only where the model holds no confirm of the
 * import.
 *
 * **Example** (Read the preview of an import nobody confirmed)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { StoredTakeBackPreview } from "@inventory/catalog-domain/Import/values/StoredTakeBackPreview.value"
 *
 * StoredTakeBackPreview.shown(StoredTakeBackPreview.cases.NotConfirmed.make({})) // => O.none()
 * ```
 *
 * @see {@link StoredTakeBackPreview.Encoded} for the input alternatives including `NotConfirmedPreview.Encoded` and `StillWritingPreview.Encoded`
 * @category models
 */
export const StoredTakeBackPreview = StoredTakeBackPreviewKind.mapMembers(() =>
  Tuple.make(NotConfirmedPreview, StillWritingPreview, CountedPreview)
).pipe(
  $I.annotate("StoredTakeBackPreview", {
    description: "What a store reads of a take-back of an import, read with the union's own `match` and `guards`."
  }),
  S.toTaggedUnion("kind"),
  withStatics((schema) => ({
    shown: schema.match({
      NotConfirmed: (): O.Option<TakeBackPreviewRead> => O.none(),
      StillWriting: ({ preview }) => O.some(TakeBackPreviewRead.make(preview)),
      Counted: ({ preview }) => O.some(TakeBackPreviewRead.make(preview))
    })
  }))
)
export type StoredTakeBackPreview = typeof StoredTakeBackPreview.Type
export declare namespace StoredTakeBackPreview {
  /**
   * The `StoredTakeBackPreview` shape as it is encoded.
   *
   * @see {@link StoredTakeBackPreview} for the schema that distinguishes the cases including `NotConfirmedPreview.Encoded` and `StillWritingPreview.Encoded`
   * @category models
   */
  export type Encoded = NotConfirmedPreview.Encoded | StillWritingPreview.Encoded | CountedPreview.Encoded
}
