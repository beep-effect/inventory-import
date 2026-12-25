/**
 * What the two halves of the nightly search share: the model as both read it, the seed that picks the night's walks,
 * and the rules a search broke, each as the steps of a story.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as Explore from "@alchemy.run/domain/Explore"

import { CatalogApi } from "@inventory/catalog-domain/Catalog.api"
import { canMergeItemValues, mergeItemValues, sameItemValues } from "@inventory/catalog-domain/Item/ItemEdit.rules"

/**
 * The model's source, its Apis and the functions the search takes as pure, for both halves.
 *
 * @category constants
 */
export const searchedCatalog = {
  source: new URL("../src/Catalog.model.ts", import.meta.url),
  apis: [CatalogApi],
  opaque: [canMergeItemValues, mergeItemValues, sameItemValues]
}

/**
 * The most time one half may take, below the limit of the nightly job's step.
 *
 * @category constants
 */
export const halfLimit = 600_000

/**
 * The day since 1970, which picks the night's walks; `EXPLORE_SEED` picks a night's again. The seed is logged before
 * the search starts, so a run that is stopped still says it.
 *
 * @category constructors
 */
export const seedOfTheDay = Effect.fnUntraced(function* (): Effect.fn.Return<number, Config.ConfigError> {
  const now = yield* DateTime.now
  const sinceEpoch = DateTime.distance(DateTime.makeUnsafe(0), DateTime.startOf(now, "day"))
  const seed = yield* Config.Int("EXPLORE_SEED").pipe(Config.withDefault(Duration.toDays(sinceEpoch)))
  yield* Effect.log(`Explore seed ${seed}`)
  return seed
}, Effect.orDie)

/**
 * Each rule a search broke, as the steps of a story that breaks it.
 *
 * @category getters
 */
export const brokenRules = ({
  report,
  seed
}: {
  readonly report: Explore.ModelReport
  readonly seed: number
}): ReadonlyArray<string> =>
  A.flatMap([...report.invariants, ...report.rules, ...report.eventually], (rule) =>
    O.fromUndefinedOr(rule.broken).pipe(
      O.map((story) => `${rule.name}, seed ${seed}:\n${Explore.script(story)}`),
      A.fromOption
    )
  )
