/**
 * The second half of the nightly search: 5,000 walks of commands picked at random, on a seed taken from the day, so
 * each night walks a different way. A rule a walk breaks fails here, with the sequence written as the steps of a
 * `Story`, to paste into `Group.story.test.ts` as its regression (with each `new X(...)` written `X.make(...)`), and
 * the seed, to run the same walks again: `EXPLORE_SEED=<seed> bun run --filter @inventory/catalog-domain explore`. The
 * first half (`Catalog.explore.test.ts`) runs every sequence of up to three commands.
 *
 * What it is, and what it is not: still a search, never a proof. A walk stops after four refused tries at a command, so
 * it is five commands long on average and about a dozen at most, and in 1,000 walks measured none reached an undo: it
 * tries many more short orderings, not deeper ones (the proof census).
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"
import * as P from "effect/Predicate"

import * as Explore from "@alchemy.run/domain/Explore"
import * as Implemented from "@alchemy.run/domain/Implemented"
import { Story } from "@alchemy.run/domain/Story"

import { Catalog } from "@inventory/catalog-domain/Catalog.model"

import { skippedCatalogPolicies } from "./catalogSearch.ts"
import { brokenRules, halfLimit, searchedCatalog, seedOfTheDay } from "./exploreNight.ts"
import { CatalogHandlersAnyone } from "./session.ts"
import { afterTakeBackWitness, namesUnreached } from "./takeBackWitness.ts"

/** The model with its real handlers. Run with no steps, it says where each of them was written. */
const story = Story.make(Catalog, { layer: CatalogHandlersAnyone })

/** The policies no search can read, as the library names a handler. */
const unread = A.map(skippedCatalogPolicies, (name) => Implemented.idOf("Policy", name))

/**
 * Where each handler the walks follow was written: every policy and saga but the ones no search can read.
 *
 * A search that meets a policy it cannot read leaves it out and starts again, its walks with it. A seed whose walks come
 * to one late then takes nearly all of them once more. Left out from the start, no walk meets one. The report then says
 * the Layer has no implementation of them, as they are taken out here. The first half says where each cannot be read.
 */
const followed = Effect.map(story(), () =>
  O.fromUndefinedOr(story[Implemented.OfStory]()).pipe(
    O.map(A.fromIterable),
    A.fromOption,
    A.flatten,
    A.filter(([handler]) => !A.contains(unread, handler)),
    MutableHashMap.fromIterable
  )
)

/** How many commands deep the search before the walks goes. Every walk starts from an empty model, so none needs it. */
const DEPTH = 1

/** How many walks a night. */
const WALKS = 5000

// The real clock, not the test clock: the day picks the walks.
layer(NodeServices.layer, { excludeTestServices: true })("Catalog, walked", (it) => {
  it.effect(
    "no walk of the night breaks a rule over every import, row and group",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Explore.ExploreError | Effect.Error<typeof afterTakeBackWitness>,
      FileSystem.FileSystem | Path.Path
    > {
      const keepUnwitnessed = yield* afterTakeBackWitness
      const seed = yield* seedOfTheDay()
      const handlers = yield* followed
      const report = yield* Explore.report(Catalog, {
        ...searchedCatalog,
        // The library asks for a native map. With text for keys, the one inside holds every entry.
        implemented: handlers.backing,
        depth: DEPTH,
        walks: { count: WALKS, seed }
      })
      const said = `seed ${seed}\n${Explore.render(report)}`
      expect(brokenRules({ report, seed }), said).toEqual([])
      // The library takes no walk after a search that ran out of budget or had nothing left to run.
      expect(report.walks.count, said).toBe(WALKS)
      // The policies left out before the first walk, which are the ones reported with no file. One a walk met has the
      // file where the search stopped, and made it take its walks again.
      expect(
        A.sort(
          A.map(
            A.filter(report.skipped, (entry) => P.isUndefined(entry.file)),
            (entry) => entry.policy
          ),
          Order.String
        ),
        said
      ).toEqual(skippedCatalogPolicies)
      // A policy left out that is not on the list, a line it could not read, a rule no walk looked at. Which commands
      // are reached is the first half's to say: chance decides it here.
      const undone = yield* keepUnwitnessed({
        reasons: A.filter(Explore.undone(report, { skipped: skippedCatalogPolicies }), P.not(namesUnreached)),
        undecided: report.undecided
      })
      expect(undone, said).toEqual([])
    }),
    halfLimit
  )
})
