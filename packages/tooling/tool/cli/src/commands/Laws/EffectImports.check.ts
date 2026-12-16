/**
 * Checks Effect module imports and the repository’s IM-4, IM-5, IM-7 and IM-8 rules for test, package,
 * React and application imports.
 *
 * **Details**
 *
 * What fails:
 *
 * - `root-barrel`: anything imported or re-exported from `"effect"`;
 * - `nested-barrel`: anything from a folder of modules (`effect/http`, `effect/sql`, ...) or from an
 *   `@effect/<package>` root other than the test runner's;
 * - `alias`: a namespace import whose name is not the module's (A, O, P, R, S, Str, Eq, Bool, F, BI, Regex, Num, and
 *   the module's own name for every other), unless that name is already taken in the file;
 * - `named-import`: a value picked by name from a module's own path; only `effect/Function` is imported that way;
 * - `unknown-path`: a path the installed package does not have;
 * - `test-relative`: a test that reaches a file its package exports by a relative source path (IM-4);
 * - `own-name`: a package's `src` that imports its own name (IM-5);
 * - `react-named`: a value or a type picked by name out of `react` or `react-dom` (IM-7);
 * - `app-path`: in the app's web code, `../` out of a folder, `@/` with an extension, or `@/` beside (IM-8).
 *
 * It reads code under `apps`, `packages`, `scripts` and `test`, the examples in their comments, and the standing
 * documents. The vendored kit packages (a `vendor.json` at their root) are not this repository's to change and are
 * skipped. With `write`, code that can be repaired
 * mechanically is repaired first; documents are checked, never rewritten: a sentence around an import has to be
 * reworded by a person.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as PathFilter from "effect/PathFilter"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { scratchpadFolder } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { lineAt } from "../../Sync.rules.ts"
import { readLines } from "../../Text.schema.ts"
import type { ImportRepair } from "../Fix/Fix.schema.ts"
import { ImportsRepaired } from "../Fix/Fix.schema.ts"
import { EffectImportsFinding } from "./EffectImports.schema.ts"
import { judgeCode, repairCode } from "./internal/effectImportsCode.ts"
import type { Installed } from "./internal/effectImportsJudge.ts"
import { judgeText } from "./internal/effectImportsJudge.ts"
import type { Layout } from "./internal/importPathsCode.ts"
import { asOwner, judgePaths, repairPaths } from "./internal/importPathsCode.ts"
import { vendoredFolders } from "./internal/uiPackages.ts"

/** The standard shows wrong imports on purpose. */
const standard = "docs/standards/effect-imports.md"

const standingDocuments = PathFilter.select(
  [
    "*.md",
    "docs/**/*.md",
    ".claude/agents/**/*.md",
    "!docs/session/**",
    "!docs/qa/**",
    PathFilter.exclude(standard, { subtree: "self" })
  ],
  { dot: true }
)

// literal-case: repository folder names
const codeRoots = ["apps", "packages", scratchpadFolder, "scripts", "test"] as const
/** The folder the app's `@/` names. */
const web = "apps/inventory/src/web"
/** The vendored components of `@inventory/ui`, which keep their `@inventory/ui/...` imports of each other (IM-5). */
const aliased = vendoredFolders
// literal-case: file extensions
const extensions = ["ts", "tsx", "mts", "mjs"] as const

/** The files git would commit (its index and the files it does not ignore) that match `patterns` and are there. */
const trackedFiles = Effect.fn("EffectImports.trackedFiles")(function* (
  patterns: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["ls-files", "--cached", "--others", "--exclude-standard", "--", ...patterns])
  const files = yield* readLines(answer.stdout)
  return yield* Effect.filter(files, (file) => repo.exists(repo.join(repo.root, file)), {
    concurrency: 1
  })
})

