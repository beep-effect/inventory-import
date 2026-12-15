/**
 * Git transport for an Artifacts repository. The host supplies repository-scoped access.
 * Each operation fetches a fresh snapshot. Only a fast-forward can update an existing branch.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { checkDefinition } from "@beep/workflow/CheckDefinition"
import { WorkflowCatalog } from "@beep/workflow/WorkflowCatalog"
import { WorkflowDefinition } from "@beep/workflow/WorkflowDefinition"
import { WorkflowDefinitions, type WorkflowDefinitionsShape } from "@beep/workflow/WorkflowDefinitions"
import { DefinitionNotFound, DefinitionRefused, VersionTaken } from "@beep/workflow/WorkflowErrors"

import { AppBranch, type AppId, AppVersion, HistoryUnavailable } from "./AppHistory.schema.ts"
import { AppRepository } from "./AppRepository.service.ts"

const main = AppBranch.make("main")
const file = S.fromJsonString(WorkflowDefinition)
/**
 * The host creates an empty repository and grants Git access to the named app.
 *
 * @category services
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
      const catalog = yield* WorkflowCatalog
      const fs = yield* FileSystem.FileSystem
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const checkout = Effect.fn("AppRepository.checkout")(function* (app: AppId) {
        const cwd = yield* fs.makeTempDirectoryScoped()
        const remote = yield* access.remote(app)
        const auth = yield* access.authorization(app)
        const command = Effect.fn("AppRepository.git")(
          function* (args: ReadonlyArray<string>, input: string = "", exporting: boolean = false) {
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
            return Str.trimEnd(out)
          },
          Effect.scoped,
          Effect.timeout("30 seconds")
        )
        const git = (...args: ReadonlyArray<string>) => command(args)
        yield* git("init", "-b", "main")
        yield* git("remote", "add", "origin", remote.href)
        yield* git("fetch", "--no-tags", "origin")
        const versionOf = (ref: string) =>
          git("rev-parse", "--verify", `${ref}^{commit}`).pipe(Effect.flatMap(S.decodeEffect(AppVersion)))
        const push = Effect.fn("AppRepository.push")(function* (branch: AppBranch) {
          const version = yield* versionOf("HEAD")
          yield* git("push", "--no-verify", "origin", `${version}:refs/heads/${branch}`)
          return version
        })
        const key = Effect.fn("AppRepository.key")(function* (id: string, version: number) {
          const hash = yield* command(["hash-object", "--stdin"], id)
          return `workflow-${hash}-${version}.json`
        })
        const initialized = yield* git("branch", "-r", "--list", "origin/main")
        return { git, key, versionOf, push, command, cwd, initialized: initialized !== "" }
      })
      const transaction = <T, E>(effect: Effect.Effect<T, E, Scope.Scope>, app: AppId) =>
        Effect.scoped(effect).pipe(Effect.mapError(() => HistoryUnavailable.make({ app })))
      const commit = Effect.fn("AppRepository.write")(function* (
        app: AppId,
        branch: AppBranch,
        definition: WorkflowDefinition
      ) {
        const { git, key, push, cwd, initialized } = yield* checkout(app)
        const path = yield* key(definition.id, definition.version)
        if (branch !== main || initialized) {
          yield* git("checkout", "--detach", refOf(branch))
          const held = yield* git("ls-files", "--", path)
          if (held !== "") return false
        }
        const json = yield* S.encodeEffect(file)(definition)
        yield* fs.writeFileString(`${cwd}/${path}`, json, { flag: "wx" })
        yield* fs.writeFileString(`${cwd}/active.json`, json)
        yield* git("add", "--", path, "active.json")
        yield* git("commit", "--no-verify", "-m", `Save workflow version ${definition.version}`)
        return yield* push(branch)
      }, transaction)
      const lookup = Effect.fn("AppRepository.find")(function* (app: AppId, id: string, version: number) {
        const { git, key, initialized } = yield* checkout(app)
        if (!initialized) return false
        const path = yield* key(id, version)
        const held = yield* git("ls-tree", "--name-only", refOf(main), "--", path)
        if (held === "") return false
        const json = yield* git("show", `${refOf(main)}:${path}`)
        return yield* S.decodeEffect(file)(json)
      }, transaction)
      return AppRepository.of({
        create: Effect.fn("AppRepository.create")((app: AppId) => access.create(app)),
        head: Effect.fn("AppRepository.head")(function* (app: AppId, branch: AppBranch) {
          const { versionOf } = yield* checkout(app)
          return yield* versionOf(refOf(branch))
        }, transaction),
        read: Effect.fn("AppRepository.read")(function* (app: AppId, version: AppVersion) {
          const { git } = yield* checkout(app)
          const json = yield* git("show", `${version}:active.json`)
          return yield* S.decodeEffect(file)(json)
        }, transaction),
        commit: Effect.fn("AppRepository.commit")(function* (app, branch, definition) {
          const guards = yield* catalog.guards
          const actions = yield* catalog.actions
          const problems = checkDefinition(definition, guards, actions)
          if (A.isReadonlyArrayNonEmpty(problems)) return yield* DefinitionRefused.make({ problems })
          const result = yield* commit(app, branch, definition)
          if (result === false) return yield* VersionTaken.make({ id: definition.id, version: definition.version })
          return result
        }),
        draft: Effect.fn("AppRepository.draft")(function* (app: AppId, branch: AppBranch) {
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
        }, transaction),
        publish: Effect.fn("AppRepository.publish")(function* (app: AppId, branch: AppBranch) {
          const { git, push } = yield* checkout(app)
          if (branch === main) return yield* HistoryUnavailable.make({ app })
          yield* git("checkout", "--detach", refOf(main))
          yield* git("merge-base", "--is-ancestor", refOf(main), refOf(branch))
          yield* git("merge", "--ff-only", refOf(branch))
          return yield* push(main)
        }, transaction),
        revert: Effect.fn("AppRepository.revert")(function* (app: AppId, version: AppVersion) {
          const { git, push } = yield* checkout(app)
          yield* git("merge-base", "--is-ancestor", version, refOf(main))
          yield* git("checkout", "--detach", refOf(main))
          yield* git("restore", "--source", version, "--staged", "--worktree", "--", "active.json")
          yield* git("commit", "--no-verify", "-m", `Restore ${version}`)
          return yield* push(main)
        }, transaction),
        lookup: Effect.fn("AppRepository.lookup")(function* (app, id, version) {
          const result = yield* lookup(app, id, version)
          if (result === false) return yield* DefinitionNotFound.make({ id, version })
          return result
        }),
        exportHistory: Effect.fn("AppRepository.exportHistory")(function* (app: AppId, mirror: URL) {
          if (!/^https:\/\/github\.com\/[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+\.git$/.test(mirror.href))
            return yield* HistoryUnavailable.make({ app })
          const { command } = yield* checkout(app)
          yield* command(
            [
              "push",
              "--no-verify",
              mirror.href,
              "refs/remotes/origin/main:refs/heads/main",
              "refs/remotes/origin/draft/*:refs/heads/draft/*"
            ],
            "",
            true
          )
        }, transaction)
      })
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
      const read: WorkflowDefinitionsShape["read"] = dual(2, (id: string, version: number) =>
        repository.lookup(app, id, version).pipe(Effect.catchTag("HistoryUnavailable", Effect.die))
      )
      return WorkflowDefinitions.of({
        read,
        save: Effect.fn("WorkflowDefinitions.save")((definition: WorkflowDefinition) =>
          repository
            .commit(app, main, definition)
            .pipe(Effect.as(definition), Effect.catchTag("HistoryUnavailable", Effect.die))
        )
      })
    })
  )
