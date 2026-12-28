/**
 * What becomes of one session while folders and the list of owners change between runs. All of it is invented.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Str from "effect/String"

import type { ListedOwner } from "@beep/agent-record-model/Owner"
import { ClientName, ClientOwner, MineOwner, OwnerList, PrivateOwner } from "@beep/agent-record-model/Owner"

import type { PlannedNeeds } from "./PlannedRun.fixture.ts"
import { runAt, taken } from "./PlannedRun.fixture.ts"
import type { Workshop, WorkshopFails } from "./Workshop.fixture.ts"
import { workshop } from "./Workshop.fixture.ts"

type Named = Partial<Pick<ListedOwner, "folders" | "remotes">>

/** A list that names folders and remotes of the person, of one client, and of a private kind. */
export const listing = ({
  mine = {},
  acme = {},
  hidden = {}
}: {
  readonly mine?: Named
  readonly acme?: Named
  readonly hidden?: Named
}): OwnerList =>
  OwnerList.make({
    listed: [
      { owner: MineOwner.make({}), ...mine },
      { owner: ClientOwner.make({ name: ClientName.make("acme") }), ...acme },
      { owner: PrivateOwner.make({}), ...hidden }
    ]
  })

/** One run of a story: what happens before it, and the list from then on. */
export interface Chapter {
  readonly goes?: Effect.Effect<unknown, WorkshopFails, PlannedNeeds>
  readonly list?: OwnerList
}

/** What a story is told with. */
export interface Stage extends Omit<Workshop, "where"> {
  readonly where: Workshop["where"]
  readonly remove: (folder: string) => Effect.Effect<void, WorkshopFails, PlannedNeeds>
  readonly move: (names: {
    readonly from: string
    readonly to: string
  }) => Effect.Effect<void, WorkshopFails, PlannedNeeds>
  readonly address: (at: {
    readonly folder: string
    readonly remote: string
  }) => Effect.Effect<unknown, WorkshopFails, PlannedNeeds>
}

export const stage = Effect.fnUntraced(function* (): Effect.fn.Return<Stage, WorkshopFails, PlannedNeeds> {
  const fs = yield* FileSystem.FileSystem
  const made = yield* workshop()
  return {
    ...made,
    remove: (folder) => fs.remove(folder, { recursive: true }),
    move: ({ from, to }) => fs.rename(from, to),
    address: ({ folder, remote }) =>
      made.git("-C", folder, "remote", "set-url", "origin", `git@git.example:x/${remote}.git`)
  }
})

/** For each run of a story, each thread with the rule that placed it, and "captured" where its session was planned. */
export const told = Effect.fnUntraced(function* (at: {
  readonly where: Workshop["where"]
  readonly runs: ReadonlyArray<Chapter>
}): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, WorkshopFails, PlannedNeeds> {
  const { found } = yield* Effect.reduce(
    at.runs,
    (): { readonly list: OwnerList; readonly found: ReadonlyArray<ReadonlyArray<string>> } => ({
      list: at.where.list,
      found: []
    }),
    Effect.fnUntraced(function* (
      { list, found },
      { goes = Effect.void, list: next = list }
    ): Effect.fn.Return<
      { readonly list: OwnerList; readonly found: ReadonlyArray<ReadonlyArray<string>> },
      WorkshopFails,
      PlannedNeeds
    > {
      yield* goes
      const { own } = yield* runAt({ ...at.where, list: next })
      const captured = taken(own)
      const lines = A.map(own.read.threads, ({ parts, placement }) => {
        const names = A.join(
          A.sort(
            A.map(parts, ({ session }) => session),
            Str.Order
          ),
          "+"
        )
        const isCaptured = A.some(parts, ({ session }) => A.contains(captured, session))
        return `${names} ${placement.rule}${isCaptured ? " captured" : ""}`
      })
      return { list: next, found: [...found, A.sort(lines, Str.Order)] }
    })
  )
  return found
})
