/**
 * The example runner: every `ts` fence of a doc block in a package's `src`, written out as a module of the package's
 * tests, so the package's type-check checks it and its tests run it. `docs examples --write` writes the files and
 * removes one no longer needed; git ignores them, and one turbo task (`GeneratedTests.task.ts`) writes every package's,
 * with the drift tests, before any package's type-check, tests or build. A package that cannot be read is named and the
 * others are written. Without `--write` it says which file is missing, stale or not needed.
 *
 * **Details**
 *
 * A package's fences go under its tests, in the folder `examplesFolder` names, mirroring `src`: a fence is `<module>.<n>.ts`, a module of its own
 * with its `// =>` lines made assertions, and a source with a fence that runs has `<module>.test.ts`, a test for each
 * such fence that imports its module and fails when one of its `// =>` lines never ran. A `ts check` fence has its
 * module and no test, so it is type-checked and not run; a `ts broken` fence is not written at all. A package whose
 * tsconfig does not include `test`, or with fences to run and no `test` script, is refused and nothing is written. The kit's hashed files and what the shapes laws leave out are not
 * read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { ProjectFiles } from "../Laws/FallowProjects.check.ts"
import { askedSources, eachPackage } from "../Laws/internal/generatedTestSources.ts"
import { linesOf } from "../Laws/internal/lines.ts"
import { commentsOf } from "../Laws/internal/tryCode.ts"
import type { FenceAt } from "./Examples.rules.ts"
import { assertionModule, collectorOf, fenceModule, fencesAmong, testName } from "./Examples.rules.ts"
import type { ExamplesRun } from "./Examples.schema.ts"
import { ExamplesFinding, FenceMode } from "./Examples.schema.ts"

/**
 * The folder of a package the generated examples are written in, from the package's folder.
 *
 * @category constants
 */
export const examplesFolder = "test/doc-examples"

/**
 * The generated output of a configured workspace with no doc examples.
 *
 * @category constants
 */
export const emptyExamplesFile = `${examplesFolder}/empty.txt`

/**
 * Each package's `examples:write` script, which writes its examples alone for a person at a terminal, and says that the
 * package is one the examples are written for. `config-sync` writes it into a package that has none.
 *
 * @category constants
 */
export const examplesWriteScript = "beep-cli docs examples --write --package ."

/**
 * The line each finding prints.
 *
 * @category formatting
 */
export const examplesSentence: (finding: ExamplesFinding) => Line = ExamplesFinding.match({
  Clean: ({ packages, run, checked, broken }) =>
    out(
      `examples:write OK  every ts fence of a doc block is a test: ${run} run and ${checked} type-checked only (ts check) in ${packages} packages; ${broken} wait in their ledger (ts broken); the kit's hashed files are not read`
    ),
  Wrote: ({ file }) => out(`examples:write wrote ${file}`),
  Stale: ({ file }) =>
    err(`examples FAIL  ${file}  is missing, stale or not needed; run bun run beep docs examples --write`),
  Unreadable: ({ place, why }) =>
    err(`examples FAIL  ${place}  ${why}; fix the fence, or open it \`\`\`ts broken while it fails`),
  Untested: ({ folder, why }) =>
    err(`examples FAIL  ${folder}  ${why}; give it one, or open its fences \`\`\`ts broken`),
  Unread: ({ path, why }) => err(`examples FAIL  ${path}  could not be read: ${why}`),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  NoPackage: ({ folder }) => err(`examples FAIL  ${folder} holds no package, so no example was written`)
})

/** What one package's sources make: the files wanted, by path from the root, and what was counted or refused. */
interface Wanted {
  readonly files: R.ReadonlyRecord<string, string>
  readonly run: number
  readonly checked: number
  readonly broken: number
  readonly refused: ReadonlyArray<ExamplesFinding>
}

const noneWanted: Wanted = { files: {}, run: 0, checked: 0, broken: 0, refused: [] }

const joined = (wanted: ReadonlyArray<Wanted>): Wanted => ({
  files: R.fromEntries(A.flatMap(wanted, (one) => R.toEntries(one.files))),
  ...A.reduce(wanted, { run: 0, checked: 0, broken: 0 }, (all, one) => ({
    run: all.run + one.run,
    checked: all.checked + one.checked,
    broken: all.broken + one.broken
  })),
  refused: A.flatMap(wanted, (one) => one.refused)
})

// A tsconfig include that reads the whole of a package's tests, where the examples are written.
const readsTests = (glob: string): boolean => A.contains(["test", "test/", "test/**", "test/**/*"], glob)

