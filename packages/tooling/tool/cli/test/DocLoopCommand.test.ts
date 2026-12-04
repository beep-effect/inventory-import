/**
 * Exercises the public documentation loop with real Git and the real comment, review and publication logic.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { RepoError } from "../src/Cli.errors.ts"
import type { RunOptions as RepoOptions } from "../src/Repo.service.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { DocExtractor, DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import { docsLoopCommand } from "../src/commands/Docs/DocLoop.command.ts"
import { stalePackage } from "../src/commands/Docs/DocStale.task.ts"
import { GitHubFixture, githubFixtureLayer, sessionFixtureLayer, withEnv } from "./support/pr.ts"
import { inTree, json } from "./support/tree.ts"

const first = "packages/first/src/Read.rules.ts"
const second = "packages/second/src/Read.rules.ts"
const root = Command.make("docs").pipe(Command.withSubcommands([docsLoopCommand]))
const cli = Command.runWith(root, { version: "0.0.0" })
const longLiteral = Str.repeat(2_500)("x")
const original = `/** Adds one. */
export const read = (value: number) => {
  const prefix = "${longLiteral}"
  return prefix.length === 2500 ? value + 1 : value
}

// The next export is available.
export const available = true

// hazard: reserve this marker.
export const fixed = 12
`
const secondOriginal = `/** Returns one. */
export const other = () => 1
`

const fixtures = layer(Layer.merge(githubFixtureLayer, sessionFixtureLayer), { buildPerTest: true })

const git = Effect.fn("DocLoopTest.git")(function* (
  ...args: ReadonlyArray<string>
): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", args)
  expect(answer.code, answer.stderr).toBe(0)
  return Str.trim(answer.stdout)
})

const workspace = (name: string) => ({
  dir: `packages/${name}`,
  name: `@fixture/${name}`,
  file: `packages/${name}/src/Read.rules.ts`
})

const initial = {
  "packages/first/package.json": json({ name: "@fixture/first" }),
  "packages/second/package.json": json({ name: "@fixture/second" }),
  "packages/first/tsconfig.json": json({ include: ["src"] }),
  "packages/second/tsconfig.json": json({ include: ["src"] }),
  [first]: original,
  [second]: secondOriginal
}

const ok = (stdout = "") => toolAnswer({ stdout, stderr: "", code: 0, bytes: new Uint8Array() })

const structured = (structured_output: unknown) => json({ is_error: false, subtype: "success", structured_output })
const auth = json({ loggedIn: true, apiProvider: "firstParty", authMethod: "claude.ai" })

fixtures("docs loop through public command", (spec) => {
  spec.effect(
    "sets one package PR, preserves refuted and foreign changes, and does no work on a repeat",
    () =>
      inTree(
        initial,
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          const github = yield* GitHubFixture
          const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
          yield* git("init", "-qb", "main")
          yield* git("config", "user.name", "Test")
          yield* git("config", "user.email", "test@example.test")
          yield* git("config", "commit.gpgsign", "false")
          yield* git("add", "--all")
          yield* git("commit", "-qm", "initial declarations")
          const hooks = repo.join(repo.root, ".git", "hooks")
          yield* git("config", "core.hooksPath", hooks)
          const hook = repo.join(hooks, "pre-push")
          yield* repo.write(hook, "#!/bin/sh\nexit 0\n")
          yield* fs.chmod(hook, 0o755)
          yield* git("init", "-q", "--bare", ".git/origin.git")
          yield* git("remote", "add", "origin", ".git/origin.git")

          const read = yield* Layer.build(DocExtractorLive)
          const firstPackage = workspace("first")
          const secondPackage = workspace("second")
          const extractor = yield* Effect.provideContext(DocExtractor, read)
          const packages = yield* extractor.packages
          const pkgA = yield* Effect.fromOption(A.findFirst(packages, (pkg) => pkg.name === firstPackage.name))
          const pkgB = yield* Effect.fromOption(A.findFirst(packages, (pkg) => pkg.name === secondPackage.name))
          yield* stalePackage({ pkg: pkgA, seed: true, write: false, reviewed: [] }).pipe(Effect.provideContext(read))
          const seedB = yield* stalePackage({ pkg: pkgB, seed: true, write: false, reviewed: [] }).pipe(
            Effect.provideContext(read)
          )
          yield* repo.write(repo.join(repo.root, first), Str.replace("value + 1", "value + 2")(original))
          yield* repo.write(repo.join(repo.root, second), Str.replace("=> 1", "=> 3")(secondOriginal))
          yield* git("add", "--all")
          yield* git("commit", "-qm", "update implementation after ledgers")
          yield* git("push", "-q", "origin", "main")

          const prose = "// The next export is available."
          const source = yield* repo.text(repo.join(repo.root, first))
          const inputReport = S.Struct({
            targets: S.Array(S.Struct({ id: S.String, text: S.String, code: S.String }))
          }).pipe(S.fromJsonString)
          const verdicts = [
            { findingId: "addition", decision: "Confirmed", reason: "The actual implementation adds two." },
            { findingId: "prose", decision: "Refuted", reason: "The note supplies context for the following export." }
          ]
          const mode = yield* Ref.make("Ambiguous")
          const calls = yield* Ref.make(0)
          const fakeSpawner = ChildProcessSpawner.make(
            Effect.fnUntraced(function* (
              command: ChildProcess.Command
            ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError, Scope.Scope> {
              if (!ChildProcess.isStandardCommand(command) || command.command !== "claude")
                return yield* spawner.spawn(command)
              yield* Ref.update(calls, (count) => count + 1)
              const current = yield* Ref.get(mode)
              let payload = auth
              if (A.some(command.args, (word) => P.isString(word) && Str.includes("Independently verify")(word))) {
                payload = structured({ verdicts })
              } else if (!A.contains(command.args, "auth")) {
                const stdin = command.options.stdin
                if (Stream.isStream(stdin)) {
                  const raw = yield* stdin.pipe(Stream.decodeText(), Stream.mkString)
                  const report = S.decodeOption(inputReport)(raw)
                  const supplied = O.map(report, (input) => input.targets)
                  const proseTarget = O.flatMap(
                    supplied,
                    A.findFirst((target) => target.text === prose)
                  )
                  expect(O.isSome(proseTarget)).toBe(true)
                  const goodFindings = [
                    {
                      id: "addition",
                      targetId: `${first}:0`,
                      kind: "StaleProse",
                      evidence: "Adds one.",
                      reason: "The returned expression adds two."
                    },
                    {
                      id: "prose",
                      targetId: O.getOrElse(
                        O.map(proseTarget, (target) => target.id),
                        () => ""
                      ),
                      kind: "RestatesCode",
                      evidence: prose,
                      reason: "The export name conveys availability."
                    }
                  ]
                  payload = structured({
                    findings: current === "Ambiguous" ? [...goodFindings, ...goodFindings] : goodFindings
                  })
                }
              }
              return yield* spawner.spawn(
                ChildProcess.make("printf", ["%s", payload], { stdout: "pipe", stderr: "pipe" })
              )
            })
          )
          const fakeRun: Repo["Service"]["run"] = dual(
            (input) => P.isString(input[0]),
            (command: string, args: ReadonlyArray<string>, options?: RepoOptions) => {
              if (command === "bun") return Effect.succeed(ok())
              if (command !== "codex") return repo.run(command, args, options)
              if (A.contains(args, "login")) return Effect.succeed(ok("Logged in using ChatGPT"))
              expect(options?.stdin).toContain("addition")
              expect(options?.stdin).not.toContain('"id":"prose"')
              const output = A.get(args, A.length(args) - 2)
              return O.match(output, {
                onNone: () => Effect.succeed(toolAnswer({ ...ok(), code: 1 })),
                onSome: (file) =>
                  repo.write(file, json([{ id: "addition", replacement: "Adds two." }])).pipe(Effect.as(ok()))
              })
            }
          )
          const run = cli(["loop", "@fixture/first"]).pipe(
            Effect.provideService(Repo, Repo.of({ ...repo, run: fakeRun })),
            Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, fakeSpawner),
            withEnv({})
          )
          const declined = yield* Effect.result(run)
          expect(declined._tag).toBe("Failure")
          const afterDecline = yield* git("status", "--porcelain")
          expect(afterDecline).toBe("")

          yield* Ref.set(mode, "Ready")
          const beforeDirty = yield* Ref.get(calls)
          const foreign = repo.join(repo.root, "other-agent.txt")
          yield* repo.write(foreign, "another agent's work\n")
          const dirty = yield* Effect.result(run)
          expect(dirty._tag).toBe("Failure")
          const afterDirty = yield* Ref.get(calls)
          expect(afterDirty).toBe(beforeDirty)
          const foreignContents = yield* repo.text(foreign)
          expect(foreignContents).toBe("another agent's work\n")
          yield* repo.remove(foreign)

          yield* run
          const now = yield* repo.text(repo.join(repo.root, first))
          expect(now).toBe(Str.replace("Adds one.", "Adds two.")(source))
          const afterPublish = yield* git("status", "--porcelain")
          expect(afterPublish).toBe("")
          const made = yield* Ref.get(github.created)
          expect(made).toHaveLength(1)
          for (const pull of made) {
            expect(pull.body).toContain("Confirmed")
            expect(pull.body).toContain("Refuted")
            expect(pull.body).toContain("claude-opus-5-5")
          }
          const elsewhere = yield* stalePackage({ pkg: pkgB, seed: false, write: false, reviewed: [] }).pipe(
            Effect.provideContext(read)
          )
          expect(elsewhere.candidates).toHaveLength(1)
          const otherDiff = yield* git("diff", "origin/main", "HEAD", "--", seedB.output, second)
          expect(otherDiff).toBe("")
          const beforeRepeat = yield* Ref.get(calls)
          yield* run
          const afterRepeat = yield* Ref.get(calls)
          expect(afterRepeat).toBe(beforeRepeat)
          const published = yield* Ref.get(github.created)
          expect(published).toHaveLength(1)
        })
      ),
    30_000
  )
})
