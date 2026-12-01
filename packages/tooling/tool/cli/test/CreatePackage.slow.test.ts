/**
 * The empty shell passes the laws (goals/create-package, step 3; round two, "How is the generator held?"): one package
 * of every family and layer or kind is made through the command's own task, with its root registration, and then the
 * repository's laws, `config-sync --check`, the formatter's check, and each package's own `check`, `lint` and `test`
 * scripts run over them. Slow, because it starts the compiler, the linter and vitest for each of twelve packages. The
 * web and review packages are made with a first module, as a package with module folders is (decision of 2026-11-30).
 *
 * The packages are made in a temporary repository, not in this one: its root holds the configuration the packages
 * name (the compiler profile, vitest's shared limits, the lint and format settings) copied from this repository, an
 * app with its two screen lists, and a link to this repository's root install, so `effect` and `@beep/identity`
 * resolve as they do for a real package. The install is a stand-in: a real `bun install` there would write through
 * the link into this repository's `node_modules`. Nothing is written in this repository's tree.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { folderOf, moduleOf, targetOf } from "../src/commands/CreatePackage/CreatePackage.rules.ts"
import { PackageRequest } from "../src/commands/CreatePackage/CreatePackage.schema.ts"
import type { Tools } from "../src/commands/CreatePackage/CreatePackage.task.ts"
import { createPackage, rootFormat } from "../src/commands/CreatePackage/CreatePackage.task.ts"
import { lines } from "./support/sync.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const here = new URL("../../../../../", import.meta.url).pathname
const cli = `${here}packages/tooling/tool/cli/src/bin.main.ts`

/** One package of every family and layer or kind, each named apart so all twelve sit in one repository. */
const requests: ReadonlyArray<PackageRequest.Encoded> = [
  { name: "pricing", family: "context", layer: "contract" },
  { name: "pricing", family: "context", layer: "domain" },
  { name: "pricing", family: "context", layer: "host" },
  { name: "pricing", family: "context", layer: "web", module: "Prices" },
  { name: "stripe", family: "drivers" },
  { name: "shapes", family: "foundation", kind: "modeling" },
  { name: "money", family: "foundation", kind: "primitive" },
  { name: "fakes", family: "foundation", kind: "testing" },
  { name: "brands", family: "foundation", kind: "typing" },
  { name: "release-notes", family: "tooling" },
  { name: "charts", family: "ui-system", layer: "review", module: "Charts" },
  { name: "gauges", family: "ui-system", layer: "library" }
]

const requestOf = (encoded: PackageRequest.Encoded): PackageRequest =>
  PackageRequest.make({
    name: encoded.name,
    family: encoded.family,
    layer: O.fromUndefinedOr(encoded.layer),
    kind: O.fromUndefinedOr(encoded.kind),
    module: O.fromUndefinedOr(encoded.module)
  })

/** The laws a package's files can break; the ones about other things (ledgers, decisions, hooks) read none of them. */
const laws = [
  "assertions",
  "block-files",
  "boundaries",
  "cause-string",
  "collections",
  "defaults",
  "deprecated-apis",
  "dual",
  "empty-checks",
  "exports",
  "fallow-projects",
  "fn-return",
  "imports",
  "keys",
  "module-folders",
  "module-headers",
  "native-arrays",
  "opaque-structs",
  "promises",
  "readonly",
  "schema-types",
  "screens",
  "scripts",
  "service-shape",
  "swallow",
  "tags",
  "throw",
  "try"
]

const assertionLists = ".oxlintrc.assertions.jsonc"

/**
 * The assertion ban's settings without the files its lists excuse: those are this repository's, named again in its
 * ledger, which the temporary repository has empty. The one file the ban always excuses, the unsafe assertion's own,
 * is written in place in the list and copied.
 */
const withoutListedFiles = (text: string): string =>
  A.join(
    A.filter(Str.split("\n")(text), (line) => !/^\s*"(?:apps|packages)\/[^"]*",?$/.test(line)),
    "\n"
  )

/** Root files the new packages' configuration names, copied from this repository as they are. */
const copied = [
  // The app's one browser script, which the scripts law excepts by name, with the project that holds it.
  "apps/inventory/public/theme-init.js",
  "apps/inventory/tsconfig.public.json",
  // The unsafe assertion, which the assertion ban always excuses and so reads.
  "packages/foundation/typing/unsafe-assert/package.json",
  "packages/foundation/typing/unsafe-assert/src/unsafeAssert.ts",
  "packages/foundation/typing/unsafe-assert/tsconfig.json",
  "tsconfig.base.json",
  "tsconfig.config.json",
  "vitest.shared.ts",
  ".oxfmtrc.json",
  ".oxlintrc.assertions.jsonc",
  ".oxlintrc.atoms.jsonc",
  ".oxlintrc.deprecated-apis.jsonc",
  ".oxlintrc.fast-refresh.jsonc",
  ".oxlintrc.promises.jsonc",
  ".oxlintrc.shadcn.jsonc",
  ".oxlintrc.sort-imports.jsonc",
  ".oxlintrc.type-imports.jsonc",
  ".oxlintrc.web.jsonc"
]

