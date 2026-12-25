/**
 * The first half of the nightly search: the model's rules over every import, row and group at once, on every sequence
 * of up to three commands, then on as many walks as `verify` takes, on a seed taken from the day. It also requires
 * every command to be reached. The night's 5,000 walks are the other half (`CatalogWalks.explore.test.ts`), so each
 * has a runner to itself; `bun run --cwd packages/catalog/domain explore` runs both. Only the nightly runs them (the
 * nightly proofs workflow).
 *
 * The one thing not to break: the depth stays three, or the undos are never reached and the search is not complete.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Order from "effect/Order"
import type * as Path from "effect/Path"

import * as Explore from "@alchemy.run/domain/Explore"

import { Catalog } from "@inventory/catalog-domain/Catalog.model"

import { skippedCatalogPolicies } from "./catalogSearch.ts"
import { brokenRules, halfLimit, searchedCatalog, seedOfTheDay } from "./exploreNight.ts"
import { afterTakeBackWitness } from "./takeBackWitness.ts"

/** How many commands deep every sequence goes, as in `Catalog.verify.test.ts`. A directed story covers take-back and reopen. */
const DEPTH = 3

/** How many walks follow, Verify's own default: a command the search misses may still be reached by one. */
const WALKS = 200

// The real clock, not the test clock: the day picks the walks.
layer(NodeServices.layer, { excludeTestServices: true })("Catalog, explored", (it) => {
  it.effect(
    "no sequence of up to three commands breaks a rule over every import, row and group, and every command is reached",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Explore.ExploreError | Effect.Error<typeof afterTakeBackWitness>,
      FileSystem.FileSystem | Path.Path
    > {
      const keepUnwitnessed = yield* afterTakeBackWitness
      const seed = yield* seedOfTheDay()
      const report = yield* Explore.report(Catalog, {
        ...searchedCatalog,
        depth: DEPTH,
        walks: { count: WALKS, seed }
      })
      const said = `seed ${seed}\n${Explore.render(report)}`
      expect(brokenRules(report, seed), said).toEqual([])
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
    halfLimit
  )
})