/**
 * Why a package's fences would go unchecked, when they would: a fence that is type-checked needs a tsconfig of the
 * package that includes `test`, and one that runs needs the package's `test` script.
 */
const untestedWhy = Effect.fnUntraced(function* (input: {
  readonly folder: string
  readonly tracked: ReadonlyArray<string>
  readonly all: Wanted
}): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const { folder, tracked, all } = input
  if (all.run + all.checked === 0) return O.none()
  const projects = A.filter(
    tracked,
    (file) =>
      Str.startsWith(`${folder}/`)(file) &&
      repo.dirname(file) === folder &&
      /(?:^|\/)tsconfig(?:\.[^/]+)?\.json$/.test(file)
  )
  const includes = yield* Effect.forEach(
    projects,
    (file) => Effect.flatMap(repo.text(repo.join(repo.root, file)), (text) => decodeJsonc(ProjectFiles)(file, text)),
    { concurrency: 1 }
  )
  if (!A.some(includes, (project) => O.exists(project.include, A.some(readsTests)))) {
    return O.some("no tsconfig of the package includes test, so its examples would not be type-checked")
  }
  const manifest = yield* repo.json(Manifest)(repo.join(repo.root, folder, "package.json"))
  if (all.run > 0 && !R.has(manifest.scripts, "test")) {
    return O.some("the package has no test script, so its examples would not run")
  }
  return O.none()
})

// One package's fences counted as a clean finding, or nothing when the package has none.
const countedOf = (all: Wanted): ReadonlyArray<ExamplesFinding> =>
  all.run + all.checked + all.broken === 0
    ? []
    : [
        ExamplesFinding.cases.Clean.make({
          packages: 1,
          run: all.run,
          checked: all.checked,
          broken: all.broken
        })
      ]

/**
 * Writes, or checks, the generated examples of every package git would commit, or of the one `run.only` names: each
 * file missing or stale is written, and one no longer needed removed.
 *
 * @category programs
 */
