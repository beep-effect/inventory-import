/**
 * `laws test-reads`: a test's task reads every file its tests name or import in another workspace, and a package's
 * `transit` every file the package exports from outside its source. Each way a test names a file is refused while no
 * input covers it, and passes once one does.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { TestReadsFinding, testReads } from "../src/commands/Laws/TestReads.check.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, printed } from "./support/tree.ts"

const refusal =
  "err: test-reads:check FAIL  a test reads a file its task does not, or a package exports one its transit does not, so a change to that file would leave a test out or replay an old pass:"

/** What the law prints of a repository that holds `tree`, every file of it tracked by git. */
const said = Effect.fnUntraced(function* (
  tree: Tree
): Effect.fn.Return<{ readonly failed: boolean; readonly lines: ReadonlyArray<string> }, RepoError, Scope.Scope> {
  const report = yield* inTree(
    { "package.json": json({ name: "root", workspaces: ["apps/*", "packages/*"] }), ...tree },
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* repo.run("git", ["init", "-q"])
      yield* repo.run("git", ["add", "-A"])
      return yield* Effect.map(testReads(), render(TestReadsFinding.testReadsSentence))
    })
  )
  return { failed: report.failed, lines: printed(report) }
})

const manifest = (own: R.ReadonlyRecord<string, unknown>) =>
  json({ scripts: { test: "vitest run", "test:slow": "vitest run --project slow" }, ...own })

const transit = { dependsOn: ["^transit"], inputs: ["$TURBO_DEFAULT$", "!test/**"] }

/** The root's tasks, with what a case declares for one workspace beside them. */
const turbo = (tasks: R.ReadonlyRecord<string, unknown> = {}) =>
  json({ tasks: { test: { dependsOn: ["transit"] }, "test:slow": { dependsOn: ["transit"] }, transit, ...tasks } })

/** An app that keeps a database's migrations and seeds, and one package beside it, whose tests the case writes. */
const shop = (input: { readonly name: string; readonly tests: Tree; readonly turbo: string }): Tree => ({
  "turbo.json": input.turbo,
  "apps/shop/package.json": manifest({ name: "@shop/app" }),
  "apps/shop/migrations/0001_init/migration.sql": "CREATE TABLE item (id TEXT);\n",
  "apps/shop/migrations/0002_price/migration.sql": "ALTER TABLE item ADD price TEXT;\n",
  "apps/shop/seeds/people.sql": "INSERT INTO person VALUES ('a');\n",
  "packages/host/package.json": manifest({ name: input.name }),
  ...input.tests
})

const slowTest = "packages/host/test/Store.slow.test.ts"
const migrations = 'export const at = new URL("../../../apps/shop/migrations/", import.meta.url)\n'

const unread = (input: {
  readonly by: string
  readonly place: string
  readonly task: string
  readonly rest: string
  readonly glob: string
}) =>
  `err:   ${input.by} names ${input.place}, but ${input.task} does not read ${input.rest}: add "$TURBO_ROOT$/${input.glob}" to the task's inputs (its workspace's turbo.json, or "${input.task}" in the root's), or, when less than that is read, name what is`

