/**
 * The model's rules over every import, row and group at once, searched again each night on more orderings than the
 * search in `verify` takes: every sequence of up to three commands, then 5,000 walks of commands picked at random, on a
 * seed taken from the day, so each night walks a different way. A rule a walk breaks fails here, with the sequence
 * written as the steps of a `Story`, to paste into `Group.story.test.ts` as its regression (with each `new X(...)`
 * written `X.make(...)`), and the seed, to run the same walks again: `EXPLORE_SEED=<seed> bun run --cwd --filter
 * @inventory/catalog-domain explore`. Only the nightly runs it (the nightly proofs workflow).
 *
 * What it is, and what it is not: still a search, never a proof. A walk stops after four refused tries at a command, so
 * it is five commands long on average and about a dozen at most, and in 1,000 walks measured none reached an undo: it
 * tries many more short orderings, not deeper ones (the proof census). The one thing not to break: the depth stays
 * three, or the undos are never reached and the search is not complete.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"

import * as Explore from "@alchemy.run/domain/Explore"

import { CatalogApi } from "@inventory/catalog-domain/Catalog.api"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { canMergeItemValues, mergeItemValues, sameItemValues } from "@inventory/catalog-domain/Item/ItemEdit.rules"

import { skippedCatalogPolicies } from "./catalogSearch.ts"
import { afterTakeBackWitness } from "./takeBackWitness.ts"

/** How many commands deep every sequence goes, as in `Catalog.verify.test.ts`. A directed story covers take-back and reopen. */
const DEPTH = 3

/** How many walks a night. */
const WALKS = 5000

/** The day since 1970, which picks the night's walks; `EXPLORE_SEED` picks a night's again. */
const seedOfTheDay = Effect.fnUntraced(function* (): Effect.fn.Return<number, Config.ConfigError> {
  const now = yield* DateTime.now
  const sinceEpoch = DateTime.distance(DateTime.makeUnsafe(0), DateTime.startOf(now, "day"))
  return yield* Config.Int("EXPLORE_SEED").pipe(Config.withDefault(Duration.toDays(sinceEpoch)))
}, Effect.orDie)

// The real clock, not the test clock: the day picks the walks.
layer(NodeServices.layer, { excludeTestServices: true })("Catalog, explored", (it) => {
  it.effect(
    "no walk of the night breaks a rule over every import, row and group, and every command is reached",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Explore.ExploreError | Effect.Error<typeof afterTakeBackWitness>,
      FileSystem.FileSystem | Path.Path
    > {
      const keepUnwitnessed = yield* afterTakeBackWitness
      const seed = yield* seedOfTheDay()
      yield* Effect.log(`Explore seed ${seed}`)
      const report = yield* Explore.report(Catalog, {
        source: new URL("../src/Catalog.model.ts", import.meta.url),
        apis: [CatalogApi],
        opaque: [canMergeItemValues, mergeItemValues, sameItemValues],
        depth: DEPTH,
        walks: { count: WALKS, seed }
      })
      const said = `seed ${seed}\n${Explore.render(report)}`
      // Each rule broken, as the steps of a story that breaks it.
      const broken = A.flatMap([...report.invariants, ...report.rules, ...report.eventually], (rule) =>
        O.fromUndefinedOr(rule.broken).pipe(
          O.map((story) => `${rule.name}, seed ${seed}:\n${Explore.script(story)}`),
          A.fromOption
        )
      )
      expect(broken, said).toEqual([])
      expect(report.walks.count, said).toBe(WALKS)
      // Require every command and a readable search. The edit stories cover the opaque JSON predicates.
      // As in Verify, the policies that read an aggregate client are left out. The memory-host
      // and stack tests run the confirm's writer; SuggestionPass.api.test.ts and the model's
      // SuggestionPass.story.test.ts run a press through the pass to its outcome, SuggestionDeadline.story.test.ts
      // a pass that never reports, and TellTheChannel.story.test.ts a confirm and a take-back to the notice each
      // posts. MailOnConfirm and TakeBackItemsOnTakenBack are not left out, and are read only if a walk records an
      // event for them; the report names them idle otherwise. The evidence for them is MailOnConfirm.story.test.ts,
      // which runs both notices, and the memory-host, story and harness tests of the take-back's walk.
      expect(
        A.sort(
          A.map(report.skipped, (entry) => entry.policy),
          Order.String
        ),
        said
      ).toEqual(skippedCatalogPolicies)
      const undone = yield* keepUnwitnessed({
        reasons: Explore.undone(report, { skipped: skippedCatalogPolicies }),
        undecided: report.undecided
      })
      expect(undone, said).toEqual([])
    }),
    5_400_000
  )
})
