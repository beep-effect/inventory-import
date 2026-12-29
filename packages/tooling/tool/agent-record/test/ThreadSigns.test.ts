/**
 * For which paths of a session it counts that a run read their repository while it stood. Every folder here is invented.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { ClientName, ClientOwner, MineOwner, PrivateOwner } from "@beep/agent-record-model/Owner"

import type { PathOwners } from "../src/ThreadSigns.rules.ts"
import { Shown, knownInStanding, signsOf } from "../src/ThreadSigns.rules.ts"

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

describe("a client's sign behind a line that says private", () => {
  const behindPrivate = (client: string): PathOwners => ({
    ...goneNow,
    owners: [PrivateOwner.make({})],
    once: [],
    behind: [ClientOwner.make({ name: ClientName.make(client) })],
    gone: O.none()
  })
  const look = (at: string): PathOwners => behindPrivate(at === "/p/tovar/a.md" ? "tovar" : "acme")
  const doubtsOf = (file: string) =>
    signsOf(look)(Struct.assign(Shown.sum([]), { ran: [{ folder: "/p/acme", lines: 1 }], opened: [file] })).doubts

  it("leaves no doubt where the session ran at a place that hides the same client, and one for any other", () => {
    deepStrictEqual([doubtsOf("/p/acme/a.md"), doubtsOf("/p/tovar/a.md")], [[], ["ClientHidden"]])
  })
})
