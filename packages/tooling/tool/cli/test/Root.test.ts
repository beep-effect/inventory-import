/**
 * The root command, `beep`, as a person meets it: its help names every group and command it mounts, and a flag it
 * does not know is named on standard error. Parsing runs no command, so the services are the real ones, built on this
 * repository, and nothing they reach is started: no request goes to the Alchemy registry and the proxy is not opened.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as Scope from "effect/Scope"
import type * as Stdio from "effect/Stdio"
import * as Str from "effect/String"
import type * as Terminal from "effect/Terminal"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { rootCommand } from "@beep/repo-cli/Root"

import { Repo } from "../src/Repo.service.ts"
import { AlchemyRegistry } from "../src/commands/Alchemy/AlchemyRegistry.service.ts"
import { Deflate } from "../src/commands/Alchemy/Deflate.service.ts"
import { RefusingProxy } from "../src/commands/Alchemy/RefusingProxy.service.ts"
import { CacheWorker } from "../src/commands/Cache/CacheWorker.service.ts"
import { TurboCache } from "../src/commands/Cache/TurboCache.service.ts"
import { CheckRecorder } from "../src/commands/Check/CheckRecorder.service.ts"
import { HostBudget } from "../src/commands/Check/HostBudget.service.ts"
import { ProcessMeter } from "../src/commands/Check/ProcessMeter.service.ts"
import { ProcessSignals } from "../src/commands/Check/ProcessSignals.service.ts"
import { ProcessTable } from "../src/commands/Check/ProcessTable.service.ts"
import { Workstation } from "../src/commands/Infra/Workstation.service.ts"
import { LeftoverHost } from "../src/commands/Leftovers/LeftoverHost.service.ts"
import { Vitest } from "../src/commands/Mutants/Vitest.service.ts"
import type { ReadyGitHub } from "../src/commands/Orchestrator/ReadyGitHub.service.ts"
import { ReadyGitHubLive } from "../src/commands/Orchestrator/ReadyGitHub.service.ts"
import { RoleStore } from "../src/commands/Orchestrator/RoleStore.service.ts"
import type { SweepGitHub } from "../src/commands/Orchestrator/SweepGitHub.service.ts"
import { SweepGitHubLive } from "../src/commands/Orchestrator/SweepGitHub.service.ts"
import { SweptRecord } from "../src/commands/Orchestrator/SweptRecord.service.ts"
import type { TellGitHub } from "../src/commands/Orchestrator/TellGitHub.service.ts"
import { TellGitHubLive } from "../src/commands/Orchestrator/TellGitHub.service.ts"
import { ThreadSend } from "../src/commands/Orchestrator/ThreadSend.service.ts"
import { ThreadStart } from "../src/commands/Orchestrator/ThreadStart.service.ts"
import { ToldRecord } from "../src/commands/Orchestrator/ToldRecord.service.ts"
import { CheckedOutLive } from "../src/commands/Pr/CheckedOut.service.ts"
import type { GitHub } from "../src/commands/Pr/GitHub.service.ts"
import { GitHubLive } from "../src/commands/Pr/GitHub.service.ts"
import type { MergeCheck } from "../src/commands/Pr/MergeCheck.service.ts"
import { MergeCheckLive } from "../src/commands/Pr/MergeCheck.service.ts"
import type { MergeGitHub } from "../src/commands/Pr/MergeGitHub.service.ts"
import { MergeGitHubLive } from "../src/commands/Pr/MergeGitHub.service.ts"
import type { SessionSources } from "../src/commands/Pr/SessionSources.service.ts"
import { SessionSourcesLive } from "../src/commands/Pr/SessionSources.service.ts"
import type { PageSecretSource } from "../src/commands/Secrets/PageCapture.service.ts"
import type {
  CloudflareSecretProvider,
  GitHubSecretProvider,
  SecretVault
} from "../src/commands/Secrets/SecretCapture.service.ts"
import { secretCaptureLive } from "../src/commands/Secrets/SecretCapture.service.ts"
import { consoleMark, linesSince } from "./support/console.ts"

/** What bin.main.ts runs every command with, on Node's services. */
const services = Layer.mergeAll(
  Workstation.layer,
  Vitest.layer,
  GitHubLive,
  MergeGitHubLive,
  MergeCheckLive,
  SessionSourcesLive,
  CheckedOutLive,
  AlchemyRegistry.layer.pipe(Layer.provide(FetchHttpClient.layer)),
  Deflate.layer,
  RefusingProxy.layer,
  HostBudget.layer,
  secretCaptureLive,
  // The recorder that records nothing: a test writes no line to the host's records.
  CheckRecorder.layerNone,
  // The meter that measures nothing, and the real process table, which `check history` asks whether a run lives.
  ProcessMeter.layerNone,
  ProcessTable.layer,
  // What `guard` signals its run through.
  ProcessSignals.layer,
  // What `leftovers` reads the host through, over its own process table.
  LeftoverHost.layer.pipe(Layer.provide(ProcessTable.layer)),
  // What a turbo run's cache plan reads, and the cache Worker `cache` asks: none is asked for help.
  TurboCache.layer,
  CacheWorker.layer.pipe(Layer.provide(FetchHttpClient.layer)),
  // The orchestrator role's record, read and written with git, what its sweep asks GitHub, and the T3 CLI it sends
  // and starts threads with.
  RoleStore.layer,
  ReadyGitHubLive,
  SweepGitHubLive,
  TellGitHubLive,
  SweptRecord.layer,
  ToldRecord.layer,
  ThreadSend.layer,
  ThreadStart.layer
).pipe(
  Layer.provideMerge(Repo.layer()),
  Layer.provideMerge(NodeServices.layer),
  Layer.provideMerge(Digest.layerWebCrypto)
)

