/**
 * The repository read once, for the laws that run together in one process (`bun run beep check ledger-laws`,
 * goals/check-footprint, step 9): the same `Repo` contract, with each read that cannot change during a check made at
 * most once and shared by every law that asks for it. A file's text, whether a path exists, a folder's files and
 * tree, the workspaces, and git's list of the files it would commit are each read once; everything else (a write, a
 * tool other than that list, a ledger compared with main) goes to the repository as it would. Each file's text is
 * kept for the run, which is a few tens of megabytes for this tree; a file's syntax tree is not, since every law
 * holding every tree at once would cost the memory this goal bounds.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cache from "effect/Cache"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { RepoShape, RunOptions } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"

/** What separates a call's words in its key: no word of a git listing holds it. */
const wordBreak = "\u0000"

/** Whether a tool call is git listing the files, with no options: the one tool answer that is read once. */
const isListing = (call: { readonly command: string; readonly args: ReadonlyArray<string> }): boolean =>
  call.command === "git" && A.contains(A.take(call.args, 1), "ls-files")

/**
 * `Repo` read once: provided over the repository it reads, for one run of the ledger laws.
 *
 * @category layers
 */
export const readOnce: Layer.Layer<Repo, never, Repo> = Layer.effect(
  Repo,
  Effect.gen(function* () {
    const repo = yield* Repo
    const everything = Number.POSITIVE_INFINITY
    const texts = yield* Cache.make({ lookup: (path: string) => repo.text(path), capacity: everything })
    const present = yield* Cache.make({ lookup: (path: string) => repo.exists(path), capacity: everything })
    const folders = yield* Cache.make({ lookup: (dir: string) => repo.files(dir), capacity: everything })
    const trees = yield* Cache.make({ lookup: (dir: string) => repo.tree(dir), capacity: everything })
    const listings = yield* Cache.make({
      lookup: (key: string) => repo.run("git", Str.split(wordBreak)(key)),
      capacity: everything
    })
    const workspaces = yield* Effect.cached(repo.workspaces)
    // A call with options (a folder, standard input, variables) is never a plain listing: it goes to git as it was.
    const run: RepoShape["run"] = dual(
      (args) => P.isString(args[0]),
      (self: string, args: ReadonlyArray<string>, ...options: ReadonlyArray<RunOptions>) =>
        A.match(options, {
          onEmpty: () =>
            isListing({ command: self, args }) ? Cache.get(listings, A.join(args, wordBreak)) : repo.run(self, args),
          onNonEmpty: ([given]) => repo.run(self, args, given)
        })
    )
    const text: RepoShape["text"] = (path) => Cache.get(texts, path)
    const exists: RepoShape["exists"] = (path) => Cache.get(present, path)
    const files: RepoShape["files"] = (dir) => Cache.get(folders, dir)
    const tree: RepoShape["tree"] = (dir) => Cache.get(trees, dir)
    const {
      root,
      cwd,
      join,
      relative,
      dirname,
      resolve,
      bytes,
      write,
      writeBytes,
      remove,
      normalize,
      json,
      entries,
      sha256
    } = repo
    return Repo.of({
      root,
      cwd,
      join,
      relative,
      dirname,
      resolve,
      exists,
      text,
      bytes,
      write,
      writeBytes,
      remove,
      normalize,
      json,
      entries,
      tree,
      files,
      workspaces,
      sha256,
      run
    })
  })
)
