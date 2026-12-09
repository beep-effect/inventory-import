/**
 * The empty shell passes the laws (goals/create-package, step 3; round two, "How is the generator held?"): one package
 * of every family and layer or kind is made through the command's own task, with its root registration, and then the
 * repository's laws, `config-sync --check`, the formatter's check, and each package's own `check`, `lint` and `test`
 * scripts run over them. Slow, because it starts the compiler, the linter and vitest for each of thirteen packages. The
 * web and review packages are made with a first module, as a package with module folders is, and their shells write
 * its data file (decisions of 2026-11-30): `laws module-folders` and the other laws of the UI grammar pass them clean.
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
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import type { ToolAnswer } from "../src/Repo.service.ts"
import { Repo } from "../src/Repo.service.ts"
import { targetOf } from "../src/commands/CreatePackage/CreatePackage.rules.ts"
import { PackageRequest, PackageTarget } from "../src/commands/CreatePackage/CreatePackage.schema.ts"
import type { Tools } from "../src/commands/CreatePackage/CreatePackage.task.ts"
import { createPackage, rootFormat } from "../src/commands/CreatePackage/CreatePackage.task.ts"
import { lines } from "./support/sync.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const here = new URL("../../../../../", import.meta.url).pathname
const cli = `${here}packages/tooling/tool/cli/src/bin.main.ts`

/** One package of every family and layer or kind, each named apart so all thirteen sit in one repository. */
const requests: ReadonlyArray<PackageRequest.Encoded> = [
  { name: "pricing", family: "context", layer: "contract" },
  { name: "pricing", family: "context", layer: "domain" },
  { name: "pricing", family: "context", layer: "host" },
  { name: "pricing", family: "context", layer: "web", module: "Prices" },
  { name: "stripe", family: "drivers" },
  { name: "clipboard", family: "foundation", kind: "browser" },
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
  "atom-builds",
  "atom-names",
  "block-files",
  "boundaries",
  "cause-string",
  "collections",
  "component-names",
  "defaults",
  "deprecated-apis",
  "dual",
  "empty-checks",
  "event-props",
  "exports",
  "fallow-projects",
  "fn-return",
  "identity",
  "imports",
  "keys",
  "misused-spread",
  "module-folders",
  "module-headers",
  "native-arrays",
  "opaque-structs",
  "pattern-keys",
  "promises",
  "props-types",
  "readonly",
  "schema-types",
  "screens",
  "scripts",
  "service-shape",
  "swallow",
  "tags",
  "throw",
  "try",
  "typed-lint",
  "words"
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
  ".oxlintrc.misused-spread.jsonc",
  ".oxlintrc.promises.jsonc",
  ".oxlintrc.shadcn.jsonc",
  ".oxlintrc.sort-imports.jsonc",
  ".oxlintrc.type-imports.jsonc",
  ".oxlintrc.typed-lint.jsonc",
  ".oxlintrc.web.jsonc"
]

// The root a package is registered in: its workspaces, fallow's projects, the app's two screen lists.
const root = {
  "package.json": json({ name: "root", private: true, workspaces: ["apps/*", "packages/foundation/browser/browser"] }),
  "tsconfig.json": json({ files: [], references: [] }),
  ".fallowrc.jsonc": lines([
    "{",
    '  "typeAware": {',
    '    "projects": [',
    '      "apps/inventory/tsconfig.json",',
    '      "apps/inventory/tsconfig.public.json",',
    '      "packages/foundation/browser/browser/tsconfig.json",',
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
  // The package whose source exports perKey, where laws atom-builds lets Atom.family be called: this repository's is
  // @beep/browser (packages/foundation/browser/browser/src/PerKey.runtime.ts), which the temporary one does not hold,
  // so a stand-in at the same path declares it as that file does. The browser shell the test makes is named clipboard,
  // so its folder does not meet this one. Its body reads a stored atom without the O.match whose onSome gives its value
  // back, which the real file keeps by its line in defaults-baseline.json and the temporary repository has no line for.
  "packages/foundation/browser/browser/package.json": json({
    name: "@beep/browser",
    private: true,
    scripts: {},
    dependencies: { effect: "catalog:" },
    beep: { family: "foundation", kind: "browser" }
  }),
  "packages/foundation/browser/browser/tsconfig.json": json({
    extends: "../../../../tsconfig.base.json",
    include: ["src"],
    compilerOptions: { lib: ["ESNext", "DOM"], module: "esnext", moduleResolution: "bundler", types: [] }
  }),
  "packages/foundation/browser/browser/src/PerKey.runtime.ts": lines([
    "/**",
    " * A stand-in for @beep/browser's perKey, as packages/foundation/browser/browser/src/PerKey.runtime.ts declares it.",
    " *",
    " * @packageDocumentation",
    " */",
    "",
    'import * as MutableHashMap from "effect/MutableHashMap"',
    'import * as O from "effect/Option"',
    "",
    "/** One atom per key, made on first use and held with an ordinary reference. */",
    "export const perKey = <K, A>(make: (key: K) => A): ((key: K) => A) => {",
    "  const made = MutableHashMap.empty<K, A>()",
    "  return (key) => {",
    "    const stored = MutableHashMap.get(made, key)",
    "    if (O.isSome(stored)) return stored.value",
    "    const atom = make(key)",
    "    MutableHashMap.set(made, key, atom)",
    "    return atom",
    "  }",
    "}"
  ]),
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
    (request) => targetOf(requestOf(request)).pipe(Effect.fromResult, Effect.orDie, Effect.map(PackageTarget.folderOf)),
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

  const bun: {
    (cwd: string): (args: ReadonlyArray<string>) => Effect.Effect<ToolAnswer, RepoError>
    (args: ReadonlyArray<string>, cwd: string): Effect.Effect<ToolAnswer, RepoError>
  } = dual(2, (args: ReadonlyArray<string>, cwd: string) => repo.run("bun", args, { cwd, env: { LEDGER_BASE: "" } }))
  const lawFailures = yield* Effect.forEach(
    laws,
    (law) =>
      Effect.map(bun([cli, "laws", law], repo.root), (answer) =>
        failure({
          what: `laws ${law}`,
          answer: held(answer)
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
      const folder = PackageTarget.folderOf(target)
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
  // Thirteen packages, each type-checked twice, linted and tested, and 35 laws: about two minutes on a workstation.
  it.effect(
    "passes the laws, config-sync, the formatter and its own check, lint and test, for every family and layer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const failures = yield* inTree(root, madeAndChecked())
      expect(failures).toStrictEqual([])
    }),
    { timeout: 900_000 }
  )
})
