/**
 * The check runner says why a child ended without an exit code: a child stopped by a signal is a `RepoError` naming the
 * child, which the CLI prints, never a platform error it does not render. Where a guard is given, it asks for one over
 * its child, with turbo's stop signal and grace. A tier's run prepares what turbo hashes before turbo starts.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { vi } from "vitest"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { lawPackageDir } from "../src/Turbo.schema.ts"
import { checkTier } from "../src/commands/Check/CheckLaws.command.ts"
import { checkRun } from "../src/commands/Check/CheckRunner.task.ts"
import { CheckRunFailed } from "../src/commands/Check/CheckSummary.schema.ts"
import { RunGuard } from "../src/commands/Guard/RunGuard.service.ts"
import { guardRecorded } from "./support/proc.ts"
import { inTree, json } from "./support/tree.ts"

describe("the check runner", () => {
  it.effect("removes examples of deleted sources before turbo starts a law that reads them", () =>
    inTree(
      {
        "turbo.json": json({ tasks: {} }),
        ".gitignore": "test/doc-examples/\n",
        "packages/a/package.json": json({
          name: "@x/a",
          scripts: { "examples:write": "beep-cli docs examples --write --package ." }
        }),
        "packages/a/src/a.ts": "export const a = 1\n",
        "packages/a/test/doc-examples/deleted.1.ts": 'import "./missing.ts"\n'
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("git", ["init", "-q"], { cwd: repo.root })
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
        const watched = yield* Ref.make<ReadonlyArray<string>>([])
        const events = yield* Ref.make<ReadonlyArray<string>>([])
        const guard = guardRecorded({
          watched,
          events,
          spawnChild: () =>
            spawner.spawn(
              ChildProcess.make("test", ["!", "-e", "packages/a/test/doc-examples/deleted.1.ts"], { cwd: repo.root })
            )
        })
        yield* checkTier({ tier: "loop", args: [] }).pipe(Effect.provideService(RunGuard, guard))
        const children = yield* Ref.get(watched)
        expect(children).toHaveLength(1)
      })
    )
  )

  it.effect.each([
    { law: "promises:check", args: [], installs: 1 },
    { law: "deprecated:check", args: [], installs: 1 },
    { law: "imports:check", args: ["--", "--dry"], installs: 1 },
    { law: "imports:check", args: ["--dry=json"], installs: 0 },
    { law: "keys:check", args: [], installs: 0 }
  ])(
    "installs the scratchpad's libraries $installs times before turbo hashes $law with $args",
    ({ args, installs, law }) =>
      inTree(
        {
          "turbo.json": json({ tasks: {} }),
          "package.json": json({ name: "fixture" }),
          [`${lawPackageDir}/turbo.json`]: json({ tasks: { [law]: {} } }),
          "scratchpad/package.json": json({ name: "scratchpad", dependencies: { left: "1.0.0" } }),
          "scratchpad/bun.lock": "{}\n",
          // Stands for bun: it writes down where it ran and with what.
          "bin/bun": "#!/bin/sh\nprintf '%s\\n' \"$*\" >> installed.txt\n"
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const installed = repo.join(repo.root, "scratchpad/installed.txt")
          const bin = repo.join(repo.root, "bin")
          yield* repo.run("chmod", ["+x", repo.join(bin, "bun")])
          yield* repo.run("git", ["init", "-q"], { cwd: repo.root })
          const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
          const watched = yield* Ref.make<ReadonlyArray<string>>([])
          const events = yield* Ref.make<ReadonlyArray<string>>([])
          const guard = guardRecorded({
            watched,
            events,
            // Stands for turbo: it fails unless what the install wrote is there as it begins, or is absent where none is due.
            spawnChild: () =>
              spawner.spawn(ChildProcess.make("test", installs === 0 ? ["!", "-e", installed] : ["-e", installed]))
          })
          const oldPath = yield* Config.String("PATH")
          yield* Effect.acquireUseRelease(
            Effect.sync(() => vi.stubEnv("PATH", `${bin}:${oldPath}`)),
            () => checkTier({ tier: "loop", args }).pipe(Effect.provideService(RunGuard, guard)),
            () => Effect.sync(() => vi.unstubAllEnvs())
          )
          const wrote = (yield* repo.exists(installed)) ? yield* repo.text(installed) : ""
          expect(wrote).toBe(Str.repeat(installs)("install --frozen-lockfile\nprune --frozen-lockfile\n"))
          const children = yield* Ref.get(watched)
          expect(children).toHaveLength(1)
        })
      )
  )

  it.effect("runs the check and keeps its exit code when the run records cannot be listed before it", () =>
    inTree(
      // `.turbo/runs` is a file, not a folder: listing the records fails before the child starts.
      { ".turbo/runs": "not a folder\n" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const refused = yield* Effect.flip(checkRun(["sh", "-c", "touch ran; exit 3"]))
        assertTrue(CheckRunFailed.is(refused), "expected the check's own failure, with its code")
        expect(refused).toMatchObject({ code: 3 })
        const ran = yield* repo.exists(repo.join(repo.root, "ran"))
        expect(ran).toBe(true)
      })
    )
  )

  it.effect("says a child that a signal stopped ended without an exit code, naming the child", () =>
    inTree(
      {},
      Effect.gen(function* () {
        // A child that exits is CheckRunFailed with its code; one a signal stopped has no code to keep.
        const refused = yield* Effect.flip(checkRun(["sh", "-c", "kill -TERM $$"]))
        assertTrue(RepoError.is(refused), "expected a RepoError, which the CLI prints")
        expect(refused).toMatchObject({
          path: "sh",
          message: expect.stringMatching(/^sh ended without an exit code, stopped by a signal: /)
        })
      })
    )
  )

  it.effect("takes as its own the one of two records that appeared whose command names the tasks it asked for", () =>
    inTree(
      { ".turbo/runs/.keep": "" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const record = (command: string) =>
          `{"execution":{"exitCode":0,"attempted":1,"failed":0,"command":"${command}"},"tasks":[]}`
        // Two runs end side by side, as `check laws` runs its longest laws beside the rest: this one asked for `lawA`.
        // `sh -c` gives the words after the script as $0, $1, …: $4 is the runner's own `--log-file=<path>`.
        const script = A.join(
          [
            `printf '%s' '${record("turbo run lawA --continue=always")}' > .turbo/runs/a.json`,
            `printf '%s' '${record("turbo run lawB --continue=always")}' > .turbo/runs/b.json`,
            `printf 'own log' > "\${4#--log-file=}"`
          ],
          "; "
        )
        yield* checkRun(["sh", "-c", script, "run", "lawA"])
        const own = yield* repo.text(repo.join(repo.root, ".turbo/runs/a.log"))
        expect(own).toBe("own log")
        const other = yield* repo.exists(repo.join(repo.root, ".turbo/runs/b.log"))
        expect(other).toBe(false)
      })
    )
  )

  it.effect("asks for a guard over its child with SIGINT and turbo's grace of twenty seconds", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const watched = yield* Ref.make<ReadonlyArray<string>>([])
        const events = yield* Ref.make<ReadonlyArray<string>>([])
        const { spawn: spawnChild } = yield* ChildProcessSpawner.ChildProcessSpawner
        yield* checkRun(["sh", "-c", "exit 0"]).pipe(
          Effect.provideService(RunGuard, guardRecorded({ watched, events, spawnChild }))
        )
        const asked = yield* Ref.get(watched)
        expect(asked).toMatchObject([expect.stringMatching(/^SIGINT 20000ms sh for \d+$/)])
      })
    )
  )
})
