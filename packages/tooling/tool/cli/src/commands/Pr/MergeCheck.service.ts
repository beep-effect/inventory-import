/**
 * What the merge gate checks on the workstation: the commit `origin/main` names after a fetch, and, where `main` has no
 * merge queue to check it, a pull request's head merged with that `main` in a scratch worktree
 * (`.claude/worktrees/pr-merge-<n>`), where `check changed` runs every task the difference from the `main` its run
 * tested reaches, both sides, two tasks at a time as CI does.
 *
 * **Details**
 *
 * The one thing not to break: the scratch worktree is removed however the check ends, and nothing of it is pushed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { RecheckOutcome } from "./PrMerge.schema.ts"
import type { PrNumber } from "./Provenance.schema.ts"

/**
 * What the merge gate checks on the workstation.
 *
 * @category services
 */
export interface MergeCheckShape {
  /** Fetches `main` and answers the commit `origin/main` names. */
  readonly mainNow: Effect.Effect<string, RepoError>
  /**
   * Merges `head` into `to` in a scratch worktree and runs `check changed` there, counted from `from` (the `main` the
   * pull request's run tested) or, when the run names none, from where `head` and `to` meet.
   */
  readonly recheck: (recheck: {
    readonly number: PrNumber
    readonly head: string
    readonly from: O.Option<string>
    readonly to: string
  }) => Effect.Effect<RecheckOutcome, RepoError>
}

/**
 * What the merge gate checks on the workstation.
 *
 * @category services
 */
export class MergeCheck extends Context.Service<MergeCheck, MergeCheckShape>()($I.id("MergeCheck")) {}

/**
 * The real workstation: git and bun from the repository's root, the check's output shown as it runs.
 *
 * @category layers
 */
export const MergeCheckLive: Layer.Layer<MergeCheck, never, Repo | ChildProcessSpawner.ChildProcessSpawner> =
  Layer.effect(
    MergeCheck,
    Effect.gen(function* () {
      const repo = yield* Repo
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

      /** git or bun, a non-zero exit a `RepoError` naming the step. */
      const must = Effect.fn("MergeCheck.must")(function* (call: {
        readonly step: string
        readonly tool: string
        readonly args: ReadonlyArray<string>
        readonly cwd: string
      }): Effect.fn.Return<string, RepoError> {
        const answer = yield* repo.run(call.tool, call.args, { cwd: call.cwd })
        if (answer.code !== 0)
          return yield* RepoError.make({
            path: call.tool,
            message: `${call.step} failed (${call.tool} exited ${answer.code}): ${Str.trim(answer.stderr)}`
          })
        return Str.trim(answer.stdout)
      })

      const mainNow: MergeCheckShape["mainNow"] = Effect.gen(function* () {
        yield* must({
          step: "Fetching main",
          tool: "git",
          args: ["fetch", "--quiet", "origin", "main"],
          cwd: repo.root
        })
        return yield* must({
          step: "Reading origin/main",
          tool: "git",
          args: ["rev-parse", "--verify", "origin/main^{commit}"],
          cwd: repo.root
        })
      }).pipe(Effect.withSpan("MergeCheck.mainNow"))

      /** The check's exit code, its output shown as it runs. */
      const checked = Effect.fn("MergeCheck.checked")(function* (run: {
        readonly dir: string
        readonly base: string
      }): Effect.fn.Return<number, RepoError> {
        return yield* Effect.scoped(
          spawner
            .spawn(
              ChildProcess.make(
                "bun",
                ["run", "beep", "check", "changed", "--stage", "reached", "--base", run.base, "--", "--concurrency=2"],
                { cwd: run.dir, stdin: "ignore", stdout: "inherit", stderr: "inherit", extendEnv: true }
              )
            )
            .pipe(
              Effect.flatMap((handle) => handle.exitCode),
              Effect.mapBoth({
                onSuccess: Number,
                onFailure: (cause) =>
                  RepoError.make({ path: "bun", message: `The check could not be run: ${Formatter.format(cause)}` })
              })
            )
        )
      })

      const recheck: MergeCheckShape["recheck"] = Effect.fn("MergeCheck.recheck")(function* (request: {
        readonly number: PrNumber
        readonly head: string
        readonly from: O.Option<string>
        readonly to: string
      }): Effect.fn.Return<RecheckOutcome, RepoError> {
        const dir = repo.join(repo.root, ".claude", "worktrees", `pr-merge-${request.number}`)
        const git = (call: { readonly step: string; readonly args: ReadonlyArray<string>; readonly cwd: string }) =>
          must({ ...call, tool: "git" })
        yield* git({
          step: "Fetching the pull request's head",
          args: ["fetch", "--quiet", "origin", `pull/${request.number}/head`],
          cwd: repo.root
        })
        // A scratch worktree of an earlier gate that did not end is this gate's own, and goes first.
        if (yield* repo.exists(dir))
          yield* git({
            step: "Removing an earlier scratch worktree",
            args: ["worktree", "remove", "--force", dir],
            cwd: repo.root
          })
        const base = yield* O.match(request.from, {
          onNone: () =>
            git({
              step: "Finding where the head and main meet",
              args: ["merge-base", request.head, request.to],
              cwd: repo.root
            }),
          onSome: Effect.succeed
        })
        const outcome = Effect.gen(function* () {
          yield* git({
            step: "Making the scratch worktree",
            args: ["worktree", "add", "--detach", dir, request.to],
            cwd: repo.root
          })
          const merged = yield* repo.run(
            "git",
            ["-c", "commit.gpgsign=false", "merge", "--no-ff", "--no-edit", request.head],
            { cwd: dir }
          )
          if (merged.code !== 0) {
            const files = yield* git({
              step: "Listing the conflicts",
              args: ["diff", "--name-only", "--diff-filter=U"],
              cwd: dir
            })
            return RecheckOutcome.cases.Conflict.make({ files: A.filter(Str.split("\n")(files), Str.isNonEmpty) })
          }
          yield* must({
            step: "Installing on the merged tree",
            tool: "bun",
            args: ["install", "--frozen-lockfile"],
            cwd: dir
          })
          yield* Console.log(
            `pr merge: checking #${request.number} merged with main, every task the change since ${Str.slice(0, 8)(base)} reaches`
          )
          const code = yield* checked({ dir, base })
          return code === 0 ? RecheckOutcome.cases.Passed.make({}) : RecheckOutcome.cases.Red.make({ code })
        })
        return yield* outcome.pipe(
          Effect.ensuring(
            repo.run("git", ["worktree", "remove", "--force", dir], { cwd: repo.root }).pipe(
              Effect.ignore({
                log: "Warn",
                message: `The scratch worktree ${diagnosticPath({ text: dir, file: dir })} was not removed: remove it by hand`
              })
            )
          )
        )
      })

      return MergeCheck.of({ mainNow, recheck })
    })
  )
