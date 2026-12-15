/**
 * Git transport for an Artifacts repository. The host supplies repository-scoped access.
 * Each operation fetches a fresh snapshot. Only a fast-forward can update an existing branch.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { WorkflowDefinition } from "@beep/workflow/WorkflowDefinition"
import type { WorkflowDefinitionsShape } from "@beep/workflow/WorkflowDefinitions"
import { WorkflowDefinitions } from "@beep/workflow/WorkflowDefinitions"
import type { DefinitionRefused } from "@beep/workflow/WorkflowErrors"
import { DefinitionNotFound, VersionTaken } from "@beep/workflow/WorkflowErrors"

import type { AppId } from "./AppHistory.schema.ts"
import { AppBranch, AppVersion, HistoryUnavailable } from "./AppHistory.schema.ts"
import type { AppRepositoryShape } from "./AppRepository.service.ts"
import { AppRepository } from "./AppRepository.service.ts"

type GitFailure = HistoryUnavailable | PlatformError.PlatformError | Cause.TimeoutError | S.SchemaError

interface Checkout {
  readonly cwd: string
  readonly initialized: boolean
  readonly command: (request: {
    readonly args: ReadonlyArray<string>
    readonly input: string
    readonly exporting: boolean
  }) => Effect.Effect<string, GitFailure>
  readonly git: (...args: ReadonlyArray<string>) => Effect.Effect<string, GitFailure>
  readonly key: (definition: Pick<WorkflowDefinition, "id" | "version">) => Effect.Effect<string, GitFailure>
  readonly versionOf: (ref: string) => Effect.Effect<AppVersion, GitFailure>
  readonly push: (branch: AppBranch) => Effect.Effect<AppVersion, GitFailure>
}

const main = AppBranch.make("main")

/**
 * The host creates an empty repository and grants Git access to the named app.
 *
 * @category models
 */
export interface ArtifactsAccess {
  readonly create: (app: AppId) => Effect.Effect<void, HistoryUnavailable>
  readonly remote: (app: AppId) => Effect.Effect<URL, HistoryUnavailable>
  readonly authorization: (app: AppId) => Effect.Effect<Redacted.Redacted<string>, HistoryUnavailable>
}

const refOf = (branch: AppBranch) => `refs/remotes/origin/${branch}`

/**
 * Each operation works in a disposable clone. Only a fast-forward updates an existing branch.
 *
 * @category layers
 */
