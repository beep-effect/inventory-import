/**
 * Capture and rebuild synthetic sessions, then join them against a local main and invented public pull requests.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { KnownText, RepositoryName } from "@beep/agent-record-model/Common"
import { CommitId, Merge } from "@beep/agent-record-model/Outcome"
import { SessionKey } from "@beep/agent-record-model/Witness"
import { UnknownValue } from "@beep/schema/Wire"

import { sessionMergeLinks } from "../src/MergeLinks.rules.ts"
import { listPrivateModels, modelLine } from "./support/ModelLines.fixture.ts"
import { listOwners, projectFolder } from "./support/OwnRun.fixture.ts"

layer(NodeServices.layer)("session merge links", (it) => {
  it.effect(
    "reports coverage before rates and keeps opener-only claims out of the denominators",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Config.ConfigError | PlatformError.PlatformError | S.SchemaError,
      Path.Path | FileSystem.FileSystem | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const root = yield* fs.makeTempDirectoryScoped()
      const search = yield* Config.String("PATH")
      const checkout = path.resolve(import.meta.dirname, "../../../../..")
      const clone = path.join(root, "clone")
      const remote = path.join(root, "remote")
      const data = path.join(root, "data")
      const projects = path.join(root, "projects")
      const enrollment = path.join(root, "enrollment.json")
      const env = {
        HOME: root,
        PATH: root + ":" + search,
        GIT_CONFIG_GLOBAL: "/dev/null",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_TERMINAL_PROMPT: "0",
        GIT_AUTHOR_NAME: "Test",
        GIT_COMMITTER_NAME: "Test",
        GIT_AUTHOR_EMAIL: "test@example.invalid",
        GIT_COMMITTER_EMAIL: "test@example.invalid"
      }
      const run = (cwd: string) => (program: string) => (args: ReadonlyArray<string>) =>
        spawner.string(ChildProcess.make(program, args, { cwd, env, extendEnv: true })).pipe(Effect.map(Str.trim))
      const git = (...args: Array<string>) => run(remote)("git")(args)
      const cli = (...args: Array<string>) => run(checkout)("bun")(["run", "beep", "agents", ...args])
      yield* run(root)("git")(["init", "-b", "main", remote])
      const kinds = yield* UnknownValue.FromJson.encodeUnknownEffect({
        Exploration: "exploration",
        Goal: "goal",
        Step: "step"
      })
      yield* fs.writeFileString(path.join(remote, "agent-record.units.json"), kinds)
      yield* git("add", "agent-record.units.json")
      yield* git("commit", "-m", "root")
      yield* fs.writeFileString(path.join(remote, "limit.txt"), "minimum=-1\n")
      yield* git("add", "limit.txt")
      yield* git("commit", "-m", "change one")
      const one = yield* git("rev-parse", "HEAD")
      yield* fs.writeFileString(path.join(remote, "limit.txt"), "minimum=0\n")
      yield* git("commit", "-am", "change two")
      const two = yield* git("rev-parse", "HEAD")
      yield* git("commit", "--allow-empty", "-m", "change three")
      const three = yield* git("rev-parse", "HEAD")
      yield* git("commit", "--allow-empty", "-m", "change four")
      const four = yield* git("rev-parse", "HEAD")
      yield* run(root)("git")(["clone", remote, clone])
      const origin = "https://github.com/invented/widgets.git"
      yield* run(clone)("git")(["remote", "set-url", "origin", origin])
      const gitExecutable = yield* run(root)("which")(["git"])
      const gitStub = path.join(root, "git")
      // Redirect fetch to the fixture without rewriting the origin that the rework reader verifies.
      yield* fs.writeFileString(
        gitStub,
        `#!/bin/sh
if [ "$1" = fetch ]; then
  shift 3
  exec "${gitExecutable}" fetch --no-tags "file://${remote}" "$@"
fi
exec "${gitExecutable}" "$@"
`
      )
      yield* fs.chmod(gitStub, 0o700)
      const local = yield* UnknownValue.FromJson.encodeUnknownEffect({
        person: "octocat",
        machine: "sample",
        repositories: [{ repository: "invented/widgets", clones: [clone] }]
      })
      yield* fs.writeFileString(enrollment, local)
      yield* listPrivateModels(path.dirname(enrollment))
      const folder = path.join(projects, projectFolder(clone))
      yield* fs.makeDirectory(folder, { recursive: true })
      for (const [id, branch] of [
        ["worker", "build/forms"],
        ["other-worker", "build/items"],
        ["unknown-settings", "build/catalog"],
        ["opener", "different"]
      ] as const) {
        const record = yield* UnknownValue.FromJson.encodeUnknownEffect({
          type: "user",
          sessionId: id,
          timestamp: "2001-01-01T00:00:00Z",
          cwd: clone,
          gitBranch: branch,
          ...(id === "unknown-settings" ? {} : { effort: "medium" }),
          message: {
            content: "invented-private-body",
            ...(id === "unknown-settings" ? {} : { model: "example-model" })
          }
        })
        yield* fs.writeFileString(path.join(folder, id + ".jsonl"), record + "\n" + modelLine())
      }
      const owners = yield* listOwners({ folder: root, mine: [clone] })
      yield* cli("capture", "--data", data, "--owners", owners, "--projects", projects, "--enrollment", enrollment)
      yield* cli("rebuild", "--data", data)
      const twin = yield* UnknownValue.FromJson.encodeUnknownEffect({
        schemaVersion: 1,
        workspace: "widgets",
        branch: "claim",
        packets: [],
        sessions: [
          {
            harness: "ClaudeCode",
            entrypoint: "cli",
            model: "example",
            role: "Opened",
            sessionId: "opener",
            stampedAt: "2001-01-02T00:00:00Z"
          }
        ]
      })
      const body = "<!-- pr-provenance:start -->\n<!-- pr-provenance\n" + twin + "\n-->\n<!-- pr-provenance:end -->"
      const reply = yield* UnknownValue.FromJson.encodeUnknownEffect([
        [one, "invented/widgets", "build/forms", ""],
        [two, "invented/widgets", "claim", body],
        [three, "invented/widgets", "build/items", ""],
        [four, "invented/widgets", "build/catalog", ""]
      ])
      const gh = path.join(root, "gh")
      yield* fs.writeFileString(path.join(root, "response"), reply)
      yield* fs.writeFileString(
        gh,
        `#!/bin/sh
case "$5" in
  *${one}/check-runs*) echo '{"name":"test","conclusion":"Failure"}' ;;
  *${three}/check-runs*) echo '{"name":"test","conclusion":"Success"}' ;;
  */check-runs*) exit 1 ;;
  *) jq -c '.[]' "$HOME/response" ;;
