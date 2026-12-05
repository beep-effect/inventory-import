/**
 * What the spec check reports: one construct of a spec that could reach a server without the browser's guard.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * One construct the spec check refused, where it stands in its file
 *
 * **Details**
 *
 * A spec `map test` replays runs as Node code beside the guard, so anything that reaches Node's own network, its
 * modules or its evaluator would pass the guard by leaving the browser. The check refuses the spec before Playwright
 * loads it, and names each construct with its line.
 *
 * @category models
 */
export class SpecFinding extends S.Opaque<SpecFinding, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "Path of the spec file" })),
    line: S.Int.check(S.isGreaterThan(0)).pipe(S.annotateKey({ description: "Line of the construct, from 1" })),
    construct: S.NonEmptyString.pipe(S.annotateKey({ description: "What was refused, in words" }))
  }).pipe(
    $I.annotate("SpecFinding", {
      description: "A construct of a spec that could reach a server without the browser's guard"
    })
  )
) {}

/**
 * The encoded side of {@link SpecFinding}.
 *
 * @category models
 */
export declare namespace SpecFinding {
  /**
   * The finding as JSON carries it.
   *
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly line: number
    readonly construct: string
  }
}
