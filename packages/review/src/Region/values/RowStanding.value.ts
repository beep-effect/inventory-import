/**
 * Describes the status supplied for a row before the person makes a review decision.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { Problem } from "./Problem.value.ts"

/**
 * A row as the caller hands it in: nothing wrong, a problem, left out by its rule, or already stored
 *
 * **Details**
 *
 * What the caller says of a row before the person decides anything: nothing is wrong, it has a problem, the caller's
 * rule left it out, or its record is already stored.
 *
 * @see {@link RowStandingKind.Encoded} for the input alternatives including `"Open"` and `"Problem"`
 * @category models
 */
export const RowStandingKind = LiteralKit(["Open", "Problem", "LeftOut", "Stored"]).pipe(
  $I.annotate("RowStandingKind", {
    description: "A row as the caller hands it in: nothing wrong, a problem, left out by its rule, or already stored"
  })
)

export type RowStandingKind = typeof RowStandingKind.Type
export declare namespace RowStandingKind {
  /**
   * The encoded value of `RowStandingKind`, written out.
   *
   * @see {@link RowStandingKind} for the schema that distinguishes the cases including `"Open"` and `"Problem"`
   * @category models
   */
  export type Encoded = "Open" | "Problem" | "LeftOut" | "Stored"
}

/**
 * What the caller says of a row before the person decides
 *
 * **Details**
 *
 * What the caller says of a row before the person decides anything. `Open`: nothing is wrong, the row is ready.
 * `Problem`: why it needs the person, and where it is counted. `LeftOut`: the caller's own rule leaves it out, with
 * the sentence that says why. `Stored`: its record is already in the system. Branch with `RowStanding.match`.
 *
 * @see {@link RowStanding.Encoded} for the input alternatives including `Open.Encoded` and `Problem.Encoded`
 * @category models
 */
export const RowStanding = RowStandingKind.toTaggedUnion("kind")({
  Open: {},
  Problem: {
    problem: S.suspend(() => Problem).pipe(S.annotateKey({ description: "Why this row needs the person" })),
    blocked: S.Option(S.Boolean).pipe(
      S.annotateKey({
        description:
          "The caller's own word on where the row is counted: `true` under `words.cannot` (it cannot be imported as " +
          "written, whatever its first problem), `false` under `words.needs`. None: the problem's `tone` says."
      })
    )
  },
  LeftOut: {
    reason: S.String.pipe(
      S.annotateKey({
        description:
          "The sentence that says why the caller's rule leaves the row out (a copy of a row the person kept, naming " +
          'that row). Nobody decided this row: it counts under `words.out`, shows the sentence and offers no "Put ' +
          'back".'
      })
    ),
    problem: S.Option(S.suspend(() => Problem)).pipe(
      S.annotateKey({
        description:
          "What the row still offers: a problem whose `rivals` is the kept row offers that row side by side and a " +
          "new value for the problem's column. It is not asked and not counted. None: the region reads the row from " +
          "its rivals and its decision."
      })
    )
  },
  Stored: {}
}).pipe($I.annotate("RowStanding", { description: "What the caller says of a row before the person decides" }))

export type RowStanding = typeof RowStanding.Type
export declare namespace RowStanding {
  /**
   * Nothing is wrong.
   *
   * @category models
   */
  export type Open = Extract<RowStanding, { readonly kind: "Open" }>
  /**
   * Why the row needs the person.
   *
   * @category models
   */
  export type Problem = Extract<RowStanding, { readonly kind: "Problem" }>
  /**
   * Left out by the caller's rule.
   *
   * @category models
   */
  export type LeftOut = Extract<RowStanding, { readonly kind: "LeftOut" }>
  /**
   * Already stored.
   *
   * @category models
   */
  export type Stored = Extract<RowStanding, { readonly kind: "Stored" }>
  /**
   * The encoded form accepted by the `RowStanding` schema.
   *
   * @see {@link RowStanding} for the schema that distinguishes the cases including `Open.Encoded` and `Problem.Encoded`
   * @category models
   */
  export type Encoded = Open.Encoded | Problem.Encoded | LeftOut.Encoded | Stored.Encoded
  /**
   * The serialized Open case of RowStanding, available as `Encoded`.
   *
   * @category models
   */
  export namespace Open {
    /**
     * The `Open` case of `RowStanding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Open"
    }
  }
  /**
   * The serialized Problem case of RowStanding, available as `Encoded`.
   *
   * @category models
   */
  export namespace Problem {
    /**
     * The `Problem` case of `RowStanding` in its serialized form, with `problem`, `blocked`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Problem"
      readonly problem: ProblemEncoded
      readonly blocked: O.Option<boolean>
    }
  }
  /**
   * The serialized LeftOut case of RowStanding, available as `Encoded`.
   *
   * @category models
   */
  export namespace LeftOut {
    /**
     * The `LeftOut` case of `RowStanding` in its serialized form, with `reason`, `problem`.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "LeftOut"
      readonly reason: string
      readonly problem: O.Option<ProblemEncoded>
    }
  }
  /**
   * The serialized Stored case of RowStanding, available as `Encoded`.
   *
   * @category models
   */
  export namespace Stored {
    /**
     * The `Stored` case of `RowStanding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Stored"
    }
  }
}
type ProblemEncoded = Problem.Encoded
