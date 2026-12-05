/**
 * A tool a command runs as a `package.json` line did, its output the terminal's own: the program, its words, the folder
 * it runs from and the variables it is given (goals/root-scripts, step 4). The lines that ran a tool and no command
 * (`oxfmt --check`, `syncpack lint`, `alchemy dev …`) became commands, so each runs the same tool the same way from
 * any folder, and a law can be a task of the tooling package (step 2) while its tool still runs from the root.
 *
 * @packageDocumentation
 */

import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * A tool a command runs, from a folder, its output the terminal's
 *
 * **Details**
 *
 * One run of a tool: a program installed at the root (`node_modules/.bin/<tool>`), else one on the path (`bun`), with
 * its words, from a folder named from the root, given the variables beside the inherited ones.
 *
 * @category models
 */
export class ToolRun extends S.Class<ToolRun, { readonly brand: unique symbol }>($I.id("ToolRun"))(
  {
    tool: S.String.pipe(S.annotateKey({ description: "The program: installed at the root, else found on the path" })),
    args: S.Array(S.String).pipe(S.annotateKey({ description: "Its words, as the package.json line wrote them" })),
    folder: S.String.pipe(S.annotateKey({ description: "The folder it runs from, from the root; '.' for the root" })),
    env: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Variables given beside the inherited environment" })
    )
  },
  { description: "A tool a command runs, from a folder, its output the terminal's" }
) {}
export declare namespace ToolRun {
  /**
   * The encoded value of `ToolRun`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly tool: string
    readonly args: ReadonlyArray<string>
    readonly folder: string
    readonly env: { readonly [name: string]: string }
  }
}

/**
 * A tool failed and said why: exit with its code
 *
 * **Details**
 *
 * A tool ended with an exit code other than 0. It printed why itself, so nothing more is said; the code becomes the
 * command's own.
 *
 * @category errors
 */
export class ToolFailed extends S.TaggedError<ToolFailed, { readonly brand: unique symbol }>($I.id("ToolFailed"))(
  "ToolFailed",
  {
    tool: S.String.pipe(S.annotateKey({ description: "The program that failed" })),
    code: S.Int.pipe(S.annotateKey({ description: "Its exit code" }))
  },
  { description: "A tool failed and said why: exit with its code" }
) {
  override readonly [Runtime.errorExitCode] = this.code
}
export declare namespace ToolFailed {
  /**
   * The encoded value of `ToolFailed`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ToolFailed"
    readonly tool: string
    readonly code: number
  }
}
