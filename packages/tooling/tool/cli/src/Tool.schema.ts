/**
 * Describes how a CLI command invokes an external tool. Its executable, arguments, working directory and
 * environment are explicit so the same command works from any folder and can pass output to the caller's terminal.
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
 * One run of a tool: a program installed at the workspace root, falling back to the executable search path, with
 * its words, from a folder named from the root, given the variables beside the inherited ones.
 *
 * @see {@link ToolRun.Encoded} for fields such as `tool` and `args`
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
   * @see {@link ToolRun} for the schema that checks fields such as `tool` and `args`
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
 * @see {@link ToolFailed.Encoded} for fields such as `_tag` and `tool`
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
   * @see {@link ToolFailed} for the schema that checks fields such as `_tag` and `tool`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ToolFailed"
    readonly tool: string
    readonly code: number
  }
}
