/**
 * The digest that names a version of the edit hook, over every source file the hook runs. The files are found by
 * following the imports from its programs, so a file the hook starts to import is counted without being listed.
 *
 * **Gotchas**
 *
 * The installed packages (Effect, the parser), git, oxfmt, the runtime and the command that starts the program are
 * not counted.
 *
 * @packageDocumentation
 */

import { createRequire } from "node:module"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"

/** The programs of the hook, from its folder: its own, and the server that answers its type questions. */
const programs = ["EditOnce.task.ts", "../Check/TypeServer.command.ts"]

// An import or export with a path, unless it is for types alone, at the start of a line; or an import made while running.
const importing =
  /^(?:import|export)\s+(?!type\s)(?:[\w$*{},\s]*?\sfrom\s+)?"([^"\n]+)"|^(?!\s*(?:\*|\/\/)).*?(?<!typeof )\bimport\("([^"\n]+)"\)/gm

/** Whether a module is a file of this repository: one beside the file that loads it, or one of a workspace package. */
const isOurs = P.or(Str.startsWith("."), Str.startsWith("@beep/"))

/**
 * The modules of this repository a source file loads, as it writes them, in order; the types it imports are not
 * loaded.
 *
 * @category getters
 */
export const loadedBy = (source: string): ReadonlyArray<string> =>
  A.filterMap(
    A.fromIterable(Str.matchAll(importing)(source)),
    Filter.fromPredicateOption(([, fixed, running]: RegExpMatchArray) =>
      O.filter(O.fromUndefinedOr(fixed ?? running), isOurs)
    )
  )

/** The files of this repository that a file loads, absolute. */
const filesLoadedBy = Effect.fnUntraced(function* (at: {
  readonly file: string
  readonly source: string
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  return yield* Effect.forEach(
    loadedBy(at.source),
    (path) =>
      Str.startsWith(".")(path)
        ? Effect.succeed(repo.resolve(repo.dirname(at.file), path))
        : Effect.try({
            try: () => createRequire(at.file).resolve(path),
            catch: () => RepoError.make({ path: at.file, message: `${path} could not be resolved` })
          }),
    { concurrency: 1 }
  )
})

interface Following {
  readonly seen: HashMap.HashMap<string, string>
  readonly files: ReadonlyArray<string>
}

/** The files seen, with those given and every file they load in turn, each read once. */
const followed: (at: Following) => Effect.Effect<Following["seen"], RepoError, Repo> = Effect.fnUntraced(function* ({
  seen,
  files
}: Following): Effect.fn.Return<Following["seen"], RepoError, Repo> {
  const repo = yield* Repo
  const fresh = A.filter(A.dedupe(files), (file) => !HashMap.has(seen, file))
  if (A.isReadonlyArrayEmpty(fresh)) return seen
  const read = yield* Effect.forEach(fresh, (file) => Effect.map(repo.text(file), (source) => ({ file, source })), {
    concurrency: 16
  })
  const next = yield* Effect.forEach(read, filesLoadedBy, { concurrency: 1 })
  const all = HashMap.setMany(
    seen,
    A.map(read, ({ file, source }) => [file, source] as const)
  )
  return yield* followed({ seen: all, files: A.flatten(next) })
})

/**
 * Every source file the hook runs, its path from the root with its text, sorted by path. The repository in context
 * must have been started in the hook's folder.
 *
 * @category programs
 */
export const hookSources = Effect.fn("HookDigest.hookSources")(function* (): Effect.fn.Return<
  ReadonlyArray<readonly [string, string]>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const found = yield* followed({ seen: HashMap.empty(), files: A.map(programs, (file) => repo.resolve(file)) })
  return found.pipe(
    HashMap.toEntries,
    A.map(([file, source]) => [repo.relative(file, repo.root), source] as const),
    A.sortWith(([file]) => file, Order.String)
  )
})

/**
 * The digest of the texts of {@link hookSources}: it changes when any file the hook runs changes, joins or leaves.
 *
 * **Details**
 *
 * The paths are left out, so two checkouts that run the same code have one digest wherever they are. An installed
 * workspace package can lie outside the checkout, and its path from the root then differs between them.
 *
 * @category programs
 */
export const hookDigest = Effect.fn("HookDigest.hookDigest")(function* (): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const sources = yield* hookSources()
  const texts = A.sort(
    A.map(sources, ([, source]) => source),
    Order.String
  )
  return yield* repo.sha256(new TextEncoder().encode(A.join(texts, "\0")))
})
