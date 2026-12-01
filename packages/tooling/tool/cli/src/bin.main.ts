#!/usr/bin/env bun
/**
 * The entry: `bun run beep <group> <command>` from the root, `beep-cli <group> <command>` from a package.
 *
 * `--version` alone loads no command (every package's check starts the CLI so, within a budget). `hook <name>` is
 * started by Claude Code around an agent's tool calls, before every Bash call among them, so it loads the `hook` group
 * alone, over Bun's services and a digest; every other command loads the whole tree and the services
 * the commands need. The one thing not to break: nothing this file imports by name loads a command, so a hook pays
 * for what it runs and nothing more.
 *
 * A rule that found problems has printed them and fails with `CheckFailed`, which only sets the exit code. A command
 * that could not do its work prints its one sentence. Anything else, a defect or a failure no command names, is printed
 * whole, `Cause.pretty` with its stack, once (`Ending.rules.ts`).
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"

import { sayEnding } from "./Ending.rules.ts"

/** What `--version` prints, kept equal to the package's own by `version-sync`. */
const runOptions = { version: "0.0.0" }

/**
 * `--version` alone: the bare root answers it as the whole tree would (`beep v0.0.0`), with no command and no service
 * loaded. Every package's check starts the CLI this way, so it is held to a start-up budget (`test/Startup.test.ts`).
 */
const version = (args: ReadonlyArray<string>) => Command.runWith(Command.make("beep"), runOptions)(args)
const asksVersionOnly = (args: ReadonlyArray<string>) => args.length === 1 && O.contains(A.head(args), "--version")

/** `hook <name>`: the `hook` group under a root of its own, and nothing else loaded. */
const hooks = (args: ReadonlyArray<string>) =>
  Effect.flatMap(
    Effect.promise(() => import("./commands/Hook/Hook.command.ts")),
    ({ hookCommand }) =>
      Command.runWith(Command.make("beep").pipe(Command.withSubcommands(A.make(hookCommand))), runOptions)(args)
  )

/**
 * Every other command: the whole tree, with what the commands run with: the workstation's tools, vitest, GitHub, the
 * merge gate's checks and a session's sources (`pr`), the branch checked out in a folder, the library's registry,
 * deflate and the refusing proxy (`vendor alchemy`), and the repository.
 */
const everything = (args: ReadonlyArray<string>) =>
  Effect.all(
    {
      root: Effect.promise(() => import("./Root.command.ts")),
      repo: Effect.promise(() => import("./Repo.service.ts")),
      changed: Effect.promise(() => import("./commands/Check/CheckChanged.schema.ts")),
      workstation: Effect.promise(() => import("./commands/Infra/Workstation.service.ts")),
      vitest: Effect.promise(() => import("./commands/Mutants/Vitest.service.ts")),
      checkedOut: Effect.promise(() => import("./commands/Pr/CheckedOut.service.ts")),
      gitHub: Effect.promise(() => import("./commands/Pr/GitHub.service.ts")),
      mergeGitHub: Effect.promise(() => import("./commands/Pr/MergeGitHub.service.ts")),
      mergeCheck: Effect.promise(() => import("./commands/Pr/MergeCheck.service.ts")),
      sources: Effect.promise(() => import("./commands/Pr/SessionSources.service.ts")),
      registry: Effect.promise(() => import("./commands/Alchemy/AlchemyRegistry.service.ts")),
      deflate: Effect.promise(() => import("./commands/Alchemy/Deflate.service.ts")),
      proxy: Effect.promise(() => import("./commands/Alchemy/RefusingProxy.service.ts")),
      fetchClient: Effect.promise(() => import("effect/http/FetchHttpClient"))
    },
    { concurrency: 1 }
  ).pipe(
    Effect.flatMap((loaded) =>
      Layer.build(
        Layer.mergeAll(
          loaded.workstation.Workstation.layer,
          loaded.vitest.Vitest.layer,
          loaded.gitHub.GitHubLive,
          loaded.mergeGitHub.MergeGitHubLive,
          loaded.mergeCheck.MergeCheckLive,
          loaded.sources.SessionSourcesLive,
          loaded.checkedOut.CheckedOutLive,
          loaded.registry.AlchemyRegistry.layer.pipe(Layer.provide(loaded.fetchClient.layer)),
          loaded.deflate.Deflate.layer,
          loaded.proxy.RefusingProxy.layer
        ).pipe(Layer.provideMerge(loaded.repo.Repo.layer()))
      ).pipe(
        Effect.flatMap((context) =>
          Command.runWith(
            loaded.root.rootCommand,
            runOptions
          )(loaded.changed.changedCheckArguments(args)).pipe(Effect.provideContext(context))
        )
      )
    )
  )

// The entry point: the arguments decide what is loaded; Bun's services and the digest are given to each.
Stdio.Stdio.use(({ args }) =>
  Effect.flatMap(args, (args) =>
    asksVersionOnly(args) ? version(args) : O.contains(A.head(args), "hook") ? hooks(args) : everything(args)
  )
).pipe(
  Effect.scoped,
  Effect.provide([BunServices.layer, Digest.layerWebCrypto]),
  // Said once, here: runMain is told not to print, so nothing is printed twice (Ending.rules.ts).
  Effect.tapCause(sayEnding),
  BunRuntime.runMain({ disableErrorReporting: true })
)
