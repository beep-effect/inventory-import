/**
 * What a copy that a private model ran in says of its thread while lines of the list come and go. Every session and
 * folder here is invented.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"
import * as Digest from "effect/crypto/Digest"

import type { OwnerList } from "@beep/agent-record-model/Owner"

import { modelLine } from "./support/ModelLines.fixture.ts"
import type { PlannedNeeds } from "./support/PlannedRun.fixture.ts"
import { plant } from "./support/PlannedRun.fixture.ts"
import type { Chapter } from "./support/Stories.fixture.ts"
import { listing, stage, told } from "./support/Stories.fixture.ts"
import type { WorkshopFails as Fails } from "./support/Workshop.fixture.ts"
import { opened } from "./support/Workshop.fixture.ts"

const services = Layer.merge(NodeServices.layer, Digest.layerWebCrypto)

/** An ordinary session of the person's, whose private copy opened a file in a folder that is shut at the first run. */
const copied = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly runs: (chapters: ReadonlyArray<Chapter>) => ReturnType<typeof told>
    readonly opens: Effect.Effect<void, Fails>
    readonly forgets: Effect.Effect<void, Fails>
    /** The copy is written anew, without the line that showed the file. */
    readonly shortens: Effect.Effect<void, Fails, PlannedNeeds | Scope.Scope>
    /** The list as it was, and with a line for the folder of that file. */
    readonly around: OwnerList
    readonly exact: OwnerList
  },
  Fails,
  PlannedNeeds | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const { where, code, clone } = yield* stage()
  const folder = yield* clone({ folder: "own", remote: "own" })
  const [box, deep] = [`${code}/box`, `${code}/box/deep`]
  yield* fs.makeDirectory(deep, { recursive: true })
  const copy = `{"type":"derived-from","sessions":[{"id":"s1","via":"fork"}]}\n${modelLine("private/one")}`
  yield* plant({ ...where, session: "s1", folder })
  const ends = copy + opened({ file: `${deep}/a.md`, session: "x" })
  const transcript = yield* plant({ ...where, session: "x", folder, ends })
  yield* fs.chmod(box, 0o000)
  yield* Effect.addFinalizer(() => Effect.ignore(fs.chmod(box, 0o700)))
  const mine = { remotes: ["git.example/x/own"] }
  return {
    runs: (chapters) => told({ where: { ...where, home: code }, runs: chapters }),
    opens: fs.chmod(box, 0o700),
    forgets: fs.remove(transcript),
    shortens: Effect.asVoid(plant({ ...where, session: "x", folder, ends: copy })),
    around: listing({ mine: { ...mine, folders: [code] } }),
    exact: listing({ mine: { ...mine, folders: [code, deep] } })
  }
})

const held = ["s1 PartUnread"]
const free = ["s1 OwnFolder captured"]
/** The same once an earlier run has captured it, since nothing of it is new. */
const stays = ["s1 OwnFolder"]

layer(services)("a session whose private copy used a folder that could not be read", (it) => {
  it.effect(
    "is held again when the line that named the folder is taken out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { runs, opens, around, exact } = yield* copied()
      const found = yield* runs([{ list: around }, { goes: opens, list: exact }, { list: around }, { list: exact }])
      deepStrictEqual(found, [held, free, held, stays])
    }, Effect.scoped)
  )

  it.effect(
    "stays the person's after the copy is deleted, for as long as the line stands",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { runs, opens, forgets, around, exact } = yield* copied()
      const found = yield* runs([
        { list: around },
        { goes: opens, list: exact },
        { goes: forgets },
        { list: around },
        { list: exact }
      ])
      deepStrictEqual(found, [held, free, stays, held, stays])
    }, Effect.scoped)
  )

  it.effect(
    "stays the person's after the copy lost the line that showed the folder, for as long as the line stands",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, PlannedNeeds> {
      const { runs, opens, shortens, around, exact } = yield* copied()
      const found = yield* runs([{ list: around }, { goes: opens, list: exact }, { goes: shortens }, { list: around }])
      deepStrictEqual(found, [held, free, stays, held])
    }, Effect.scoped)
  )
})