/** The groups and commands `beep` mounts, by the name a person types, in order. */
const mounted = [
  "agents",
  "app",
  "cache",
  "changes",
  "check",
  "ci",
  "commits",
  "config-sync",
  "conflicts",
  "create-package",
  "decisions",
  "deps",
  "docs",
  "effect-idioms",
  "goals",
  "guard",
  "hook",
  "i18n",
  "infra",
  "knowledge",
  "laws",
  "leftovers",
  "lint",
  "manifests",
  "map",
  "mutants",
  "ontology",
  "orchestrator",
  "patches",
  "pr",
  "purge",
  "push",
  "quality",
  "quickbooks-online",
  "release",
  "schema-idioms",
  "scratch",
  "scripts",
  "secrets",
  "vendor",
  "version-sync"
]

const beep = Command.runWith(rootCommand, { version: "0.0.0" })

/** What `beep <args>` printed on standard output, and on standard error, whether it passed or failed. */
const printedBy = Effect.fn("printedBy")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<{ readonly out: string; readonly err: string }, never, Effect.Services<ReturnType<typeof beep>>> {
  const mark = yield* consoleMark
  yield* beep(args).pipe(Effect.ignore)
  const [logs, errors] = yield* linesSince(mark)
  return { out: A.join(A.map(logs, String), "\n"), err: A.join(A.map(errors, String), "\n") }
})

/** The names under the help's SUBCOMMANDS heading, each line's first word. */
const subcommandsIn = (help: string) =>
  pipe(
    Str.split("\n")(help),
    A.dropWhile((line) => line !== "SUBCOMMANDS"),
    A.drop(1),
    A.takeWhile((line) => line !== "EXAMPLES"),
    A.map((line) => O.getOrElse(A.head(Str.split(" ")(Str.trim(line))), () => "")),
    A.filter(Str.isNonEmpty),
    A.sort(Str.Order)
  )

layer(services)("beep, the root command", (it) => {
  it.effect(
    "names every group and command it mounts in its help, on standard output, and nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      | AlchemyRegistry
      | CacheWorker
      | CheckRecorder
      | ChildProcessSpawner.ChildProcessSpawner
      | Deflate
      | Digest.Digest
      | FileSystem.FileSystem
      | GitHub
      | CloudflareSecretProvider
      | GitHubSecretProvider
      | PageSecretSource
      | SecretVault
      | HostBudget
      | LeftoverHost
      | ProcessMeter
      | ProcessSignals
      | ProcessTable
      | MergeCheck
      | MergeGitHub
      | Path.Path
      | ReadyGitHub
      | RefusingProxy
      | Repo
      | RoleStore
      | Scope.Scope
      | SessionSources
      | Stdio.Stdio
      | SweepGitHub
      | SweptRecord
      | TellGitHub
      | Terminal.Terminal
      | ThreadSend
      | ThreadStart
      | ToldRecord
      | Vitest
      | TurboCache
      | Workstation
    > {
      const { out, err } = yield* printedBy(["--help"])
      expect(subcommandsIn(out)).toEqual(mounted)
      expect(err).toBe("")
    })
  )

  // The words are effect/cli's, so only the flag it names is held (decision "exact refusal words only where ours").
  it.effect(
    "names a flag it does not know on standard error",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      | AlchemyRegistry
      | CacheWorker
      | CheckRecorder
      | ChildProcessSpawner.ChildProcessSpawner
      | Deflate
      | Digest.Digest
      | FileSystem.FileSystem
      | GitHub
      | CloudflareSecretProvider
      | GitHubSecretProvider
      | PageSecretSource
      | SecretVault
      | HostBudget
      | LeftoverHost
      | ProcessMeter
      | ProcessSignals
      | ProcessTable
      | MergeCheck
      | MergeGitHub
      | Path.Path
      | ReadyGitHub
      | RefusingProxy
      | Repo
      | RoleStore
      | Scope.Scope
      | SessionSources
      | Stdio.Stdio
      | SweepGitHub
      | SweptRecord
      | TellGitHub
      | Terminal.Terminal
      | ThreadSend
      | ThreadStart
      | ToldRecord
      | Vitest
      | TurboCache
      | Workstation
    > {
      const { err } = yield* printedBy(["laws", "--nope"])
      expect(err).toContain("--nope")
    })
  )
})
