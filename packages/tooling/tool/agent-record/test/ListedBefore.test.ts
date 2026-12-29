/**
 * That a session stays with the owner whom an earlier list named, once that line is gone, and how the person gets it
 * back. Every session, folder and client here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { ClientName, ClientOwner, MineOwner, OwnerList } from "@beep/agent-record-model/Owner"

import { leftLines } from "../src/OwnCapture.task.ts"
import { anothersLines } from "../src/Owners.command.ts"
import type { PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import { plant, runAt, taken } from "./support/PlannedRun.fixture.ts"
import { listing, stage, told } from "./support/Stories.fixture.ts"
import type { WorkshopFails as Fails, Workshop } from "./support/Workshop.fixture.ts"
import { opened } from "./support/Workshop.fixture.ts"

const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)
const remotes = ["git.example/x/own"]
const mine = MineOwner.make({})

/** A list that gives one folder to a client of a name. */
const given = (client: { readonly name: string; readonly folder: string }) =>
  OwnerList.make({
    listed: [
      { owner: mine, remotes },
      { owner: ClientOwner.make({ name: ClientName.make(client.name) }), folders: [client.folder] }
    ]
  })

/** A session in the person's own clone that opened a file of a folder that is gone. */
const openedInGone = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly where: Workshop["where"]; readonly gone: string },
  Fails,
  PlannedNeeds
> {
  const { where, code, clone } = yield* stage()
  const own = yield* clone({ folder: "own", remote: "own" })
  const gone = `${code}/gone`
  yield* plant({ ...where, session: "s1", folder: own, ends: opened({ file: `${gone}/a.md`, session: "s1" }) })
  return { where, gone }
})

/** What is said of such sessions under one list: whether they were taken, the count of a run, and the report. */
const saidOf = Effect.fnUntraced(function* (at: {
  readonly where: Workshop["where"]
  readonly list: OwnerList
}): Effect.fn.Return<
  { readonly captured: ReadonlyArray<string>; readonly counted: number; readonly lines: ReadonlyArray<string> },
  Fails,
  PlannedNeeds
> {
  const { own } = yield* runAt({ ...at.where, list: at.list })
  return {
    captured: taken(own),
    counted: A.length(A.filter(leftLines(own), Str.includes("an earlier list gave a folder"))),
    lines: anothersLines(own.read.heldAsAnothers)
  }
})

layer(services)("a session that an earlier list gave to a client", (it) => {
  it.effect(
    "stays held and is counted once the client is on the list no more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, gone } = yield* openedInGone()
      const without = OwnerList.make({ listed: [{ owner: mine, remotes }] })
      const listed = yield* saidOf({ where, list: given({ name: "acme", folder: gone }) })
      const after = yield* saidOf({ where, list: without })
      deepStrictEqual(listed, { captured: [], counted: 0, lines: [] })
      deepStrictEqual([after.captured, after.counted], [[], 1])
      deepStrictEqual(A.drop(after.lines, 1), [`Given to another owner before: ${gone}: 1 sessions`])
    }, Effect.scoped)
  )

  it.effect(
    "goes back to the person by a line that names the folder itself, and not by one around it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, gone } = yield* openedInGone()
      const [around = ""] = A.takeRight(Str.split("/gone")(gone), 2)
      yield* saidOf({ where, list: listing({ mine: { remotes } }) })
      yield* saidOf({ where, list: given({ name: "acme", folder: gone }) })
      const wide = yield* saidOf({ where, list: listing({ mine: { remotes, folders: [around] } }) })
      const exact = yield* saidOf({ where, list: listing({ mine: { remotes, folders: [around, gone] } }) })
      deepStrictEqual([wide.captured, wide.counted], [[], 1])
      deepStrictEqual(wide.lines, [
        "Sessions held because an earlier list gave a folder they used to another owner, though no line does today: 1. If that line was a mistake and the folder is yours, name the folder itself under yourself, and where a session used several, each of them. If it was right, nothing is to do.",
        `Given to another owner before: ${gone}: 1 sessions`
      ])
      deepStrictEqual(exact, { captured: ["s1"], counted: 0, lines: [] })
    }, Effect.scoped)
  )

  it.effect(
    "is held as two clients' when its line moves to another one, and does not follow the line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, gone } = yield* openedInGone()
      const found = yield* told({
        where,
        runs: [
          { list: listing({ mine: { remotes } }) },
          { list: given({ name: "acme", folder: gone }) },
          { list: given({ name: "other", folder: gone }) },
          { list: given({ name: "other", folder: gone }) }
        ]
      })
      deepStrictEqual(found, [["s1 FolderGone"], ["s1 ClientFiles"], ["s1 TwoClients"], ["s1 TwoClients"]])
    }, Effect.scoped)
  )
})
