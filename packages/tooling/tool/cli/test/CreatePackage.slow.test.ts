/**
 * The empty shell passes the laws (goals/create-package, step 3; round two, "How is the generator held?"): one package
 * of every family and layer or kind is made through the command's own task, with its root registration, and then the
 * repository's laws, `config-sync --check`, the formatter's check, and each package's own `check`, `lint` and `test`
 * scripts run over them. Slow, because it starts the compiler, the linter and vitest for each of twelve packages.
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
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { folderOf, targetOf } from "../src/commands/CreatePackage/CreatePackage.rules.ts"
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
  { name: "pricing", family: "context", layer: "web" },
  { name: "stripe", family: "drivers" },
  { name: "shapes", family: "foundation", kind: "modeling" },
  { name: "money", family: "foundation", kind: "primitive" },
  { name: "fakes", family: "foundation", kind: "testing" },
  { name: "brands", family: "foundation", kind: "typing" },
  { name: "release-notes", family: "tooling" },
  { name: "charts", family: "ui-system", layer: "review" },
  { name: "gauges", family: "ui-system", layer: "library" }
]

const requestOf = (encoded: PackageRequest.Encoded): PackageRequest =>
  PackageRequest.make({
    name: encoded.name,
    family: encoded.family,
    layer: O.fromUndefinedOr(encoded.layer),
    kind: O.fromUndefinedOr(encoded.kind)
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

/** Root files the new packages' configuration names, copied from this repository as they are. */
const copied = [
  "tsconfig.base.json",
  "vitest.shared.ts",
  "vitest.retries.ts",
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
  ".fallowrc.jsonc": lines(["{", '  "typeAware": {', '    "projects": []', "  }", "}"]),
  "apps/inventory/package.json": json({ name: "@inventory/app", private: true, scripts: { check: "true" } }),
  "apps/inventory/vite.config.ts": lines(["const screenPackages = {", "}"]),
  "apps/inventory/src/web/index.css": lines(['@import "tailwindcss";', '@source "./";']),
  // The theme a web package's components.json names: the kit's, which this repository holds and the temporary one
  // does not otherwise.
  "packages/foundation/ui-system/ui/src/theme.css": "\n"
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

const madeAndChecked = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  yield* Effect.forEach(
    copied,
    Effect.fnUntraced(function* (file): Effect.fn.Return<void, RepoError> {
      const text = yield* repo.text(repo.join(here, file))
      yield* repo.write(repo.join(repo.root, file), text)
    }),
    { concurrency: 1, discard: true }
  )
  yield* repo.run("ln", ["-s", repo.join(here, "node_modules"), repo.join(repo.root, "node_modules")])
  yield* onMain()
  yield* Effect.forEach(requests, (request) => createPackage(requestOf(request), tools), {
    concurrency: 1,
    discard: true
  })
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

  const bun = (args: ReadonlyArray<string>, cwd: string) => repo.run("bun", args, { cwd, env: { LEDGER_BASE: "" } })
  const lawFailures = yield* Effect.forEach(
    laws,
    (law) => Effect.map(bun([cli, "laws", law], repo.root), (answer) => failure({ what: `laws ${law}`, answer })),
    { concurrency: 1 }
  )
  const synced = yield* bun([cli, "config-sync", "--check"], repo.root)
  const formatted = yield* repo.run(repo.join(repo.root, "node_modules", ".bin", "oxfmt"), ["--check", "packages"], {
    cwd: repo.root
  })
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
  // Twelve packages, each type-checked twice, linted and tested, and 27 laws: about two minutes on a workstation.
  it.effect(
    "passes the laws, config-sync, the formatter and its own check, lint and test, for every family and layer",
    () =>
      Effect.gen(function* () {
        const failures = yield* inTree(root, madeAndChecked())
        expect(failures).toStrictEqual([])
      }),
    { timeout: 900_000 }
  )
})
