/**
 * The example runner: every `ts` fence of a doc block in a package's `src`, written out as a module of the package's
 * tests, so the package's type-check checks it and its tests run it. `docs examples --write` writes the files and
 * removes one no longer needed; git ignores them, and each package's turbo task `examples:write` runs
 * `docs examples --write --package .` before its own type-check, tests and build, as `encoded:write` writes the
 * drift test. Without `--write` it says which file is missing, stale or not needed.
 *
 * **Details**
 *
 * A package's fences go under its tests, in the folder `examplesFolder` names, mirroring `src`: a fence is `<module>.<n>.ts`, a module of its own
 * with its `// =>` lines made assertions, and a source with a fence that runs has `<module>.test.ts`, a test for each
 * such fence that imports its module. A `ts check` fence has its module and no test, so it is type-checked and not
 * run; a `ts broken` fence is not written at all. The kit's hashed files and what the shapes laws leave out are not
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
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { readEntries, readLine } from "../../Text.schema.ts"
import { shapesLeftOut } from "../Laws/Shapes.check.ts"
import { hashedKitFiles } from "../Laws/internal/kit.ts"
import { linesOf } from "../Laws/internal/lines.ts"
import { parsedAs } from "../Laws/internal/tryCode.ts"
import type { FenceAt } from "./Examples.rules.ts"
import { assertionModule, collectorOf, fenceModule, fencesAmong, testName } from "./Examples.rules.ts"
import type { ExamplesRun } from "./Examples.schema.ts"
import { ExamplesFinding, FenceMode } from "./Examples.schema.ts"

/** The folder of a package the generated examples are written in, from the package's folder. */
export const examplesFolder = "test/doc-examples"

/**
 * Each package's `examples:write` script: its turbo task, which its check, tests and build wait for. `config-sync`
 * writes it into a package that has none.
 */
export const examplesWriteScript = "beep-cli docs examples --write --package ."

/**
 * The line each finding prints.
 *
 * @category rendering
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
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  NoPackage: ({ folder }) => err(`examples FAIL  ${folder} holds no package, so no example was written`)
})

const isSource = (file: string): boolean => O.isSome(Str.match(/\.tsx?$/)(file)) && !Str.endsWith(".d.ts")(file)

/** What one package's sources make: the files wanted, by path from the root, and what was counted or refused. */
interface Wanted {
  readonly files: Readonly<Record<string, string>>
  readonly run: number
  readonly checked: number
  readonly broken: number
  readonly refused: ReadonlyArray<ExamplesFinding>
}

const noneWanted: Wanted = { files: {}, run: 0, checked: 0, broken: 0, refused: [] }

const joined = (wanted: ReadonlyArray<Wanted>): Wanted =>
  A.reduce(wanted, noneWanted, (all, one): Wanted => ({
    files: R.union(all.files, one.files, (_self, that) => that),
    run: all.run + one.run,
    checked: all.checked + one.checked,
    broken: all.broken + one.broken,
    refused: A.appendAll(all.refused, one.refused)
  }))

/**
 * Writes, or checks, the generated examples of every package git would commit, or of the one `run.only` names: each
 * file missing or stale is written, and one no longer needed removed.
 *
 * @category rules
 */