/** What the installed Effect packages hold: the nearest copy of each, the root's first. */
const installedEffect = Effect.fn("EffectImports.installedEffect")(function* (): Effect.fn.Return<
  Installed,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const manifests = yield* repo.run("git", ["ls-files", "*/package.json"])
  const manifestFiles = yield* readLines(manifests.stdout)
  const holders = A.prepend(
    A.map(manifestFiles, (file) => repo.join(repo.root, repo.dirname(file), "node_modules")),
    repo.join(repo.root, "node_modules")
  )
  const namesIn = Effect.fn("EffectImports.namesIn")(function* (
    holder: string
  ): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
    const scoped = yield* repo.entries(repo.join(holder, "@effect"))
    const plain = yield* repo.exists(repo.join(holder, "effect", "package.json"))
    return A.appendAll(
      plain ? ["effect"] : [],
      A.map(scoped, (entry) => `@effect/${entry.name}`)
    )
  })
  const perHolder = yield* Effect.forEach(holders, namesIn, { concurrency: 1 })
  const packageNames = A.dedupe(A.flatten(perHolder))
  const dirOf = Effect.fn("EffectImports.dirOf")(function* (
    name: string
  ): Effect.fn.Return<O.Option<string>, RepoError> {
    return yield* Effect.findFirst(
      A.map(holders, (holder) => repo.join(holder, name)),
      (dir) => repo.exists(repo.join(dir, "package.json"))
    )
  })
  const distEntries = yield* Effect.forEach(
    packageNames,
    Effect.fnUntraced(function* (name): Effect.fn.Return<
      ReadonlyArray<readonly [string, HashSet.HashSet<string>]>,
      RepoError
    > {
      const dir = yield* dirOf(name)
      if (O.isNone(dir)) return A.empty<readonly [string, HashSet.HashSet<string>]>()
      const files = yield* repo.tree(repo.join(dir.value, "dist"))
      return A.of([name, HashSet.fromIterable(files)] as const)
    }),
    { concurrency: 1 }
  )
  const effectDir = yield* dirOf("effect")
  const functionText = yield* O.match(effectDir, {
    onNone: () => Effect.succeed(""),
    onSome: (dir) => repo.text(repo.join(dir, "dist", "Function.d.ts"))
  })
  return {
    dist: R.fromEntries(A.flatten(distEntries)),
    functionNames: A.map(
      A.fromIterable(Str.matchAll(/^export (?:declare )?(?:const|function) (\w+)/gm)(functionText)),
      (match) => match[1] ?? ""
    )
  }
})

/**
 * What the imports law reads of a checkout: its installed Effect packages, its packages and files for the paths the
 * imports standard sets, and the code files it reads.
 *
 * @category models
 */
export interface ImportsReading {
  /** What the installed Effect packages hold. */
  readonly installed: Installed
  /** The packages, the files there are and the app's folders, for the paths. */
  readonly layout: Layout
  /** The code files the law reads, from the root: under its folders, of its endings, none vendored. */
  readonly codeFiles: ReadonlyArray<string>
}

/**
 * What the imports law reads of the checkout the repository is in: its installed Effect packages, the files git would
 * commit under `apps`, `packages`, `scratchpad`, `scripts` and `test` (`.ts`, `.tsx`, `.mts`, `.mjs`) but the vendored ones, the
 * root's scripts, and its workspaces. It is read once for a run of the law, and once for a call of the edit hook.
 *
 * @category programs
 */
export const importsReading = Effect.fn("EffectImports.importsReading")(function* (): Effect.fn.Return<
  ImportsReading,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const installed = yield* installedEffect()
  const vendorRecords = yield* trackedFiles(["*vendor.json"])
  const vendored = A.map(vendorRecords, (file) => `${repo.dirname(file)}/`)
  const isVendored = (file: string) =>
    A.some(vendored, (dir) => Str.startsWith(dir)(file)) || Str.includes("/dist/")(file)
  const inRoots = yield* trackedFiles(
    A.flatMap(codeRoots, (root) => A.map(extensions, (extension) => `${root}/**/*.${extension}`))
  )
  const inScripts = yield* trackedFiles(["scripts/*.mjs", "scripts/*.ts"])
  // The packages and the files there are, for the paths of imports.md.
  const workspaces = yield* repo.workspaces
  return {
    installed,
    layout: {
      packages: A.flatMap(workspaces, (workspace) =>
        asOwner({ dir: repo.relative(workspace.dir, repo.root), manifest: workspace.manifest })
      ),
      files: HashSet.fromIterable(inRoots),
      web,
      aliased
    },
    codeFiles: pipe(
      inRoots,
      A.appendAll(inScripts),
      A.dedupe,
      A.filter((file) => !isVendored(file))
    )
  }
})

