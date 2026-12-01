/**
 * The name `bun run dev` gives each of its two Workers. Alchemy's local runtime finds a Worker another one binds (the
 * site's `MODEL`) by that name in one dev registry for the whole machine (`~/.local/state/alchemy/registry`), and the
 * newest Worker of a name takes it over. Two checkouts of the same person started with one name between them, so the
 * second `bun run dev` took the first one's model calls: its Worker read its own database and secret, found no session
 * and refused every call `NotSignedIn`, and a take-back on the first checkout ended as a 500.
 *
 * The one thing not to break: the primary clone keeps the names it had (its kept data is found again), one checkout
 * keeps its names from one start to the next, and two checkouts never share one.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { localWorkerName } from "@beep/infra/StagePlan"

const lane = "/home/ada/inventory-import/.claude/worktrees/lane"
const other = "/home/ada/inventory-import/.claude/worktrees/other-lane"

describe("the name bun run dev gives a Worker", () => {
  it("is the plain name in the primary clone, as before, so the data its earlier starts kept is found again", () => {
    expect(localWorkerName({ stage: "dev_ada", worker: "model", linkedWorktree: O.none() })).toBe(
      "inventory-model-dev-ada"
    )
  })

  it("differs between the primary clone and a worktree, so a worktree's site never reaches the clone's model", () => {
    expect(localWorkerName({ stage: "dev_ada", worker: "model", linkedWorktree: O.some(lane) })).not.toBe(
      localWorkerName({ stage: "dev_ada", worker: "model", linkedWorktree: O.none() })
    )
  })

  it("differs between two worktrees of one person", () => {
    expect(localWorkerName({ stage: "dev_ada", worker: "model", linkedWorktree: O.some(lane) })).not.toBe(
      localWorkerName({ stage: "dev_ada", worker: "model", linkedWorktree: O.some(other) })
    )
  })

  it("is the same for one worktree on every start, so its Durable Objects' records are found again", () => {
    expect(localWorkerName({ stage: "dev_ada", worker: "model", linkedWorktree: O.some(lane) })).toBe(
      localWorkerName({ stage: "dev_ada", worker: "model", linkedWorktree: O.some(lane) })
    )
  })

  it("names the Worker and the stage in a worktree too, in the letters a Worker's name allows", () => {
    expect(localWorkerName({ stage: "dev_ada", worker: "website", linkedWorktree: O.some(lane) })).toMatch(
      /^inventory-website-dev-ada-[a-z0-9]+$/
    )
  })
})
