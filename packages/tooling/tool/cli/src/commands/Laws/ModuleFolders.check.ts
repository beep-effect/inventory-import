/**
 * A package with module folders lists them, and every file sits in one (goals/ui-grammar, step 6;
 * explorations/module-taxonomy, decisions of 2026-11-29 "a web package has module folders named for what the person
 * sees" and "review and the app get module folders, the client and the kit stay flat", and of 2026-11-30 "only the
 * context's own files sit at a module package's root", "every test of a module package sits in a module's folder"
 * and "a flat package's tests stay flat"). The law reads paths and `package.json` files alone, never a file's text:
 *
 * 1. A package with module folders is a slice's web package (layer `web`), the review region (layer `review`) and the
 *    app's `src/web/` (`internal/uiPackages.ts` says which workspaces those are). Each lists its modules in its
 *    `package.json` as `"beep": { "modules": ["Notices", …] }`, an empty list while it has none; a list missing there
 *    is refused, and so is a list on any other package: the client, the kit and the form package stay flat, and no
 *    file or test of theirs is read.
 * 2. Every source file (a package's `src/`, the app's `src/web/`) sits in a listed module's folder
 *    (`<Module>/<Stem>.<kind>.<ext>`, `<Module>/values/<Name>.value.ts`), or at the root when its stem is the
 *    package's context (`beep.context`: `Catalog.runtime.ts`) or it is the app's entry (`web.main.tsx`, `index.css`);
 *    a folder that is no listed module (the package's own `values/` included) is refused, as is a file deeper than
 *    that.
 * 3. Every test (`*.test.ts`, `*.test.tsx`) sits in `test/<Module>/` (the app's `test/web/<Module>/`) of a listed
 *    module; a file under `test/` that is no `*.test.ts(x)` (in `test/support/`, `test/fixtures/`, a helper) is no
 *    test and not read, nor is the drift test `//#encoded:write` writes at `test/Encoded.types.test.ts`, nor the
 *    app's `test/` outside `test/web/`.
 *
 * A file under an `internal/` folder is block-files' (`src/internal/` holds `identity.ts` and nothing else) and is not
 * read here, so no file is in two ledgers for one reason. The rule is read from paths alone (`internal/
 * moduleFoldersCode.ts`), so it cannot say which module a file belongs to: a sentence names the folder when the
 * file's stem starts with a listed module's name, and otherwise says to choose the module that shows it.
 *
 * `ledgers/module-folders.json`, in each package, names the files that sat out of place on 2026-11-30, each at 1;
 * it only shrinks (`internal/ledger.ts`, compared with the ledger where the branch left main), and a file's line
 * comes off in the commit that moves it into its module. A file moved to another wrong place takes its line along.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import type { Layer } from "./Kinds.schema.ts"
import { layerOf } from "./Kinds.schema.ts"
import type { Ledger } from "./internal/ledger.ts"
import {
  Standing,
  ledgerAgainst,
  ledgerFiles,
  ledgerShard,
  readLedger,
  standingOf,
  standingWords
} from "./internal/ledger.ts"
import { committedFiles, ledgerLawCases, standingFindingFields } from "./internal/listed.ts"
import {
  ModuleFault,
  ModulePackage,
  appEntry,
  contextStem,
  listFaults,
  placeSource,
  placeTest,
  readsSource,
  readsTest
} from "./internal/moduleFoldersCode.ts"
import type { UiPackage } from "./internal/uiPackages.ts"
import { isVendoredUi, uiPackages } from "./internal/uiPackages.ts"

const $I = $RepoCliId.create("commands/Laws/ModuleFolders.rules")

/** The ledger's file, from each package's folder. */
export const moduleFoldersLedger = ledgerShard("module-folders")

/** Where the rule is written, from the root: every sentence points to it. */
const standard = `docs/architecture.md, "Folders, and one to a file"`

/** The layers whose package has module folders; the app's `src/web/` is layer `app`. */
const moduleLayers: ReadonlyArray<Layer> = ["web", "review", "app"]

/**
 * What `laws module-folders` finds: nothing; a refusal and each misplaced file, with what is wrong and where it goes;
 * a package's list of modules that does not hold; a listed file whose standing moved; and what the ledger says.
 *
 * @category schemas
 */