export const repositoryLayer = (access: ArtifactsAccess) =>
  Layer.effect(
    AppRepository,
    Effect.gen(function* () {
      const check = yield* WorkflowDefinitions.saveCheck
      const fs = yield* FileSystem.FileSystem
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const checkout = Effect.fn("AppRepository.checkout")(function* (
        app: AppId
      ): Effect.fn.Return<Checkout, GitFailure, Scope.Scope> {
        const cwd = yield* fs.makeTempDirectoryScoped()
        const remote = yield* access.remote(app)
        const auth = yield* access.authorization(app)
        const command = Effect.fn("AppRepository.git")(
          function* ({
            args,
            input,
            exporting
          }: {
            readonly args: ReadonlyArray<string>
            readonly input: string
            readonly exporting: boolean
          }): Effect.fn.Return<string, HistoryUnavailable | PlatformError.PlatformError | S.SchemaError, Scope.Scope> {
            const handle = yield* spawner.spawn(
              ChildProcess.make(
                "git",
                [
                  "-c",
                  "commit.gpgSign=false",
                  "-c",
                  "user.name=App History",
                  "-c",
                  "user.email=history@example.invalid",
                  ...args
                ],
                {
                  cwd,
                  extendEnv: true,
                  stdin: Stream.make(input).pipe(Stream.encodeText),
                  env: {
                    GIT_TERMINAL_PROMPT: "0",
                    GIT_CONFIG_COUNT: exporting ? "0" : "1",
                    GIT_CONFIG_KEY_0: "http.extraHeader",
                    GIT_CONFIG_VALUE_0: exporting ? "" : Redacted.value(auth)
                  }
                }
              )
            )
            const [out, code] = yield* Effect.all(
              [handle.stdout.pipe(Stream.decodeText, Stream.mkString), handle.exitCode, Stream.runDrain(handle.stderr)],
              { concurrency: "unbounded" }
            )
            if (code !== 0) return yield* HistoryUnavailable.make({ app })
            return yield* S.decodeEffect(S.Trim)(out)
          },
          Effect.scoped,
          Effect.timeout("30 seconds")
        )
        const git = (...args: ReadonlyArray<string>) => command({ args, input: "", exporting: false })
        yield* git("init", "-b", "main")
        yield* git("remote", "add", "origin", remote.href)
        yield* git("fetch", "--no-tags", "origin")
        const versionOf = (ref: string) =>
          git("rev-parse", "--verify", `${ref}^{commit}`).pipe(Effect.flatMap(S.decodeEffect(AppVersion)))
        const push = Effect.fn("AppRepository.push")(function* (
          branch: AppBranch
        ): Effect.fn.Return<AppVersion, GitFailure> {
          const version = yield* versionOf("HEAD")
          yield* git("push", "--no-verify", "origin", `${version}:refs/heads/${branch}`)
          return version
        })
        const key = Effect.fn("AppRepository.key")(function* ({
          id,
          version
        }: {
          readonly id: string
          readonly version: number
        }): Effect.fn.Return<string, GitFailure> {
          const hash = yield* command({ args: ["hash-object", "--stdin"], input: id, exporting: false })
          return `workflow-${hash}-${version}.json`
        })
        const initialized = yield* git("branch", "-r", "--list", "origin/main")
        return { git, key, versionOf, push, command, cwd, initialized: Str.isNonEmpty(initialized) }
      })
      const transaction =
        (app: AppId) =>
        <T, E>(effect: Effect.Effect<T, E, Scope.Scope>) =>
          Effect.scoped(effect).pipe(Effect.mapError(() => HistoryUnavailable.make({ app })))
      const write = Effect.fn("AppRepository.write")(
        function* ({
          app,
          branch,
          source,
          definition
        }: Parameters<AppRepositoryShape["commit"]>[0]): Effect.fn.Return<AppVersion | false, GitFailure, Scope.Scope> {
          const { git, key, push, cwd, initialized } = yield* checkout(app)
          const path = yield* key(definition)
          if (branch !== main || initialized) {
            yield* git("checkout", "--detach", refOf(branch))
            const held = yield* git("ls-files", "--", path)
            if (Str.isNonEmpty(held)) return false
          }
          const json = yield* WorkflowDefinition.FromJson.encodeEffect(definition)
          yield* fs.writeFileString(`${cwd}/${path}`, json, { flag: "wx" })
          yield* fs.writeFileString(`${cwd}/active.json`, json)
          if (source !== undefined) {
            yield* fs.writeFileString(`${cwd}/app.mjs`, source)
            yield* git("add", "--", "app.mjs")
          }
          yield* git("add", "--", path, "active.json")
          yield* git("commit", "--no-verify", "-m", `Save workflow version ${definition.version}`)
          return yield* push(branch)
        },
        (effect, { app }) => transaction(app)(effect)
      )
      const find = Effect.fn("AppRepository.find")(
        function* ({
          app,
          id,
          version
        }: Parameters<AppRepositoryShape["lookup"]>[0]): Effect.fn.Return<
          WorkflowDefinition | false,
          GitFailure,
          Scope.Scope
        > {
          const { git, key, initialized } = yield* checkout(app)
          if (!initialized) return false
          const path = yield* key({ id, version })
          const held = yield* git("ls-tree", "--name-only", refOf(main), "--", path)
          if (Str.isEmpty(held)) return false
          const json = yield* git("show", `${refOf(main)}:${path}`)
          return yield* WorkflowDefinition.FromJson.decodeEffect(json)
        },
        (effect, { app }) => transaction(app)(effect)
      )
      const create: AppRepositoryShape["create"] = Effect.fn("AppRepository.create")((app: AppId) => access.create(app))
      const head: AppRepositoryShape["head"] = Effect.fn("AppRepository.head")(
        function* ({
          app,
          branch
        }: Parameters<AppRepositoryShape["head"]>[0]): Effect.fn.Return<AppVersion, GitFailure, Scope.Scope> {
          const { versionOf } = yield* checkout(app)
          return yield* versionOf(refOf(branch))
        },
        (effect, { app }) => transaction(app)(effect)
      )
      const source: AppRepositoryShape["source"] = Effect.fn("AppRepository.source")(
        function* ({
          app,
          version
        }: Parameters<AppRepositoryShape["source"]>[0]): Effect.fn.Return<string, GitFailure, Scope.Scope> {
          const { git } = yield* checkout(app)
          yield* git("merge-base", "--is-ancestor", version, refOf(main))
          return yield* git("show", `${version}:app.mjs`)
        },
        (effect, { app }) => transaction(app)(effect)
      )
      const read: AppRepositoryShape["read"] = Effect.fn("AppRepository.read")(
        function* ({
          app,
          version
        }: Parameters<AppRepositoryShape["read"]>[0]): Effect.fn.Return<WorkflowDefinition, GitFailure, Scope.Scope> {
          const { git } = yield* checkout(app)
          const json = yield* git("show", `${version}:active.json`)
          return yield* WorkflowDefinition.FromJson.decodeEffect(json)
        },
        (effect, { app }) => transaction(app)(effect)
      )
      const commit: AppRepositoryShape["commit"] = Effect.fn("AppRepository.commit")(function* ({
        app,
        branch,
        source,
        definition
      }: Parameters<AppRepositoryShape["commit"]>[0]): Effect.fn.Return<
        AppVersion,
        HistoryUnavailable | DefinitionRefused | VersionTaken
      > {
        yield* check(definition)
        const result = yield* write({ app, branch, definition, ...(source === undefined ? {} : { source }) })
        if (result === false) return yield* VersionTaken.make({ id: definition.id, version: definition.version })
        return result
      })
      const draft: AppRepositoryShape["draft"] = Effect.fn("AppRepository.draft")(
        function* ({
          app,
          branch
        }: Parameters<AppRepositoryShape["draft"]>[0]): Effect.fn.Return<AppVersion, GitFailure, Scope.Scope> {
          const { git, versionOf } = yield* checkout(app)
          const version = yield* versionOf(refOf(main))
          yield* git(
            "push",
            "--no-verify",
            `--force-with-lease=refs/heads/${branch}:`,
            "origin",
            `${version}:refs/heads/${branch}`
          )
          return version
        },
        (effect, { app }) => transaction(app)(effect)
      )
      const publish: AppRepositoryShape["publish"] = Effect.fn("AppRepository.publish")(
        function* ({
          app,
          branch
        }: Parameters<AppRepositoryShape["publish"]>[0]): Effect.fn.Return<AppVersion, GitFailure, Scope.Scope> {
          const { git, push } = yield* checkout(app)
          if (branch === main) return yield* HistoryUnavailable.make({ app })
          yield* git("checkout", "--detach", refOf(main))
          yield* git("merge-base", "--is-ancestor", refOf(main), refOf(branch))
          yield* git("merge", "--ff-only", refOf(branch))
          return yield* push(main)
        },
        (effect, { app }) => transaction(app)(effect)
      )
      const revert: AppRepositoryShape["revert"] = Effect.fn("AppRepository.revert")(
        function* ({
          app,
          version
        }: Parameters<AppRepositoryShape["revert"]>[0]): Effect.fn.Return<AppVersion, GitFailure, Scope.Scope> {
          const { git, push } = yield* checkout(app)
          yield* git("merge-base", "--is-ancestor", version, refOf(main))
          yield* git("checkout", "--detach", refOf(main))
          yield* git("restore", "--source", version, "--staged", "--worktree", "--", "active.json")
          const module = yield* git("ls-tree", "--name-only", version, "--", "app.mjs")
          if (Str.isNonEmpty(module))
            yield* git("restore", "--source", version, "--staged", "--worktree", "--", "app.mjs")
          else yield* git("rm", "--ignore-unmatch", "--", "app.mjs")
          yield* git("commit", "--no-verify", "-m", `Restore ${version}`)
          return yield* push(main)
        },
        (effect, { app }) => transaction(app)(effect)
      )
      const lookup: AppRepositoryShape["lookup"] = Effect.fn("AppRepository.lookup")(function* ({
        app,
        id,
        version
      }: Parameters<AppRepositoryShape["lookup"]>[0]): Effect.fn.Return<
        WorkflowDefinition,
        HistoryUnavailable | DefinitionNotFound
      > {
        const result = yield* find({ app, id, version })
        if (result === false) return yield* DefinitionNotFound.make({ id, version })
        return result
      })
      const exportHistory: AppRepositoryShape["exportHistory"] = Effect.fn("AppRepository.exportHistory")(
        function* ({
          app,
          mirror
        }: Parameters<AppRepositoryShape["exportHistory"]>[0]): Effect.fn.Return<void, GitFailure, Scope.Scope> {
          if (!/^https:\/\/github\.com\/[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+\.git$/.test(mirror.href))
            return yield* HistoryUnavailable.make({ app })
          const { command } = yield* checkout(app)
          yield* command({
            args: [
              "push",
              "--no-verify",
              mirror.href,
              "refs/remotes/origin/main:refs/heads/main",
              "refs/remotes/origin/draft/*:refs/heads/draft/*"
            ],
            input: "",
            exporting: true
          })
        },
        (effect, { app }) => transaction(app)(effect)
      )
      return AppRepository.of({ create, head, read, source, commit, draft, publish, revert, lookup, exportHistory })
    })
  )

/**
 * Keep each workflow version addressable after another version is published.
 *
 * @category layers
 */
export const definitionsLayer = (app: AppId): Layer.Layer<WorkflowDefinitions, never, AppRepository> =>
  Layer.effect(
    WorkflowDefinitions,
    Effect.gen(function* () {
      const repository = yield* AppRepository
      const read: WorkflowDefinitionsShape["read"] = dual(2, (self: string, version: number) =>
        repository.lookup({ app, id: self, version }).pipe(Effect.catchTag("HistoryUnavailable", Effect.die))
      )
      const save: WorkflowDefinitionsShape["save"] = Effect.fn("WorkflowDefinitions.save")(
        (definition: WorkflowDefinition) =>
          repository
            .commit({ app, branch: main, definition })
            .pipe(Effect.as(definition), Effect.catchTag("HistoryUnavailable", Effect.die))
      )
      return WorkflowDefinitions.of({ read, save })
    })
  )