// The root a package is registered in: its workspaces, fallow's projects, the app's two screen lists.
const root = {
  "package.json": json({ name: "root", private: true, workspaces: ["apps/*"] }),
  "tsconfig.json": json({ files: [], references: [] }),
  ".fallowrc.jsonc": lines([
    "{",
    '  "typeAware": {',
    '    "projects": [',
    '      "apps/inventory/tsconfig.json",',
    '      "apps/inventory/tsconfig.public.json",',
    '      "packages/foundation/typing/unsafe-assert/tsconfig.json",',
    '      "tsconfig.config.json"',
    "    ]",
    "  }",
    "}"
  ]),
  // The app's own project, which holds its vite.config.ts as the real app's does.
  "apps/inventory/tsconfig.json": json({
    extends: "../../tsconfig.base.json",
    include: ["vite.config.ts"],
    compilerOptions: { types: ["node"] }
  }),
  // The other place the scripts law excepts by name, which must hold a file for the exception to stand.
  ".agents/skills/example/SKILL.md": "# example\n",
  // The app's src/web/ has module folders, and lists none.
  "apps/inventory/package.json": json({
    name: "@inventory/app",
    private: true,
    scripts: { check: "true" },
    beep: { modules: [] }
  }),
  "apps/inventory/vite.config.ts": lines(["const screenPackages = {", "}"]),
  "apps/inventory/src/web/index.css": lines(['@import "tailwindcss";', '@source "./";']),
  // The theme a web package's components.json names: the kit's, which this repository holds and the temporary one
  // does not otherwise.
  "packages/foundation/ui-system/ui/src/theme.css": "\n",
  // The ledgers the bans read, empty: this repository's name files the temporary one does not hold, and a new package
  // inherits no place in any of them.
  ...R.fromEntries(
    A.map(
      ["assertions", "dual", "readonly", "scripts", "unsafe-asserts"],
      (ledger) => [`packages/tooling/tool/cli/ledgers/${ledger}.json`, "{}\n"] as const
    )
  )
}

// The install is said to have run, and does nothing: a real one would write through the link into this repository.
const tools: Tools = {
  install: Effect.succeed({ code: 0, output: "" }),
  format: rootFormat
}

/** A tool's run as one line of what failed, or none when it passed. */
const failure = (input: {
  readonly what: string
  readonly answer: { readonly code: number; readonly stdout: string; readonly stderr: string }
}): ReadonlyArray<string> =>
  input.answer.code === 0
    ? []
    : [`${input.what} exited ${input.answer.code}:\n${Str.trim(`${input.answer.stdout}\n${input.answer.stderr}`)}`]

/**
 * A law's answer with what only this repository holds set aside: `defaults` names its exemptions by path, and a file
 * of this repository the temporary one does not hold is "named in the law's exemptions but is not a file the law
 * reads". A law that said nothing else passed over the new packages.
 */
const held = (answer: {
  readonly code: number
  readonly stdout: string
  readonly stderr: string
}): { readonly code: number; readonly stdout: string; readonly stderr: string } => {
  const said = A.filter(
    Str.split("\n")(`${answer.stdout}\n${answer.stderr}`),
    (line) =>
      Str.isNonEmpty(line) &&
      !Str.includes(" OK  ")(line) &&
      !Str.includes("defaults-baseline.json, or what the law reads, does not hold")(line) &&
      !Str.includes("is named in the law's exemptions but is not a file the law reads")(line)
  )
  return answer.code !== 0 && A.isReadonlyArrayEmpty(said) ? { ...answer, code: 0 } : answer
}

/**
 * What `laws module-folders` says of a shell with module folders while which file a new module starts with is open
 * (a question for Benjamin, goals/ui-grammar/history/2026-11-30-step-6-create-package-module.md): the shell lists its
 * first module, whose folder holds no source file yet. These lines, and only these, are set aside, so the law's run
 * fails on any other line; and once a shell writes a file there the law passes, and this test says the set-aside is
 * no longer needed.
 */
const emptyModule = (shell: { readonly folder: string; readonly module: string }): string =>
  `${shell.folder}/package.json  lists the module "${shell.module}", but ${shell.folder}/src/${shell.module}/ holds no file: take it off the list, or move the module's files there; see docs/architecture.md, "Folders, and one to a file"`

