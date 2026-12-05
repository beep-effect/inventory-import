/**
 * What another project can take of a law or a standard: its reach. Each law's command in `lawsCommand` carries it as
 * the `LawReach` annotation, each standard as the `reach:` key of its frontmatter; the map prints it as a column.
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
 * A law's or a standard's reach: `kit` when `create-beep-app` carries it today, `offered to the kit` when it fits any
 * repository the kit makes and is not there yet, `offered to beep-effect` when it fits every Effect codebase, `own`
 * when it is this app's alone.
 *
 * @category schemas
 */
// literal-case: the word people write by hand as `reach:` in a standard's frontmatter
export const Reach = LiteralKit(["kit", "offered to the kit", "offered to beep-effect", "own"]).pipe(
  $I.annotate("Reach", { description: "What another project can take of a law or a standard" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

/** The decoded value of `Reach`. */
export type Reach = typeof Reach.Type

/** The encoded value of `Reach`, written out. */
export declare namespace Reach {
  export type Encoded = "kit" | "offered to the kit" | "offered to beep-effect" | "own"
}

/**
 * What the `LawReach` annotation holds: the law's reach.
 *
 * @category annotations
 */
export interface LawReachShape {
  readonly reach: Reach
}

/**
 * The annotation a law's command carries its reach under. It has no default, so a law without one reads as none, and
 * the registry's test and `docs check` refuse it.
 *
 * @category annotations
 */
export class LawReach extends Context.Service<LawReach, LawReachShape>()($I.id("LawReach")) {}

/**
 * Gives a law's command its reach.
 *
 * @example assertionsCommand.pipe(withReach("offered to beep-effect"))
 * @category annotations
 */
export const withReach = (reach: Reach) => Command.annotate(LawReach, LawReach.of({ reach }))
