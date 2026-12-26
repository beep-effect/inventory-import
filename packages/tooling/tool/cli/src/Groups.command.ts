/**
 * What a call loads, by the group its first word names: one entry for each group of the root, which loads that
 * group's command under a root of its own and the services its commands use, and nothing else. A call that names no
 * group (`beep`, `beep --help`, a misspelt group) and `docs`, which writes its page from every command, load the
 * whole tree (`Root.command.ts`) with every service; but `docs model`, which every package's document chain starts,
 * loads that one command alone.
 *
 * **Details**
 *
 * The entry loads this file only after `--version` alone has had its answer (`bin.main.ts`), so the table costs that
 * start nothing. Every package's check starts `laws` commands, and an agent's tool call starts `hook`: startup tests limit how much either command may load.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Command from "effect/cli/Command"

import { Group } from "./Group.schema.ts"

/** A call: its arguments, and what `--version` prints, which the entry holds so `version-sync` keeps it. */
type Call = { readonly args: ReadonlyArray<string>; readonly version: string }

/** One group's command under a root of its own: `beep <group> ...` reads as it does under the whole tree. */
const alone =
  <const Name extends string, Input, ContextInput, E, R>(command: Command.Command<Name, Input, ContextInput, E, R>) =>
  (call: Call) =>
    Command.runWith(Command.make("beep").pipe(Command.withSubcommands(A.make(command))), { version: call.version })(
      call.args
    )

/**
 * Runs with a layer's services, built in the scope of the whole run (`bin.main.ts`): the run still needs a `Scope`, and
 * the services are let go when that scope closes.
 *
 * @category combinators
 */
export const given =
  <ROut, LayerE, RIn>(layer: Layer.Layer<ROut, LayerE, RIn>) =>
  <A, E, R>(run: Effect.Effect<A, E, R>) =>
    layer.pipe(
      Layer.build,
      Effect.flatMap((context) => Effect.provideContext(run, context))
    )

/** The repository, which every group but `hook` reads through. */
const repo = Effect.promise(() => import("./Repo.service.ts"))

/** Runs with the repository given, for a group whose commands use no other service. */
const withRepo = <A, E, R>(run: Effect.Effect<A, E, R>) => Effect.flatMap(repo, ({ Repo }) => given(Repo.layer())(run))

/** The recorder of check runs and the process table and meter it measures with, loaded for a group that records. */
const recording = Effect.all(
  {
    recorder: Effect.promise(() => import("./commands/Check/CheckRecorder.service.ts")),
    meter: Effect.promise(() => import("./commands/Check/ProcessMeter.service.ts")),
    table: Effect.promise(() => import("./commands/Check/ProcessTable.service.ts"))
  },
  { concurrency: 1 }
)

/** The recorder's layer, measuring with the process meter over the process table; it asks for the host's budget. */
const recorderLayer = (loaded: Effect.Success<typeof recording>) =>
  loaded.recorder.CheckRecorder.layer.pipe(
    Layer.provideMerge(loaded.meter.ProcessMeter.layer),
    Layer.provideMerge(loaded.table.ProcessTable.layer)
  )

/** The services a pull request's commands run with: GitHub, the merge gate's checks, a session's sources, a checkout. */
const pullRequestModules = {
  checkedOut: Effect.promise(() => import("./commands/Pr/CheckedOut.service.ts")),
  gitHub: Effect.promise(() => import("./commands/Pr/GitHub.service.ts")),
  mergeGitHub: Effect.promise(() => import("./commands/Pr/MergeGitHub.service.ts")),
  mergeCheck: Effect.promise(() => import("./commands/Pr/MergeCheck.service.ts")),
  roleStore: Effect.promise(() => import("./commands/Orchestrator/RoleStore.service.ts")),
  sources: Effect.promise(() => import("./commands/Pr/SessionSources.service.ts"))
}

/** The layers of the pull request's services, once loaded. */
const pullRequestLayers = (loaded: {
  readonly [K in keyof typeof pullRequestModules]: Effect.Success<(typeof pullRequestModules)[K]>
}) =>
  [
    loaded.gitHub.GitHubLive,
    loaded.mergeGitHub.MergeGitHubLive,
    loaded.mergeCheck.MergeCheckLive,
    loaded.roleStore.RoleStore.layer,
    loaded.sources.SessionSourcesLive,
    loaded.checkedOut.CheckedOutLive
  ] as const