export const docsExamples = Effect.fn("Docs.examples")(function* (
  run: ExamplesRun
): Effect.fn.Return<ReadonlyArray<ExamplesFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const asked = yield* askedSources<ExamplesFinding>({
    only: run.only,
    unlisted: (why) => ExamplesFinding.cases.Unlisted.make({ why }),
    noPackage: (folder) => ExamplesFinding.cases.NoPackage.make({ folder })
  })
  if (Result.isFailure(asked)) return [asked.failure]
  const { packages, sources } = asked.success
  const { tracked, sourcesFor } = sources
  // Only workspaces with the script need an output when they have no examples.
  const workspaces = yield* repo.workspaces
  const configured = A.map(
    A.filter(workspaces, ({ manifest }) => R.has(manifest.scripts, "examples:write")),
    ({ dir }) => repo.relative(dir, repo.root)
  )
  // A path from one folder, always written as relative, as an import names it.
  const importPath = (to: { readonly file: string; readonly from: string }): string => {
    const path = repo.relative(to.file, to.from)
    return Str.startsWith(".")(path) ? path : `./${path}`
  }
  const findings = yield* eachPackage<ExamplesFinding>({
    packages,
    unread: (stopped) => ExamplesFinding.cases.Unread.make(stopped),
    findingsOf: Effect.fnUntraced(function* (
      folder: string
    ): Effect.fn.Return<ReadonlyArray<ExamplesFinding>, RepoError, Repo> {
      const sources = sourcesFor(folder)
      const target = repo.join(repo.root, folder, examplesFolder)
      const helper = repo.join(target, "assert.ts")
      const perSource = yield* Effect.forEach(
        sources,
        (file) =>
          Effect.map(repo.text(repo.join(repo.root, file)), (source): Wanted => {
            // A source with no fence of any language has none to write, and is not parsed.
            if (!Str.includes("```")(source)) return noneWanted
            const fences: ReadonlyArray<FenceAt> = fencesAmong(commentsOf({ file, source }), linesOf(source))
            if (!A.isReadonlyArrayNonEmpty(fences)) return noneWanted
            const stem = Str.replace(/\.tsx?$/, "")(Str.slice(folder.length + "/src/".length)(file))
            const written = A.filter(fences, (found) => !FenceMode.is.Broken(found.fence.mode))
            const modules = A.map(written, (found, index) => {
              const module = repo.join(target, `${stem}.${index + 1}.ts`)
              const from = repo.dirname(module)
              const text = fenceModule({
                source: file,
                line: found.fence.line,
                code: found.fence.code,
                helperFrom: importPath({ file: helper, from }),
                rebase: (specifier) => importPath({ file: repo.join(repo.root, repo.dirname(file), specifier), from })
              })
              return { found, module, text }
            })
            const refused = A.flatMap(modules, ({ found, text }) =>
              Result.isFailure(text)
                ? [ExamplesFinding.cases.Unreadable.make({ place: `${file}:${found.fence.line}`, why: text.failure })]
                : []
            )
            const runs = A.filter(modules, ({ found }) => FenceMode.is.Run(found.fence.mode))
            const collector = repo.join(target, `${stem}.test.ts`)
            const tests = A.isReadonlyArrayNonEmpty(runs)
              ? [
                  [
                    collector,
                    collectorOf({
                      source: Str.slice(folder.length + 1)(file),
                      helperFrom: importPath({ file: helper, from: repo.dirname(collector) }),
                      tests: A.map(runs, ({ found, module, text }) => ({
                        name: testName(found.fence),
                        module: importPath({ file: module, from: repo.dirname(collector) }),
                        assertions: Result.isSuccess(text) ? text.success.assertions : []
                      }))
                    })
                  ] as const
                ]
              : []
            const moduleFiles = R.getSuccesses(
              R.fromIterableWith(modules, ({ module, text }) => [module, Result.map(text, (source) => source.text)])
            )
            return {
              files: R.union(moduleFiles, R.fromEntries(tests), (_, test) => test),
              run: A.length(runs),
              checked: A.length(A.filter(written, (found) => FenceMode.is.Check(found.fence.mode))),
              broken: A.length(fences) - A.length(written),
              refused
            }
          }),
        { concurrency: 1 }
      )
      const all = joined(perSource)
      // A package whose fences its own type-check or tests would not reach is refused, not written: a fence written
      // there would be counted and never checked.
      const lacking = yield* untestedWhy({ folder, tracked, all })
      if (O.isSome(lacking))
        return [...all.refused, ExamplesFinding.cases.Untested.make({ folder, why: lacking.value })]
      const files: R.ReadonlyRecord<string, string> = R.isEmptyReadonlyRecord(all.files)
        ? A.contains(configured, folder)
          ? R.singleton(repo.join(repo.root, folder, emptyExamplesFile), "No doc examples to generate.\n")
          : all.files
        : R.set(all.files, helper, assertionModule)
      const there = yield* repo.files(target)
      const changes = yield* Effect.forEach(
        A.sort(R.keys(files), Order.String),
        Effect.fnUntraced(function* (path: string): Effect.fn.Return<ReadonlyArray<ExamplesFinding>, RepoError> {
          const wanted = O.getOrElse(R.get(files, path), () => "")
          const now = A.contains(there, path) ? yield* Effect.asSome(repo.text(path)) : O.none<string>()
          if (O.contains(now, wanted)) return []
          const shown = repo.relative(path, repo.root)
          if (!run.write) return [ExamplesFinding.cases.Stale.make({ file: shown })]
          yield* repo.replace({ path, text: wanted })
          return [ExamplesFinding.cases.Wrote.make({ file: shown })]
        }),
        { concurrency: 1 }
      )
      const extra = yield* Effect.forEach(
        A.filter(there, (path) => !R.has(files, path)),
        Effect.fnUntraced(function* (path: string): Effect.fn.Return<ReadonlyArray<ExamplesFinding>, RepoError> {
          const shown = repo.relative(path, repo.root)
          if (!run.write) return [ExamplesFinding.cases.Stale.make({ file: shown })]
          yield* repo.remove(path)
          return [ExamplesFinding.cases.Wrote.make({ file: shown })]
        }),
        { concurrency: 1 }
      )
      // Remove an obsolete output folder when the workspace no longer runs the task.
      if (run.write && R.isEmptyReadonlyRecord(files) && (yield* repo.exists(target))) yield* repo.remove(target)
      return [...all.refused, ...A.flatten(changes), ...A.flatten(extra), ...countedOf(all)]
    })
  })
  const clean = A.filter(findings, ExamplesFinding.guards.Clean)
  const total = ExamplesFinding.cases.Clean.make({
    packages: A.length(clean),
    run: A.reduce(clean, 0, (sum, one) => sum + one.run),
    checked: A.reduce(clean, 0, (sum, one) => sum + one.checked),
    broken: A.reduce(clean, 0, (sum, one) => sum + one.broken)
  })
  const problems = A.filter(findings, (finding) => !ExamplesFinding.guards.Clean(finding))
  if (
    A.some(
      problems,
      (finding) =>
        ExamplesFinding.guards.Stale(finding) ||
        ExamplesFinding.guards.Unreadable(finding) ||
        ExamplesFinding.guards.Unread(finding)
    )
  )
    return problems
  return [...problems, total]
})