export const ModuleFoldersFinding = S.TaggedUnion({
  Clean: {
    listed: S.Int.pipe(S.annotateKey({ description: "How many misplaced files the ledger still lists" }))
  },
  ...ledgerLawCases,
  At: {
    file: S.String.pipe(S.annotateKey({ description: "The misplaced file, from the root" })),
    fault: ModuleFault.pipe(S.annotateKey({ description: "What is wrong with where it sits" })),
    goes: S.String.pipe(S.annotateKey({ description: "Where it goes, as the end of a sentence" })),
    manifest: S.String.pipe(S.annotateKey({ description: "The package.json that lists the package's modules" })),
    listsNone: S.Boolean.pipe(
      S.annotateKey({ description: "Whether that package.json lists no module yet, so one must be made and listed" })
    )
  },
  List: {
    manifest: S.String.pipe(S.annotateKey({ description: "The package.json whose beep.modules does not hold" })),
    says: S.String.pipe(S.annotateKey({ description: "What is wrong with it, and what to write" }))
  },
  Standing: {
    file: S.String.pipe(S.annotateKey({ description: "A listed file whose standing moved" })),
    grew: S.Boolean.pipe(
      S.annotateKey({ description: "Whether it gained a place, which a path cannot: always false" })
    ),
    ...standingFindingFields()
  }
}).pipe(
  $I.annoteSchema("ModuleFoldersFinding", {
    description:
      "Every file of a package with module folders sits in a listed module, or a refusal and each one that does not"
  })
)

/**
 * The decoded value of `ModuleFoldersFinding`.
 *
 * @category models
 */
export type ModuleFoldersFinding = typeof ModuleFoldersFinding.Type

/**
 * The encoded value of `ModuleFoldersFinding`, written out.
 *
 * @category models
 */
export declare namespace ModuleFoldersFinding {
  export type Encoded =
    | { readonly _tag: "Clean"; readonly listed: number }
    | { readonly _tag: "Refused"; readonly broken: boolean }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | {
        readonly _tag: "At"
        readonly file: string
        readonly fault: ModuleFault.Encoded
        readonly goes: string
        readonly manifest: string
        readonly listsNone: boolean
      }
    | { readonly _tag: "List"; readonly manifest: string; readonly says: string }
    | { readonly _tag: "Standing"; readonly file: string; readonly grew: boolean; readonly words: string }
    | { readonly _tag: "Ledger"; readonly said: string }
}

/** What is wrong with where one file sits, and where it goes. */
const atWords = (at: {
  readonly fault: ModuleFault
  readonly goes: string
  readonly manifest: string
  readonly listsNone: boolean
}): string => {
  const listedIn = `the modules listed in beep.modules of ${at.manifest}`
  // Where the package lists no module yet, the module the file goes to must first be made and listed.
  const among = at.listsNone
    ? `once you make that module's folder and list it in beep.modules of ${at.manifest}, which lists none yet`
    : `one of ${listedIn}`
  switch (at.fault) {
    case "root":
      return `sits at the root of its package's source, where only the context's own files sit (a stem that is the package's context, as Catalog.runtime.ts, and the app's entry): move it ${at.goes}, ${among}; see ${standard}`
    case "stray":
      return `sits in a folder that is not one of ${listedIn}: move it ${at.goes}, or list its module there; see ${standard}`
    case "deep":
      return `sits below its module's folder, where only values/ sits: move it ${at.goes}; see ${standard}`
    case "loose-value":
      return `is a value outside values/: move it ${at.goes}; see ${standard}`
    case "not-a-value":
      return `sits in values/, which holds .value.ts files only: move it ${at.goes}; see ${standard}`
    case "test":
      return `is a test outside the test folder of a listed module: move it ${at.goes}, ${among}; see ${standard}`
  }
}

