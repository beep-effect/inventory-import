/**
 * A machine with real repositories, for tests of whose a thread is. Every name in it is invented.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as Str from "effect/String"

import { ClientName, ClientOwner, MineOwner, OwnerList } from "@beep/agent-record-model/Owner"

import { runOutcomeReader } from "../../src/Outcomes.task.ts"
import type { PlannedFails, PlannedNeeds, Where } from "./PlannedRun.fixture.ts"
import { machine, runAt } from "./PlannedRun.fixture.ts"

/** What a run over real repositories may fail with. */
export type WorkshopFails = PlannedFails | Effect.Error<ReturnType<typeof runOutcomeReader>>

export interface Workshop {
  /** The folder all of the repositories stand in, which is the person's own by the list. */
  readonly code: string
  readonly where: Where & { readonly copies: readonly [string]; readonly list: OwnerList }
  /** Make a repository in that folder with one commit and one remote. */
  readonly clone: (made: {
    readonly folder: string
    readonly remote: string
  }) => Effect.Effect<string, WorkshopFails, PlannedNeeds>
  readonly git: (...args: ReadonlyArray<string>) => Effect.Effect<string, WorkshopFails, PlannedNeeds>
}

/** A machine whose list knows a client by a remote alone. */
export const workshop = Effect.fnUntraced(function* (): Effect.fn.Return<Workshop, WorkshopFails, PlannedNeeds> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const where = yield* machine()
  const code = path.join(path.dirname(where.projects), "code")
  yield* fs.makeDirectory(code)
  const list = OwnerList.make({
    listed: [
      { owner: MineOwner.make({}), remotes: ["git.example/x/own", "git.example/x/other"] },
      { owner: ClientOwner.make({ name: ClientName.make("acme") }), remotes: ["git.example/x/acme-site"] }
    ]
  })
  const git = (...args: ReadonlyArray<string>) => runOutcomeReader({ program: "git", cwd: code, args })
  return {
    code,
    git,
    where: { ...where, list },
    clone: Effect.fnUntraced(function* (made: {
      readonly folder: string
      readonly remote: string
    }): Effect.fn.Return<string, WorkshopFails, PlannedNeeds> {
      const folder = path.join(code, made.folder)
      const by = ["-C", folder, "-c", "user.name=Invented", "-c", "user.email=invented@git.example"]
      yield* git("init", folder)
      yield* git("-C", folder, "remote", "add", "origin", `git@git.example:x/${made.remote}.git`)
      yield* git(...by, "commit", "--allow-empty", "-m", "begin")
      return folder
    })
  }
})

/** A line in which an agent read a file. */
export const opened = ({ file, session }: { readonly file: string; readonly session: string }): string =>
  `{"type":"assistant","uuid":"${session}-read","message":{"model":"example-model","content":[{"type":"tool_use","id":"t1","name":"Read","input":{"file_path":"${file}"}}]}}\n`

/** By which rule the next run places each thread. */
export const rulesOf = (where: Workshop["where"]) =>
  Effect.map(runAt(where), ({ own }) =>
    A.map(
      own.read.threads,
      ({ parts, placement }) =>
        `${A.join(
          A.sort(
            A.map(parts, ({ session }) => session),
            Str.Order
          ),
          " "
        )} ${placement.rule}`
    )
  )
