/**
 * `deps lockfile --staged`: the pre-commit hook brings bun.lock along with a staged package.json, so a commit that
 * changes what a package asks for also carries the lockfile, and a `bun install` after pulling it changes nothing.
 *
 * **Details**
 *
 * - **Only when it matters.** It runs when a package.json, bun.lock or bunfig.toml is staged, and skips a merge being
 *   committed, as `lint fix --staged` does.
 * - **The lockfile only.** `bun install --lockfile-only` rewrites bun.lock from the package.json files in the working
 *   tree and installs nothing (about 20 ms when bun.lock is current). A changed bun.lock is added to the commit.
 * - **Never in the way.** A bun.lock with unstaged changes of its own is named and left alone, and a resolve bun cannot
 *   finish is printed: neither fails the commit. Hosted CI's `lockfile:check` stays the check.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out, render } from "../../Report.schema.ts"
import { readEntries } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * Whether a staged path changes what bun writes to bun.lock: a package.json anywhere, bun.lock or bunfig.toml.
 *
 * @category predicates
 */
export const resolvesLockfile = (path: string): boolean =>
  path === "bun.lock" || path === "bunfig.toml" || path === "package.json" || Str.endsWith("/package.json")(path)

/**
 * What the pre-commit hook did with bun.lock
 *
 * **Details**
 *
 * What `deps lockfile --staged` did: nothing to do, bun.lock already current, bun.lock added to the commit, bun.lock
 * left alone, or bun could not resolve.
 *
 * @category models
 */
export const LockfileStagedFinding = S.TaggedUnion({
  Merging: {},
  Untouched: {},
  Current: {},
  Added: {},
  LeftAlone: {},
  Unresolved: {
    output: S.String.pipe(S.annotateKey({ description: "What bun said, its last lines" }))
  }
}).pipe(
  $I.annotate("LockfileStagedFinding", { description: "What the pre-commit hook did with bun.lock" }),
  withStatics((schema) => ({
    /**
     * What `deps lockfile --staged` prints for a finding.
     *
     * @category rendering
     */
    stagedSentence: schema.match({
      Merging: () => out("lockfile --staged: a merge is being committed; bun.lock left as it is"),
      Untouched: () => out("lockfile --staged: no package.json, bun.lock or bunfig.toml staged; nothing to do"),
      Current: () => out("lockfile --staged: bun.lock already holds what the package.json files ask for"),
      Added: () => out("lockfile --staged: bun.lock brought up to the package.json files and added to the commit"),
      LeftAlone: () =>
        out(
          "lockfile --staged: bun.lock has unstaged changes of its own; left as it is. Run `bun install` and stage bun.lock."
        ),
      Unresolved: ({ output }) =>
        err(
          `lockfile --staged: bun could not write the lockfile, so bun.lock may be behind; the commit goes ahead. Run \`bun install\` and commit bun.lock. bun said:\n${output}`
        )
    })
  }))
)

export type LockfileStagedFinding = typeof LockfileStagedFinding.Type
export declare namespace LockfileStagedFinding {
  /**
   * The encoded form accepted by the `LockfileStagedFinding` schema.
   *
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Merging" }
    | { readonly _tag: "Untouched" }
    | { readonly _tag: "Current" }
    | { readonly _tag: "Added" }
    | { readonly _tag: "LeftAlone" }
    | { readonly _tag: "Unresolved"; readonly output: string }
}

/** The paths a git command lists with `-z`, or a `RepoError` naming what git said. */
const gitPaths = Effect.fn("DepsLockfileStaged.gitPaths")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["--literal-pathspecs", ...args])
  if (answer.code !== 0)
    return yield* RepoError.make({ path: "git", message: `git ${A.join(args, " ")} failed: ${answer.stderr}` })
  return yield* readEntries(answer.stdout)
})

/**
 * Brings bun.lock along with the staged package.json files and adds it to the commit.
 *
 * @category programs
 */
export const depsLockfileStaged = Effect.fn("DepsLockfile.staged")(function* (): Effect.fn.Return<
  LockfileStagedFinding,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const merging = yield* repo.run("git", ["rev-parse", "-q", "--verify", "MERGE_HEAD"])
  if (merging.code === 0) return LockfileStagedFinding.cases.Merging.make({})
  const staged = yield* gitPaths(["diff", "--cached", "--name-only", "-z", "--"])
  if (!A.some(staged, resolvesLockfile)) return LockfileStagedFinding.cases.Untouched.make({})
  const unstaged = yield* gitPaths(["diff", "--name-only", "-z", "--", "bun.lock"])
  if (A.isReadonlyArrayNonEmpty(unstaged)) return LockfileStagedFinding.cases.LeftAlone.make({})
  const answer = yield* repo.run("bun", ["install", "--lockfile-only"], { cwd: repo.root })
  if (answer.code !== 0) {
    const said = A.takeRight(Str.split(Str.trim(`${answer.stdout}\n${answer.stderr}`), "\n"), 12)
    return LockfileStagedFinding.cases.Unresolved.make({ output: A.join(said, "\n") })
  }
  const written = yield* gitPaths(["diff", "--name-only", "-z", "--", "bun.lock"])
  if (A.isReadonlyArrayEmpty(written)) return LockfileStagedFinding.cases.Current.make({})
  yield* gitPaths(["add", "--", "bun.lock"])
  return LockfileStagedFinding.cases.Added.make({})
})

/**
 * The pre-commit hook's run: prints what it did with bun.lock and never fails the commit.
 *
 * @category programs
 */
export const depsLockfileStagedHook = Effect.fn("DepsLockfile.stagedHook")(
  function* (): Effect.fn.Return<void, RepoError, Repo> {
    const finding = yield* depsLockfileStaged()
    const report = render(LockfileStagedFinding.stagedSentence)([finding])
    yield* Effect.forEach(
      report.lines,
      (line) => (line.to === "Out" ? Console.log(line.text) : Console.error(line.text)),
      { concurrency: 1, discard: true }
    )
  },
  Effect.catchTag("RepoError", (error) =>
    Console.error(
      `lockfile --staged: stopped: ${error.message}. The commit goes ahead; run \`bun install\` and stage bun.lock.`
    )
  )
)