describe("laws test-reads", () => {
  // The four workspaces of this repository whose slow tests build the app's database without depending on the app.
  it.effect.each([
    "@inventory/access-host",
    "@inventory/catalog-host",
    "@inventory/knowledge-host",
    "@inventory/model-app"
  ])(
    "refuses the slow tests of %s when they read the app's migrations and their task does not, and passes once it does",
    Effect.fnUntraced(function* (name): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const tests = { [slowTest]: migrations }
      const task = `${name}#test:slow`
      const before = yield* said(shop({ name, tests, turbo: turbo() }))
      expect(before.failed).toBe(true)
      expect(before.lines).toEqual([
        refusal,
        unread({
          by: slowTest,
          place: "apps/shop/migrations",
          task,
          rest: "apps/shop/migrations/0001_init/migration.sql and 1 more file there",
          glob: "apps/shop/migrations/**"
        })
      ])
      const inputs = ["$TURBO_DEFAULT$", "$TURBO_ROOT$/apps/shop/migrations/**"]
      const after = yield* said(shop({ name, tests, turbo: turbo({ [task]: { dependsOn: ["transit"], inputs } }) }))
      expect(after.lines).toEqual([
        "out: test-reads:check OK  1 task reads each of the 1 place their tests name in another workspace, or their package exports from outside its source"
      ])
    })
  )

  const seed = "apps/shop/seeds/people.sql"
  it.effect.each([
    { form: "a URL", place: seed, code: 'new URL("../../../../apps/shop/seeds/people.sql", import.meta.url)' },
    {
      form: "a URL with a name put in",
      place: "apps/shop/seeds",
      code: "new URL(`../../../../apps/shop/seeds/${name}.sql`, import.meta.url)"
    },
    { form: "a glob", place: "apps/shop/seeds", code: 'import.meta.glob("../../../../apps/shop/seeds/*.sql")' },
    {
      form: "a list of globs",
      place: "apps/shop/seeds",
      code: 'import.meta.glob(["./a.ts", "../../../../apps/shop/seeds/*"])'
    },
    {
      form: "a joined path",
      place: seed,
      code: 'join(import.meta.dirname, "../../../..", "apps/shop/seeds/people.sql")'
    },
    {
      form: "a joined path with a name put in",
      place: "apps/shop/seeds",
      code: 'join(import.meta.dirname, "../../../../apps/shop/seeds", name)'
    },
    {
      form: "a template",
      place: "apps/shop/seeds",
      code: "`${import.meta.dirname}/../../../../apps/shop/seeds/${name}.sql`"
    },
    { form: "an import of text", place: seed, code: 'await import("../../../../apps/shop/seeds/people.sql?raw")' }
  ])(
    "reads $form",
    Effect.fnUntraced(function* ({ code, place }): Effect.fn.Return<void, RepoError, Scope.Scope> {
      // Named by a file the test imports, not by the test.
      const support = "packages/host/test/support/seeds.ts"
      const tests = {
        "packages/host/test/Store.test.ts": 'import { seeds } from "./support/seeds.ts"\nseeds\n',
        [support]: `declare const name: string\ndeclare const join: (...parts: Array<string>) => string\nexport const seeds = ${code}\n`
      }
      const found = yield* said(shop({ name: "@shop/host", tests, turbo: turbo() }))
      expect(found.lines).toEqual([
        refusal,
        unread({
          by: support,
          place,
          task: "@shop/host#test",
          rest: seed,
          glob: place === seed ? seed : `${place}/**`
        })
      ])
    })
  )

  // A driver runs its live tests with every other, git its integration tests with the slow ones, the catalog its folds.
  it.effect.each([
    { ending: "live", scripts: ["test"], task: "test" },
    { ending: "live", scripts: ["test", "test:live"], task: "test:live" },
    { ending: "int", scripts: ["test"], task: "test" },
    { ending: "int", scripts: ["test", "test:slow"], task: "test:slow" },
    { ending: "fold", scripts: ["test", "fold", "fold:second"], task: "fold" },
    { ending: "prove", scripts: ["test", "prove"], task: "prove" },
    { ending: "explore", scripts: ["test", "explore"], task: "explore" }
  ])(
    "holds a .$ending.test.ts of a workspace with $scripts to $task",
    Effect.fnUntraced(function* ({ ending, scripts, task }): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const file = `packages/host/test/Store.${ending}.test.ts`
      const own = { name: "@shop/host", scripts: R.fromIterableWith(scripts, (script) => [script, "vitest run"]) }
      const found = yield* said({
        ...shop({ name: "@shop/host", tests: { [file]: migrations }, turbo: turbo() }),
        "packages/host/package.json": json(own)
      })
      const words = Str.includes(`${file} names apps/shop/migrations, but @shop/host#${task} does not read`)
      expect(A.some(found.lines, words)).toBe(true)
      expect(A.some(found.lines, Str.includes("but @shop/host#test does not read"))).toBe(task === "test")
    })
  )

  it.effect(
    "passes a file that a task the test waits for reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const waits = turbo({ "@shop/host#test:slow": { dependsOn: ["transit", "@shop/app#transit"] } })
      const found = yield* said(shop({ name: "@shop/host", tests: { [slowTest]: migrations }, turbo: waits }))
      expect(found.failed).toBe(false)
    })
  )

  it.effect(
    "asks nothing for the root, for a folder source code works in, or for a file that is not there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const tests = {
        "packages/host/src/Stack.ts": 'export const app = new URL("../../../apps/shop/", import.meta.url)\n',
        "packages/host/test/Store.test.ts":
          'import { app } from "../src/Stack.ts"\napp\nnew URL("../../../", import.meta.url)\nnew URL("../../../apps/none.sql", import.meta.url)\n'
      }
      const found = yield* said(shop({ name: "@shop/host", tests, turbo: turbo() }))
      expect(found.failed).toBe(false)
    })
  )

  it.effect(
    "refuses a file a package exports from its test folder, and one that file imports, until the package's transit reads them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const tree = (tasks: R.ReadonlyRecord<string, unknown>) => ({
        "turbo.json": turbo(tasks),
        "packages/client/package.json": manifest({
          name: "@shop/client",
          exports: { "./*": "./src/*.ts", "./World": "./test/World.fixture.ts", "./rows/*": "./test/rows/*.ts" }
        }),
        "packages/client/src/Client.ts": "export const client = 1\n",
        "packages/client/test/World.fixture.ts": 'export { clock } from "./clock.ts"\n',
        "packages/client/test/clock.ts": "export const clock = 1\n",
        "packages/client/test/rows/first.ts": "export const first = 1\n",
        "packages/client/test/Client.test.ts": "export {}\n"
      })
      const task = "@shop/client#transit"
      const by = "packages/client/package.json"
      const world = "packages/client/test/World.fixture.ts"
      const first = "packages/client/test/rows/first.ts"
      const clock = "packages/client/test/clock.ts"
      const before = yield* said(tree({}))
      expect(before.lines).toEqual([
        refusal,
        unread({ by, place: world, task, rest: world, glob: world }),
        unread({ by, place: "packages/client/test/rows", task, rest: first, glob: "packages/client/test/rows/**" }),
        unread({ by: world, place: clock, task, rest: clock, glob: clock })
      ])
      const after = yield* said(
        tree({ [task]: { dependsOn: ["^transit"], inputs: ["$TURBO_DEFAULT$", "!test/**/*.test.ts"] } })
      )
      expect(after.failed).toBe(false)
    })
  )
})