/** The orchestrator's services: the role's record, what its sweep, its ready list and its tell ask GitHub, the tell's record, the last sweep sent, and the T3 CLI. */
const orchestratorModules = {
  roleStore: Effect.promise(() => import("./commands/Orchestrator/RoleStore.service.ts")),
  sweepGitHub: Effect.promise(() => import("./commands/Orchestrator/SweepGitHub.service.ts")),
  readyGitHub: Effect.promise(() => import("./commands/Orchestrator/ReadyGitHub.service.ts")),
  tellGitHub: Effect.promise(() => import("./commands/Orchestrator/TellGitHub.service.ts")),
  toldRecord: Effect.promise(() => import("./commands/Orchestrator/ToldRecord.service.ts")),
  sweptRecord: Effect.promise(() => import("./commands/Orchestrator/SweptRecord.service.ts")),
  threadSend: Effect.promise(() => import("./commands/Orchestrator/ThreadSend.service.ts")),
  threadStart: Effect.promise(() => import("./commands/Orchestrator/ThreadStart.service.ts"))
}

/** The layers of the orchestrator's services, once loaded. */
const orchestratorLayers = (loaded: {
  readonly [K in keyof typeof orchestratorModules]: Effect.Success<(typeof orchestratorModules)[K]>
}) =>
  [
    loaded.roleStore.RoleStore.layer,
    loaded.sweepGitHub.SweepGitHubLive,
    loaded.readyGitHub.ReadyGitHubLive,
    loaded.tellGitHub.TellGitHubLive,
    loaded.toldRecord.ToldRecord.layer,
    loaded.sweptRecord.SweptRecord.layer,
    loaded.threadSend.ThreadSend.layer,
    loaded.threadStart.ThreadStart.layer
  ] as const

/** The services `vendor alchemy` runs with: the library's registry over fetch, deflate and the refusing proxy. */
const alchemyModules = {
  registry: Effect.promise(() => import("./commands/Alchemy/AlchemyRegistry.service.ts")),
  deflate: Effect.promise(() => import("./commands/Alchemy/Deflate.service.ts")),
  proxy: Effect.promise(() => import("./commands/Alchemy/RefusingProxy.service.ts")),
  fetchClient: Effect.promise(() => import("effect/http/FetchHttpClient"))
}

/** The layers of the library's services, once loaded. */
const alchemyLayers = (loaded: {
  readonly [K in keyof typeof alchemyModules]: Effect.Success<(typeof alchemyModules)[K]>
}) =>
  [
    loaded.registry.AlchemyRegistry.layer.pipe(Layer.provide(loaded.fetchClient.layer)),
    loaded.deflate.Deflate.layer,
    loaded.proxy.RefusingProxy.layer
  ] as const

/** The guard a run starts beside each child it must not outlive, loaded for a group whose commands run such children. */
const guarding = Effect.promise(() => import("./commands/Guard/RunGuard.service.ts"))

/** What a turbo run's cache plan reads from the host, loaded for a group whose commands run turbo or show its cache. */
const caching = Effect.promise(() => import("./commands/Cache/TurboCache.service.ts"))

/** Hands every word after the group to the CLI it names, with the repository given. */
// literal-case: the Forwarded group words, typed on the command line
const forwarded = (cli: "agents" | "app" | "knowledge" | "map" | "ontology") => (call: Call) =>
  Effect.promise(() => import("./commands/Forward/Forward.task.ts")).pipe(
    Effect.flatMap(({ forward }) => forward({ cli, args: A.drop(call.args, 1) })),
    withRepo
  )

/**
 * The whole tree, with what the commands run with: the workstation's tools, vitest, GitHub, the merge gate's checks
 * and a session's sources (`pr`), the branch checked out in a folder, the library's registry, deflate and the refusing
 * proxy (`vendor alchemy`), the host a check runs on, what the commands left on it (`leftovers`), and the repository.
 */
