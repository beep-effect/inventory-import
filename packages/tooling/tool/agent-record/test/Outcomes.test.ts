/**
 * The real CLI walks an invented Git history against a local Worker. All forge replies are synthetic.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Miniflare, convertV4MiniflareOptions } from "miniflare"

import { PullEvidence } from "@beep/agent-record-model/PullEvidence"
import { UnknownValue } from "@beep/schema/Wire"

import { workerScript } from "./support/Worker.fixture.ts"

layer(NodeServices.layer)("scheduled outcome sweep", (it) => {
  it.effect(
    "checks first-parent membership, records unknowns and resumes from durable rows",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Config.ConfigError | S.SchemaError | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const proc = yield* ChildProcessSpawner.ChildProcessSpawner
      const root = yield* fs.makeTempDirectoryScoped()
      const repo = path.join(root, "remote")
      const clone = path.join(root, "clone")
      const origin = "https://github.com/invented/widgets.git"
      const env = { HOME: root, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_TERMINAL_PROMPT: "0" }
      const git =
        (cwd: string) =>
        (...args: Array<string>) =>
          proc
            .string(
              ChildProcess.make(
                "git",
                [
                  "-c",
                  "user.name=Test",
                  "-c",
                  "user.email=test@example.invalid",
                  "-c",
                  "commit.gpgsign=false",
                  ...args
                ],
                { cwd, env, extendEnv: true }
              )
            )
            .pipe(Effect.map(Str.trim))
      yield* git(root)("init", "-b", "main", repo)
      yield* git(repo)("commit", "--allow-empty", "-m", "root")
      const initial = yield* git(repo)("rev-parse", "HEAD")
      yield* git(repo)("switch", "-c", "topic")
      yield* git(repo)("commit", "--allow-empty", "-m", "topic")
      const topic = yield* git(repo)("rev-parse", "HEAD")
      yield* git(repo)("switch", "main")
      yield* git(repo)("merge", "--no-ff", "topic", "-m", "merge")
      const merge = yield* git(repo)("rev-parse", "HEAD")
      yield* git(root)("clone", repo, clone)
      yield* git(clone)("remote", "set-url", "origin", origin)
      yield* git(clone)("config", `url.file://${repo}.insteadOf`, origin)

      const script = yield* workerScript
      const credential = "synthetic-rebuild"
      const worker = yield* Effect.acquireRelease(
        Effect.sync(
          () =>
            new Miniflare(
              convertV4MiniflareOptions({
                modules: true,
                script,
                compatibilityDate: "2026-11-01",
                compatibilityFlags: ["nodejs_compat"],
                r2Buckets: ["EVIDENCE"],
                bindings: { AGENT_RECORD_ADMIN: "invented", AGENT_RECORD_REBUILD: credential }
              })
            )
        ),
        (mf) => Effect.promise(() => mf.dispose())
      )
      const url = (yield* Effect.promise(() => worker.ready)).origin
      const enrollment = path.join(root, "enrollment.json")
      const enrollmentText = yield* UnknownValue.FromJson.encodeEffect({
        worker: url,
        person: "test",
        machine: "test",
        repositories: [{ repository: "invented/widgets", clones: [clone] }]
      })
      yield* fs.writeFileString(enrollment, enrollmentText)
      const gh = path.join(root, "gh")
      // Run the production jq projection once per page, as gh does with --paginate.
      yield* fs.writeFileString(
        gh,
        `#!/bin/sh
[ "$4" = "--paginate" ] && [ "$6" = "--jq" ] || exit 1
case "$5" in
  *widgets/pulls*) data='[[{"merged_at":"2031-01-01","base":{"ref":"main"},"merge_commit_sha":"${merge}","body":"private fixture"}],[{"merged_at":"2031-01-02","base":{"ref":"main"},"merge_commit_sha":"${initial}"}]]' ;;
  *${merge}/pulls*) data='[[{"number":17,"head":{"sha":"${topic}"},"base":{"ref":"main"},"merged_at":"2031-01-01","merge_commit_sha":"${merge}"}]]' ;;
  */pulls*) data='[[]]' ;;
  *${initial}/check-runs*) exit 1 ;;
  *${topic}/check-runs*) data='[{"check_runs":[{"name":"lint","conclusion":"success"}]}]' ;;
  *) data='[{"check_runs":[{"name":"verify","conclusion":"timed_out"}]},{"check_runs":[{"name":"queued","conclusion":null}]}]' ;;
