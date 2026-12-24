/**
 * Models the CLI groups that forward arguments and the failure that carries the child process’s exit code.
 *
 * **Details**
 *
 * decision: beep-is-the-one-door-to-every-cli
 *
 * @packageDocumentation
 */

import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * A CLI beep forwards a call to, by the group that names it
 *
 * **Details**
 *
 * The first argument selects the forwarded CLI: the agent record, the inventory app, the knowledge CLI, the app map or the ontology. The selected CLI parses the remaining arguments.
 *
 * @see {@link Forwarded.Encoded} for the input alternatives including `"agents"` and `"app"`
 * @category models
 */
// literal-case: typed on the command line: the group word of `bun run beep agents|app|knowledge|map|ontology`
export const Forwarded = LiteralKit(["agents", "app", "knowledge", "map", "ontology"]).pipe(
  $I.annotate("Forwarded", { description: "A CLI beep forwards a call to, by the group that names it" })
)
export type Forwarded = typeof Forwarded.Type
export declare namespace Forwarded {
  /**
   * `Forwarded` encodes as `"agents"`, `"app"`, `"knowledge"`, `"map"`, or `"ontology"`.
   *
   * @see {@link Forwarded} for the schema that distinguishes the cases including `"agents"` and `"app"`
   * @category models
   */
  export type Encoded = "agents" | "app" | "knowledge" | "map" | "ontology"
}

/**
 * Where a CLI beep forwards to lives, and how its group is described
 *
 * **Details**
 *
 * Where a forwarded CLI lives: its package's folder from the root, where it runs as its `package.json` lines run it,
 * and its entry from that folder.
 *
 * @see {@link ForwardTarget.Encoded} for fields such as `folder` and `entry`
 * @category models
 */
export class ForwardTarget extends S.Class<ForwardTarget, { readonly brand: unique symbol }>($I.id("ForwardTarget"))(
  {
    folder: S.String.pipe(S.annotateKey({ description: "The CLI's package folder, from the root; the run's folder" })),
    entry: S.String.pipe(S.annotateKey({ description: "The CLI's bin.main.ts, from its package folder" })),
    description: S.String.pipe(S.annotateKey({ description: "What `beep --help` says of the group" }))
  },
  { description: "Where a CLI beep forwards to lives, and how its group is described" }
) {}
export declare namespace ForwardTarget {
  /**
   * The encoded value of `ForwardTarget`, written out.
   *
   * @see {@link ForwardTarget} for the schema that checks fields such as `folder` and `entry`
   * @category models
   */
  export interface Encoded {
    readonly folder: string
    readonly entry: string
    readonly description: string
  }
}

/**
 * A forwarded CLI failed and said why: exit with its code
 *
 * **Details**
 *
 * A forwarded CLI ended with an exit code other than 0. It has said why itself, so nothing more is printed; the code
 * becomes `beep`'s own.
 *
 * @see {@link ForwardFailed.Encoded} for fields such as `_tag` and `cli`
 * @category errors
 */
export class ForwardFailed extends S.TaggedError<ForwardFailed, { readonly brand: unique symbol }>(
  $I.id("ForwardFailed")
)(
  "ForwardFailed",
  {
    cli: Forwarded.pipe(S.annotateKey({ description: "The CLI the call was forwarded to" })),
    code: S.Int.pipe(S.annotateKey({ description: "Its exit code" }))
  },
  { description: "A forwarded CLI failed and said why: exit with its code" }
) {
  override readonly [Runtime.errorExitCode] = this.code
}
export declare namespace ForwardFailed {
  /**
   * The encoded value of `ForwardFailed`, written out.
   *
   * @see {@link ForwardFailed} for the schema that checks fields such as `_tag` and `cli`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ForwardFailed"
    readonly cli: Forwarded.Encoded
    readonly code: number
  }
}