/** What the law reads, and what it leaves, as the output names them each time. */
const notRead = `the packages with module folders are read (a slice's web package, the review region, the app's src/web/ and test/web/), from their paths and package.json alone; internal/ folders are block-files', a file under test/ that is no *.test.ts(x) is no test, nor is the drift test encoded:write writes, and a flat package (the client, the kit, the form package) is not read; the files in ${moduleFoldersLedger} are listed`

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const moduleFoldersSentence: (finding: ModuleFoldersFinding) => Line = ModuleFoldersFinding.match({
  Clean: ({ listed }) =>
    out(
      listed === 0
        ? `module-folders:check OK  every file of a package with module folders sits in a listed module or among the context's own files, and every test in test/<Module>/ (${notRead})`
        : `module-folders:check OK  no new file out of its module: ${moduleFoldersLedger} still lists ${listed === 1 ? "1 file" : `${listed} files`} out of place (${notRead})`
    ),
  Refused: ({ broken }) =>
    broken
      ? err(
          `module-folders:check FAIL  a file of a package with module folders is out of its module, or a list of modules does not hold. Do what each line says (${notRead}):`
        )
      : err(`module-folders:check FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
  Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
  At: ({ file, ...at }) => err(`${file}  ${atWords(at)}`),
  List: ({ manifest, says }) => err(`${manifest}  ${says}; see ${standard}`),
  Standing: ({ file, words }) => err(`${file}  ${words}`),
  Ledger: ({ said }) => err(said)
})

/** A refusal and its problems, or a clean answer, with how many files the ledger lists, when there are none. */
const answered = (input: {
  readonly problems: ReadonlyArray<ModuleFoldersFinding>
  readonly listed: number
}): ReadonlyArray<ModuleFoldersFinding> =>
  A.isReadonlyArrayNonEmpty(input.problems)
    ? A.prepend(
        input.problems,
        ModuleFoldersFinding.cases.Refused.make({
          broken: A.some(
            input.problems,
            (problem) => ModuleFoldersFinding.guards.At(problem) || ModuleFoldersFinding.guards.List(problem)
          )
        })
      )
    : A.of(ModuleFoldersFinding.cases.Clean.make({ listed: input.listed }))

/** What one read file says against the ledger: its finding when it is not listed, else how its standing moved. */
const againstLedger =
  (ledger: Ledger) =>
  (at: {
    readonly file: string
    readonly found: O.Option<ModuleFoldersFinding>
  }): ReadonlyArray<ModuleFoldersFinding> =>
    O.match(standingOf(ledger, { file: at.file, now: O.isSome(at.found) ? 1 : 0 }), {
      onNone: () => O.toArray(at.found),
      onSome: (standing) =>
        O.match(standingWords(standing, moduleFoldersLedger), {
          onNone: () => A.empty<ModuleFoldersFinding>(),
          onSome: (words) =>
            A.of<ModuleFoldersFinding>(
              ModuleFoldersFinding.cases.Standing.make({ file: at.file, words, grew: Standing.$is("Grew")(standing) })
            )
        })
    })

/** One workspace as the law reads it: its folder from the root, its `beep` block, and its manifest's path. */
interface Declared {
  readonly dir: string
  readonly manifest: string
  readonly layer: O.Option<Layer>
  readonly context: O.Option<string>
  readonly modules: O.Option<ReadonlyArray<string>>
}

/** A package with module folders, from the UI package it is and what its manifest declares. */
const modulePackageOf = ({
  declared,
  modules,
  ui
}: {
  readonly ui: UiPackage
  readonly declared: Declared
  readonly modules: ReadonlyArray<string>
}): ModulePackage => {
  const sourceRoot = ui.layer === "app" ? ui.folder : `${ui.dir}src/`
  return ModulePackage.make({
    dir: ui.dir,
    sourceRoot,
    testRoot: `${ui.dir}test/${Str.slice(`${ui.dir}src/`.length)(sourceRoot)}`,
    modules,
    rootStems: O.toArray(O.map(declared.context, contextStem)),
    entry: ui.layer === "app" ? appEntry : []
  })
}

/**
 * Reads where every file of a package with module folders sits, and each package's list of modules, from the
 * repository's root, and holds what it finds to the ledger.
 *
 * @category rules
 */
export const moduleFolders = Effect.fn("ModuleFolders.moduleFolders")(function* (): Effect.fn.Return<
  ReadonlyArray<ModuleFoldersFinding>,
  RepoError,
  Repo
> {
  const ledger = yield* readLedger(moduleFoldersLedger)
  if (Result.isFailure(ledger)) {
    return A.make(
      ModuleFoldersFinding.cases.Refused.make({ broken: false }),
      ModuleFoldersFinding.cases.Ledger.make({ said: ledger.failure })
    )
  }
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  const declared: ReadonlyArray<Declared> = A.map(workspaces, (workspace): Declared => {
    const rel = repo.relative(workspace.dir, repo.root)
    const dir = Str.endsWith("/")(rel) ? rel : `${rel}/`
    const family = O.flatMap(workspace.manifest.beep, (block) => block.family)
    const layer = O.flatMap(workspace.manifest.beep, (block) => block.layer)
    return {
      dir,
      manifest: `${dir}package.json`,
      layer: layerOf({ dir: rel, family, layer }),
      context: O.flatMap(workspace.manifest.beep, (block) => block.context),
      modules: O.flatMap(workspace.manifest.beep, (block) => block.modules)
    }
  })
  const byDir = R.fromEntries(A.map(declared, (one) => [one.dir, one] as const))
  const ui = yield* uiPackages()
  const modular = A.filter(ui, (one) => A.contains(moduleLayers, one.layer))
  const modularDirs = A.map(modular, (ui) => ui.dir)
  // A package with module folders lists them, an empty list while it has none; no other package lists any.
  const unlisted = A.flatMap(modular, (ui) =>
    O.match(
      O.flatMap(R.get(byDir, ui.dir), (one) => one.modules),
      {
        onSome: () => [],
        onNone: () => [
          ModuleFoldersFinding.cases.List.make({
            manifest: `${ui.dir}package.json`,
            says: `lists no module folders, though its package has them (a slice's web package, the review region, the app's src/web/): write "beep": { "modules": [...] }, each module a folder named for what the person sees, [] while it has none`
          })
        ]
      }
    )
  )
  const flat = A.flatMap(
    A.filter(declared, (one: Declared) => O.isSome(one.modules) && !A.contains(modularDirs, one.dir)),
    (one: Declared) => [
      ModuleFoldersFinding.cases.List.make({
        manifest: one.manifest,
        says: "lists module folders, but its package is flat (only a slice's web package, the review region and the app's src/web/ have module folders): take beep.modules off"
      })
    ]
  )
  const packages = A.getSomes(
    A.map(modular, (ui) =>
      O.flatMap(R.get(byDir, ui.dir), (one) =>
        O.map(one.modules, (modules) => modulePackageOf({ ui, declared: one, modules }))
      )
    )
  )
  const listed = yield* committedFiles(
    (file) => !isVendoredUi(file) && A.some(packages, (pkg) => readsSource(file, pkg) || readsTest(file, pkg))
  )
  if (Result.isFailure(listed)) {
    return A.make(
      ModuleFoldersFinding.cases.Refused.make({ broken: false }),
      ModuleFoldersFinding.cases.Unlisted.make({ why: listed.failure })
    )
  }
  const files = listed.success
  const placed = A.flatMap(packages, (pkg) => {
    const manifest = `${pkg.dir}package.json`
    const at =
      (place: (file: string) => O.Option<{ readonly fault: ModuleFault; readonly goes: string }>) =>
      (file: string) => ({
        file,
        found: O.map(place(file), (misplaced) =>
          ModuleFoldersFinding.cases.At.make({
            file,
            fault: misplaced.fault,
            goes: misplaced.goes,
            manifest,
            listsNone: A.isReadonlyArrayEmpty(pkg.modules)
          })
        )
      })
    const sources = A.filter(files, readsSource(pkg))
    return A.appendAll(A.map(sources, at(placeSource(pkg))), A.map(A.filter(files, readsTest(pkg)), at(placeTest(pkg))))
  })
  const lists = A.flatMap(packages, (pkg) =>
    A.map(listFaults(pkg, A.filter(files, readsSource(pkg))), (says) =>
      ModuleFoldersFinding.cases.List.make({ manifest: `${pkg.dir}package.json`, says })
    )
  )
  const held = A.flatMap(placed, againstLedger(ledger.success))
  const against = yield* ledgerAgainst({
    path: moduleFoldersLedger,
    now: ledger.success,
    files: A.map(placed, (one) => one.file)
  })
  return answered({
    problems: A.flatten([
      A.map(against, (said) => ModuleFoldersFinding.cases.Ledger.make({ said })),
      unlisted,
      flat,
      lists,
      held
    ]),
    listed: A.length(ledgerFiles(ledger.success))
  })
})