const whole = (call: Call) =>
  Effect.all(
    {
      root: Effect.promise(() => import("./Root.command.ts")),
      repo,
      changed: Effect.promise(() => import("./commands/Check/CheckChanged.schema.ts")),
      host: Effect.promise(() => import("./commands/Check/HostBudget.service.ts")),
      workstation: Effect.promise(() => import("./commands/Infra/Workstation.service.ts")),
      vitest: Effect.promise(() => import("./commands/Mutants/Vitest.service.ts")),
      ...pullRequestModules,
      ...alchemyModules,
      secrets: Effect.promise(() => import("./commands/Secrets/SecretCapture.service.ts")),
      leftoverHost: Effect.promise(() => import("./commands/Leftovers/LeftoverHost.service.ts")),
      signals: Effect.promise(() => import("./commands/Check/ProcessSignals.service.ts")),
      worker: Effect.promise(() => import("./commands/Cache/CacheWorker.service.ts")),
      ...orchestratorModules,
      guarding,
      caching,
      recording
    },
    { concurrency: 1 }
  ).pipe(
    Effect.flatMap((loaded) =>
      given(
        Layer.mergeAll(
          loaded.workstation.Workstation.layer,
          loaded.vitest.Vitest.layer,
          ...pullRequestLayers(loaded),
          ...alchemyLayers(loaded),
          loaded.secrets.secretCaptureLive,
          loaded.leftoverHost.LeftoverHost.layer.pipe(Layer.provide(loaded.recording.table.ProcessTable.layer)),
          loaded.signals.ProcessSignals.layer,
          ...orchestratorLayers(loaded),
          loaded.caching.TurboCache.layer,
          loaded.worker.CacheWorker.layer.pipe(Layer.provide(loaded.fetchClient.layer)),
          // The steps and turbo runs of this group are guarded; a group that reaches `prePushProcess` or `checkRunIn`
          // and does not provide `RunGuard` runs them unguarded.
          loaded.guarding.RunGuard.layer.pipe(Layer.provideMerge(recorderLayer(loaded.recording)))
        ).pipe(Layer.provideMerge(loaded.host.HostBudget.layer), Layer.provideMerge(loaded.repo.Repo.layer()))
      )(
        Command.runWith(loaded.root.rootCommand, { version: call.version })(
          loaded.changed.changedCheckArguments(call.args)
        )
      )
    )
  )

/**
 * `docs model`, which the documentation laws and the site's build wait for: its one command under a `docs` of its own,
 * with the repository and no other command of the group. Every other `docs` call loads the whole tree, whose pages it
 * writes from every command.
 */
const docsModel = (call: Call) =>
  Effect.promise(() => import("./commands/Docs/DocsModel.command.ts")).pipe(
    Effect.flatMap(({ docsModelCommand }) =>
      alone(Command.make("docs").pipe(Command.withSubcommands(A.make(docsModelCommand))))(call)
    ),
    withRepo
  )

