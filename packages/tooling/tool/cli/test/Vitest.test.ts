/**
 * The mutants' Vitest service on a real process: a stand-in for vitest's own `vitest.mjs` in a temporary
 * repository, started as the runner starts vitest, writes its report as vitest's JSON reporter does, or prints and
 * never ends. What is held: the report is read; a run past its limit is stopped with its process, and what it printed
 * before is kept in `vitest.log` and in the answer's tail, since that is what says why a slow mutant gave no result.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { within } from "../src/commands/Hook/Hook.task.ts"
import { Vitest } from "../src/commands/Mutants/Vitest.service.ts"
import { inTree, repoRunLayer } from "./support/tree.ts"

// Cut from the JUnit report vitest 5.1.2 wrote: a test skipped under each failed set-up, a test that failed, a printed
// line that looks like the report's own, and the file's own hook.
const setUpReport = `<?xml version="1.0" encoding="UTF-8" ?>
<testsuites name="vitest tests" tests="6" failures="4" errors="0" time="0.3">
    <testsuite name="test/setup.test.ts" tests="6" failures="4" errors="0" skipped="2" time="0.3">
        <testcase classname="test/setup.test.ts" name="people &gt; adding &gt; only an admin adds" time="0">
            <skipped/>
        </testcase>
        <testcase classname="test/setup.test.ts" name="people &gt; the list &gt; reads everyone" time="0.001">
            <failure message="expected 1 to be 2" type="AssertionError">
AssertionError: expected 1 to be 2
            </failure>
        </testcase>
        <testcase classname="test/setup.test.ts" name="adding" time="0.005">
            <system-out>
&lt;failure message=&quot;printed&quot;&gt;
            </system-out>
            <failure message="" type="NotPermitted">
{ _tag: &apos;NotPermitted&apos; }
            </failure>
        </testcase>
        <testcase classname="test/setup.test.ts" name="Tom &amp; &quot;Ann&quot;&apos;s" time="0.302639433">
            <failure message="Hook timed out in 300ms.
If this is a long-running hook, pass a timeout value." type="HookTimeoutError">
HookTimeoutError: Hook timed out in 300ms.
            </failure>
        </testcase>
        <testcase classname="test/setup.test.ts" name="test/setup.test.ts" time="0.002">
            <failure message="file set-up" type="Error">
Error: file set-up
            </failure>
        </testcase>
    </testsuite>
</testsuites>
`

// The stand-in: the files it is given are its tests, `--root` its folder; a file named `hang` never ends.
const standIn = `import { readFileSync, renameSync, writeFileSync, writeSync } from "node:fs"
import { spawn } from "node:child_process"
const args = process.argv.slice(2)
const after = (flag) => args[args.indexOf(flag) + 1]
const root = after("--root")
const output = args.find((arg) => arg.startsWith("--outputFile.json=")).slice("--outputFile.json=".length)
const junit = args.find((arg) => arg.startsWith("--outputFile.junit=")).slice("--outputFile.junit=".length)
const files = args.filter((arg) => arg.endsWith(".test.ts"))
console.log("ran " + files.join(" "))
if (files.some((file) => file.includes("hang"))) {
  // Wait for the child's exit event so the parent reaps it when the group is signalled.
  process.on("SIGTERM", () => {})
  const child = spawn(process.execPath, ["-e", "process.on('message', () => {}); process.send('ready')"], {
    stdio: ["ignore", "ignore", "ignore", "ipc"]
  })
  // Reap the descendant before exiting, including when both receive the group signal.
  child.once("exit", () => process.exit(0))
  child.once("message", () => {
    writeSync(2, "still proving the rule\\n")
    writeFileSync(root + "/ready.tmp", JSON.stringify([process.pid, child.pid]))
    renameSync(root + "/ready.tmp", root + "/ready.json")
  })
} else {
  const test = { title: "it holds", fullName: "it holds", status: "passed", failureMessages: [] }
  const results = files.map((file) => ({ name: root + "/" + file, status: "passed", message: "", assertionResults: [test] }))
  writeFileSync(output, JSON.stringify({ testResults: results }))
  if (files.some((file) => file.includes("setup"))) writeFileSync(junit, readFileSync(root + "/setup.xml"))
  // Every test passed, and an error was thrown outside them: vitest ends with 1, and its report says nothing of it.
  if (files.some((file) => file.includes("unhandled"))) process.exitCode = 1
}
`

const tree = {
  "node_modules/vitest/vitest.mjs": standIn,
  "copy/test/a.test.ts": "",
  "copy/test/hang.test.ts": "",
  "copy/setup.xml": setUpReport,
  "copy/test/setup.test.ts": "",
  "copy/test/unhandled.test.ts": ""
}

/** Gives `effect` the real service, built on the repository it runs in and let go when it ends. */

