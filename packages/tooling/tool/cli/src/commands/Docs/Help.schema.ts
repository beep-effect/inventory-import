/**
 * What the help law of `docs check` finds: every command, flag and argument of the three CLIs has a description, and
 * every command an example
 * (explorations/ideal-architecture/decisions/2026-12-03-help-is-the-source-of-the-commands-documentation.md).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { HelpGap } from "@beep/cli-help/HelpTree"
import { $RepoCliId } from "@beep/identity/packages"

const $I = $RepoCliId.create("commands/Docs/Help.schema")

/**
 * One finding of the help law: a gap in a CLI's help, or the help of every CLI whole.
 *
 * @category schemas
 */
export const HelpFinding = S.TaggedUnion({
  Lacks: {
    gap: HelpGap.pipe(S.annotateKey({ description: "What one command's help lacks" }))
  },
  Whole: {
    clis: S.Int.pipe(S.annotateKey({ description: "How many CLIs' help was read" })),
    commands: S.Int.pipe(S.annotateKey({ description: "How many commands they hold, each root among them" }))
  }
}).pipe($I.annoteSchema("HelpFinding", { description: "What the help law finds in the CLIs' help" }))
/** The decoded value of `HelpFinding`. */
export type HelpFinding = typeof HelpFinding.Type
/** Each case of `HelpFinding`, and the encoded values written out. */
export declare namespace HelpFinding {
  export type Lacks = Extract<HelpFinding, { readonly _tag: "Lacks" }>
  export namespace Lacks {
    export interface Encoded {
      readonly _tag: "Lacks"
      readonly gap: HelpGap.Encoded
    }
  }
  export type Whole = Extract<HelpFinding, { readonly _tag: "Whole" }>
  export namespace Whole {
    export interface Encoded {
      readonly _tag: "Whole"
      readonly clis: number
      readonly commands: number
    }
  }
  export type Encoded = Lacks.Encoded | Whole.Encoded
}
