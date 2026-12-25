/**
 * Runs Alchemy's own deploy, plan and destroy commands. While deployments are paused, a deploy of a hosted stack stops
 * before it reaches a state store, a provider or the network. A plan and a destroy still run.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as HttpClient from "effect/http/HttpClient"

import * as Alchemy from "alchemy"
import { StackModuleLoader } from "alchemy/Alchemist/Entrypoint"
import * as AlchemyContext from "alchemy/AlchemyContext"
import * as Artifacts from "alchemy/Artifacts"
import * as Credentials from "alchemy/Auth/Credentials"
import * as Profile from "alchemy/Auth/Profile"
import { LoggingCli } from "alchemy/Cli/LoggingCli"
import { deployCommand, destroyCommand, planCommand } from "alchemy/Cli/commands/deploy"
import * as Interaction from "alchemy/Interaction"
import * as State from "alchemy/State"
import * as Platform from "alchemy/Util/PlatformServices"
import { vi } from "vitest"

import agentRecord from "@beep/infra/AgentRecord"
import authTrialWorkflow from "@beep/infra/AuthTrialWorkflow"
import github from "@beep/infra/GitHub"
import inventory from "@beep/infra/Inventory"

import { DeploymentsPaused, whileDeploymentsArePaused } from "../src/internal/deploymentsPaused.ts"
import { assertRefusedAsConfig } from "./assertRefused.ts"

/** The run reached something a refused deploy must never reach. */
class ReachedOutside extends S.TaggedError<ReachedOutside, { readonly brand: unique symbol }>()("ReachedOutside", {
  what: S.String.pipe(S.annotateKey({ description: "What the run reached" }))
}) {}

const credentials = Layer.provide(Credentials.CredentialsStoreLive, Platform.PlatformServices)
const services = Layer.mergeAll(
  Layer.succeed(AlchemyContext.AlchemyContext, { dotAlchemy: ".", dev: false, adopt: false, updateStateStore: false }),
  Layer.succeed(Artifacts.ArtifactStore, Artifacts.createArtifactStore()),
  credentials,
  Layer.provide(Profile.ProfileStoreLive, Layer.mergeAll(credentials, Platform.PlatformServices)),
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make(() => Effect.die(ReachedOutside.make({ what: "the network" })))
  ),
  Interaction.layerNonInteractive(),
  LoggingCli
).pipe(Layer.provideMerge(Platform.PlatformServices))

const alchemy = Command.runWith(
  Command.make("alchemy").pipe(Command.withSubcommands([deployCommand, destroyCommand, planCommand])),
  { version: "0.0.0", renderErrors: false }
)
type Run = ReturnType<typeof alchemy>
type TestServices = Exclude<Effect.Services<Run>, Scope.Scope>

/** Runs one Alchemy command on a stack, as if its file held that stack. */
const on = (stack: unknown) => (words: ReadonlyArray<string>) =>
  alchemy([...words, "--stage", "test_paused", "--config", import.meta.filename]).pipe(
    Effect.provideService(StackModuleLoader, {
      import: vi.fn<StackModuleLoader["import"]>().mockResolvedValue({ default: stack })
    }),
    Effect.scoped
  )

/** What a deploy of this stack is refused with. */
const refusalOf = (stack: string) =>
  DeploymentsPaused.make({
    message: `"${stack}" was not deployed. This repository makes no deployments until Benjamin says otherwise (decisions/2026-12-24-no-deployments-until-further-notice.md, which also says how to resume). Run the app on this machine with \`bun run dev\`. \`alchemy plan\` and \`alchemy destroy\` still run.`
  })

/** A paused stack that writes down when its state store opens and when its program runs. */
const probe = (seen: Ref.Ref<ReadonlyArray<string>>) => {
  const saw = (what: string) => Ref.update(seen, A.append(what))
  return whileDeploymentsArePaused(
    Alchemy.Stack(
      "probe",
      {
        providers: Layer.empty,
        state: State.inMemoryState().pipe(Layer.tap(() => saw("state store")))
      },
      saw("program").pipe(Effect.as({ made: true }))
    )
  )
}

layer(services)("while deployments are paused", (it) => {
  it.effect.each([
    { name: "inventory", stack: inventory },
    { name: "inventory-github", stack: github },
    { name: "inventory-auth-trial-workflow", stack: authTrialWorkflow },
    { name: "agent-record", stack: agentRecord }
  ])("a deploy of $name is refused before anything outside is reached", ({ name, stack }) =>
    on(stack)(["deploy", "--yes"]).pipe(Effect.exit, Effect.map(assertRefusedAsConfig(refusalOf(name))))
  )

  it.effect(
    "the refusal names the decision, and neither the state store nor the program starts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestServices> {
      const seen = yield* Ref.make<ReadonlyArray<string>>([])
      const exit = yield* Effect.exit(on(probe(seen))(["deploy", "--yes"]))
      assertRefusedAsConfig(exit, refusalOf("probe"))
      const reached = yield* Ref.get(seen)
      expect(reached).toEqual([])
    })
  )

  it.effect.each([{ words: ["plan"] }, { words: ["deploy", "--dry-run"] }])(
    "$words still reads the state and runs the program",
    Effect.fnUntraced(function* ({ words }): Effect.fn.Return<void, Effect.Error<Run>, TestServices> {
      const seen = yield* Ref.make<ReadonlyArray<string>>([])
      yield* on(probe(seen))(words)
      const reached = yield* Ref.get(seen)
      expect(reached).toEqual(["state store", "program"])
    })
  )

  it.effect(
    "a destroy still runs, from the state alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Effect.Error<Run>, TestServices> {
      const seen = yield* Ref.make<ReadonlyArray<string>>([])
      yield* on(probe(seen))(["destroy", "--yes"])
      const reached = yield* Ref.get(seen)
      expect(reached).toEqual(["state store"])
    })
  )
})

layer(NodeFileSystem.layer)("the stacks in this package", (it) => {
  it.effect(
    "are all refused when they keep their state in Cloudflare",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem> {
      const fs = yield* FileSystem.FileSystem
      const folder = `${import.meta.dirname}/../src`
      const listed = yield* fs.readDirectory(folder)
      const texts = yield* Effect.forEach(
        A.filter(listed, Str.endsWith(".stack.ts")),
        (file) => Effect.map(fs.readFileString(`${folder}/${file}`), (text) => ({ file, text })),
        { concurrency: 4 }
      )
      const hosted = A.filter(texts, ({ text }) => Str.includes("Cloudflare.state(")(text))
      const paused = A.filter(hosted, ({ text }) => Str.includes("export default whileDeploymentsArePaused(")(text))
      const names = A.map(hosted, ({ file }) => file)
      expect(A.map(paused, ({ file }) => file)).toEqual(names)
      expect(A.sort(names, Order.String)).toEqual([
        "AgentRecord.stack.ts",
        "AuthTrialWorkflow.stack.ts",
        "GitHub.stack.ts",
        "Inventory.stack.ts"
      ])
    })
  )
})
