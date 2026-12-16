/**
 * Local evidence behind a guide, including the day a package gets its first public entry.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Manifest } from "../src/Repo.schema.ts"
import { Repo } from "../src/Repo.service.ts"
import { inspectReadme, readmeFindings } from "../src/commands/Docs/Readme.check.ts"
import { inGitTree, inTree, json } from "./support/tree.ts"

const root = { dir: ".", manifest: Manifest.make({ scripts: { dev: "host", check: "check" } }) }
const local = Manifest.make({ name: O.some("@beep/money"), scripts: { test: "test", check: "check" } })
const library = Manifest.make({
  name: local.name,
  scripts: local.scripts,
  exports: { "./*": "./src/*.ts", "./internal/*": null }
})
const start = "There is no public API yet. Run `bun run test` here."
const example = 'import * as Money from "@beep/money/Money"'
const text = `# @beep/money

Calculate invoice totals.

## Use

${start}

## Boundaries

Round only at settlement.

## Verify

Run \`bun run check\`.

## Related docs

[Source](src/Money.ts)
`
const findings = (input: { readonly body?: string; readonly manifest?: Manifest; readonly dir?: string }) => {
  const dir = input.dir ?? "packages/new"
  const guide = { dir, manifest: input.manifest ?? local }
  return inTree(
    {
      "package.json": json({ workspaces: ["packages/*"] }),
      [`${dir}/src/Money.ts`]: "",
      ...(input.body === undefined ? {} : R.singleton(`${dir}/README.md`, input.body))
    },
    inspectReadme({ guide, guides: [root, guide] })
  )
}

it.effect(
  "requires a new guide and retires smoke-only guidance as soon as a public entry appears",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
    const missing = yield* findings({})
    expect(missing).toStrictEqual(["packages/new/README.md: add the required guide"])
    const initial = yield* findings({ body: text })
    expect(initial).toStrictEqual([])
    const stale = yield* findings({ body: text, manifest: library })
    expect(stale).toHaveLength(1)
    const body = Str.replace(start, example)(text)
    const published = yield* findings({ body, manifest: library })
    expect(published).toStrictEqual([])
    for (const path of ["internal/Money", "Missing"]) {
      const result = yield* findings({ body: Str.replace('/Money"', `/${path}"`)(body), manifest: library })
      expect(A.join(result, "\n")).toContain("public entry")
    }
    const tool = Manifest.make({ name: local.name, scripts: local.scripts, bin: { money: "./src/Money.ts" } })
    const before = yield* findings({ body: text, manifest: tool })
    expect(before).toHaveLength(1)
    const after = yield* findings({ body: Str.replace(start, "`money --help`")(text), manifest: tool })
    expect(after).toStrictEqual([])
    const hosted = yield* findings({
      dir: "apps/model",
      body: Str.replace(start, "From the root run `bun run --cwd . dev`.")(text)
    })
    expect(hosted).toStrictEqual([])
  })
)

it.effect(
  "reads Markdown headings outside fences and diagnoses broken local facts",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
    for (const [before, after, repair] of [
      ["@beep/money", "Other", "start with"],
      ["## Use", "~~~md\n## Use\n~~~", "## Use"],
      ["## Use", "## Use\n## Use", "## Use"],
      [
        "## Boundaries\n\nRound only at settlement.\n\n## Verify",
        "## Verify\n\nCheck the totals.\n\n## Boundaries",
        "## Verify"
      ],
      ["Calculate invoice totals.", "", "purpose paragraph"],
      ["Round only at settlement.", "", "fill in"],
      ["Round only at settlement.", "TODO", "placeholder"],
      ["src/Money.ts", "missing.ts", "repair link"],
      ["bun run check", "bun run missing", "declared script"],
      [start, "Later.", "bun run test"]
    ] as const) {
      const result = yield* findings({ body: Str.replace(before, after)(text) })
      expect(A.join(result, "\n")).toContain(repair)
    }
  })
)

it.effect(
  "keeps the root preview and four tasks independent of package APIs",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
    const body =
      "# Import\n\nReview rows.\n\n![preview](src/Money.ts)\n\n## Run it\n\nbun run dev\n\n## Find your workspace\n\nApps\n\n## Verify a change\n\nbun run check\n\n## Help and security\n\nContact support."
    const valid = yield* findings({ ...root, body })
    expect(valid).toStrictEqual([])
    const noPreview = yield* findings({ ...root, body: Str.replace("![preview]", "[preview]")(body) })
    expect(noPreview).toHaveLength(1)
  })
)

it.effect("discovers a new untracked member outside the conventional folders", () =>
  inGitTree(
    {
      "package.json": json({ workspaces: ["extra/*"] }),
      "outside/package.json": json({ name: "unrelated" })
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      yield* repo.write(repo.join(repo.root, "extra", "fresh", "package.json"), json({ name: "fresh" }))
      const errors = yield* readmeFindings()
      expect(errors).toStrictEqual([
        "README.md: add the required guide",
        "extra/fresh/README.md: add the required guide"
      ])
    })
  )
)