const ProcessIds = S.Tuple([S.Int, S.Int])

/**
 * The stand-in's two process ids, once it has renamed `ready.json` into its folder: the folder is watched, so the test
 * waits on the file system's own event and not on a clock. The file is looked for once the watch is installed, so a
 * rename made before then is read at once and one made after is an event.
 */
const waitForReady = Effect.fn("test.waitForReady")(function* (
  path: string
): Effect.fn.Return<readonly [number, number], RepoError | PlatformError.PlatformError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const there = repo.exists(path)
  const installed = yield* Deferred.make<void>()
  const appeared = yield* fs
    .watch(repo.dirname(path), { onReady: () => Deferred.doneUnsafe(installed, Effect.void) })
    .pipe(
      Stream.mapEffect(() => there),
      Stream.filter(identity),
      Stream.runHead,
      Effect.forkChild
    )
  yield* Deferred.await(installed)
  if (yield* there) yield* Fiber.interrupt(appeared)
  else yield* Fiber.join(appeared)
  return yield* repo.json(ProcessIds)(path)
})

describe("the mutants' Vitest service", () => {
  it.live("reads the report vitest wrote, and keeps what it printed", () =>
    inTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const vitest = yield* Vitest
        const copy = repo.join(repo.root, "copy")
        const answer = yield* vitest.run(
          Vitest.Request.make({ copy, files: ["test/a.test.ts"], nice: 0, limit: Duration.seconds(20) })
        )
        expect(Vitest.Answer.guards.Completed(answer) && answer.exit === 0).toBe(true)
        expect(O.map(answer.report, (report) => report.testResults.length)).toEqual(O.some(1))
        expect(Str.trim(answer.tail)).toBe("ran test/a.test.ts")
        const log = yield* repo.text(repo.join(copy, "vitest.log"))
        expect(Str.trim(log)).toBe("ran test/a.test.ts")
      }).pipe(within(Vitest.layer))
    )
  )

  it.live("reads the errors of set-ups from the JUnit report, and none where there is no such report", () =>
    inTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const vitest = yield* Vitest
        const copy = repo.join(repo.root, "copy")
        const request = { copy, nice: 0, limit: Duration.seconds(20) }
        const without = yield* vitest.run(Vitest.Request.make({ ...request, files: ["test/a.test.ts"] }))
        expect(without.failures).toEqual([])
        const answer = yield* vitest.run(Vitest.Request.make({ ...request, files: ["test/setup.test.ts"] }))
        expect(A.dedupe(A.map(answer.failures, ({ file }) => file))).toEqual([repo.join(copy, "test/setup.test.ts")])
        expect(A.map(answer.failures, ({ suite, said }) => [O.getOrElse(suite, () => "(file)"), said])).toEqual([
          ["people > the list > reads everyone", "AssertionError: expected 1 to be 2"],
          ["adding", "NotPermitted"],
          [
            `Tom & "Ann"'s`,
            "HookTimeoutError: Hook timed out in 300ms.\nIf this is a long-running hook, pass a timeout value."
          ],
          ["(file)", "Error: file set-up"]
        ])
      }).pipe(within(Vitest.layer))
    )
  )

  it.live("gives the code vitest ended with beside its report, where every test passed", () =>
    inTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const vitest = yield* Vitest
        const copy = repo.join(repo.root, "copy")
        const answer = yield* vitest.run(
          Vitest.Request.make({ copy, files: ["test/unhandled.test.ts"], nice: 0, limit: Duration.seconds(20) })
        )
        expect(Vitest.Answer.guards.Completed(answer) && answer.exit === 1).toBe(true)
        expect(O.map(answer.report, (report) => report.testResults.length)).toEqual(O.some(1))
      }).pipe(within(Vitest.layer))
    )
  )

  it.effect(
    "starts stopping a run at its exact limit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const started = yield* Deferred.make<void>()
      const interrupted = yield* Deferred.make<void>()
      const runner = repoRunLayer(() =>
        Deferred.succeed(started, undefined).pipe(
          Effect.andThen(Effect.never),
          Effect.onInterrupt(() => Deferred.succeed(interrupted, undefined))
        )
      )
      yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          const services = yield* Layer.build(Vitest.layer.pipe(Layer.provide(runner)))
          const vitest = Context.get(services, Vitest)
          const copy = repo.join(repo.root, "copy")
          const fiber = yield* vitest
            .run(Vitest.Request.make({ copy, files: ["test/hang.test.ts"], nice: 0, limit: Duration.seconds(2) }))
            .pipe(Effect.forkChild)
          yield* Deferred.await(started)
          yield* TestClock.adjust("1999 millis")
          const stoppedEarly = yield* Deferred.isDone(interrupted)
          expect(stoppedEarly).toBe(false)
          yield* TestClock.adjust("1 millis")
          const stoppedOnTime = yield* Deferred.isDone(interrupted)
          expect(stoppedOnTime).toBe(true)
          const answer = yield* Fiber.join(fiber)
          expect(Vitest.Answer.guards.Stopped(answer)).toBe(true)
        })
      )
    })
  )

  const stopsAtItsLimit = Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    RepoError | PlatformError.PlatformError | Cause.TimeoutError
  > {
    yield* inTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const vitest = yield* Vitest
        const copy = repo.join(repo.root, "copy")
        const ready = repo.join(copy, "ready.json")
        yield* Effect.addFinalizer((exit) =>
          Exit.isSuccess(exit)
            ? Effect.void
            : Effect.gen(function* () {
                if (!(yield* repo.exists(ready))) return
                const [leader, child] = yield* repo.json(ProcessIds)(ready)
                yield* repo.run("kill", ["-TERM", String(child)])
                yield* repo.run("kill", ["-TERM", String(leader)])
              }).pipe(Effect.ignore)
        )
        const fiber = yield* vitest
          .run(Vitest.Request.make({ copy, files: ["test/hang.test.ts"], nice: 0, limit: Duration.seconds(2) }))
          .pipe(Effect.forkScoped)
        // Wait for the real process to print and publish its PIDs before moving the run's clock.
        const pids = yield* TestClock.withLive(waitForReady(ready).pipe(Effect.timeout("8 seconds")))
        yield* TestClock.adjust("2 seconds")
        const answer = yield* Fiber.join(fiber)
        expect(Vitest.Answer.guards.Stopped(answer)).toBe(true)
        assertNone(answer.report)
        expect(Str.includes("ran test/hang.test.ts")(answer.tail)).toBe(true)
        expect(Str.includes("still proving the rule")(answer.tail)).toBe(true)
        const log = yield* repo.text(repo.join(copy, "vitest.log"))
        expect(Str.includes("still proving the rule")(log)).toBe(true)
        const checks = yield* Effect.forEach(pids, (pid) => repo.run("kill", ["-0", String(pid)]), { concurrency: 1 })
        expect(A.map(checks, ({ code }) => code === 0)).toEqual([false, false])
      }).pipe(within(Vitest.layer))
    )
  })
  it.effect("stops a run at its limit with its descendant, and keeps what it printed before", stopsAtItsLimit)
})
