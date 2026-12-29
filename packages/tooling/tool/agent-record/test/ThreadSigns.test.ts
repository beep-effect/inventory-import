/**
 * For which paths of a session it counts that a run read their repository while it stood. Every folder here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as O from "effect/Option"

import { MineOwner } from "@beep/agent-record-model/Owner"

import type { PathOwners } from "../src/ThreadSigns.rules.ts"
import { knownInStanding } from "../src/ThreadSigns.rules.ts"

const mine = MineOwner.make({})
const goneNow: PathOwners = {
  owners: [],
  unread: [],
  once: [mine],
  behind: [],
  gone: O.some({ around: "/w", isFolderGone: true }),
  repositories: [],
  ends: [],
  within: ["/w/site"],
  nameless: [],
  remotes: [],
  isPlain: false,
  isInStanding: false
}

describe("a repository that is gone", () => {
  it("still says whose a path is that a run read there, and nothing of another path of the session", () => {
    const look = knownInStanding(["/w/site/read.md"])(() => goneNow)
    deepStrictEqual([look("/w/site/read.md").owners, look("/w/site/read.md").gone], [[mine], O.none()])
    strictEqual(look("/w/site/other.md"), goneNow)
  })
})
