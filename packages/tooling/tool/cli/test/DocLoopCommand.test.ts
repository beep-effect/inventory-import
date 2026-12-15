/**
 * Exercises the public documentation loop with real Git and the real comment, review and publication logic.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Command from "effect/cli/Command"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../src/Cli.errors.ts"
import type { RunOptions as RepoOptions } from "../src/Repo.service.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { DocExtractor, DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import { docsLoopCommand } from "../src/commands/Docs/DocLoop.command.ts"
import { stalePackage } from "../src/commands/Docs/DocStale.task.ts"
import { GitHub } from "../src/commands/Pr/GitHub.service.ts"
import { GitHubFixture, githubFixtureLayer, sessionFixtureLayer, withEnv } from "./support/pr.ts"
import { inTree, json } from "./support/tree.ts"

const first = "packages/first/src/Read.rules.ts"
const second = "packages/second/src/Read.rules.ts"
const root = Command.make("docs").pipe(Command.withSubcommands([docsLoopCommand]))
const cli = Command.runWith(root, { version: "0.0.0" })
const longLiteral = Str.repeat(2_500)("x")
const original = `function readImpl(value: number): number
function readImpl(value: number) {
  const prefix = "${longLiteral}"
  return prefix.length === 2500 ? value + 1 : value
}

/** Adds one. */
export { readImpl as read }

/** The visible selections. */
export const left = 10, right = 20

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

const crashHarness = new URL("./support/docLoopCrash.ts", import.meta.url).pathname