/**
 * Whether the imports law could read a file, from its path from the root alone: under `apps`, `packages`,
 * `scratchpad`, `scripts` or `test`, with an ending it reads. A file that passes may still be left out, as vendored or not known to git.
 *
 * **Example** (Reading a file of a package, and not a document)
 *
 * ```ts
 * import { importsMayRead } from "./EffectImports.check.ts"
 *
 * importsMayRead("packages/x/src/a.ts") // => true
 * importsMayRead("docs/a.md") // => false
 * ```
 *
 * @category predicates
 */
export const importsMayRead = (file: string): boolean =>
  A.some(codeRoots, (root) => Str.startsWith(`${root}/`)(file)) &&
  A.some(extensions, (extension) => Str.endsWith(`.${extension}`)(file))

/**
 * The imports law's Effect-import repair of one file's text, as `bun run beep laws imports --write` makes it: every
 * Effect import made whole from its module's own path under its one name. A file the law does not read comes back
 * unchanged.
 *
 * **Details**
 *
 * The law's path repair (`repairPaths`: IM-4, IM-5, IM-7 and IM-8) is left out. It can point an import at another
 * module: a test's relative path into its package's source, written as the package's name, resolves through that
 * package's `exports`, and an `@/`
 * path without its extension resolves by the bundler's order of extensions. The Effect repair only names, through its
 * own path, the module the barrel already gave.
 *
 * **Example** (Leaving a file the law does not read)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 * import { importsRepaired } from "./EffectImports.check.ts"
 *
 * const reading = {
 *   installed: { dist: {}, functionNames: [] },
 *   layout: { packages: [], files: HashSet.empty<string>(), web: "apps/inventory/src/web", aliased: [] },
 *   codeFiles: []
 * }
 * // The Effect package, written apart so the imports law does not read this text as an import of its own.
 * const barrel = "effect"
 * const source = `import { Option } from "${barrel}"\n`
 * importsRepaired(reading)({ file: "docs/a.ts", source }).repaired // => []
 * ```
 *
 * @category converting
 */
export const importsRepaired =
  (reading: ImportsReading) =>
  (at: { readonly file: string; readonly source: string }): ImportsRepaired => {
    if (!A.contains(reading.codeFiles, at.file)) return ImportsRepaired.make({ text: at.source, repaired: [] })
    const text = repairCode(reading.installed)(at.file, at.source).text
    const repaired = text === at.source ? A.empty<ImportRepair>() : A.of<ImportRepair>("Effect")
    return ImportsRepaired.make({ text, repaired })
  }

/**
 * Checks every file, or only `only` (paths from the folder the command was started in); `write` repairs code first.
 *
 * @category programs
 */
