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
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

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
 * What `EXPLORE_SEED` may hold: a whole number in digits, small enough for a number to hold every digit.
 */
const Seed = S.String.check(
  S.isPattern(/^(?:0|[1-9]\d{0,14})$/, {
    expected: "a whole number in digits, such as 12, or nothing for the day's own"
  })
).pipe(S.decodeTo(S.Int, SchemaTransformation.numberFromString))

/**
 * The number that picks the night's walks: `EXPLORE_SEED` when it holds one, which gives runs on one day walks of
 * their own or picks a night's again, and the day since 1970 when it is absent or empty. The seed is logged before the
 * search starts, so a run that is stopped still says it.
 *
 * @category constructors
 */
export const seedOfTheDay = Effect.fnUntraced(function* (): Effect.fn.Return<number, Config.ConfigError> {
  const now = yield* DateTime.now
  const sinceEpoch = DateTime.distance(DateTime.makeUnsafe(0), DateTime.startOf(now, "day"))
  const seed = yield* Config.schema(Seed, "EXPLORE_SEED").pipe(Config.withDefault(Duration.toDays(sinceEpoch)))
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
