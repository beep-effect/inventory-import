/**
 * Describes gaps in CLI help. Commands, flags and arguments need descriptions, and each command needs an example.
 *
 * **Details**
 *
 * decision: help-is-the-source-of-the-commands-documentation
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { HelpGap } from "@beep/cli-help/HelpTree"

import { $I } from "../../internal/identity.ts"

/**
 * What the help law finds in the CLIs' help
 *
 * **Details**
 *
 * One finding of the help law: a gap in a CLI's help, or the help of every CLI whole.
 *
 * @see {@link HelpFinding.Encoded} for the input alternatives `Lacks.Encoded` and `Whole.Encoded`
 * @category models
 */
export const HelpFinding = S.TaggedUnion({
  Lacks: {
    gap: HelpGap.pipe(S.annotateKey({ description: "What one command's help lacks" }))
  },
  Whole: {
    clis: S.Int.pipe(S.annotateKey({ description: "How many CLIs' help was read" })),
    commands: S.Int.pipe(S.annotateKey({ description: "How many commands they hold, each root among them" }))
  }
}).pipe($I.annotate("HelpFinding", { description: "What the help law finds in the CLIs' help" }))
export type HelpFinding = typeof HelpFinding.Type
export declare namespace HelpFinding {
  /**
   * Narrows `HelpFinding` to records whose `_tag` is `"Lacks"`. Read the decoded payload from `gap`.
   *
   * @category models
   */
  export type Lacks = Extract<HelpFinding, { readonly _tag: "Lacks" }>
  /**
   * The wire representation of the `Lacks` case of `HelpFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Lacks {
    /**
     * The `Lacks` case of `HelpFinding` in its serialized form, with `gap`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Lacks"
      readonly gap: HelpGap.Encoded
    }
  }
  /**
   * Narrows `HelpFinding` to records whose `_tag` is `"Whole"`.
   *
   * @category models
   */
  export type Whole = Extract<HelpFinding, { readonly _tag: "Whole" }>
  /**
   * The wire representation of the `Whole` case of `HelpFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Whole {
    /**
     * The `Whole` case of `HelpFinding` in its serialized form, with `clis`, `commands`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Whole"
      readonly clis: number
      readonly commands: number
    }
  }
  /**
   * The encoded form accepted by the `HelpFinding` schema.
   *
   * @see {@link HelpFinding} for the schema that distinguishes the cases `Lacks.Encoded` and `Whole.Encoded`
   * @category models
   */
  export type Encoded = Lacks.Encoded | Whole.Encoded
}