export const effectImports: {
  /**
   * Data-last. Finding a named React import in a selected source file.
   *
   * **Example** (Finding a named React import in a selected source file)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import * as A from "effect/Array"
   * import * as Effect from "effect/Effect"
   * import { effectImports } from "./EffectImports.check.ts"
   * import { inGitTree } from "../../../test/support/tree.ts"
   *
   * const file = "packages/view/src/id.ts"
   * const source = A.join(['import { useId }', 'from "react"'], " ") + "\nexport const makeId = useId\n"
   * const inspect = effectImports(false)([file])
   * const findings = await Effect.runPromise(inGitTree(R.singleton(file, source), inspect))
   * const faults = A.flatMap(findings, (finding) => finding._tag === "Fault" ? [finding.fault._tag] : [])
   * faults // => ["ReactNamed"]
   * ```
   */
  (write: boolean): (self: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<EffectImportsFinding>, RepoError, Repo>
  /**
   * Data-first. Repairing the named import and rechecking the file.
   *
   * **Example** (Repairing the named import and rechecking the file)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import * as A from "effect/Array"
   * import * as Effect from "effect/Effect"
   * import { effectImports } from "./EffectImports.check.ts"
   * import { inGitTree } from "../../../test/support/tree.ts"
   *
   * const file = "packages/view/src/id.ts"
   * const source = A.join(['import { useId }', 'from "react"'], " ") + "\nexport const makeId = useId\n"
   * const repair = effectImports([file], true)
   * const findings = await Effect.runPromise(inGitTree(R.singleton(file, source), repair))
   * const changed = A.flatMap(findings, (finding) => finding._tag === "Wrote" ? [finding.changed] : [])
   * changed // => [1]
   * A.map(findings, (finding) => finding._tag) // => ["Wrote", "Held"]
   * ```
   */
  (self: ReadonlyArray<string>, write: boolean): Effect.Effect<ReadonlyArray<EffectImportsFinding>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("EffectImports.effectImports")(function* (
    only: ReadonlyArray<string>,
    write: boolean
  ): Effect.fn.Return<ReadonlyArray<EffectImportsFinding>, RepoError, Repo> {
    const repo = yield* Repo
    const named = A.map(only, (file) => repo.relative(repo.resolve(file), repo.root))
    const reading = yield* importsReading()
    const { installed, layout } = reading
    const wanted = (file: string) => A.isReadonlyArrayEmpty(named) || A.contains(named, file)
    const codeFiles = A.filter(reading.codeFiles, wanted)
    // Read current guidance. Session records, QA evidence, research and vendored skills are outside this check.
    const documents = yield* trackedFiles(["*.md", "docs/**/*.md", ".claude/agents/*.md"])
    const textFiles = A.filter(documents, (file) => !PathFilter.excludes(standingDocuments, file) && wanted(file))

    const perCode = yield* Effect.forEach(
      codeFiles,
      Effect.fnUntraced(function* (file): Effect.fn.Return<
        { readonly problems: ReadonlyArray<EffectImportsFinding>; readonly changed: boolean },
        RepoError
      > {
        const absolute = repo.join(repo.root, file)
        const original = yield* repo.text(absolute)
        const effectRepaired = write ? repairCode(installed)(file, original) : { text: original, left: [] }
        const pathsRepaired = write
          ? repairPaths(layout)(file, effectRepaired.text)
          : { text: effectRepaired.text, left: [] }
        const repaired = { text: pathsRepaired.text, left: A.appendAll(effectRepaired.left, pathsRepaired.left) }
        if (repaired.text !== original) yield* repo.write(absolute, repaired.text)
        const line = lineAt(repaired.text)
        return {
          problems: A.appendAll<EffectImportsFinding, EffectImportsFinding>(
            A.map(repaired.left, (left) => EffectImportsFinding.cases.Left.make({ file, left })),
            A.map(
              A.appendAll(judgeCode(installed)(file, repaired.text), judgePaths(layout)(file, repaired.text)),
              (hit) =>
                EffectImportsFinding.cases.Fault.make({
                  file,
                  line: line(hit.offset),
                  inComment: hit.inComment,
                  fault: hit.fault
                })
            )
          ),
          changed: repaired.text !== original
        }
      }),
      { concurrency: 1 }
    )
    const perText = yield* Effect.forEach(
      textFiles,
      (file) =>
        Effect.map(repo.text(repo.join(repo.root, file)), (text) =>
          A.map(judgeText(installed)(text), (hit): EffectImportsFinding =>
            EffectImportsFinding.cases.Fault.make({
              file,
              line: lineAt(text)(hit.offset),
              inComment: hit.inComment,
              fault: hit.fault
            })
          )
        ),
      { concurrency: 1 }
    )
    const files = codeFiles.length + textFiles.length
    const problems = A.appendAll(
      A.flatMap(perCode, (one) => one.problems),
      A.flatten(perText)
    )
    const wrote: ReadonlyArray<EffectImportsFinding> = write
      ? [EffectImportsFinding.cases.Wrote.make({ changed: A.filter(perCode, (one) => one.changed).length, files })]
      : []
    return A.isReadonlyArrayNonEmpty(problems)
      ? A.flatten<ReadonlyArray<ReadonlyArray<EffectImportsFinding>>>([
          wrote,
          [EffectImportsFinding.cases.Refused.make({ problems: problems.length, files })],
          problems
        ])
      : A.append<EffectImportsFinding, EffectImportsFinding>(wrote, EffectImportsFinding.cases.Held.make({ files }))
  })
)
