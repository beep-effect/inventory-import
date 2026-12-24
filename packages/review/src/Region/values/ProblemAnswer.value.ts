/**
 * Describes what can settle a row problem, including an accepted fix, a choice or a typed value.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { ColumnKey } from "../../Draft/values/ColumnKey.value.ts"
import { $I } from "../../internal/identity.ts"
import { Choice } from "./Choice.value.ts"
import { Fix } from "./Fix.value.ts"

/**
 * What settles a problem: a fix to accept, a pick between choices, a value to type, or none
 *
 * **Details**
 *
 * What would settle a problem: a fix to accept, a pick between equal choices, a value to type, or nothing on this
 * screen (the person leaves the row out).
 *
 * @see {@link AnswerKind.Encoded} for the input alternatives including `"Fix"` and `"Pick"`
 * @category models
 */
export const AnswerKind = LiteralKit(["Fix", "Pick", "Type", "None"]).pipe(
  $I.annotate("AnswerKind", {
    description: "What settles a problem: a fix to accept, a pick between choices, a value to type, or none"
  })
)

export type AnswerKind = typeof AnswerKind.Type
export declare namespace AnswerKind {
  /**
   * The encoded value of `AnswerKind`, written out.
   *
   * @see {@link AnswerKind} for the schema that distinguishes the cases including `"Fix"` and `"Pick"`
   * @category models
   */
  export type Encoded = "Fix" | "Pick" | "Type" | "None"
}

/**
 * What would settle a problem, as the caller offers it
 *
 * **Details**
 *
 * What would settle a problem, as the caller offers it. `Fix`: a change to accept (`column` is the cell the problem is
 * in, when it is in one). `Pick`: equal buttons for the values in `choices`, none proposed in the cell; picking one is
 * the person's own value for `column`. `Type`: a value to type into `column`. `None`: nothing on this screen; the
 * person leaves the row out. Branch with `ProblemAnswer.match`.
 *
 * @see {@link ProblemAnswer.Encoded} for the input alternatives including `Proposal.Encoded` and `Pick.Encoded`
 * @category models
 */
export const ProblemAnswer = AnswerKind.toTaggedUnion("kind")({
  Fix: {
    fix: S.suspend(() => Fix).pipe(S.annotateKey({ description: "The change that would settle it" })),
    column: S.Option(ColumnKey).pipe(S.annotateKey({ description: "The cell the problem is in, when it is in one" }))
  },
  Pick: {
    column: ColumnKey.pipe(S.annotateKey({ description: "The cell the picked value is written to" })),
    choices: S.Array(Choice)
      .check(S.isMinLength(1))
      .pipe(
        S.annotateKey({
          description:
            "The values the person chooses between, as equal buttons, none proposed. Never empty: a picker with no " +
            "answers would leave the person nothing to press (Benjamin, 2026-12-01)."
        })
      )
  },
  Type: {
    column: ColumnKey.pipe(S.annotateKey({ description: "The cell the person types a value into" }))
  },
  None: {}
}).pipe(
  $I.annotate("ProblemAnswer", { description: "What would settle a problem, as the caller offers it" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type ProblemAnswer = typeof ProblemAnswer.Type
export declare namespace ProblemAnswer {
  /**
   * A change to accept.
   *
   * @category models
   */
  export type Proposal = Extract<ProblemAnswer, { readonly kind: "Fix" }>
  /**
   * A pick between equal choices.
   *
   * @category models
   */
  export type Pick = Extract<ProblemAnswer, { readonly kind: "Pick" }>
  /**
   * A value to type.
   *
   * @category models
   */
  export type Type = Extract<ProblemAnswer, { readonly kind: "Type" }>
  /**
   * Nothing on this screen.
   *
   * @category models
   */
  export type None = Extract<ProblemAnswer, { readonly kind: "None" }>
  /**
   * The encoded form accepted by the `ProblemAnswer` schema.
   *
   * @see {@link ProblemAnswer} for the schema that distinguishes the cases including `Proposal.Encoded` and `Pick.Encoded`
   * @category models
   */
  export type Encoded = Proposal.Encoded | Pick.Encoded | Type.Encoded | None.Encoded
  /**
   * The serialized Proposal case of ProblemAnswer, available as `Encoded`.
   *
   * @category models
   */
  export namespace Proposal {
    /**
     * The `Proposal` case of `ProblemAnswer` in its serialized form, with `fix`, `column`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Fix"
      readonly fix: Fix.Encoded
      readonly column: O.Option<ColumnKey.Encoded>
    }
  }
  /**
   * The serialized Pick case of ProblemAnswer, available as `Encoded`.
   *
   * @category models
   */
  export namespace Pick {
    /**
     * The `Pick` case of `ProblemAnswer` in its serialized form, with `column`, `choices`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Pick"
      readonly column: ColumnKey.Encoded
      readonly choices: ReadonlyArray<Choice.Encoded>
    }
  }
  /**
   * The serialized Type case of ProblemAnswer, available as `Encoded`.
   *
   * @category models
   */
  export namespace Type {
    /**
     * The `Type` case of `ProblemAnswer` in its serialized form, with `column`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Type"
      readonly column: ColumnKey.Encoded
    }
  }
  /**
   * The serialized None case of ProblemAnswer, available as `Encoded`.
   *
   * @category models
   */
  export namespace None {
    /**
     * The `None` case of `ProblemAnswer` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "None"
    }
  }
}