export const docsExamples = Effect.fn("Docs.examples")(function* (
  run: ExamplesRun
): Effect.fn.Return<ReadonlyArray<ExamplesFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const only = O.map(run.only, (folder) => repo.relative(repo.resolve(folder), repo.root))
  const git = yield* repo.run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--deduplicate"])
  if (git.code !== 0) {
    const why = yield* readLine(git.stderr)
    return [ExamplesFinding.cases.Unlisted.make({ why })]
  }
  const hashed = yield* hashedKitFiles()
  const entries = yield* readEntries(git.stdout)
  const tracked = A.filter(
    entries,
    (file) => !A.some(shapesLeftOut, (path) => Str.startsWith(path)(file)) && !A.contains(hashed, file)
  )
  const everyPackage = A.sort(
    A.flatMap(tracked, (file) =>
      file === "package.json" || !Str.endsWith("/package.json")(file)
        ? []
        : [Str.slice(0, file.length - "/package.json".length)(file)]
    ),
    Order.String
  )
  if (O.isSome(only) && !A.contains(everyPackage, only.value)) {
    return [ExamplesFinding.cases.NoPackage.make({ folder: only.value })]
  }
  const packages = O.match(only, { onNone: () => everyPackage, onSome: A.of })
  // A file belongs to the deepest package whose folder holds it.
  const ownerOf = (file: string): O.Option<string> =>
    A.last(A.filter(everyPackage, (folder) => Str.startsWith(`${folder}/`)(file)))
  // A path from one folder, always written as relative, as an import names it.
  const importPath = (to: { readonly file: string; readonly from: string }): string => {
    const path = repo.relative(to.file, to.from)
    return Str.startsWith(".")(path) ? path : `./${path}`
  }
  const found = yield* Effect.forEach(
    packages,
    Effect.fnUntraced(function* (folder: string): Effect.fn.Return<ReadonlyArray<ExamplesFinding>, RepoError> {
      const sources = A.filter(
        tracked,
        (file) => Str.startsWith(`${folder}/src/`)(file) && isSource(file) && O.contains(ownerOf(file), folder)
      )
      const target = repo.join(repo.root, folder, examplesFolder)
      const helper = repo.join(target, "assert.ts")
      const perSource = yield* Effect.forEach(
        sources,
        (file) =>
          Effect.map(repo.text(repo.join(repo.root, file)), (source): Wanted => {
            const parsed = parsedAs({ file, source })
            const fences: ReadonlyArray<FenceAt> = fencesAmong(parsed.comments, linesOf(source))
            if (!A.isReadonlyArrayNonEmpty(fences)) return noneWanted
            const stem = Str.replace(/\.tsx?$/, "")(Str.slice(folder.length + "/src/".length)(file))
            const written = A.filter(fences, (found) => !FenceMode.is.broken(found.fence.mode))
            const modules = A.map(written, (found, index) => {
              const module = repo.join(target, `${stem}.${index + 1}.ts`)
              const from = repo.dirname(module)
              const text = fenceModule({
                origin: `${Str.slice(folder.length + 1)(file)}:${found.fence.line}`,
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
            const runs = A.filter(modules, ({ found }) => FenceMode.is.run(found.fence.mode))
            const collector = repo.join(target, `${stem}.test.ts`)
            const tests = A.isReadonlyArrayNonEmpty(runs)
              ? [
                  [
                    collector,
                    collectorOf({
                      source: Str.slice(folder.length + 1)(file),
                      tests: A.map(runs, ({ found, module }) => ({
                        name: testName(found.fence),
                        module: importPath({ file: module, from: repo.dirname(collector) })
                      }))
                    })
                  ] as const
                ]
              : []
            const moduleFiles = A.flatMap(modules, ({ module, text }) =>
              Result.isSuccess(text) ? [[module, text.success] as const] : []
            )
            return {
              files: R.fromEntries(A.appendAll(moduleFiles, tests)),
              run: A.length(runs),
              checked: A.length(A.filter(written, (found) => FenceMode.is.check(found.fence.mode))),
              broken: A.length(fences) - A.length(written),
              refused
            }
          }),
        { concurrency: 1 }
      )
      const all = joined(perSource)
      const files: Readonly<Record<string, string>> = R.isEmptyRecord(all.files)
        ? all.files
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
          yield* repo.write(path, wanted)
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
      // A package with nothing to write keeps no folder of examples, not even an empty one.
      if (run.write && R.isEmptyRecord(files) && (yield* repo.exists(target))) yield* repo.remove(target)
      const counted =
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
      return [...all.refused, ...A.flatten(changes), ...A.flatten(extra), ...counted]
    }),
    { concurrency: 1 }
  )
  const findings = A.flatten(found)
  const clean = A.filter(findings, ExamplesFinding.guards.Clean)
  const total = ExamplesFinding.cases.Clean.make({
    packages: A.length(clean),
    run: A.reduce(clean, 0, (sum, one) => sum + one.run),
    checked: A.reduce(clean, 0, (sum, one) => sum + one.checked),
    broken: A.reduce(clean, 0, (sum, one) => sum + one.broken)
  })
  const problems = A.filter(findings, (finding) => !ExamplesFinding.guards.Clean(finding))
  if (
    A.some(problems, (finding) => ExamplesFinding.guards.Stale(finding) || ExamplesFinding.guards.Unreadable(finding))
  )
    return problems
  return [...problems, total]
})
