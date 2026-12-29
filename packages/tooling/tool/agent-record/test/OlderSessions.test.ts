/**
 * Which sessions are older than the repository that stands now where they worked. Every session here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { olderSessions } from "../src/OlderSessions.task.ts"
import { olderLines } from "../src/Owners.command.ts"
import type { PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import { plant, runAt } from "./support/PlannedRun.fixture.ts"
import type { WorkshopFails as Fails } from "./support/Workshop.fixture.ts"
import { workshop } from "./support/Workshop.fixture.ts"

const before = DateTime.makeUnsafe("2001-01-01T00:00:00Z")
const later = DateTime.makeUnsafe("2999-01-01T00:00:00Z")

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))("the sessions older than their repository", (it) => {
  it.effect(
    "are those that ended before it stood there, each with the folders that are younger",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { code, clone } = yield* workshop()
      const [one, two] = [
        yield* clone({ folder: "one", remote: "own" }),
        yield* clone({ folder: "two", remote: "own" })
      ]
      const found = yield* olderSessions({
        parts: [
          { session: "old", changedAt: before },
          { session: "new", changedAt: later }
        ],
        used: [
          { session: "old", folders: [one, two, `${code}/gone`] },
          { session: "new", folders: [one] },
          { session: "of-nobody", folders: [two] }
        ]
      })
      deepStrictEqual(found, { sessions: [{ session: "old", folders: [one, two] }], untold: [] })
    }, Effect.scoped)
  )

  it.effect(
    "are not guessed where the disk does not tell its age, and the folder is named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { clone } = yield* workshop()
      const folder = yield* clone({ folder: "one", remote: "own" })
      const stat = (at: string) => Effect.map(fs.stat(at), (one) => Struct.assign(one, { birthtime: O.none<Date>() }))
      const found = yield* olderSessions({
        parts: [{ session: "old", changedAt: before }],
        used: [{ session: "old", folders: [folder] }]
      }).pipe(Effect.provideService(FileSystem.FileSystem, FileSystem.FileSystem.of(Struct.assign(fs, { stat }))))
      deepStrictEqual(found, { sessions: [], untold: [folder] })
      deepStrictEqual(olderLines(found), [`The disk does not tell the age of: ${folder}`])
    }, Effect.scoped)
  )

  it.effect(
    "are not guessed of a repository that nobody can look into, and its folder is named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const fs = yield* FileSystem.FileSystem
      const { code, clone } = yield* workshop()
      const folder = yield* clone({ folder: "box/one", remote: "own" })
      const box = `${code}/box`
      yield* Effect.addFinalizer(() => Effect.ignore(fs.chmod(box, 0o700)))
      yield* fs.chmod(box, 0o000)
      const found = yield* olderSessions({
        parts: [{ session: "old", changedAt: before }],
        used: [{ session: "old", folders: [folder, `${code}/gone`] }]
      })
      deepStrictEqual(found, { sessions: [], untold: [folder] })
    }, Effect.scoped)
  )

  it.effect(
    "are counted in a run and stay the person's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { where, clone } = yield* workshop()
      const folder = yield* clone({ folder: "one", remote: "own" })
      yield* plant({ ...where, session: "s1", folder })
      const { own } = yield* runAt(where)
      deepStrictEqual(own.read.older, { sessions: [{ session: "s1", folders: [folder] }], untold: [] })
      deepStrictEqual(own.plan.sessions.length, 1)
    }, Effect.scoped)
  )
})
