/**
 * `beep` is the one door to every CLI of the repository (Benjamin, 2026-12-03,
 * explorations/ideal-architecture/decisions/2026-12-03-beep-is-the-one-door-to-every-cli.md): `bun run beep app ...`
 * and `bun run beep ontology ...` hand every word after the group to the app's and the ontology's own CLIs, which keep
 * their commands. What is here: which CLIs are forwarded to, and the failure that carries a forwarded CLI's exit code.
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
 * A CLI `beep` forwards to, named by the group a call starts with: the app's (`apps/inventory/cli`) or the ontology's
 * (`packages/ontology`).
 *
 * @category models
 */
// literal-case: typed on the command line: the group word of `bun run beep agents|app|ontology`
export const Forwarded = LiteralKit(["agents", "app", "ontology"]).pipe(
  $I.annotate("Forwarded", { description: "A CLI beep forwards a call to, by the group that names it" })
)
export type Forwarded = typeof Forwarded.Type
/** The encoded value of `Forwarded`, written out. */
export declare namespace Forwarded {
  /**
   * The encoded form accepted by the `Forwarded` schema, with `brand`.
   *
   * @category models
   */
  export type Encoded = "agents" | "app" | "ontology"
}

/**
 * Where a CLI beep forwards to lives, and how its group is described
 *
 * **Details**
 *
 * Where a forwarded CLI lives: its package's folder from the root, where it runs as its `package.json` lines run it,
 * and its entry from that folder.
 *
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
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ForwardFailed"
    readonly cli: Forwarded.Encoded
    readonly code: number
  }
}