const withoutEmptyModules =
  (expected: ReadonlyArray<string>) =>
  (answer: {
    readonly code: number
    readonly stdout: string
    readonly stderr: string
  }): { readonly code: number; readonly stdout: string; readonly stderr: string } => {
    if (answer.code === 0) {
      return {
        code: 1,
        stdout: "",
        stderr:
          "laws module-folders passed the web and review shells: their first module holds a file now, so take off emptyModule and its set-aside"
      }
    }
    const said = A.filter(
      Str.split("\n")(`${answer.stdout}\n${answer.stderr}`),
      (line) => Str.isNonEmpty(line) && !Str.startsWith("module-folders:check FAIL  ")(line)
    )
    return A.join(A.sort(said, Order.String), "\n") === A.join(A.sort(expected, Order.String), "\n")
      ? { ...answer, code: 0 }
      : answer
  }

const madeAndChecked = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  yield* Effect.forEach(
    copied,
    Effect.fnUntraced(function* (file): Effect.fn.Return<void, RepoError> {
      const text = yield* repo.text(repo.join(here, file))
      yield* repo.write(repo.join(repo.root, file), file === assertionLists ? withoutListedFiles(text) : text)
    }),
    { concurrency: 1, discard: true }
  )
  yield* repo.run("ln", ["-s", repo.join(here, "node_modules"), repo.join(repo.root, "node_modules")])
  yield* onMain()
  yield* Effect.forEach(requests, (request) => createPackage(requestOf(request), tools), {
    concurrency: 1,
    discard: true
  })
  const domainTurbo = yield* repo.text(repo.join(repo.root, "packages/pricing/domain/turbo.json"))
  const rootVitestInputs = A.filter(Str.split("\n")(domainTurbo), Str.includes('"$TURBO_ROOT$/vitest.'))
  expect(A.map(rootVitestInputs, Str.trim)).toStrictEqual([
    '"$TURBO_ROOT$/vitest.shared.ts"',
    '"$TURBO_ROOT$/vitest.shared.ts"'
  ])
  const made = yield* Effect.forEach(
    requests,
    (request) => targetOf(requestOf(request)).pipe(Effect.fromResult, Effect.orDie, Effect.map(folderOf)),
    { concurrency: 1 }
  )
  // The laws that read what git holds read the new packages as committed: they are what a branch would add.
  yield* repo.run("git", ["add", "--all"])
  yield* repo.run("git", [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.test",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-q",
    "-m",
    "packages"
  ])

  const shells = yield* Effect.forEach(
    requests,
    (request) =>
      targetOf(requestOf(request)).pipe(
        Effect.fromResult,
        Effect.orDie,
        Effect.map((target) => O.map(moduleOf(target), (module) => ({ folder: folderOf(target), module })))
      ),
    { concurrency: 1 }
  )
  const emptyModules = A.map(A.getSomes(shells), emptyModule)
  expect(A.length(emptyModules)).toBe(2)

  const bun = (args: ReadonlyArray<string>, cwd: string) => repo.run("bun", args, { cwd, env: { LEDGER_BASE: "" } })
  const lawFailures = yield* Effect.forEach(
    laws,
    (law) =>
      Effect.map(bun([cli, "laws", law], repo.root), (answer) =>
        failure({
          what: `laws ${law}`,
          answer: law === "module-folders" ? withoutEmptyModules(emptyModules)(answer) : held(answer)
        })
      ),
    { concurrency: 1 }
  )
  const synced = yield* bun([cli, "config-sync", "--check"], repo.root)
  const formatted = yield* repo.run(
    repo.join(repo.root, "node_modules", ".bin", "oxfmt"),
    ["--check", "package.json", ".fallowrc.jsonc", "apps/inventory/vite.config.ts", ...made],
    {
      cwd: repo.root
    }
  )
  const scripts = yield* Effect.forEach(
    requests,
    Effect.fnUntraced(function* (request): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
      const target = yield* targetOf(requestOf(request)).pipe(Effect.fromResult, Effect.orDie)
      const folder = folderOf(target)
      const dir = repo.join(repo.root, folder)
      const ran = yield* Effect.forEach(
        ["check", "lint", "test"],
        (script) =>
          Effect.map(bun(["run", script], dir), (answer) => failure({ what: `${folder}: ${script}`, answer })),
        { concurrency: 1 }
      )
      return A.flatten(ran)
    }),
    { concurrency: 1 }
  )
  return A.flatten<ReadonlyArray<ReadonlyArray<string>>>([
    A.flatten(lawFailures),
    failure({ what: "config-sync --check", answer: synced }),
    failure({ what: "oxfmt --check", answer: formatted }),
    A.flatten(scripts)
  ])
})

describe("create-package's empty shell", () => {
  // Twelve packages, each type-checked twice, linted and tested, and 28 laws: about two minutes on a workstation.
  it.effect(
    "passes the laws, config-sync, the formatter and its own check, lint and test, for every family and layer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const failures = yield* inTree(root, madeAndChecked())
      expect(failures).toStrictEqual([])
    }),
    { timeout: 900_000 }
  )
})
