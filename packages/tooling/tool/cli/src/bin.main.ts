#!/usr/bin/env bun
/**
 * The entry: `bun run beep <group> <command>` from the root, `beep-cli <group> <command>` from a package.
 *
 * **Details**
 *
 * `--version` alone loads no command (every package's check starts the CLI so, within a budget). Every other call
 * loads the group its first word names, alone, with the services its commands use, from a table of the groups
 * (`Groups.command.ts`): `hook <name>`, started by Claude Code before every Bash call of an agent, loads `hook` and
 * checks for a shared runner only for installed hooks. A `laws` command loads no other group. A call that names no group, and `docs` but for
 * `docs model`, load the whole tree. The one thing not to break: nothing this file imports by name loads a command or the table, so a start pays
 * for what it runs and nothing more.
 *
 * A rule that found problems has printed them and fails with `CheckFailed`, which only sets the exit code. A command
 * that could not do its work prints its one sentence. Anything else, a defect or a failure no command names, is printed
 * whole, `Cause.pretty` with its stack, once (`Ending.rules.ts`).
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Stdio from "effect/Stdio"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"

import { sayEnding } from "./Ending.rules.ts"
import { hookEnvironment } from "./internal/hookCalls.ts"

/** What `--version` prints, kept equal to the package's own by `version-sync`; a call hands it to `Groups.command.ts`. */
const runOptions = { version: "0.0.0" }

/**
 * `--version` alone: the bare root answers it as the whole tree would (`beep v0.0.0`), with no command and no service
 * loaded. Every package's check starts the CLI this way, so the startup tests bound the cost of this path.
 */
const version = (args: ReadonlyArray<string>) => Command.runWith(Command.make("beep"), runOptions)(args)
const asksVersionOnly = (args: ReadonlyArray<string>) => args.length === 1 && O.contains(A.head(args), "--version")

const local = Effect.promise(() => import("./Groups.command.ts")).pipe(Effect.map(({ run }) => run))

const sharedRunner = Effect.promise(() => import("./commands/Hook/LatestHook.task.ts")).pipe(
  Effect.flatMap(({ latestHook }) => latestHook)
)

const runner = Effect.fn("beep.runner")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<Effect.Success<typeof local>, Config.ConfigError, Effect.Services<typeof sharedRunner>> {
  const marker = hookEnvironment(args)
  if (O.isNone(marker)) return yield* local
  const launched = yield* Config.option(Config.String(marker.value))
  if (!O.exists(launched, Str.isNonEmpty)) return yield* local
  if (marker.value === "BEEP_GIT_PRE_PUSH" && !O.contains(launched, "1")) return yield* local
  const shared = yield* sharedRunner
  if (O.isSome(shared)) return shared.value
  return yield* local
})

/** Start exactly one command with the original arguments, services and standard streams. */
const call = (args: ReadonlyArray<string>) =>
  Effect.flatMap(runner(args), (run) => run({ args, version: runOptions.version }))

/** Sends this process SIGTERM, which the runtime turns into an interrupt, so every finalizer runs. */
const terminateSelf = () => {
  Process.kill(Process.pid, "SIGTERM")
}

/** The groups whose commands hold clones, refs or turbo's processes, which a hangup must end through finalizers. */
const endedOnHangup = ["ci", "check", "pr", "orchestrator"]

/**
 * Whether this process ignores SIGHUP, as `nohup bun <entry>` leaves it (not `nohup bun run`, whose `bun run` clears
 * it), read through the process table, loaded only when asked.
 */
const hangupIgnored = Effect.flatMap(
  Effect.promise(() => import("./commands/Check/ProcessTable.service.ts")),
  ({ ProcessTable }) =>
    ProcessTable.layer.pipe(
      Layer.build,
      Effect.flatMap((context) =>
        Effect.provideContext(
          ProcessTable.use((table) => table.hangupIgnored),
          context
        )
      )
    )
)

/**
 * While the program runs, a hangup (a closed terminal) is taken as SIGTERM. The runtime listens to SIGINT and SIGTERM
 * only, and a hangup would otherwise end the process without a finalizer: its children, folders and refs left behind.
 * A process that ignores SIGHUP, as `nohup bun <entry>` leaves it, gets no listener, which would replace that and end
 * a run meant to outlive its terminal. `nohup bun run` does not leave it ignored, since `bun run` clears it; a run
 * that must outlive its terminal is started with `setsid`, in a session with no controlling terminal.
 */
const hangupAsTerminate = Effect.flatMap(hangupIgnored, (ignored) =>
  ignored
    ? Effect.void
    : Effect.acquireRelease(
        Effect.sync(() => {
          Process.on("SIGHUP", terminateSelf)
        }),
        () =>
          Effect.sync(() => {
            Process.off("SIGHUP", terminateSelf)
          })
      )
)

/** Runs `words`, with a hangup taken as SIGTERM when their group holds what a hangup must end. */
const callEndedOnHangup = (words: ReadonlyArray<string>) =>
  O.exists(A.head(words), (group) => A.contains(endedOnHangup, group))
    ? Effect.andThen(hangupAsTerminate, call(words))
    : call(words)

// The entry point: the arguments decide what is loaded; Bun's services and the digest are given to each.
Stdio.Stdio.use(({ args }) =>
  Effect.flatMap(args, (args) =>
    asksVersionOnly(args)
      ? version(args)
      : Config.option(Config.String("BEEP_GIT_PRE_PUSH")).pipe(
          Effect.flatMap((hook) => callEndedOnHangup(O.contains(hook, "1") ? ["ci", "pre-push", "--", ...args] : args))
        )
  )
).pipe(
  Effect.scoped,
  Effect.provide([BunServices.layer, Digest.layerWebCrypto]),
  // Said once, here: runMain is told not to print, so nothing is printed twice (Ending.rules.ts).
  Effect.tapCause(sayEnding),
  BunRuntime.runMain({ disableErrorReporting: true })
)