esac
echo "$data" | jq -c '.[]' | jq -r "$7"
`
      )
      yield* fs.chmod(gh, 0o700)
      const searchPath = yield* Config.String("PATH")
      const claims = yield* proc.string(
        ChildProcess.make(
          "bun",
          ["run", "beep", "pr", "opener-claims", "invented/widgets", "--enrollment", enrollment],
          {
            cwd: path.resolve(import.meta.dirname, "../../../../.."),
            extendEnv: true,
            env: R.set(env, "PATH", `${root}:${searchPath}`)
          }
        )
      )
      const pulls = yield* PullEvidence.Collection.FromJson.decodeEffect(claims)
      strictEqual(pulls.length, 2)
      assertTrue(!Str.includes("private fixture")(claims))
      const command = ChildProcess.make("bun", ["run", "beep", "agents", "outcomes", "--enrollment", enrollment], {
        cwd: path.resolve(import.meta.dirname, "../../../../.."),
        extendEnv: true,
        env: { ...env, PATH: `${root}:${searchPath}`, AGENT_RECORD_REBUILD: credential }
      })
      const sweep = proc.string(command, { includeStderr: true })
      const firstSummary = yield* sweep
      assertTrue(Str.includes("Recorded 2 new merge outcomes")(firstSummary), firstSummary)
      const bucket = yield* Effect.promise(() => worker.getR2Bucket("EVIDENCE"))
      const key = "outcomes/invented/widgets"
      const read = (name: string) =>
        Effect.promise(() => bucket.get(`${key}/${name}`)).pipe(
          Effect.flatMap((object) => (object === null ? Effect.undefined : Effect.promise(() => object.text())))
        )
      const firstCheckpoint = yield* read("checkpoint")
      strictEqual(firstCheckpoint, merge)
      const sideBranchRow = yield* read(`merges/${topic}.json`)
      strictEqual(sideBranchRow, undefined)
      const observed = (yield* read(`merges/${merge}.json`)) ?? ""
      assertTrue(Str.includes('"pullRequest":17')(observed))
      for (const pair of [
        '"name":"main: verify","conclusion":"Failure"',
        '"name":"main: queued","conclusion":"Unknown"',
        '"name":"PR: lint","conclusion":"Success"'
      ])
        assertTrue(Str.includes(pair)(observed))
      const initialRow = yield* read(`merges/${initial}.json`)
      assertTrue(Str.includes('"conclusion":"Unknown"')(initialRow ?? ""))
      const repeat = yield* sweep
      assertTrue(Str.includes("No new outcome records.")(repeat))
      // A crash after the immutable row but before the checkpoint must acknowledge the existing row on retry.
      yield* Effect.promise(() => bucket.put(`${key}/checkpoint`, initial))
      const recovered = yield* sweep
      assertTrue(Str.includes("No new outcome records.")(recovered))
      const recoveredRow = yield* read(`merges/${merge}.json`)
      strictEqual(recoveredRow, observed)
      const recoveredCheckpoint = yield* read("checkpoint")
      strictEqual(recoveredCheckpoint, merge)
      yield* git(repo)("commit", "--allow-empty", "-m", "next")
      const next = yield* git(repo)("rev-parse", "HEAD")
      yield* git(repo)("commit", "--allow-empty", "-m", "after the race")
      const last = yield* git(repo)("rev-parse", "HEAD")

      // Another sweep commits the first pending row between our checkpoint read and our PUT.
      const competingRow = yield* UnknownValue.FromJson.encodeEffect({
        kind: "Merge",
        repository: "invented/widgets",
        merge: next,
        mergedAt: "2031-02-01T00:00:00Z",
        checks: [{ name: "competing observation", conclusion: "Success" }]
      })
      const rivalPayload = path.join(root, "competing.json")
      yield* fs.writeFileString(rivalPayload, competingRow)
      yield* fs.writeFileString(
        gh,
        `#!/bin/sh
[ "$4" = "--paginate" ] && [ "$6" = "--jq" ] || exit 1
case "$5" in
  *${next}/pulls*) curl -fsS -X PUT -H 'Content-Type: application/json' -H 'Authorization: Bearer ${credential}' --data-binary @'${rivalPayload}' '${url}/outcomes/merge?previous=${merge}' >/dev/null || exit 1 ;;
  */pulls*) exit 1 ;;
esac
echo '[]'
`
      )
      const lostRace = yield* sweep
      assertTrue(Str.includes("Could not confirm the outcome checkpoint")(lostRace), lostRace)
      const stoppedAt = yield* read("checkpoint")
      strictEqual(stoppedAt, next)
      const skippedRow = yield* read(`merges/${last}.json`)
      strictEqual(skippedRow, undefined)
      const winner = yield* read(`merges/${next}.json`)
      assertTrue(Str.includes("competing observation")(winner ?? ""))
      const resumed = yield* sweep
      assertTrue(Str.includes("Recorded 1 new merge outcome.")(resumed), resumed)
      const advanced = yield* read("checkpoint")
      strictEqual(advanced, last)
      const unchangedWinner = yield* read(`merges/${next}.json`)
      strictEqual(unchangedWinner, winner)
      const lastRow = (yield* read(`merges/${last}.json`)) ?? ""
      assertTrue(Str.includes('"name":"PR: checks unavailable","conclusion":"Unknown"')(lastRow))
      assertTrue(Str.includes('"name":"main: checks unavailable","conclusion":"Unknown"')(lastRow))
      yield* Effect.promise(() => bucket.put(`${key}/checkpoint`, topic))
      const rejected = yield* proc.exitCode(command)
      assertTrue(rejected !== 0)
      const refusedCheckpoint = yield* read("checkpoint")
      strictEqual(refusedCheckpoint, topic)
    }),
    60000
  )
})
