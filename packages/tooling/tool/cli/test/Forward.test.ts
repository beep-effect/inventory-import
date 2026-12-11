/**
 * `beep app` and `beep ontology` hand every word after the group to those CLIs, so `beep` is the one
 * door: each start here is the real entry, so the help printed is the forwarded CLI's own and the exit code is the
 * one it ended with.
 *
 * **Details**
 *
 * decision: 2026-12-03-beep-is-the-one-door-to-every-cli
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { endingText } from "../src/Ending.rules.ts"
import { ForwardFailed } from "../src/commands/Forward/Forward.schema.ts"

/** What one start of the entry printed, both streams, and the code it ended with on the last line. */
const started = Effect.fnUntraced(function* (
  args: string
): Effect.fn.Return<string, PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  return yield* spawner.string(ChildProcess.make("bash", ["-c", `bun src/bin.main.ts ${args} 2>&1; echo "exit $?"`]), {
    includeStderr: true
  })
})

describe("ForwardFailed", () => {
  it("is said by the CLI that failed, so beep prints nothing more", () => {
    expect(endingText(Cause.fail(ForwardFailed.make({ cli: "app", code: 3 })))).toEqual(O.none())
  })
})

layer(NodeServices.layer)("the entry", (it) => {
  it.effect(
    "lists app and ontology in its own help",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      ChildProcessSpawner.ChildProcessSpawner
    > {
      const said = yield* started("--help")
      expect(said).toMatch(/^ {2}app {2,}The app's own CLI/m)
      expect(said).toMatch(/^ {2}ontology {2,}The ontology's own CLI/m)
    }),
    60_000
  )
  it.effect(
    "prints the app's own help for a command of the app",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      ChildProcessSpawner.ChildProcessSpawner
    > {
      const said = yield* started("app db reset --help")
      expect(said).toContain("inventory db reset")
      expect(said).toMatch(/exit 0\n?$/)
    }),
    60_000
  )
  it.effect(
    "prints the ontology's own help for a command of the ontology",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      ChildProcessSpawner.ChildProcessSpawner
    > {
      const said = yield* started("ontology write --help")
      expect(said).toContain("ontology write")
      expect(said).toMatch(/exit 0\n?$/)
    }),
    60_000
  )
  it.effect(
    "ends with the forwarded CLI's code, its refusal said once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      ChildProcessSpawner.ChildProcessSpawner
    > {
      const said = yield* started("app no-such-group")
      expect(Str.split('Unknown subcommand "no-such-group"')(said).length).toBe(2)
      expect(said).toMatch(/exit 1\n?$/)
    }),
    60_000
  )
})
