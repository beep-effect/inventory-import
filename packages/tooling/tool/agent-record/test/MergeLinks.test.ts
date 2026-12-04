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
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { KnownText, RepositoryName } from "@beep/agent-record-model/Common"
import { CommitId, Merge } from "@beep/agent-record-model/Outcome"
import { SessionKey } from "@beep/agent-record-model/Witness"
import { projectFolder } from "@beep/agent-record/ClaudeCodeReader"

import { sessionMergeLinks } from "../src/MergeLinks.rules.ts"

const json = S.encodeUnknownEffect(S.fromJsonString(S.Unknown))

layer(NodeServices.layer)("session merge links", (it) => {
  it.effect(
    "reports witnessed coverage first and keeps an opener-only claim distinct from corroboration",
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
      yield* git("commit", "--allow-empty", "-m", "root")
      yield* git("commit", "--allow-empty", "-m", "change one")
      const one = yield* git("rev-parse", "HEAD")
      yield* git("commit", "--allow-empty", "-m", "change two")
      const two = yield* git("rev-parse", "HEAD")
      yield* run(root)("git")(["clone", remote, clone])
      const origin = "https://github.com/invented/widgets.git"
      yield* run(clone)("git")(["remote", "set-url", "origin", origin])
      yield* run(clone)("git")(["config", "url.file://" + remote + ".insteadOf", origin])
      const local = yield* json({
        person: "octocat",
        machine: "sample",
        repositories: [{ repository: "invented/widgets", clones: [clone] }]
      })
      yield* fs.writeFileString(enrollment, local)
      const folder = path.join(projects, projectFolder(clone))
      yield* fs.makeDirectory(folder, { recursive: true })
      for (const [id, branch] of [
        ["worker", "build/forms"],
        ["opener", "different"]
      ] as const) {
        const record = yield* json({
          type: "user",
          sessionId: id,
          timestamp: "2001-01-01T00:00:00Z",
          cwd: clone,
          gitBranch: branch,
          message: { content: "invented-private-body" }
        })
        yield* fs.writeFileString(path.join(folder, id + ".jsonl"), record + "\n")
      }
      yield* cli("capture", "--data", data, "--projects", projects, "--enrollment", enrollment)
      yield* cli("rebuild", "--data", data)
      const twin = yield* json({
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
      const reply = yield* json([
        [one, "invented/widgets", "build/forms", ""],
        [two, "invented/widgets", "claim", body]
      ])
      const gh = path.join(root, "gh")
      yield* fs.writeFileString(path.join(root, "response"), reply)
      yield* fs.writeFileString(gh, '#!/bin/sh\ncat "$HOME/response"\n')
      yield* fs.chmod(gh, 0o700)
      const output = yield* cli("links", "invented/widgets", "--data", data, "--enrollment", enrollment)
      const [first, ...links] = Str.split(output, "\n")
      expect(first).toContain("1/3 first-parent commits have session Git evidence; 1 additional commits")
      expect(links).toHaveLength(2)
      expect(A.join(links, "\n")).toContain('"kind":"GitFact"')
      expect(A.join(links, "\n")).toContain('"kind":"Footer"')
      expect(output).not.toContain("invented-private-body")
    }),
    30000
  )
})

it.effect(
  "rejects fork, repeated, default and post-merge branch evidence",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const repository = RepositoryName.make("invented/widgets")
    const merge = yield* S.decodeEffect(Merge)({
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
    const repeated = { ...observation, merge: Merge.make({ ...merge, merge: CommitId.make(Str.repeat("b", 40)) }) }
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