esac
`
      )
      yield* fs.chmod(gh, 0o700)
      const output = yield* cli("links", "invented/widgets", "--data", data, "--enrollment", enrollment)
      const [first, ...links] = Str.split(output, "\n")
      expect(first).toContain("3/5 first-parent commits have session Git evidence; 1 additional commits")
      expect(links).toHaveLength(4)
      expect(A.join(links, "\n")).toContain('"kind":"GitFact"')
      expect(A.join(links, "\n")).toContain('"kind":"Footer"')
      expect(output).not.toContain("invented-private-body")
      const rates = yield* cli("rates", "invented/widgets", "--data", data, "--enrollment", enrollment)
      expect(Str.split(rates, "\n")).toEqual([
        first,
        "Attribution: 3 commits have one Claude Code session with Git evidence; 2 have no unique attribution.",
        'Model "example-model" · effort "medium": rework 100.0% (1 of 1 judged, 1 unknown) · red main 50.0% (1 of 2 judged, 0 unknown)',
        "Model unknown · effort unknown: rework unknown (0 of 0 judged, 1 unknown) · red main unknown (0 of 0 judged, 1 unknown)"
      ])
    }),
    30000
  )
})

it.effect(
  "rejects fork, repeated, default and post-merge branch evidence",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const repository = RepositoryName.make("invented/widgets")
    const merge = yield* Merge.decodeEffect({
      kind: "Merge",
      repository,
      merge: Str.repeat("a", 40),
      mergedAt: "2026-04-02T00:00:00Z",
      checks: []
    })
    const session = {
      repository,
      session: SessionKey.make({ harness: "ClaudeCode", sessionId: "fixture" }),
      startedAt: merge.mergedAt,
      branch: KnownText.make({ value: "feature" })
    }
    const observation = { merge, headRepository: O.some(repository), headBranch: O.some("feature"), claims: [] }
    const repeated = {
      ...observation,
      merge: Merge.make(Struct.assign(merge, { merge: CommitId.make(Str.repeat("b", 40)) }))
    }
    for (const observations of [
      [observation, repeated],
      [{ ...observation, headRepository: O.some("another/widgets") }],
      [{ ...observation, headBranch: O.some("main") }]
    ] as const) {
      expect(sessionMergeLinks({ observations, sessions: [session] }).links).toHaveLength(0)
    }
    const future = { ...session, startedAt: DateTime.add(merge.mergedAt, { days: 1 }) }
    expect(sessionMergeLinks({ observations: [observation], sessions: [future] }).links).toHaveLength(0)
  })
)
