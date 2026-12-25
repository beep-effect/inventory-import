/**
 * The {@link Access} model on longer sequences than `Access.verify.test.ts` searches: 200 walks of up to twelve
 * commands picked at random, always from the same seed. Each walk the solver can fill in is run on the model in memory
 * as a story too. A rule that takes many commands to break is out of reach of the search and within reach of these.
 *
 * The search and the walks each take about as long, and a test file is what a Vitest worker takes, so they are two
 * files to run side by side. The search holds the rules against the lock and requires the proofs; this file asks that
 * no rule breaks on a walk, and that each walk does on the real model what was read of it.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"

import { Story } from "@alchemy.run/domain/Story"
import * as Verify from "@alchemy.run/domain/Verify"

import { Access } from "@inventory/access-domain/Access.model"
import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"

import { accessHandlersInMemory } from "./people.ts"

/** The number of walks, the most commands in one, and the seed that picks them. */
const walks = { count: 200, length: 12, seed: 1 }

/** Every sequence of one command, which the walks need nothing from: `Access.verify.test.ts` searches up to three. */
const DEPTH = 1

/**
 * The one thing this file leaves undone, in Verify's words. Each of the three acts needs an organization founded before
 * it, so one command never gets there. `Access.verify.test.ts` requires that all of them are reached.
 */
const reachedByTheSearch =
  "Access.APersonCanBeAdded, Access.ARoleCanBeChanged, Access.AMemberCanBeRemoved are never reached: no sequence of up to 1 command, and no walk, gets there"

layer(NodeServices.layer)("Access, in long sequences", (it) => {
  it.effect(
    "no rule breaks in 200 walks of up to twelve commands, and each does on the real model what was read of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Verify.VerifyError, FileSystem.FileSystem | Path.Path> {
      const report = yield* Verify.replayed(Access, {
        apis: [AccessMemberApi, AccessServerApi, AccessAdminApi],
        story: Story.make(Access, { layer: accessHandlersInMemory }),
        source: new URL("../src/Access.model.ts", import.meta.url),
        depth: DEPTH,
        walks,
        // MailOnAdd reads its recipient through a port the search cannot follow. MailOnAdd.story.test.ts runs it.
        allow: { skipped: ["MailOnAdd"] }
      })
      const said = Verify.render(report)
      expect(report.undone, said).toEqual([reachedByTheSearch])
      expect(Verify.verified({ ...report, undone: [] }), said).toBe(true)
      expect({ count: report.explored.walks.count, longest: report.explored.walks.longest }, said).toEqual({
        count: walks.count,
        longest: walks.length
      })
      // Not every walk can be a story: some need an event delivered twice. Most can, and none of them disagreed.
      expect(report.walked, said).toBeGreaterThan(walks.count / 2)
    }),
    3_000_000
  )
})
