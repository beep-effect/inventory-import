/**
 * Describes how a cell acquired its current value, including who prepared an accepted fix.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Fix } from "../../Region/values/Fix.value.ts"
import { $I } from "../../internal/identity.ts"
import { MarkSource } from "./MarkSource.value.ts"

/**
 * How a value in force came there: typed by the person, a fix they accepted, or a rule's own fix
 *
 * **Details**
 *
 * How a value in force came to be there: the person typed or picked it, the person accepted a fix, or a rule put a
 * fix in force by itself.
 *
 * @see {@link AppliedHowKind.Encoded} for the input alternatives including `"Typed"` and `"Accepted"`
 * @category models
 */
export const AppliedHowKind = LiteralKit(["Typed", "Accepted", "Ruled"]).pipe(
  $I.annotate("AppliedHowKind", {
    description: "How a value in force came there: typed by the person, a fix they accepted, or a rule's own fix"
  })
)

export type AppliedHowKind = typeof AppliedHowKind.Type
export declare namespace AppliedHowKind {
  /**
   * The encoded value of `AppliedHowKind`, written out.
   *
   * @see {@link AppliedHowKind} for the schema that distinguishes the cases including `"Typed"` and `"Accepted"`
   * @category models
   */
  export type Encoded = "Typed" | "Accepted" | "Ruled"
}

/**
 * How a value in force came there
 *
 * **Details**
 *
 * How a value in force came there. `Typed`: the person typed or picked it. `Accepted`: the person took a fix.
 * `Ruled`: a rule put its fix in force by itself. Branch with `AppliedHow.match`.
 *
 * @see {@link AppliedHow.Encoded} for the input alternatives including `Typed.Encoded` and `Accepted.Encoded`
 * @category models
 */
export const AppliedHow = AppliedHowKind.toTaggedUnion("kind")({
  Typed: {},
  Accepted: {
    by: MarkSource.pipe(S.annotateKey({ description: "Who prepared the fix" })),
    fix: S.suspend(() => Fix).pipe(S.annotateKey({ description: "The fix the person took" }))
  },
  Ruled: {
    by: MarkSource.pipe(S.annotateKey({ description: "Who prepared the fix" })),
    fix: S.suspend(() => Fix).pipe(S.annotateKey({ description: "The fix the rule put in force" }))
  }
}).pipe($I.annotate("AppliedHow", { description: "How a value in force came there" }))

export type AppliedHow = typeof AppliedHow.Type
export declare namespace AppliedHow {
  /**
   * Typed or picked by the person.
   *
   * @category models
   */
  export type Typed = Extract<AppliedHow, { readonly kind: "Typed" }>
  /**
   * A fix the person accepted.
   *
   * @category models
   */
  export type Accepted = Extract<AppliedHow, { readonly kind: "Accepted" }>
  /**
   * A fix a rule put in force.
   *
   * @category models
   */
  export type Ruled = Extract<AppliedHow, { readonly kind: "Ruled" }>
  /**
   * The encoded form accepted by the `AppliedHow` schema.
   *
   * @see {@link AppliedHow} for the schema that distinguishes the cases including `Typed.Encoded` and `Accepted.Encoded`
   * @category models
   */
  export type Encoded = Typed.Encoded | Accepted.Encoded | Ruled.Encoded
  /**
   * The serialized Typed case of AppliedHow, available as `Encoded`.
   *
   * @category models
   */
  export namespace Typed {
    /**
     * The `Typed` case of `AppliedHow` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Typed"
    }
  }
  /**
   * The serialized Accepted case of AppliedHow, available as `Encoded`.
   *
   * @category models
   */
  export namespace Accepted {
    /**
     * The `Accepted` case of `AppliedHow` in its serialized form, with `by`, `fix`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Accepted"
      readonly by: MarkSource.Encoded
      readonly fix: Fix.Encoded
    }
  }
  /**
   * The serialized Ruled case of AppliedHow, available as `Encoded`.
   *
   * @category models
   */
  export namespace Ruled {
    /**
     * The `Ruled` case of `AppliedHow` in its serialized form, with `by`, `fix`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Ruled"
      readonly by: MarkSource.Encoded
      readonly fix: Fix.Encoded
    }
  }
}

/**
 * The fix a value in force came from: none for a value the person typed.
 *
 * @category getters
 */
export const appliedFix: (how: AppliedHow) => O.Option<Fix> = AppliedHow.match({
  Typed: () => O.none(),
  Accepted: (how) => O.some(how.fix),
  Ruled: (how) => O.some(how.fix)
})
