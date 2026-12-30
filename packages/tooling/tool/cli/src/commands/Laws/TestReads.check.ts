/**
 * A test's task names what its tests read outside their own workspace, or a change to such a file leaves the task out
 * of a pull request's plan and turbo replays an old pass. For every workspace's `test`, `test:slow`, `prove`, `verify`
 * and `fold` tasks (and their further sets, `test:second`), this starts from the tests each one runs, walks their
 * relative imports, and refuses every file git tracks that those files import or name outside the workspace and that
 * neither the task nor a task it waits for reads (`readsFile`, by the rules the plan itself chooses by).
 *
 * **Details**
 *
 * A package may export a file that lies in its `test` folder (a fixture, a twin), and its `transit`, which every task of
 * its dependants waits for, leaves that folder out. So every file a package exports from outside `src`, and what such a
 * file reads, is held to that package's own `transit`.
 *
 * What counts as naming a file is what `readPlaces` reads: a `new URL` on `import.meta.url`, an `import.meta.glob`, and
 * a path given with `import.meta.dirname`. A folder named stands for every tracked
 * file under it, so a test that names a whole workspace's folder and joins the rest later is refused until it names the
 * folder it reads.
 *
 * **Gotchas**
 *
 * It does not follow a path written from the repository's root or put together in another way, a folder that holds the
 * workspace itself (the root, named to start a process there), a folder that source code names (a stack names the app's
 * to build it there), what a started command reads (`bun run beep`), what a file imports by a package's name, or what a
 * vitest or vite config names. Which tests a task runs it reads from their endings, not from the vitest configuration.
 * It asks for turbo's global inputs too, though every task's hash holds them: to name one again costs nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cache from "effect/Cache"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { relativePathOf } from "../../Specifier.schema.ts"
import { CodeFile } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { plural } from "../../internal/reportFormatting.ts"
import { gitListed } from "../Alchemy/AlchemyCheck.check.ts"
import { profileFacts } from "../Check/CheckProfile.command.ts"
import type { ProfilePackage } from "../Check/CheckProfile.schema.ts"
import { readsFile } from "../Check/TaskInputs.schema.ts"
import { candidatesOf } from "./ModelInputs.check.ts"
import { readImports } from "./internal/importsCode.ts"
import { readPlaces } from "./internal/placesCode.ts"

/**
 * Every file the tests read outside their workspace is read by their task, or each place that is not
 *
 * **Details**
 *
 * What `laws test-reads` finds.
 *
 * @see {@link TestReadsFinding.Encoded} for the input alternatives including `Clean.Encoded` and `Unread.Encoded`
 * @category models
 */
