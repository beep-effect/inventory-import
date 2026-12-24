/**
 * What another project can take of a law or a standard: its reach. Each law's command in `lawsCommand` carries it as
 * the `LawReach` annotation, each standard as the `reach:` key of its frontmatter; the map prints it as a column.
 *
 * **Details**
 *
 * decision: each-law-and-standard-names-its-reach-on-itself
 * decision: a-reach-is-kit-offered-to-the-kit-beep-effect-or-own
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * What another project can take of a law or a standard
 *
 * **Details**
 *
 * A law's or a standard's reach: `kit` when `create-beep-app` carries it today, `offered to the kit` when it fits any
 * repository the kit makes and is not there yet, `offered to beep-effect` when it fits every Effect codebase, `own`
 * when it is this app's alone.
 *
 * @see {@link Reach.Encoded} for the `"kit" | "offered to the kit" | "offered to beep-effect" | "own"` input
 * @category models
 */
// literal-case: the word people write by hand as `reach:` in a standard's frontmatter
export const Reach = LiteralKit(["kit", "offered to the kit", "offered to beep-effect", "own"]).pipe(
  $I.annotate("Reach", { description: "What another project can take of a law or a standard" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type Reach = typeof Reach.Type

export declare namespace Reach {
  /**
   * `Reach` encodes as `"kit"`, `"offered to the kit"`, `"offered to beep-effect"`, or `"own"`.
   *
   * @see {@link Reach} for the schema that checks the `"kit" | "offered to the kit" | "offered to beep-effect" | "own"` input
   * @category models
   */
  export type Encoded = "kit" | "offered to the kit" | "offered to beep-effect" | "own"
}

/**
 * What the `LawReach` annotation holds: the law's reach.
 *
 * @category services
 */
export interface LawReachShape {
  readonly reach: Reach
}

/**
 * The annotation a law's command carries its reach under. It has no default, so a law without one reads as none, and
 * the registry's test and `docs check` refuse it.
 *
 * @category services
 */
export class LawReach extends Context.Service<LawReach, LawReachShape>()($I.id("LawReach")) {}

/**
 * Gives a law's command its reach.
 *
 * **Example** (Reading the reach attached to a command)
 *
 * ```ts
 * import * as Context from "effect/Context"
import * as O from "effect/Option"
import * as Command from "effect/cli/Command"
 * import { LawReach, withReach } from "./Reach.schema.ts"
 *
 * const command = Command.make("sample").pipe(withReach("offered to beep-effect"))
 * command.annotations.pipe(Context.getOption(LawReach), O.map(entry => entry.reach)) // => O.some("offered to beep-effect")
 * ```
 *
 * @category combinators
 */
export const withReach = (reach: Reach) => Command.annotate(LawReach, LawReach.of({ reach }))
