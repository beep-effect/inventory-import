/**
 * Runs the public loop in a disposable subprocess and kills it at a publication boundary. Given anything but a checkout
 * and a boundary it ends with status 2 and writes nothing, the subprocess contract the recovery test reads; any other
 * failure is reported as `runMain` reports it.
 *
 * **Details**
 *
 * decision: 2026-12-05-process-exits-fixture-output
 *
 * @packageDocumentation
 */

import process from "node:process"

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as NodeServices from "@effect/platform-node/NodeServices"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { RunOptions } from "../../src/Repo.service.ts"
import { Repo, toolAnswer } from "../../src/Repo.service.ts"
import { docsLoopCommand } from "../../src/commands/Docs/DocLoop.command.ts"
import { githubFixtureLayer, sessionFixtureLayer, withEnv } from "./pr.ts"

/** The fixture may never invoke a provider or publish changes. */
const unexpectedPublication = ({
  command,
  args
}: {
  readonly command: string
  readonly args: ReadonlyArray<string>
}): boolean => command === "codex" || command === "gh" || (command === "git" && A.contains(args, "push"))

/** The fixture was not given a checkout and a boundary: status 2, and nothing said. */
class InvalidArguments extends S.TaggedError<InvalidArguments, { readonly brand: unique symbol }>()(
  "InvalidArguments",
  {}
) {
  override readonly [Runtime.errorExitCode] = 2
  override readonly [Runtime.errorReported] = false
}

const cli = Command.runWith(Command.make("docs").pipe(Command.withSubcommands([docsLoopCommand])), { version: "0.0.0" })

/**
 * Calls the actual loop command using the pending receipt in a disposable Git fixture.
 *
 * @category programs
 */
const interruptDocLoop = (input: { readonly cwd: string; readonly at: "BeforeCheckout" | "BeforeRename" }) =>
  Effect.scoped(
    Effect.gen(function* () {
      const platform = yield* Layer.build(NodeServices.layer)
      const repoContext = yield* Layer.build(
        Repo.layer({ cwd: input.cwd }).pipe(Layer.provide(Digest.layerWebCrypto))
      ).pipe(Effect.provideContext(platform))
      const repo = Context.get(repoContext, Repo)
      const fs = Context.get(platform, FileSystem.FileSystem)
      const spawner = Context.get(platform, ChildProcessSpawner.ChildProcessSpawner)
      const standIns = yield* githubFixtureLayer.pipe(Layer.merge(sessionFixtureLayer), Layer.build)
      const marker = repo.join(repo.root, ".git", input.at)
      const terminate = repo
        .write(marker, "ready\n")
        .pipe(Effect.andThen(Effect.sync(() => process.kill(process.pid, "SIGKILL"))), Effect.andThen(Effect.never))
      const stoppedFs = {
        ...fs,
        rename: dual(2, (from: string, to: string) =>
          input.at === "BeforeRename" && Str.includes("/.beep-doc-review-")(from)
            ? terminate.pipe(Effect.orDie)
            : fs.rename(from, to)
        )
      }
      const stoppedRun: Repo["Service"]["run"] = dual(
        (args) => P.isString(args[0]),
        (command: string, args: ReadonlyArray<string>, options?: RunOptions) => {
          if (unexpectedPublication({ command, args }))
            return Effect.succeed(
              toolAnswer({
                code: 1,
                stdout: "",
                stderr: "Unexpected provider or publication attempt",
                bytes: new Uint8Array()
              })
            )
          if (
            input.at === "BeforeCheckout" &&
            command === "git" &&
            O.contains("switch")(A.head(args)) &&
            A.contains(args, "--create")
          ) {
            return repo
              .run("git", ["branch", ...A.drop(args, 2)])
              .pipe(Effect.tap((answer) => (answer.code === 0 ? terminate : Effect.void)))
          }
          return repo.run(command, args, options)
        }
      )
      const safeSpawner = ChildProcessSpawner.make((command) =>
        ChildProcess.isStandardCommand(command) && command.command === "claude"
          ? spawner.spawn(ChildProcess.make("false"))
          : spawner.spawn(command)
      )
      return yield* cli(["loop", "@fixture/first"]).pipe(
        Effect.provideService(FileSystem.FileSystem, stoppedFs),
        Effect.provideService(Repo, Repo.of({ ...repo, run: stoppedRun })),
        Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, safeSpawner),
        Effect.provideContext(standIns),
        Effect.provideContext(platform),
        withEnv({})
      )
    })
  )

/** The fixture's own arguments: a checkout and a boundary, or a failure that ends with 2 and says nothing. */
const fromArguments = Effect.fnUntraced(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<void, InvalidArguments | Effect.Error<ReturnType<typeof interruptDocLoop>>> {
  const [cwd, at] = args
  if (P.isString(cwd) && Str.isNonEmpty(cwd) && (at === "BeforeCheckout" || at === "BeforeRename"))
    return yield* interruptDocLoop({ cwd, at })
  return yield* InvalidArguments.make({})
})

if (import.meta.main) BunRuntime.runMain(fromArguments(A.drop(process.argv, 2)))
