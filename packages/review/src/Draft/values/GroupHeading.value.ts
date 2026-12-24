/**
 * Names a group of related fixes for its heading in the review list.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * A group named by its one value, by the caller's label, or by none when its rows end in different values
 *
 * **Details**
 *
 * How a group of fixes is named in its heading and on its button: by the one value its rows end in, by the caller's
 * label for the change, or, when its rows end in different values and no label was given, by no value at all.
 *
 * @see {@link GroupHeadingKind.Encoded} for the input alternatives including `"Value"` and `"Labelled"`
 * @category models
 */
export const GroupHeadingKind = LiteralKit(["Value", "Labelled", "Mixed"]).pipe(
  $I.annotate("GroupHeadingKind", {
    description:
      "A group named by its one value, by the caller's label, or by none when its rows end in different values"
  })
)

export type GroupHeadingKind = typeof GroupHeadingKind.Type
export declare namespace GroupHeadingKind {
  /**
   * The encoded value of `GroupHeadingKind`, written out.
   *
   * @see {@link GroupHeadingKind} for the schema that distinguishes the cases including `"Value"` and `"Labelled"`
   * @category models
   */
  export type Encoded = "Value" | "Labelled" | "Mixed"
}

/**
 * How a group of fixes is named in its heading
 *
 * **Details**
 *
 * How a group of fixes is named in its heading and on its button. `Value`: by the one value its rows end in (the
 * group's `to`). `Labelled`: by the fix's `label`, when its rows end in different values. `Mixed`: its rows end in
 * different values and the caller gave no label, so the heading and its button name no value at all ("Accept for the
 * 2 ticked"), and each row shows its own old and new value. Branch with `GroupHeading.match`.
 *
 * @see {@link GroupHeading.Encoded} for the input alternatives including `Value.Encoded` and `Labelled.Encoded`
 * @category models
 */
export const GroupHeading = GroupHeadingKind.toTaggedUnion("kind")({
  Value: {},
  Labelled: {
    label: S.String.pipe(S.annotateKey({ description: "The fix's `label`: what the change is called" }))
  },
  Mixed: {}
}).pipe($I.annotate("GroupHeading", { description: "How a group of fixes is named in its heading" }))

export type GroupHeading = typeof GroupHeading.Type
export declare namespace GroupHeading {
  /**
   * Named by its one value.
   *
   * @category models
   */
  export type Value = Extract<GroupHeading, { readonly kind: "Value" }>
  /**
   * Named by the caller's label.
   *
   * @category models
   */
  export type Labelled = Extract<GroupHeading, { readonly kind: "Labelled" }>
  /**
   * Named by no value.
   *
   * @category models
   */
  export type Mixed = Extract<GroupHeading, { readonly kind: "Mixed" }>
  /**
   * The encoded form accepted by the `GroupHeading` schema.
   *
   * @see {@link GroupHeading} for the schema that distinguishes the cases including `Value.Encoded` and `Labelled.Encoded`
   * @category models
   */
  export type Encoded = Value.Encoded | Labelled.Encoded | Mixed.Encoded
  /**
   * The serialized Value case of GroupHeading, available as `Encoded`.
   *
   * @category models
   */
  export namespace Value {
    /**
     * The `Value` case of `GroupHeading` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Value"
    }
  }
  /**
   * The serialized Labelled case of GroupHeading, available as `Encoded`.
   *
   * @category models
   */
  export namespace Labelled {
    /**
     * The `Labelled` case of `GroupHeading` in its serialized form, with `label`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Labelled"
      readonly label: string
    }
  }
  /**
   * The serialized Mixed case of GroupHeading, available as `Encoded`.
   *
   * @category models
   */
  export namespace Mixed {
    /**
     * The `Mixed` case of `GroupHeading` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Mixed"
    }
  }
}