const abrupt = Effect.fn("DocLoopTest.abrupt")(function* (
  at: "BeforeCheckout" | "BeforeRename"
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const stopped = yield* Effect.result(
    repo.run("bun", [crashHarness, repo.root, at], { cwd: new URL("..", import.meta.url).pathname })
  )
  if (Result.isFailure(stopped)) expect(stopped.failure.message).toContain("SIGKILL")
  else expect(stopped.success.code, stopped.success.stderr + stopped.success.stdout).toBe(137)
  const marker = yield* repo.text(repo.join(repo.root, ".git", at))
  expect(marker).toBe("ready\n")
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

const structured = (structured_output: unknown) =>
  json({ is_error: false, subtype: "success", modelUsage: { "claude-fable-5-2": {} }, structured_output })
const auth = json({ loggedIn: true, apiProvider: "firstParty", authMethod: "claude.ai" })

fixtures("docs loop through public command", (spec) => {
  spec.effect(
    "recovers publication, opens one reviewed package PR and can apply the same review locally",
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
          yield* repo.write(
            repo.join(repo.root, first),
            Str.replace("left = 10", "left = 11")(Str.replace("value + 1", "value + 2")(original))
          )
          yield* repo.write(repo.join(repo.root, second), Str.replace("=> 1", "=> 3")(secondOriginal))
          yield* git("add", "--all")
          yield* git("commit", "-qm", "update implementation after ledgers")
          yield* git("push", "-q", "origin", "main")

          const prose = "// The next export is available."
          const source = yield* repo.text(repo.join(repo.root, first))
          const decodeReport = S.decodeOption(
            S.fromJsonString(
              S.Struct({
                targets: S.Array(S.Struct({ id: S.String, text: S.String, code: S.String }))
              })
            )
          )
          const verdicts = [
            { findingId: "addition", decision: "Confirmed", reason: "The actual implementation adds two." },
            { findingId: "prose", decision: "Refuted", reason: "The note supplies context for the following export." }
          ]
          const aliasAt = yield* Effect.fromOption(Str.indexOf("/** Adds one. */")(source))
          const sharedAt = yield* Effect.fromOption(Str.indexOf("/** The visible selections. */")(source))
          const aliasId = `${first}:${aliasAt}`
          const sharedId = `${first}:${sharedAt}`
          const mode = yield* Ref.make("Ambiguous")
          const phase = yield* Ref.make("Ready")
          const refusedTool = toolAnswer(Struct.assign(ok(), { stderr: "forced publication failure", code: 1 }))
          const calls = yield* Ref.make(0)
          const asks: {
            (words: string): (command: ChildProcess.StandardCommand) => boolean
            (command: ChildProcess.StandardCommand, words: string): boolean
          } = dual(2, (command: ChildProcess.StandardCommand, words: string) =>
            A.some(command.args, (word) => P.isString(word) && Str.includes(words)(word))
          )
          const fixerAnswer = Effect.fnUntraced(function* (
            command: ChildProcess.StandardCommand
          ): Effect.fn.Return<string, PlatformError.PlatformError> {
            const stdin = command.options.stdin
            const raw = Stream.isStream(stdin) ? yield* stdin.pipe(Stream.decodeText(), Stream.mkString) : ""
            expect(raw).toContain("addition")
            expect(raw).not.toContain('"id":"prose"')
            return structured({ replacements: [{ id: "addition", replacement: "Adds two." }] })
          })
          const cannedAnswer = (command: ChildProcess.StandardCommand) =>
            asks(command, "Independently verify")
              ? Effect.succeedSome(structured({ verdicts }))
              : asks(command, "Resolve the confirmed")
                ? fixerAnswer(command).pipe(Effect.asSome)
                : Effect.succeedNone
          const lensAnswer = Effect.fnUntraced(function* (
            command: ChildProcess.StandardCommand
          ): Effect.fn.Return<string, PlatformError.PlatformError> {
            const current = yield* Ref.get(mode)
            const stdin = command.options.stdin
            if (!Stream.isStream(stdin)) return auth
            const raw = yield* stdin.pipe(Stream.decodeText(), Stream.mkString)
            const report = decodeReport(raw)
            const supplied = O.map(report, (input) => input.targets)
            const proseTarget = O.flatMap(
              supplied,
              A.findFirst((target) => target.text === prose)
            )
            assertSome(
              O.map(proseTarget, (target) => target.text),
              prose
            )
            const code = (id: string) =>
              supplied.pipe(
                O.flatMap(A.findFirst((target) => target.id === id)),
                O.map((target) => target.code),
                O.getOrElse(() => "")
              )
            expect(code(aliasId)).toContain("function readImpl(value: number): number")
            expect(code(aliasId)).toContain("value + 2")
            expect(code(sharedId)).toContain("left = 11")
            expect(code(sharedId)).toContain("right = 20")
            const goodFindings = [
              {
                id: "addition",
                targetId: aliasId,
                kind: "StaleProse",
                evidence: "Adds one.",
                reason: "The returned expression adds two."
              },
              {
                id: "prose",
                targetId: proseTarget.pipe(
                  O.map((target) => target.id),
                  O.getOrElse(() => "")
                ),
                kind: "RestatesCode",
                evidence: prose,
                reason: "The export name conveys availability."
              }
            ]
            return structured({
              findings: current === "Ambiguous" ? [...goodFindings, ...goodFindings] : goodFindings
            })
          })
          const claudeAnswer = Effect.fnUntraced(function* (
            command: ChildProcess.StandardCommand
          ): Effect.fn.Return<string, PlatformError.PlatformError> {
            expect(command.options.extendEnv).toBe(false)
            if (A.contains(command.args, "auth")) return auth
            if (A.contains(command.args, "--help"))
              return "--restricted --safe-mode --setting-sources --no-session-persistence --no-chrome --tools --strict-mcp-config --mcp-config --effort --model --json-schema --output-format --system-prompt"
            expect(command.args).toContain("claude-fable-5-2")
            expect(command.args).toContain("medium")
            expect(command.args).toContain("--no-session-persistence")
            expect(command.args).toContain('{"mcpServers":{}}')
            expect(command.args).toContain("--restricted")
            const canned = yield* cannedAnswer(command)
            return O.isSome(canned) ? canned.value : yield* lensAnswer(command)
          })
          const fakeSpawner = ChildProcessSpawner.make(
            Effect.fnUntraced(function* (
              command: ChildProcess.Command
            ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError, Scope.Scope> {
              if (!ChildProcess.isStandardCommand(command) || command.command !== "claude")
                return yield* spawner.spawn(command)
              yield* Ref.update(calls, Num.increment)
              const payload = yield* claudeAnswer(command)
              return yield* spawner.spawn(
                ChildProcess.make("printf", ["%s", payload], { stdout: "pipe", stderr: "pipe" })
              )
            })
          )
          const gitPhases = [
            { phase: "Commit", argument: "commit" },
            { phase: "Push", argument: "push" },
            { phase: "Switch", argument: "switch" }
          ] as const
          const fakeRun: Repo["Service"]["run"] = dual(
            (input) => P.isString(input[0]),
            (command: string, args: ReadonlyArray<string>, options?: RepoOptions) => {
              if (command === "bun")
                return Ref.get(phase).pipe(
                  Effect.map((current) => (current === "Check" || current === "ApplyOnly" ? refusedTool : ok()))
                )
              const matchingPhases = A.filter(gitPhases, ({ argument }) => A.contains(args, argument))
              if (command === "git" && A.isReadonlyArrayNonEmpty(matchingPhases))
                return Ref.get(phase).pipe(
                  Effect.flatMap((current) =>
                    current === "ApplyOnly" || A.some(matchingPhases, ({ phase }) => phase === current)
                      ? Effect.succeed(refusedTool)
                      : repo.run(command, args, options)
                  )
                )
              return repo.run(command, args, options)
            }
          )
          const resumedGitHub = GitHub.of({
            ...github.service,
            view: Effect.fn("GitHub.view")((number) =>
              Ref.get(phase).pipe(
                Effect.flatMap((current) =>
                  current === "View"
                    ? Effect.fail(RepoError.make({ path: "fixture PR", message: "refuse after creation" }))
                    : github.service.view(number)
                )
              )
            )
          })
          const loop = (...flags: ReadonlyArray<string>) =>
            cli(["loop", "@fixture/first", ...flags]).pipe(
              Effect.provideService(GitHub, resumedGitHub),
              Effect.provideService(Repo, Repo.of({ ...repo, run: fakeRun })),
              Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, fakeSpawner),
              withEnv({})
            )
          const run = loop()
          const declined = yield* Effect.flip(run)
          expect(declined).toBeInstanceOf(Error)
          const callsAfterDecline = yield* Ref.get(calls)
          expect(callsAfterDecline).toBe(6)
          const afterDecline = yield* git("status", "--porcelain")
          expect(afterDecline).toBe("")

          yield* Ref.set(mode, "Ready")
          const beforeDirty = yield* Ref.get(calls)
          const foreign = repo.join(repo.root, "other-agent.txt")
          yield* repo.write(foreign, "another agent's work\n")
          const dirty = yield* Effect.flip(run)
          expect(dirty).toBeInstanceOf(Error)
          const afterDirty = yield* Ref.get(calls)
          expect(afterDirty).toBe(beforeDirty)
          const foreignContents = yield* repo.text(foreign)
          expect(foreignContents).toBe("another agent's work\n")
          yield* repo.remove(foreign)

          const ledger = repo.join(repo.root, pkgA.dir, "ledgers", "docs-reviewed.json")
          const outside = repo.join(repo.root, "other-ledger.json")
          const initialLedger = yield* repo.text(ledger)
          yield* repo.write(outside, "foreign ledger contents\n")
          yield* repo.remove(ledger)
          yield* fs.symlink(outside, ledger)
          const linked = yield* Effect.flip(run)
          expect(linked).toBeInstanceOf(Error)
          const foreignLedger = yield* repo.text(outside)
          expect(foreignLedger).toBe("foreign ledger contents\n")
          const afterLink = yield* Ref.get(calls)
          expect(afterLink).toBe(beforeDirty)
          yield* fs.remove(ledger)
          yield* repo.write(ledger, initialLedger)
          yield* repo.remove(outside)
          const ledgerDirectory = repo.dirname(ledger)
          const outsideDirectory = repo.join(repo.root, "other-ledgers")
          yield* fs.rename(ledgerDirectory, outsideDirectory)
          yield* fs.symlink(outsideDirectory, ledgerDirectory)
          const redirected = yield* Effect.flip(run)
          expect(redirected).toBeInstanceOf(Error)
          const preservedLedger = yield* repo.text(repo.join(outsideDirectory, "docs-reviewed.json"))
          expect(preservedLedger).toBe(initialLedger)
          yield* fs.remove(ledgerDirectory)
          yield* fs.rename(outsideDirectory, ledgerDirectory)

          yield* Ref.set(phase, "Switch")
          const failedSwitch = yield* Effect.flip(run)
          expect(failedSwitch).toBeInstanceOf(Error)
          const baseBranch = yield* git("branch", "--show-current")
          expect(baseBranch).toBe("main")
          const reviewedCalls = yield* Ref.get(calls)
          yield* abrupt("BeforeCheckout")
          const interruptedBranch = yield* git("branch", "--show-current")
          expect(interruptedBranch).toBe("main")
          yield* abrupt("BeforeRename")
          const abandoned = yield* git("ls-files", "--others", "--exclude-standard")
          expect(abandoned).toContain(".beep-doc-review-")
          const decoy = repo.join(repo.root, "packages/first/src/.beep-doc-review-other")
          yield* repo.write(decoy, "other work\n")
          yield* Ref.set(phase, "Ready")
          const refusedDecoy = yield* Effect.flip(run)
          expect(refusedDecoy).toBeInstanceOf(Error)
          const preservedDecoy = yield* repo.text(decoy)
          expect(preservedDecoy).toBe("other work\n")
          const remaining = yield* git("ls-files", "--others", "--exclude-standard")
          expect(remaining).toBe("packages/first/src/.beep-doc-review-other")
          yield* repo.remove(decoy)
          yield* Ref.set(phase, "Check")
          const failedCheck = yield* Effect.flip(run)
          expect(failedCheck).toBeInstanceOf(Error)
          const reviewCalls = yield* Ref.get(calls)
          expect(reviewCalls).toBe(reviewedCalls)
          const plannedSource = yield* repo.text(repo.join(repo.root, first))
          expect(plannedSource).toBe(Str.replace("Adds one.", "Adds two.")(source))
          const otherEdit = plannedSource + "// Another person's words.\n"
          yield* repo.write(repo.join(repo.root, first), otherEdit)
          yield* Ref.set(phase, "Ready")
          const held = yield* Effect.flip(run)
          expect(held).toBeInstanceOf(Error)
          const afterHeld = yield* repo.text(repo.join(repo.root, first))
          expect(afterHeld).toBe(otherEdit)
          yield* repo.write(repo.join(repo.root, first), plannedSource)

          for (const purpose of ["Commit", "Push", "View"]) {
            yield* Ref.set(phase, purpose)
            const failed = yield* Effect.flip(run)
            expect(failed, purpose).toBeInstanceOf(Error)
            const afterFailure = yield* Ref.get(calls)
            expect(afterFailure, purpose).toBe(reviewCalls)
          }
          const createdBeforeStamp = yield* Ref.get(github.created)
          expect(createdBeforeStamp).toHaveLength(1)
          yield* Ref.set(phase, "Ready")
          yield* run
          const afterRetry = yield* Ref.get(calls)
          expect(afterRetry).toBe(reviewCalls)
          const now = yield* repo.text(repo.join(repo.root, first))
          expect(now).toBe(Str.replace("Adds one.", "Adds two.")(source))
          const afterPublish = yield* git("status", "--porcelain")
          expect(afterPublish).toBe("")
          const made = yield* Ref.get(github.created)
          expect(made).toHaveLength(1)
          for (const pull of made) {
            expect(pull.body).toContain("Confirmed")
            expect(pull.body).toContain("Refuted")
            expect(pull.body).toContain("claude-fable-5-2")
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

          yield* git("switch", "--detach", "origin/main")
          const localBase = yield* git("rev-parse", "HEAD")
          yield* Ref.set(phase, "ApplyOnly")
          const applyOnly = loop("--apply-only")
          yield* applyOnly
          const headAfterApply = yield* git("rev-parse", "HEAD")
          expect(headAfterApply).toBe(localBase)
          const branchAfterApply = yield* git("branch", "--show-current")
          expect(branchAfterApply).toBe("")
          const stagedAfterApply = yield* git("diff", "--cached", "--name-only")
          expect(stagedAfterApply).toBe("")
          const textAfterApply = yield* repo.text(repo.join(repo.root, first))
          expect(textAfterApply).toBe(now)
          const createdAfterApply = yield* Ref.get(github.created)
          expect(createdAfterApply).toHaveLength(1)
          const reviewedLocally = yield* Ref.get(calls)
          expect(reviewedLocally).toBeGreaterThan(afterRepeat)
          yield* applyOnly
          const callsAfterSecondApply = yield* Ref.get(calls)
          expect(callsAfterSecondApply).toBe(reviewedLocally)
        })
      ),
    30_000
  )

  spec.effect(
    "slices one package cleanly with --under and preserves reviewed hashes for unscoped runs",
    () => {
      const sliceAlpha = "packages/sliced/src/alpha/Alpha.rules.ts"
      const sliceBeta = "packages/sliced/src/beta/Beta.rules.ts"
      const makeSource = ({ kind, bodyExpr }: { readonly kind: string; readonly bodyExpr: string }) => `/**
 * Computes the ${kind} reading.
 *
 * @category getters
 */
export const compute${kind} = (value: number): number => ${bodyExpr}

// The ${kind} output stays deterministic.
export const ${kind}Stable = true
`
      return inTree(
        {
          "packages/sliced/package.json": json({ name: "@fixture/sliced" }),
          "packages/sliced/tsconfig.json": json({ include: ["src"] }),
          [sliceAlpha]: makeSource({ kind: "Alpha", bodyExpr: "value + 1" }),
          [sliceBeta]: makeSource({ kind: "Beta", bodyExpr: "value + 1" })
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
          yield* git("init", "-qb", "main")
          yield* git("config", "user.name", "Test")
          yield* git("config", "user.email", "test@example.test")
          yield* git("config", "commit.gpgsign", "false")
          yield* git("add", "--all")
          yield* git("commit", "-qm", "initial sliced declarations")

          const read = yield* Layer.build(DocExtractorLive)
          const extractor = yield* Effect.provideContext(DocExtractor, read)
          const packages = yield* extractor.packages
          const pkg = yield* Effect.fromOption(A.findFirst(packages, (entry) => entry.name === "@fixture/sliced"))
          yield* stalePackage({ pkg, seed: true, write: false, reviewed: [] }).pipe(Effect.provideContext(read))
          yield* repo.write(repo.join(repo.root, sliceAlpha), makeSource({ kind: "Alpha", bodyExpr: "value + 2" }))
          yield* repo.write(repo.join(repo.root, sliceBeta), makeSource({ kind: "Beta", bodyExpr: "value + 2" }))
          yield* git("add", "--all")
          yield* git("commit", "-qm", "change bodies after seeding")

          const calls = yield* Ref.make(0)
          const seenTargets = yield* Ref.make<ReadonlyArray<string>>([])
          const decodeTargets = S.decodeOption(
            S.fromJsonString(
              S.Struct({
                targets: S.Array(S.Struct({ id: S.String, file: S.String, kind: S.String, text: S.String }))
              })
            )
          )
          const decodeFindings = S.decodeOption(
            S.fromJsonString(S.Struct({ findings: S.Array(S.Struct({ id: S.String })) }))
          )
          const claudeAnswer = Effect.fnUntraced(function* (
            command: ChildProcess.StandardCommand
          ): Effect.fn.Return<string, PlatformError.PlatformError> {
            if (A.contains(command.args, "auth")) return auth
            if (A.contains(command.args, "--help"))
              return "--restricted --safe-mode --setting-sources --no-session-persistence --no-chrome --tools --strict-mcp-config --mcp-config --effort --model --json-schema --output-format --system-prompt"
            const stdin = command.options.stdin
            const raw = Stream.isStream(stdin) ? yield* stdin.pipe(Stream.decodeText(), Stream.mkString) : ""
            if (A.some(command.args, (word) => P.isString(word) && Str.includes("Independently verify")(word))) {
              const parsed = decodeFindings(raw)
              const findingIds = O.match(parsed, {
                onNone: () => [],
                onSome: ({ findings }) => A.map(findings, ({ id }) => id)
              })
              return structured({
                verdicts: A.map(findingIds, (findingId) => ({
                  findingId,
                  decision: "Confirmed",
                  reason: "Adding two creates a new number rather than reading an existing value."
                }))
              })
            }
            if (A.some(command.args, (word) => P.isString(word) && Str.includes("Resolve the confirmed")(word))) {
              const parsed = decodeFindings(raw)
              const findingIds = O.match(parsed, {
                onNone: () => [],
                onSome: ({ findings }) => A.map(findings, ({ id }) => id)
              })
              return structured({
                replacements: A.map(findingIds, (id) => ({ id, replacement: "@category converting" }))
              })
            }
            const report = decodeTargets(raw)
            const targets = O.match(report, { onNone: () => [], onSome: (input) => input.targets })
            yield* Ref.update(seenTargets, (prior) => [...prior, ...A.map(targets, (target) => target.file)])
            const findings = A.filterMap(targets, (target) =>
              target.kind === "DocBlock" && Str.includes("@category getters")(target.text)
                ? Result.succeed({
                    id: `cat-${target.file}`,
                    targetId: target.id,
                    kind: "WrongCategory",
                    evidence: "@category getters",
                    reason: "Adding two produces a new number, so converting fits better."
                  })
                : Result.failVoid
            )
            return structured({ findings })
          })
          const fakeSpawner = ChildProcessSpawner.make(
            Effect.fnUntraced(function* (
              command: ChildProcess.Command
            ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError, Scope.Scope> {
              if (!ChildProcess.isStandardCommand(command) || command.command !== "claude")
                return yield* spawner.spawn(command)
              yield* Ref.update(calls, Num.increment)
              const payload = yield* claudeAnswer(command)
              return yield* spawner.spawn(
                ChildProcess.make("printf", ["%s", payload], { stdout: "pipe", stderr: "pipe" })
              )
            })
          )
          const sliceLoop = (...flags: ReadonlyArray<string>) =>
            cli(["loop", "@fixture/sliced", "--written-categories", "--apply-only", ...flags]).pipe(
              Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, fakeSpawner),
              withEnv({})
            )

          for (const bad of ["test", "../outside", "src/missing", "src/alph"]) {
            const failure = yield* Effect.flip(sliceLoop("--under", bad))
            expect(failure, bad).toBeInstanceOf(Error)
          }
          const callsBeforeInvalid = yield* Ref.get(calls)
          expect(callsBeforeInvalid).toBe(0)

          yield* sliceLoop("--under", "src/alpha")
          const seenAfterAlpha = yield* Ref.get(seenTargets)
          expect(seenAfterAlpha).toEqual([sliceAlpha, sliceAlpha])
          const alphaAfterAlpha = yield* repo.text(repo.join(repo.root, sliceAlpha))
          expect(alphaAfterAlpha).toContain("@category converting")
          const betaAfterAlpha = yield* repo.text(repo.join(repo.root, sliceBeta))
          expect(betaAfterAlpha).toContain("@category getters")

          const staleAfterAlpha = yield* stalePackage({ pkg, seed: false, write: false, reviewed: [] }).pipe(
            Effect.provideContext(read)
          )
          expect(A.map(staleAfterAlpha.candidates, (candidate) => candidate.file)).toEqual([sliceBeta])

          const decodeHashes = S.decodeUnknownEffect(S.fromJsonString(S.Array(S.String)))
          const proseAlphaJson = yield* repo.text(
            repo.join(repo.root, "packages/sliced/ledgers/docs-prose-reviewed.json")
          )
          const proseAfterAlpha = yield* decodeHashes(proseAlphaJson)
          const catAlphaJson = yield* repo.text(
            repo.join(repo.root, "packages/sliced/ledgers/docs-categories-reviewed.json")
          )
          const catAfterAlpha = yield* decodeHashes(catAlphaJson)
          expect(proseAfterAlpha).toHaveLength(1)
          expect(catAfterAlpha).toHaveLength(1)

          const callsAfterAlpha = yield* Ref.get(calls)
          yield* sliceLoop("--under", "src/alpha")
          const callsAfterAlphaRepeat = yield* Ref.get(calls)
          expect(callsAfterAlphaRepeat).toBe(callsAfterAlpha)

          yield* git("add", "--all")
          yield* git("commit", "-qm", "land alpha slice review")

          yield* Ref.set(seenTargets, [])
          yield* sliceLoop()
          const seenAfterBeta = yield* Ref.get(seenTargets)
          expect(seenAfterBeta).toEqual([sliceBeta, sliceBeta])
          const betaAfterBeta = yield* repo.text(repo.join(repo.root, sliceBeta))
          expect(betaAfterBeta).toContain("@category converting")

          const staleAfterBeta = yield* stalePackage({ pkg, seed: false, write: false, reviewed: [] }).pipe(
            Effect.provideContext(read)
          )
          expect(staleAfterBeta.candidates).toEqual([])

          const proseBetaJson = yield* repo.text(
            repo.join(repo.root, "packages/sliced/ledgers/docs-prose-reviewed.json")
          )
          const proseAfterBeta = yield* decodeHashes(proseBetaJson)
          const catBetaJson = yield* repo.text(
            repo.join(repo.root, "packages/sliced/ledgers/docs-categories-reviewed.json")
          )
          const catAfterBeta = yield* decodeHashes(catBetaJson)
          expect(proseAfterBeta).toEqual(expect.arrayContaining([...proseAfterAlpha]))
          expect(catAfterBeta).toEqual(expect.arrayContaining([...catAfterAlpha]))
          expect(proseAfterBeta).toHaveLength(2)
          expect(catAfterBeta).toHaveLength(2)

          const callsAfterBeta = yield* Ref.get(calls)
          yield* sliceLoop()
          const callsAfterBetaRepeat = yield* Ref.get(calls)
          expect(callsAfterBetaRepeat).toBe(callsAfterBeta)
        })
      )
    },
    60_000
  )
})
