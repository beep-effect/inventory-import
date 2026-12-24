/**
 * Configures the inventory team on the shared build cache. Pull requests read results. CI's merge groups and the
 * workstation publish results with separate credentials.
 *
 * **Details**
 *
 * The repository stack stores CI’s write token in an environment restricted to main and the merge queue’s branches: a
 * merge group writes there, and so does a push to main the queue did not make. Incomplete settings stop the
 * stack before it publishes a configuration that would refuse cache requests.
 *
 * decision: 2026-11-26-repository-build-cache
 *
 * decision: 2026-11-26-workstation-build-cache-writes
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
 * The environment that holds the write token, which only a run for main or for one of the merge queue's branches may
 * use ({@link cacheWriteBranches}): a merge group writes its results there, and so does a push to main the queue did
 * not make. The queue's own push to main replays what its group wrote and takes no write token.
 *
 * @category constants
 */
export const cacheWriteEnvironment = "turbo-cache-write"

/**
 * The branches that may use {@link cacheWriteEnvironment}: main, and the merge queue's groups of main, which GitHub
 * names `gh-readonly-queue/main/pr-<n>-<sha>` (a `*` matches no `/`).
 *
 * @category constants
 */
export const cacheWriteBranches: ReadonlyArray<string> = ["main", "gh-readonly-queue/main/*"]

/**
 * A required setting of the shared turbo cache
 *
 * **Details**
 *
 * The three settings that must be supplied together.
 *
 * @see {@link CacheVariable.Encoded} for the input alternatives including `"TURBO_CACHE_API"` and `"TURBO_CACHE_READ_TOKEN"`
 * @category models
 */
// literal-case: names of GitHub Actions variables for the Turborepo cache
export const CacheVariable = LiteralKit([cacheApiVariable, cacheReadTokenVariable, cacheWriteTokenVariable]).pipe(
  $I.annotate("CacheVariable", { description: "A required setting of the shared turbo cache" })
)

export type CacheVariable = typeof CacheVariable.Type

export declare namespace CacheVariable {
  /**
   * The environment name used for a remote cache setting.
   *
   * @see {@link CacheVariable} for the schema that distinguishes the cases including `"TURBO_CACHE_API"` and `"TURBO_CACHE_READ_TOKEN"`
   * @category models
   */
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
 * @see {@link IncompleteCacheSettings.Encoded} for the `_tag` and `missing` fields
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

export declare namespace IncompleteCacheSettings {
  /**
   * The encoded form accepted by the `IncompleteCacheSettings` schema, with `missing`.
   *
   * @see {@link IncompleteCacheSettings} for the schema that checks the `_tag` and `missing` fields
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
 *
 * @category getters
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
