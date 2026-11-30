/**
 * The names in an import's braces are sorted (imports.md, IM-3): the root's own `sort-imports` profile, run by the
 * oxlint this repository has installed, refuses `{ OrganizationId, MemberId }` and passes the two names in order.
 * The one thing not to break: the profile judges the names only, never the order of the lines, which is oxfmt's.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import type { RepoError } from "../src/Cli.errors.ts"
import type { RepoShape } from "../src/Repo.service.ts"
import { Repo } from "../src/Repo.service.ts"
import { sortImportsProfileSource } from "./support/rootSources.ts"
import { inTree } from "./support/tree.ts"

/** This repository's root, from this file's folder: its profile and its oxlint are the check's. */
const real = (repo: RepoShape, path: string) => repo.resolve(import.meta.dirname, "../../../../..", path)

/** What `sort-imports:check` answers for the tree: its exit code and what it printed. */
const checked = Effect.fn("checked")(function* (): Effect.fn.Return<
  { readonly code: number; readonly output: string },
  RepoError,
  Repo
> {
  const repo = yield* Repo
  yield* repo.write(
    repo.join(repo.root, sortImportsProfileSource),
    yield* repo.text(real(repo, sortImportsProfileSource))
  )
  const answer = yield* repo.run(real(repo, "node_modules/.bin/oxlint"), [
    "--disable-nested-config",
    "--deny-warnings",
    "-c",
    sortImportsProfileSource,
    "."
  ])
  return { code: answer.code, output: `${answer.stdout}\n${answer.stderr}` }
})

const file = "packages/kernel/src/Uses.ts"
const lines = (names: string) =>
  `import * as Effect from "effect/Effect"\n\nimport { ${names} } from "@inventory/kernel/Ids"\n\nexport const uses = [Effect, MemberId, OrganizationId]\n`

describe("sort-imports:check", () => {
  it.effect("refuses names in braces that are out of order, and names the import (IM-3)", () =>
    Effect.gen(function* () {
      const said = yield* inTree({ [file]: lines("OrganizationId, MemberId") }, checked())
      expect(said.code).not.toBe(0)
      expect(said.output).toContain("sort-imports")
      expect(said.output).toContain(`${file}:3`)
    })
  )

  it.effect("passes the names in order, whatever the order of the lines", () =>
    Effect.gen(function* () {
      const sorted = yield* inTree({ [file]: lines("MemberId, OrganizationId") }, checked())
      expect(sorted.code).toBe(0)
      const linesSwapped = `import { MemberId } from "@inventory/kernel/Ids"\nimport * as Effect from "effect/Effect"\n\nexport const uses = [Effect, MemberId]\n`
      const swapped = yield* inTree({ [file]: linesSwapped }, checked())
      expect(swapped.code).toBe(0)
    })
  )
})
