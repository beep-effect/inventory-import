/**
 * What the site of an offline rehearsal is started with. The command that would start it is kept and refused, so no
 * site runs.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import type * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { offlineApp } from "../src/commands/Journey/OfflineApp.task.ts"
import { built, journeyServices, ranIn } from "./support/folder.ts"

const refused = PlatformError.systemError({ _tag: "NotFound", module: "ChildProcess", method: "spawn" })

for (const { what, offers, given } of [
  { what: "neither the feed nor sharing", offers: { feed: O.none(), sharing: false }, given: {} },
  { what: "sharing alone", offers: { feed: O.none(), sharing: true }, given: { INVENTORY_SHARING: "on" } },
  {
    what: "this checkout's feed alone",
    offers: { feed: O.some("the feed's own"), sharing: false },
    given: { INVENTORY_FEED: "the feed's own" }
  }
])
  // Breaks when a site takes the feed or sharing from the shell that runs the journey.
  it.effect(
    `starts a rehearsal that offers ${what}, whatever the shell says`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const started = MutableRef.make(A.empty<ChildProcess.Command>())
      const spawner = ChildProcessSpawner.make((command) =>
        Effect.suspend(() => {
          MutableRef.update(started, A.append(command))
          return Effect.fail(refused)
        })
      )
      const ran = yield* ranIn({
        tree: { "node_modules/alchemy/bin/cli.js": "" },
        env: { PATH: "/bin", INVENTORY_FEED: "the shell's", INVENTORY_SHARING: "on" },
        run: offlineApp(offers).pipe(
          Effect.flip,
          Effect.asVoid,
          Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
          built(journeyServices)
        )
      })
      assertSuccess(ran.result, undefined)
      const settings = started.pipe(
        MutableRef.get,
        A.map((command) =>
          command._tag === "StandardCommand"
            ? Struct.pick(command.options.env ?? {}, ["INVENTORY_FEED", "INVENTORY_SHARING"])
            : command._tag
        )
      )
      expect(settings).toEqual([given])
    })
  )
