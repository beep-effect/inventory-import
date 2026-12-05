/**
 * Removes the ignored outputs of this checkout's builds, checks and workspace install.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries } from "../../Text.schema.ts"

const outputs = ["dist", "dist-ssr", ".turbo", "node_modules", ".data/docs"]
const workspaceOutputs = [...outputs, "test/doc-examples", "test/Encoded.types.test.ts"]

const git = Effect.fn("Purge.git")(function* (args: ReadonlyArray<string>): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", args)
  if (answer.code !== 0) return yield* RepoError.make({ path: repo.root, message: answer.stderr })
  return answer.stdout
})

const purge = Effect.fn("Purge.run")(function* ({
  lock
}: {
  readonly lock: boolean
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const manifest = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
  const patterns = manifest.workspaces.pipe(
    O.getOrElse(() => []),
    A.map((glob) => `:(glob)${glob}/package.json`)
  )
  const manifests = A.isReadonlyArrayNonEmpty(patterns)
    ? yield* git(["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...patterns]).pipe(
        Effect.flatMap(readEntries)
      )
    : []
  const targets = [
    ...outputs,
    "apps/taxonomy/.generated",
    ...A.flatMap(manifests, (file) => A.map(workspaceOutputs, (name) => repo.join(repo.dirname(file), name)))
  ]
  // Git protects tracked files and nested repositories and does not follow a symlink into another checkout.
  const removed = yield* git(["clean", "-fdX", "--", ...A.map(targets, (name) => `:(literal)${name}`)])
  if (lock) {
    const fs = yield* FileSystem.FileSystem
    const file = repo.join(repo.root, "bun.lock")
    yield* fs
      .remove(file, { force: true })
      .pipe(
        Effect.mapError((cause) =>
          RepoError.make({ path: file, message: `Could not remove bun.lock: ${cause.message}` })
        )
      )
  }
  if (Str.isNonEmpty(removed)) yield* Console.log(Str.trimEnd(removed))
  yield* Console.log("Purge complete. Run bun install to restore dependencies.")
})

/**
 * Remove this checkout's ignored build outputs, generated tests, caches and installed dependencies.
 *
 * @category programs
 */
export const purgeCommand = Command.make(
  "purge",
  {
    lock: Flag.Boolean("lock").pipe(
      Flag.withDefault(false),
      Flag.withAlias("l"),
      Flag.withDescription("Also remove the root bun.lock")
    )
  },
  purge
).pipe(
  Command.withShortDescription("Remove build outputs, caches and installed dependencies from this checkout"),
  Command.withDescription(
    "Remove ignored dist and dist-ssr builds, Turbo caches, installed node_modules, documentation models, generated workspace tests and the taxonomy app’s generated data. Keeps local databases, environment files outside build outputs, and bun.lock. Pass --lock to remove bun.lock too. Run bun install to restore dependencies."
  ),
  examples([
    { does: "Clean this checkout and keep its locked dependency versions" },
    { words: "--lock", does: "Also remove bun.lock so the next install resolves new versions" }
  ])
)
