/**
 * The shared turbo cache, as the repository's stack writes it to GitHub (goals/ci-speed, step 9). The cache Worker is
 * beep-effect's, and this repository is its team `inventory` (decision "CI speed: the split, the seeds, the cache and
 * the run counts", 3): a pull request's run reads with one token, a push to main writes with another, and the
 * workstation writes with its own (decision "who writes to the cache", 1).
 *
 * Must not break: the write token is only ever an environment's secret, in an environment only main may use, so no
 * pull request's run holds it; and settings given in part stop the stack, rather than leave CI with a cache that
 * answers every request with a refusal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * This repository's team on the cache Worker: beep-effect's `cachePolicy` names it, and a token of it is refused for
 * any other team.
 *
 * @category constants
 */
export const cacheTeam = "inventory"

/**
 * The variable of the cache Worker's address: a GitHub variable the workflow reads, and what the stack reads it from.
 *
 * @category constants
 */
export const cacheApiVariable = "TURBO_CACHE_API"

/**
 * The GitHub variable that names the team, written from {@link cacheTeam}.
 *
 * @category constants
 */
export const cacheTeamVariable = "TURBO_CACHE_TEAM"

/**
 * The variable of the read token (principal `ci-pr`): a repository secret, which GitHub never hands a fork's run.
 *
 * @category constants
 */
export const cacheReadTokenVariable = "TURBO_CACHE_READ_TOKEN"

/**
 * The variable of the write token (principal `ci-main`): a secret of {@link cacheWriteEnvironment} alone.
 *
 * @category constants
 */
export const cacheWriteTokenVariable = "TURBO_CACHE_WRITE_TOKEN"

/**
 * The environment that holds the write token, which only a run for main may use: a push to main writes its results
 * there, and nothing else does.
 *
 * @category constants
 */
export const cacheWriteEnvironment = "turbo-cache-write"

/**
 * A required setting of the shared turbo cache
 *
 * **Details**
 *
 * The three settings that must be supplied together.
 *
 * @category models
 */
// literal-case: names of GitHub Actions variables for the Turborepo cache
export const CacheVariable = LiteralKit([cacheApiVariable, cacheReadTokenVariable, cacheWriteTokenVariable]).pipe(
  $I.annotate("CacheVariable", { description: "A required setting of the shared turbo cache" })
)

/**
 * The decoded value of `CacheVariable`.
 *
 * @category models
 */
export type CacheVariable = typeof CacheVariable.Type

/**
 * `CacheVariable` on the wire.
 *
 * @category models
 */
export declare namespace CacheVariable {
  // literal-case: names of GitHub Actions variables for the Turborepo cache
  export type Encoded = "TURBO_CACHE_API" | "TURBO_CACHE_READ_TOKEN" | "TURBO_CACHE_WRITE_TOKEN"
}

const MissingCacheVariables = S.Union([
  S.Tuple([CacheVariable]),
  S.Tuple([CacheVariable, CacheVariable]).check(S.isUnique())
]).pipe($I.annotate("MissingCacheVariables", { description: "One or two distinct missing cache settings" }))

/**
 * The repository's stack was given the shared cache's settings in part
 *
 * **Details**
 *
 * The repository's stack was given some of the cache's settings and not all of them.
 *
 * @category errors
 */
export class IncompleteCacheSettings extends S.TaggedError<IncompleteCacheSettings, { readonly brand: unique symbol }>(
  $I.id("IncompleteCacheSettings")
)(
  "IncompleteCacheSettings",
  {
    missing: MissingCacheVariables.pipe(S.annotateKey({ description: "The variables that were not given" }))
  },
  {
    description: "The repository's stack was given the shared cache's settings in part"
  }
) {
  /** What is missing, and where each is written. */
  override get message(): string {
    return (
      `The repository's stack was given part of the shared turbo cache's settings: ${A.join(this.missing, ", ")} ` +
      `${this.missing.length === 1 ? "is" : "are"} not set, and CI would hold a cache it cannot use. Write the two ` +
      `tokens as references in packages/infra/env/op.env.local (${cacheReadTokenVariable} and ` +
      `${cacheWriteTokenVariable}="op://<vault>/<item>/<field>", the inventory team's ci-pr and ci-main tokens) and ` +
      `the Worker's address as ${cacheApiVariable} in the root's .env, then deploy the stack again. To deploy without ` +
      `the cache, set none of the three.`
    )
  }
}

/**
 * `IncompleteCacheSettings` on the wire.
 *
 * @category errors
 */
export declare namespace IncompleteCacheSettings {
  /**
   * The encoded form accepted by the `IncompleteCacheSettings` schema, with `missing`.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "IncompleteCacheSettings"
    readonly missing: readonly [CacheVariable.Encoded] | readonly [CacheVariable.Encoded, CacheVariable.Encoded]
  }
}

/**
 * The cache's settings from what the owner gave: all three, none (the stack then writes no cache setting, and CI
 * runs with turbo's local cache only), or a refusal naming what is missing.
 *
 * **Example** (Distinguishing local, remote and incomplete cache settings)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { cacheSettingsOf } from "@beep/infra/TurboCache"
 *
 * const api = O.some("https://cache.example")
 * const none = O.none<string>()
 * const local = cacheSettingsOf({ api: none, read: none, write: none })
 * local // => Result.succeed(O.none())
 * const remote = cacheSettingsOf({ api, read: O.some("reader"), write: O.some("writer") })
 * remote // => Result.succeed(O.some({ api: "https://cache.example", read: "reader", write: "writer" }))
 * const partial = cacheSettingsOf({ api, read: none, write: none })
 * const missing = Result.isFailure(partial) ? partial.failure.missing : []
 * missing // => ["TURBO_CACHE_READ_TOKEN", "TURBO_CACHE_WRITE_TOKEN"]
 * ```
 */
export const cacheSettingsOf = <Token>(given: {
  readonly api: O.Option<string>
  readonly read: O.Option<Token>
  readonly write: O.Option<Token>
}): Result.Result<
  O.Option<{ readonly api: string; readonly read: Token; readonly write: Token }>,
  IncompleteCacheSettings
> => {
  const absent: ReadonlyArray<readonly [CacheVariable, boolean]> = [
    [cacheApiVariable, O.isNone(given.api)],
    [cacheReadTokenVariable, O.isNone(given.read)],
    [cacheWriteTokenVariable, O.isNone(given.write)]
  ]
  const missing = A.filterMap(absent, ([variable, isAbsent]) => (isAbsent ? Result.succeed(variable) : Result.failVoid))
  if (missing.length === absent.length) return Result.succeed(O.none())
  return A.matchLeft(missing, {
    onEmpty: () => Result.succeed(O.all({ api: given.api, read: given.read, write: given.write })),
    onNonEmpty: (first, rest) =>
      Result.fail(
        IncompleteCacheSettings.make({
          missing: O.match(A.head(rest), { onNone: () => [first], onSome: (second) => [first, second] })
        })
      )
  })
}