/** The groups, each by its name, loading its command and the services its commands use. */
const groups = {
  // The app's and the ontology's own CLIs: every word after the group is handed on before anything here parses it, so
  // `beep app db reset --help` prints the app's help (`Forward.task.ts`).
  // The coding-agent record's own CLI.
  agents: forwarded("agents"),
  app: forwarded("app"),
  // The knowledge CLI: proposals and reads over the site's knowledge routes.
  knowledge: forwarded("knowledge"),
  map: forwarded("map"),
  // A machine's cache: what a run's plan reads, and the cache Worker over fetch.
  cache: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          cache: Effect.promise(() => import("./commands/Cache/Cache.command.ts")),
          worker: Effect.promise(() => import("./commands/Cache/CacheWorker.service.ts")),
          fetchClient: Effect.promise(() => import("effect/http/FetchHttpClient")),
          caching,
          repo
        },
        { concurrency: 1 }
      ),
      (loaded) =>
        given(
          Layer.mergeAll(
            loaded.caching.TurboCache.layer,
            loaded.worker.CacheWorker.layer.pipe(Layer.provide(loaded.fetchClient.layer))
          ).pipe(Layer.provideMerge(loaded.repo.Repo.layer()))
        )(alone(loaded.cache.cacheCommand)(call))
    ),
  // The check also reads the host, for how wide a turbo run may go (`HostBudget.service.ts`), and records each run
  // (`CheckRecorder.service.ts`).
  changes: (call: Call) =>
    Effect.promise(() => import("./commands/Changes/Changes.command.ts")).pipe(
      Effect.flatMap(({ changesCommand }) => alone(changesCommand)(call)),
      withRepo
    ),
  check: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          check: Effect.promise(() => import("./commands/Check/Check.command.ts")),
          changed: Effect.promise(() => import("./commands/Check/CheckChanged.schema.ts")),
          host: Effect.promise(() => import("./commands/Check/HostBudget.service.ts")),
          guarding,
          caching,
          recording,
          repo
        },
        { concurrency: 1 }
      ),
      ({ check, changed, host, guarding: guard, caching: cache, recording: recorder, repo: loaded }) =>
        given(
          // The steps and turbo runs of this group are guarded; a group that reaches `prePushProcess` or `checkRunIn`
          // and does not provide `RunGuard` runs them unguarded.
          guard.RunGuard.layer.pipe(
            Layer.provideMerge(cache.TurboCache.layer),
            Layer.provideMerge(recorderLayer(recorder)),
            Layer.provideMerge(host.HostBudget.layer),
            Layer.provideMerge(loaded.Repo.layer())
          )
        )(alone(check.checkCommand)({ ...call, args: changed.changedCheckArguments(call.args) }))
    ),
  // The pre-push check and `ci preflight` record the push and each of its steps.
  ci: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          ci: Effect.promise(() => import("./commands/Ci/Ci.command.ts")),
          host: Effect.promise(() => import("./commands/Check/HostBudget.service.ts")),
          guarding,
          caching,
          recording,
          repo
        },
        { concurrency: 1 }
      ),
      (loaded) =>
        given(
          // The steps and turbo runs of this group are guarded; a group that reaches `prePushProcess` or `checkRunIn`
          // and does not provide `RunGuard` runs them unguarded.
          loaded.guarding.RunGuard.layer.pipe(
            Layer.provideMerge(loaded.caching.TurboCache.layer),
            Layer.provideMerge(recorderLayer(loaded.recording)),
            Layer.provideMerge(loaded.host.HostBudget.layer),
            Layer.provideMerge(loaded.repo.Repo.layer())
          )
        )(alone(loaded.ci.ciCommand)(call))
    ),
  "config-sync": (call: Call) =>
    Effect.promise(() => import("./commands/ConfigSync/ConfigSync.command.ts")).pipe(
      Effect.flatMap(({ configSyncCommand }) => alone(configSyncCommand)(call)),
      withRepo
    ),
  commits: (call: Call) =>
    Effect.promise(() => import("./commands/Commits/Commits.command.ts")).pipe(
      Effect.flatMap(({ commitsCommand }) => alone(commitsCommand)(call)),
      withRepo
    ),
  conflicts: (call: Call) =>
    Effect.promise(() => import("./commands/Conflicts/Conflicts.command.ts")).pipe(
      Effect.flatMap(({ conflictsCommand }) => alone(conflictsCommand)(call)),
      withRepo
    ),
  "create-package": (call: Call) =>
    Effect.promise(() => import("./commands/CreatePackage/CreatePackage.command.ts")).pipe(
      Effect.flatMap(({ createPackageCommand }) => alone(createPackageCommand)(call)),
      withRepo
    ),
  decisions: (call: Call) =>
    Effect.promise(() => import("./commands/Decisions/Decisions.command.ts")).pipe(
      Effect.flatMap(({ decisionsCommand }) => alone(decisionsCommand)(call)),
      withRepo
    ),
  deps: (call: Call) =>
    Effect.promise(() => import("./commands/Deps/Deps.command.ts")).pipe(
      Effect.flatMap(({ depsCommand }) => alone(depsCommand)(call)),
      withRepo
    ),
  docs: (call: Call) => (O.contains(A.get(call.args, 1), "model") ? docsModel(call) : whole(call)),
  "effect-idioms": (call: Call) =>
    Effect.promise(() => import("./commands/EffectIdioms/EffectIdioms.command.ts")).pipe(
      Effect.flatMap(({ effectIdiomsCommand }) => alone(effectIdiomsCommand)(call)),
      withRepo
    ),
  goals: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          goals: Effect.promise(() => import("./commands/Goals/Goals.command.ts")),
          gitHub: Effect.promise(() => import("./commands/Pr/GitHub.service.ts")),
          repo
        },
        { concurrency: 1 }
      ),
      (loaded) =>
        given(loaded.gitHub.GitHubLive.pipe(Layer.provideMerge(loaded.repo.Repo.layer())))(
          alone(loaded.goals.goalsCommand)(call)
        )
    ),
  // One runs beside every guarded child: the process table and the sender of signals, with no repository loaded.
  guard: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          guard: Effect.promise(() => import("./commands/Guard/Guard.command.ts")),
          table: Effect.promise(() => import("./commands/Check/ProcessTable.service.ts")),
          signals: Effect.promise(() => import("./commands/Check/ProcessSignals.service.ts"))
        },
        { concurrency: 1 }
      ),
      (loaded) =>
        given(loaded.signals.ProcessSignals.layer.pipe(Layer.provideMerge(loaded.table.ProcessTable.layer)))(
          alone(loaded.guard.guardCommand)(call)
        )
    ),
  // An agent's every tool call starts it: over Bun's services and a digest, with no repository loaded.
  hook: (call: Call) =>
    Effect.flatMap(
      Effect.promise(() => import("./commands/Hook/Hook.command.ts")),
      ({ hookCommand }) => alone(hookCommand)(call)
    ),
  i18n: (call: Call) =>
    Effect.promise(() => import("./commands/I18n/I18n.command.ts")).pipe(
      Effect.flatMap(({ i18nCommand }) => alone(i18nCommand)(call)),
      withRepo
    ),
  infra: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          infra: Effect.promise(() => import("./commands/Infra/Infra.command.ts")),
          workstation: Effect.promise(() => import("./commands/Infra/Workstation.service.ts")),
          repo
        },
        { concurrency: 1 }
      ),
      (loaded) =>
        given(loaded.workstation.Workstation.layer.pipe(Layer.provideMerge(loaded.repo.Repo.layer())))(
          alone(loaded.infra.infraCommand)(call)
        )
    ),
  laws: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          laws: Effect.promise(() => import("./commands/Laws/Laws.command.ts")),
          host: Effect.promise(() => import("./commands/Check/HostBudget.service.ts")),
          caching,
          repo
        },
        { concurrency: 1 }
      ),
      ({ laws, host, caching: cache, repo: loaded }) =>
        given(
          cache.TurboCache.layer.pipe(
            Layer.provideMerge(host.HostBudget.layer),
            Layer.provideMerge(loaded.Repo.layer())
          )
        )(alone(laws.lawsCommand)(call))
    ),
  // What the commands left on the host: the process table, git and the file system.
  leftovers: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          leftovers: Effect.promise(() => import("./commands/Leftovers/Leftovers.command.ts")),
          host: Effect.promise(() => import("./commands/Leftovers/LeftoverHost.service.ts")),
          table: Effect.promise(() => import("./commands/Check/ProcessTable.service.ts")),
          repo
        },
        { concurrency: 1 }
      ),
      (loaded) =>
        given(
          loaded.host.LeftoverHost.layer.pipe(
            Layer.provideMerge(loaded.table.ProcessTable.layer),
            Layer.provideMerge(loaded.repo.Repo.layer())
          )
        )(alone(loaded.leftovers.leftoversCommand)(call))
    ),
  lint: (call: Call) =>
    Effect.promise(() => import("./commands/Lint/Lint.command.ts")).pipe(
      Effect.flatMap(({ lintCommand }) => alone(lintCommand)(call)),
      withRepo
    ),
  manifests: (call: Call) =>
    Effect.promise(() => import("./commands/Manifests/Manifests.command.ts")).pipe(
      Effect.flatMap(({ manifestsCommand }) => alone(manifestsCommand)(call)),
      withRepo
    ),
  mutants: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          mutants: Effect.promise(() => import("./commands/Mutants/Mutants.command.ts")),
          vitest: Effect.promise(() => import("./commands/Mutants/Vitest.service.ts")),
          repo
        },
        { concurrency: 1 }
      ),
      (loaded) =>
        given(loaded.vitest.Vitest.layer.pipe(Layer.provideMerge(loaded.repo.Repo.layer())))(
          alone(loaded.mutants.mutantsCommand)(call)
        )
    ),
  ontology: forwarded("ontology"),
  orchestrator: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          orchestrator: Effect.promise(() => import("./commands/Orchestrator/Orchestrator.command.ts")),
          ...orchestratorModules,
          sources: Effect.promise(() => import("./commands/Pr/SessionSources.service.ts")),
          mergeCheck: Effect.promise(() => import("./commands/Pr/MergeCheck.service.ts")),
          mergeGitHub: Effect.promise(() => import("./commands/Pr/MergeGitHub.service.ts")),
          repo
        },
        { concurrency: 1 }
      ),
      (loaded) =>
        given(
          Layer.mergeAll(
            ...orchestratorLayers(loaded),
            loaded.mergeCheck.MergeCheckLive,
            loaded.sources.SessionSourcesLive,
            loaded.mergeGitHub.MergeGitHubLive
          ).pipe(Layer.provideMerge(loaded.repo.Repo.layer()))
        )(alone(loaded.orchestrator.orchestratorCommand)(call))
    ),
  patches: (call: Call) =>
    Effect.promise(() => import("./commands/Patches/Patches.command.ts")).pipe(
      Effect.flatMap(({ patchesCommand }) => alone(patchesCommand)(call)),
      withRepo
    ),
  pr: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          pr: Effect.promise(() => import("./commands/Pr/Pr.command.ts")),
          ...pullRequestModules,
          host: Effect.promise(() => import("./commands/Check/HostBudget.service.ts")),
          table: Effect.promise(() => import("./commands/Check/ProcessTable.service.ts")),
          guarding,
          caching,
          repo
        },
        { concurrency: 1 }
      ),
      (loaded) =>
        given(
          Layer.mergeAll(
            ...pullRequestLayers(loaded),
            // The steps and turbo runs of this group (`pr ready` runs the whole preflight) are guarded; a group that
            // reaches `prePushProcess` or `checkRunIn` and does not provide `RunGuard` runs them unguarded.
            loaded.guarding.RunGuard.layer.pipe(Layer.provide(loaded.table.ProcessTable.layer)),
            loaded.caching.TurboCache.layer
          ).pipe(Layer.provideMerge(loaded.host.HostBudget.layer), Layer.provideMerge(loaded.repo.Repo.layer()))
        )(alone(loaded.pr.prCommand)(call))
    ),
  purge: (call: Call) =>
    Effect.promise(() => import("./commands/Purge/Purge.command.ts")).pipe(
      Effect.flatMap(({ purgeCommand }) => alone(purgeCommand)(call)),
      withRepo
    ),
  push: (call: Call) =>
    Effect.promise(() => import("./commands/Pr/Push.command.ts")).pipe(
      Effect.flatMap(({ pushCommand }) => alone(pushCommand)(call)),
      withRepo
    ),
  quality: (call: Call) =>
    Effect.promise(() => import("./commands/Quality/Quality.command.ts")).pipe(
      Effect.flatMap(({ qualityCommand }) => alone(qualityCommand)(call)),
      withRepo
    ),
  "quickbooks-online": (call: Call) =>
    Effect.promise(() => import("./commands/QuickBooksOnline/QuickBooksOnline.command.ts")).pipe(
      Effect.flatMap(({ quickBooksOnlineCommand }) => alone(quickBooksOnlineCommand)(call)),
      withRepo
    ),
  release: (call: Call) =>
    Effect.promise(() => import("./commands/Release/Release.command.ts")).pipe(
      Effect.flatMap(({ releaseCommand }) => alone(releaseCommand)(call)),
      withRepo
    ),
  "schema-idioms": (call: Call) =>
    Effect.promise(() => import("./commands/SchemaIdioms/SchemaIdioms.command.ts")).pipe(
      Effect.flatMap(({ schemaIdiomsCommand }) => alone(schemaIdiomsCommand)(call)),
      withRepo
    ),
  scratch: (call: Call) =>
    Effect.promise(() => import("./commands/Scratch/Scratch.command.ts")).pipe(
      Effect.flatMap(({ scratchCommand }) => alone(scratchCommand)(call)),
      withRepo
    ),
  secrets: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          command: Effect.promise(() => import("./commands/Secrets/Secrets.command.ts")),
          services: Effect.promise(() => import("./commands/Secrets/SecretCapture.service.ts"))
        },
        { concurrency: 1 }
      ),
      ({ command, services }) => given(services.secretCaptureLive)(alone(command.secretsCommand)(call))
    ),
  scripts: (call: Call) =>
    Effect.promise(() => import("./commands/RootScripts/RootScripts.command.ts")).pipe(
      Effect.flatMap(({ scriptsCommand }) => alone(scriptsCommand)(call)),
      withRepo
    ),
  vendor: (call: Call) =>
    Effect.flatMap(
      Effect.all(
        {
          vendor: Effect.promise(() => import("./commands/Vendor/Vendor.command.ts")),
          ...alchemyModules,
          repo
        },
        { concurrency: 1 }
      ),
      (loaded) =>
        given(Layer.mergeAll(...alchemyLayers(loaded)).pipe(Layer.provideMerge(loaded.repo.Repo.layer())))(
          alone(loaded.vendor.vendorCommand)(call)
        )
    ),
  "version-sync": (call: Call) =>
    Effect.promise(() => import("./commands/VersionSync/VersionSync.command.ts")).pipe(
      Effect.flatMap(({ versionSyncCommand }) => alone(versionSyncCommand)(call)),
      withRepo
    )
} satisfies Record<Group, unknown>

/**
 * Runs a call: the group its first word names, alone, or the whole tree when that word names none.
 *
 * @category programs
 */
export const run = (call: Call) =>
  A.head(call.args).pipe(
    O.filter(Group.is),
    O.match({
      onNone: () => whole(call),
      onSome: (group) => groups[group](call)
    })
  )
