/**
 * `infra setup` and `infra export` as the owner runs them, through their commands: a run that stops prints why on
 * standard error and fails with `CheckFailed`, which only sets the exit code. Each case here stops before the first
 * tool, so the workstation is a stand-in that is never reached (or, with no HOME, one that only prints a line); what each step says is `InfraSetup.test.ts`'s and
 * `DatabaseDump.test.ts`'s.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as P from "effect/Predicate"
import type * as Stdio from "effect/Stdio"
import type * as Terminal from "effect/Terminal"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { CheckFailed } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { dumpDryRun } from "../src/commands/Infra/DatabaseDump.task.ts"
import { infraExportCommand, infraSetupCommand } from "../src/commands/Infra/Infra.command.ts"
import type { Choice, WorkstationShape } from "../src/commands/Infra/Workstation.service.ts"
import { Workstation } from "../src/commands/Infra/Workstation.service.ts"
import { consoleMark, linesSince } from "./support/console.ts"

const untouched = "The workstation was reached, and none of these runs gets that far"

/** A workstation that is never reached: each case stops before its first tool. */
const NotReached = Layer.sync(Workstation, () => {
  const say: WorkstationShape["say"] = () => Effect.die(untouched)
  const ask: WorkstationShape["ask"] = dual(2, (_self: string, _args: ReadonlyArray<string>) => Effect.die(untouched))
  const quiet: WorkstationShape["quiet"] = dual(2, (_self: string, _args: ReadonlyArray<string>) =>
    Effect.die(untouched)
  )
  const hand: WorkstationShape["hand"] = dual(
    (args) => P.isString(args[0]),
    (_self: string, _args: ReadonlyArray<string>) => Effect.die(untouched)
  )
  const confirm: WorkstationShape["confirm"] = () => Effect.die(untouched)
  const choose: WorkstationShape["choose"] = dual(2, (_self: string, _choices: A.NonEmptyReadonlyArray<Choice>) =>
    Effect.die(untouched)
  )
  return Workstation.of({ say, ask, quiet, hand, confirm, choose })
})

/** What the commands run with: the stand-in, this repository, Node's services, and the owner's two variables. */
const services = Layer.mergeAll(
  NotReached,
  Repo.layer(),
  ConfigProvider.layer(ConfigProvider.fromUnknown({ USER: "ben", HOME: "/home/ben" }))
).pipe(Layer.provideMerge(NodeServices.layer), Layer.provide(Digest.layerWebCrypto))

const setupWith = Command.runWith(infraSetupCommand, { version: "0.0.0" })
const exportWith = Command.runWith(infraExportCommand, { version: "0.0.0" })

layer(services)("infra, as it stops", (it) => {
  it.effect(
    "setup of any size says deployments are paused, on standard error, and fails with CheckFailed before it reaches a tool",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      | ChildProcessSpawner.ChildProcessSpawner
      | FileSystem.FileSystem
      | Path.Path
      | Repo
      | Stdio.Stdio
      | Terminal.Terminal
      | Workstation
    > {
      const mark = yield* consoleMark
      const results = yield* Effect.forEach(
        [[], ["--test-stage"], ["--staging"], ["--production"], ["--test-stage", "--staging", "--production"]],
        (words) => Effect.result(setupWith(words)),
        { concurrency: 1 }
      )
      A.forEach(results, (result) => assertFailure(result, CheckFailed.make({})))
      const [logs, errors] = yield* linesSince(mark)
      expect([logs, errors]).toEqual([
        [],
        A.replicate(
          "This repository makes no deployments until Benjamin says otherwise (decisions/2026-12-24-no-deployments-until-further-notice.md), so nothing was started. `--dry-run` prints the steps.",
          5
        )
      ])
    })
  )

  it.effect(
    "export of a stage that names none says so, on standard error, and fails with CheckFailed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      | ChildProcessSpawner.ChildProcessSpawner
      | FileSystem.FileSystem
      | Path.Path
      | Repo
      | Stdio.Stdio
      | Terminal.Terminal
      | Workstation
    > {
      const mark = yield* consoleMark
      const result = yield* Effect.result(exportWith(["--stage", "Prod!"]))
      assertFailure(result, CheckFailed.make({}))
      const [logs, errors] = yield* linesSince(mark)
      expect([logs, errors]).toEqual([
        [],
        ['"Prod!" is no stage\'s name: lower-case letters, digits, - and _. Nothing was started.']
      ])
    })
  )
})

/**
 * The same, with no HOME: a workstation whose only reachable step is saying a line, which it prints. A dry run needs no
 * home folder; a run that would write one stops before its first question.
 */
const SaysOnly = Layer.mock(Workstation)({ say: (line) => Console.log(line) })

const homeless = Layer.mergeAll(
  SaysOnly,
  Repo.layer(),
  ConfigProvider.layer(ConfigProvider.fromUnknown({ USER: "ben" }))
).pipe(Layer.provideMerge(NodeServices.layer), Layer.provide(Digest.layerWebCrypto))

layer(homeless)("infra export, with no HOME", (it) => {
  it.effect(
    "prints a dry run's steps, which need no home folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      | ChildProcessSpawner.ChildProcessSpawner
      | FileSystem.FileSystem
      | Path.Path
      | Repo
      | Stdio.Stdio
      | Terminal.Terminal
      | Workstation
    > {
      const mark = yield* consoleMark
      const result = yield* Effect.result(exportWith(["--stage", "prod", "--dry-run"]))
      assertSuccess(result, undefined)
      const [logs, errors] = yield* linesSince(mark)
      expect([logs, errors]).toEqual([
        dumpDryRun({
          stage: "prod",
          dryRun: true,
          previewProfile: "inventory-preview",
          legacyStaging: false,
          stagingProfile: "inventory-staging",
          productionProfile: "inventory-production",
          home: O.none()
        }),
        []
      ])
    })
  )

  it.effect(
    "says HOME is not set, on standard error, and fails with CheckFailed before it asks anything",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      | ChildProcessSpawner.ChildProcessSpawner
      | FileSystem.FileSystem
      | Path.Path
      | Repo
      | Stdio.Stdio
      | Terminal.Terminal
      | Workstation
    > {
      const mark = yield* consoleMark
      const result = yield* Effect.result(exportWith(["--stage", "prod"]))
      assertFailure(result, CheckFailed.make({}))
      const [logs, errors] = yield* linesSince(mark)
      expect([logs, errors]).toEqual([
        [],
        [
          "HOME is not set, so there is no home folder to put the dump in. Set HOME to your home folder and run it again. Nothing was started."
        ]
      ])
    })
  )
})