export const TestReadsFinding = S.TaggedUnion({
  Clean: {
    tasks: S.Int.pipe(S.annotateKey({ description: "How many tasks were held" })),
    places: S.Int.pipe(S.annotateKey({ description: "How many places outside their workspace their tests read" }))
  },
  Refused: {},
  Unread: {
    task: S.String.pipe(S.annotateKey({ description: "The task that runs the tests, by turbo's id" })),
    by: S.String.pipe(S.annotateKey({ description: "The file that names or imports the place, from the root" })),
    place: S.String.pipe(S.annotateKey({ description: "The file or folder it reads, from the root" })),
    example: S.String.pipe(S.annotateKey({ description: "The first file of the place the task does not read" })),
    more: S.Int.pipe(S.annotateKey({ description: "How many further files of the place it does not read" }))
  }
}).pipe(
  $I.annotate("TestReadsFinding", {
    description: "Every file the tests read outside their workspace is read by their task, or each place that is not"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    testReadsSentence: schema.match({
      Clean: ({ places, tasks }) =>
        out(
          `test-reads:check OK  ${plural(tasks, "task reads", "tasks read")} each of the ${plural(places, "place", "places")} their tests name in another workspace, or their package exports from outside its source`
        ),
      Refused: () =>
        err(
          "test-reads:check FAIL  a test reads a file its task does not, or a package exports one its transit does not, so a change to that file would leave a test out or replay an old pass:"
        ),
      Unread: ({ by, example, more, place, task }) =>
        err(
          `  ${by} names ${place}, but ${task} does not read ${example}${more === 0 ? "" : ` and ${plural(more, "more file", "more files")} there`}: add "$TURBO_ROOT$/${place === example ? place : `${place}/**`}" to the task's inputs (its workspace's turbo.json, or "${task}" in the root's), or, when less than that is read, name what is`
        )
    })
  }))
)

export type TestReadsFinding = typeof TestReadsFinding.Type

export declare namespace TestReadsFinding {
  /**
   * Narrows `TestReadsFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<TestReadsFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `TestReadsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `TestReadsFinding` in its serialized form, with `tasks`, `places`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
      readonly tasks: number
      readonly places: number
    }
  }
  /**
   * Narrows `TestReadsFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<TestReadsFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `TestReadsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `TestReadsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `TestReadsFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<TestReadsFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `TestReadsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `TestReadsFinding` in its serialized form, with fields such as `task`, `by`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly task: string
      readonly by: string
      readonly place: string
      readonly example: string
      readonly more: number
    }
  }
  /**
   * The encoded form accepted by the `TestReadsFinding` schema.
   *
   * @see {@link TestReadsFinding} for the schema that distinguishes the cases including `Clean.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded = Clean.Encoded | Refused.Encoded | Unread.Encoded
}

const testFile = /\.test\.tsx?$/u

const scriptIn = (pattern: RegExp) => (script: string) => pattern.test(script)

/**
 * The endings a workspace may give to scripts of their own, and those scripts. Where it has none of them, such a test
 * is run with every other, as the drivers' live tests are.
 */
const apart: ReadonlyArray<{
  readonly runs: (file: string) => boolean
  readonly scripts: (script: string) => boolean
}> = [
  { runs: (file) => /\.(?:slow|int)\.test\./u.test(file), scripts: scriptIn(/^test:slow(?::|$)/u) },
  { runs: Str.includes(".prove.test."), scripts: scriptIn(/^prove$/u) },
  { runs: Str.includes(".verify.test."), scripts: scriptIn(/^verify$/u) },
  { runs: Str.includes(".explore.test."), scripts: scriptIn(/^explore$/u) },
  { runs: Str.includes(".fold.test."), scripts: scriptIn(/^fold(?::|$)/u) },
  { runs: Str.includes(".live.test."), scripts: scriptIn(/^test:live$/u) },
  { runs: Str.includes(".hosted.test."), scripts: scriptIn(/^test:reference$/u) }
]

/** The scripts that run every other test. */
const isFast = scriptIn(/^test(?::(?:second|third))?$/u)

/** The scripts of a workspace that run one of its tests. */
const runnersOf =
  (scripts: ReadonlyArray<string>) =>
  (file: string): ReadonlyArray<string> =>
    A.findFirst(apart, ({ runs }) => runs(file)).pipe(
      O.map((kind) => A.filter(scripts, kind.scripts)),
      O.filter((own) => A.isReadonlyArrayNonEmpty(own)),
      O.getOrElse(() => A.filter(scripts, isFast))
    )

/** The files and folders an export map names, from the package's folder: a pattern stands for the folder before it. */
const exportedPaths = (target: unknown): ReadonlyArray<string> => {
  if (P.isString(target)) return [Str.replace(/^\.\/|\/[^/]*\*.*$/gu, "")(target)]
  return P.isObject(target) ? A.flatMap(R.values(target), exportedPaths) : []
}

const isUnder = (input: { readonly dir: string; readonly path: string }): boolean =>
  Str.startsWith(`${input.dir}/`)(input.path)

/** A file or folder one file reads, by its path from the root, and the file that names or imports it. */
interface Place {
  readonly by: string
  readonly place: string
}

/** What a file reads by a path of its own: the files it imports, and the places it names. */
interface FileReads {
  readonly imports: ReadonlyArray<string>
  readonly names: ReadonlyArray<string>
}

interface Walked {
  readonly seen: HashSet.HashSet<string>
  readonly places: ReadonlyArray<Place>
}

/**
 * Holds each test task to the files its tests read outside their workspace.
 *
 * @category programs
 */
export const testReads = Effect.fn("TestReads.testReads")(function* (): Effect.fn.Return<
  ReadonlyArray<TestReadsFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const { packages, taskSpecs } = yield* profileFacts()
  const tracked = yield* gitListed([])
  const isTracked = HashSet.fromIterable(tracked)
  const filesAt = (place: string): ReadonlyArray<string> =>
    HashSet.has(isTracked, place) ? [place] : A.filter(tracked, (path) => isUnder({ dir: place, path }))

  /** What one tracked file imports and names by a relative path, each from the root. */
  const readsOf = Effect.fnUntraced(function* (file: string): Effect.fn.Return<FileReads, RepoError> {
    if (!CodeFile.is(file)) return { imports: [], names: [] }
    const source = yield* repo.text(repo.join(repo.root, file))
    const from = (path: string) => repo.normalize(repo.join(repo.dirname(file), path))
    const imports = A.filterMap(
      // A file that writes no relative path imports none, and is not parsed.
      /["'`]\.{1,2}(?:\/|["'`])/u.test(source) ? A.dedupe(readImports({ file, source })) : A.empty<string>(),
      Filter.fromPredicateOption((specifier) =>
        O.flatMap(relativePathOf(specifier), (path) =>
          A.findFirst(candidatesOf(from(path)), (candidate) => HashSet.has(isTracked, candidate))
        )
      )
    )
    return { imports, names: A.map(readPlaces({ file, source }), (path) => Str.replace(/\/$/u, "")(from(path))) }
  })
  // A file is reached from several tasks' tests, and none changes while the law runs: each is read once a run.
  const kept = yield* Cache.make({ lookup: readsOf, capacity: Number.POSITIVE_INFINITY })

  /** Whether a folder is named by source code, which works in it and need not read it. */
  const worksIn = ({ by, place }: Place) => !Str.includes("/test/")(by) && !HashSet.has(isTracked, place)

  /** Every place the files read that `counts`, each once with the first file that reads it. */
  const walk = Effect.fnUntraced(function* (input: {
    readonly counts: (path: string) => boolean
    readonly frontier: ReadonlyArray<string>
    readonly walked: Walked
  }): Effect.fn.Return<Walked, RepoError> {
    const { counts, frontier, walked } = input
    if (!A.isReadonlyArrayNonEmpty(frontier)) return walked
    const read = yield* Effect.forEach(
      frontier,
      (by) =>
        kept.pipe(
          Cache.get(by),
          Effect.map(({ imports, names }) => ({ by, imports, names }))
        ),
      { concurrency: 8 }
    )
    const found = A.filter(
      A.flatMap(read, ({ by, imports, names }) =>
        A.map(A.filter([...imports, ...names], counts), (place): Place => ({ by, place }))
      ),
      (one) => !worksIn(one)
    )
    const next = A.filter(
      A.dedupe(A.flatMap(read, ({ imports }) => imports)),
      (file) => !HashSet.has(walked.seen, file)
    )
    return yield* walk({
      counts,
      frontier: next,
      walked: {
        seen: HashSet.union(walked.seen, HashSet.fromIterable(next)),
        places: A.dedupeWith([...walked.places, ...found], (a, b) => a.place === b.place)
      }
    })
  })

  const holdTask = (input: {
    readonly pkg: ProfilePackage
    readonly task: string
    readonly places: ReadonlyArray<Place>
  }) => {
    const reads = readsFile({ workspace: input.pkg.name, task: input.task, packages, specs: taskSpecs })
    return A.flatMap(input.places, ({ by, place }) => {
      const unread = A.filter(filesAt(place), (file) => !reads(file))
      return A.head(unread).pipe(
        O.map((example) =>
          TestReadsFinding.cases.Unread.make({
            task: `${input.pkg.name}#${input.task}`,
            by,
            place,
            example,
            more: unread.length - 1
          })
        ),
        O.toArray
      )
    })
  }

  const tests = A.filter(tracked, (file) => testFile.test(file))
  // The deepest workspace first, so a test of one that sits inside another is its own workspace's.
  const deepest = A.sortWith(packages, ({ dir }) => -dir.length, Order.Number)
  const ownerOf = (path: string) => A.findFirst(deepest, ({ dir }) => isUnder({ dir, path }))
  const owned = A.filterMap(
    tests,
    Filter.fromPredicateOption((file) => O.map(ownerOf(file), ({ name }) => ({ file, name })))
  )
  const held = A.flatMap(packages, (pkg) => {
    const runners = runnersOf(pkg.scripts)
    const files = A.flatMap(owned, ({ file, name }) => (name === pkg.name ? [{ file, tasks: runners(file) }] : []))
    // Another workspace's place, and none that holds this one.
    const counts = (path: string) =>
      path !== pkg.dir && !isUnder({ dir: pkg.dir, path }) && !isUnder({ dir: path, path: pkg.dir })
    // The files the same scripts run are walked once.
    const together = R.values(A.groupBy(files, ({ tasks }) => A.join(tasks, " ")))
    return A.flatMap(together, (group) => {
      const { tasks } = A.headNonEmpty(group)
      return A.isReadonlyArrayNonEmpty(tasks)
        ? [{ pkg, files: A.map(group, ({ file }) => file), tasks, counts, places: A.empty<Place>() }]
        : []
    })
  })
  const workspaces = yield* repo.workspaces
  const exporting = A.flatMap(workspaces, ({ dir: at, manifest }) => {
    const dir = repo.relative(at, repo.root)
    const exported = A.filter(exportedPaths(manifest.exports), (path) => !/^src(?:\/|$)/u.test(path))
    const places = A.map(exported, (path): Place => ({ by: `${dir}/package.json`, place: `${dir}/${path}` }))
    const files = A.flatMap(places, ({ place }) => filesAt(place))
    // A file may read its own package's too, and none of them the package's folder whole.
    const counts = (path: string) => path !== dir && !isUnder({ dir: path, path: dir })
    return A.flatMap(O.toArray(A.findFirst(packages, (pkg) => pkg.dir === dir)), (pkg) =>
      A.isReadonlyArrayNonEmpty(files) ? [{ pkg, files, tasks: ["transit"], counts, places }] : []
    )
  })
  const checked = yield* Effect.forEach(
    [...held, ...exporting],
    Effect.fnUntraced(function* ({
      counts,
      files,
      pkg,
      places: from,
      tasks
    }): Effect.fn.Return<
      { readonly places: number; readonly tasks: number; readonly findings: ReadonlyArray<TestReadsFinding> },
      RepoError
    > {
      const { places } = yield* walk({
        counts,
        frontier: files,
        walked: { seen: HashSet.fromIterable(files), places: from }
      })
      const real = A.filter(places, ({ place }) => A.isReadonlyArrayNonEmpty(filesAt(place)))
      return {
        places: real.length,
        tasks: tasks.length,
        findings: A.flatMap(tasks, (task) => holdTask({ pkg, task, places: real }))
      }
    }),
    { concurrency: 1 }
  )
  const findings = A.flatMap(checked, (one) => one.findings)
  return A.isReadonlyArrayNonEmpty(findings)
    ? A.prepend<TestReadsFinding, TestReadsFinding>(findings, TestReadsFinding.cases.Refused.make({}))
    : A.of<TestReadsFinding>(
        TestReadsFinding.cases.Clean.make({
          tasks: A.reduce(checked, 0, (sum, one) => sum + one.tasks),
          places: A.reduce(checked, 0, (sum, one) => sum + one.places)
        })
      )
})
