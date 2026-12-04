/**
 * Publishes a package's checked documentation changes on its own branch.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { GitHub } from "../Pr/GitHub.service.ts"
import type { PrOutcome } from "../Pr/Pr.task.ts"
import { openPr, openRequest } from "../Pr/Pr.task.ts"
import type { SessionSources } from "../Pr/SessionSources.service.ts"

const checked = Effect.fn("Docs.loopProcess")(function* (call: {
  readonly command: string
  readonly args: ReadonlyArray<string>
  readonly env?: Readonly<Record<string, string>>
}): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run(call.command, call.args, call.env === undefined ? undefined : { env: call.env })
  if (answer.code !== 0)
    return yield* RepoError.make({
      path: call.command,
      message: Str.trim(answer.stderr || answer.stdout || `Command exited ${answer.code}`)
    })
  return answer.stdout
})
const git = (args: ReadonlyArray<string>) => checked({ command: "git", args })
const head = git(["rev-parse", "--verify", "HEAD"]).pipe(Effect.map(Str.trim))

/**
 * Checks that review starts from a clean copy of the local main tracking ref.
 *
 * @category programs
 */
export const docLoopBase = Effect.fn("Docs.loopBase")(function* (): Effect.fn.Return<string, RepoError, Repo> {
  const state = yield* git(["status", "--porcelain=v1", "--untracked-files=all"])
  if (Str.isNonEmpty(state))
    return yield* RepoError.make({ path: "docs loop", message: "Start the loop in a clean dedicated checkout" })
  const current = yield* head
  const base = yield* git(["rev-parse", "--verify", "refs/remotes/origin/main"]).pipe(Effect.map(Str.trim))
  if (current !== base)
    return yield* RepoError.make({ path: "docs loop", message: "Start the package review at origin/main" })
  return current
})

/**
 * Starts a branch on the exact tree reviewed before any calculated changes are written.
 *
 * @category programs
 */
export const startDocLoopBranch = Effect.fn("Docs.startLoopBranch")(function* (input: {
  readonly dir: string
  readonly base: string
}): Effect.fn.Return<string, RepoError, Repo> {
  const current = yield* docLoopBase()
  if (current !== input.base)
    return yield* RepoError.make({ path: input.dir, message: "Main changed during the documentation review" })
  const part = Str.replace(/[^a-z0-9]+/gi, "-")(input.dir)
  const branch = `docs/loop-${part}-${Str.slice(0, 12)(input.base)}`
  yield* git(["switch", "--create", branch, input.base])
  return branch
})

const changedFiles = Effect.fn("Docs.loopChangedFiles")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const tracked = yield* git(["diff", "--name-only", "--no-renames", "-z", "HEAD", "--"])
  const untracked = yield* git(["ls-files", "--others", "--exclude-standard", "-z", "--"])
  return A.dedupe(A.filter(Str.split("\0")(tracked + untracked), Str.isNonEmpty))
})

/**
 * Checks, commits and publishes one normal pull request. The changed paths must exactly match the prepared plan.
 *
 * @category programs
 */
export const publishDocLoop = Effect.fn("Docs.publishLoop")(function* (input: {
  readonly branch: string
  readonly base: string
  readonly files: ReadonlyArray<string>
  readonly title: string
  readonly body: string
}): Effect.fn.Return<PrOutcome, RepoError, Repo | FileSystem.FileSystem | GitHub | SessionSources> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const refuse = (message: string) => RepoError.make({ path: input.branch, message })
  if (!Str.startsWith("docs/loop-")(input.branch))
    return yield* refuse("Package reviews publish only their documentation branch")
  const prepared = yield* Effect.forEach(
    input.files,
    Effect.fnUntraced(function* (file): Effect.fn.Return<
      { readonly file: string; readonly content: string },
      RepoError
    > {
      const content = yield* repo.text(repo.join(repo.root, file))
      return { file, content }
    }),
    { concurrency: 8 }
  )
  const checkScope = Effect.gen(function* () {
    const current = yield* head
    const branch = yield* git(["symbolic-ref", "--short", "HEAD"]).pipe(Effect.map(Str.trim))
    const files = yield* changedFiles()
    const staged = yield* git(["diff", "--cached", "--name-only", "-z", "--"])
    if (current !== input.base || branch !== input.branch || Str.isNonEmpty(staged))
      return yield* refuse("The branch, head or index changed during preparation")
    if (files.length !== input.files.length || A.some(files, (file) => !A.contains(input.files, file)))
      return yield* refuse("Changed files do not match the package review plan")
  })
  yield* checkScope
  const checkedChanges = yield* checked({ command: "bun", args: ["run", "check:changed"] })
  yield* Console.log(checkedChanges)
  yield* checkScope
  const hook = yield* git(["hook", "list", "pre-push"]).pipe(Effect.map(Str.trim))
  if (Str.isEmpty(hook)) return yield* refuse("Install the pre-push publication hook with bun install")
  yield* git(["--literal-pathspecs", "add", "--", ...input.files])
  yield* git(["--literal-pathspecs", "commit", "--only", "-m", input.title, "--", ...input.files])
  const commit = yield* head
  const committed = yield* git(["diff", "--name-only", "--no-renames", "-z", input.base, commit, "--"])
  const committedFiles = A.filter(Str.split("\0")(committed), Str.isNonEmpty)
  if (committedFiles.length !== input.files.length || A.some(committedFiles, (file) => !A.contains(input.files, file)))
    return yield* refuse("The new commit does not match the package review paths")
  yield* Effect.forEach(
    prepared,
    Effect.fnUntraced(function* ({ file, content }): Effect.fn.Return<void, RepoError, Repo> {
      const written = yield* git(["show", `${commit}:${file}`])
      if (written !== content) return yield* refuse(`The new commit has unexpected content in ${file}`)
    }),
    { concurrency: 8, discard: true }
  )
  const branch = yield* git(["symbolic-ref", "--short", "HEAD"]).pipe(Effect.map(Str.trim))
  if (branch !== input.branch) return yield* refuse("The checked-out branch changed before publication")
  yield* checked({
    command: "git",
    args: ["push", "--set-upstream", "origin", `${commit}:refs/heads/${input.branch}`],
    env: { LEFTHOOK: "1" }
  })
  const current = yield* head
  if (current !== commit) return yield* refuse("The branch head changed during publication")
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const tmp = yield* fs.makeTempFileScoped({ prefix: "beep-doc-loop-" })
      yield* repo.write(tmp, input.body)
      return yield* openPr(
        openRequest({
          title: O.some(input.title),
          bodyFile: O.some(tmp),
          base: "main",
          draft: false,
          sweep: false,
          revert: false
        })
      )
    })
  ).pipe(Effect.mapError((error) => (error._tag === "RepoError" ? error : refuse(error.message))))
})
