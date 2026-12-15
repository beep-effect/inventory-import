/**
 * Read the comparison commit with the running checker. The detached tree supplies its
 * own package manifests, module paths and workspace links. No saved inventory is trusted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { CheckFailed } from "../../Cli.errors.ts"
import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { emit, err } from "../../Report.schema.ts"
import { newCompanionGaps } from "./DocCompanionLinks.rules.ts"
import { checkCompanions, reportCompanions } from "./DocCompanionLinks.task.ts"
import { comparedBase } from "./internal/ledger.ts"

type Inputs = Repo | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
type Scan = Effect.Success<ReturnType<typeof checkCompanions>>

const unavailable = (message: string) => RepoError.make({ path: "doc-links", message })

const baseCommit = Effect.fn("DocLaw.companionBase")(function* (): Effect.fn.Return<string, RepoError, Repo> {
  const found = yield* comparedBase("doc-links")
  if (Result.isFailure(found)) return yield* unavailable(found.failure)
  if (O.isNone(found.success)) return yield* unavailable("No common commit with main for the companion comparison.")
  return found.success.value
})

const readBase = Effect.fn("DocLaw.readCompanionBase")(function* (
  cwd: string
): Effect.fn.Return<Scan, RepoError, Inputs> {
  const repo = yield* Repo
  if (yield* repo.exists(repo.join(cwd, "bun.lock"))) {
    const install = yield* repo.run("bun", ["install", "--frozen-lockfile", "--ignore-scripts"], { cwd })
    if (install.code !== 0) return yield* unavailable(`Cannot prepare companion base dependencies. ${install.stderr}`)
  }
  const services = Repo.layer({ cwd }).pipe(Layer.provide(Digest.layerWebCrypto))
  const work = checkCompanions(O.none())
  return yield* services.pipe(
    Layer.build,
    Effect.flatMap((context) => Effect.provideContext(work, context)),
    Effect.scoped
  )
})

/**
 * Compare against the same Git ancestor as the repository laws. Allocate a separate
 * checkout per invocation and release it on success, failure or interruption.
 *
 * @category programs
 */
const baseCompanions = Effect.fn("DocLaw.baseCompanions")(function* (): Effect.fn.Return<
  Scan,
  RepoError,
  Inputs | Scope.Scope
> {
  const commit = yield* baseCommit()
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const home = repo.join(repo.root, ".claude", "worktrees")
  yield* fs.makeDirectory(home, { recursive: true }).pipe(Effect.mapError(RepoError.fromPathError(home)))
  const directory = yield* fs
    .makeTempDirectoryScoped({ directory: home, prefix: "doc-links-" })
    .pipe(Effect.mapError(() => unavailable("Cannot allocate the companion comparison directory.")))
  const tree = repo.join(directory, "base")
  const create = repo.run("git", [
    "-c",
    "core.hooksPath=/dev/null",
    "worktree",
    "add",
    "--quiet",
    "--detach",
    tree,
    commit
  ])
  return yield* Effect.acquireUseRelease(
    create,
    Effect.fnUntraced(function* (answer): Effect.fn.Return<Scan, RepoError, Inputs> {
      if (answer.code !== 0) return yield* unavailable(`Cannot check out companion base ${commit}. ${answer.stderr}`)
      return yield* readBase(tree)
    }),
    () =>
      repo.run("git", ["worktree", "remove", "--force", tree]).pipe(
        Effect.flatMap((answer) => (answer.code === 0 ? Effect.void : Console.warn(answer.stderr))),
        Effect.ignore({ log: "Warn", message: "Could not remove the companion comparison worktree." })
      )
  )
}, Effect.scoped)

/**
 * Reject new missing directions even when another direction was repaired. A failed
 * read or an ambiguous endpoint cannot establish a baseline or a passing result.
 *
 * @category programs
 */
export const workspaceCompanions = Effect.fn("DocLaw.workspaceCompanions")(function* (
  list: boolean
): Effect.fn.Return<void, CheckFailed | RepoError, Inputs> {
  const base = yield* baseCompanions()
  const proposed = yield* reportCompanions({ changed: O.none(), list })
  if (A.isReadonlyArrayNonEmpty(base.deferred) || A.isReadonlyArrayNonEmpty(proposed.deferred)) {
    return yield* unavailable("Cannot compare companion directions with missing or ambiguous endpoint records.")
  }
  const added = newCompanionGaps({ base: base.missing, proposed: proposed.missing })
  yield* emit((gap: Scan["missing"][number]) =>
    err(`${gap.file}:${gap.offset} ${gap.code} ${gap.direction} ${gap.message}`)
  )(added)
})
