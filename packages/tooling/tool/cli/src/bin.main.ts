#!/usr/bin/env bun
/**
 * The entry: `bun run beep <group> <command>` from the root, `beep-cli <group> <command>` from a package.
 *
 * A rule that found problems has printed them and fails with `CheckFailed`, which only sets the exit code. A command
 * that could not do its work prints its one sentence. Anything else, a defect or a failure no command names, is printed
 * whole, `Cause.pretty` with its stack, once (`Ending.rules.ts`).
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"

import { sayEnding } from "./Ending.rules.ts"
import { Repo } from "./Repo.service.ts"
import { rootCommand } from "./Root.command.ts"
import { changedCheckArguments } from "./commands/Check/CheckChanged.schema.ts"
import { Workstation } from "./commands/Infra/Workstation.service.ts"
import { Vitest } from "./commands/Mutants/Vitest.service.ts"
import { CheckedOutLive } from "./commands/Pr/CheckedOut.service.ts"
import { GitHubLive } from "./commands/Pr/GitHub.service.ts"
import { SessionSourcesLive } from "./commands/Pr/SessionSources.service.ts"

/**
 * What every command runs with: the workstation's tools, vitest, GitHub and a session's sources (`pr`), the branch
 * checked out in a folder (`hook bash`), the repository, Bun's services and a digest.
 */
const services = Layer.mergeAll(Workstation.layer, Vitest.layer, GitHubLive, SessionSourcesLive, CheckedOutLive).pipe(
  Layer.provideMerge(Repo.layer()),
  Layer.provideMerge(BunServices.layer),
  Layer.provide(Digest.layerWebCrypto)
)

// The entry point: the services are built once, for the run, and the command is given what they made.
Layer.build(services).pipe(
  Effect.flatMap((context) =>
    Stdio.Stdio.use(({ args }) =>
      args.pipe(
        Effect.flatMap((args) => Command.runWith(rootCommand, { version: "0.0.0" })(changedCheckArguments(args)))
      )
    ).pipe(Effect.provideContext(context))
  ),
  Effect.scoped,
  // Said once, here: runMain is told not to print, so nothing is printed twice (Ending.rules.ts).
  Effect.tapCause(sayEnding),
  BunRuntime.runMain({ disableErrorReporting: true })
)
