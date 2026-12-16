/**
 * The names in an import's braces are sorted (imports.md, IM-3): the root's own `sort-imports` profile, run by the
 * oxlint this repository has installed, refuses `{ OrganizationId, MemberId }` and passes the two names in order.
 * The one thing not to break: the profile judges the names only, never the order of the lines, which is oxfmt's.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { sortImportsProfileSource } from "./support/rootSources.ts"
import { inTree } from "./support/tree.ts"

/** What `sort-imports:check` answers for the tree: its exit code and what it printed. */
const checked = Effect.fn("checked")(function* (): Effect.fn.Return<
  { readonly code: number; readonly output: string },
  RepoError,
  Repo
> {
  const repo = yield* Repo
  // This repository's root, from this file's folder: its profile and its oxlint are the check's.
  const real = (path: string) => repo.resolve(import.meta.dirname, "../../../../..", path)
  const profile = yield* repo.text(real(sortImportsProfileSource))
  yield* repo.write(repo.join(repo.root, sortImportsProfileSource), profile)
  const answer = yield* repo.run(real("node_modules/.bin/oxlint"), [
    "--disable-nested-config",
    "--deny-warnings",
    "--format=unix",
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
  it.effect(
    "refuses names in braces that are out of order, and names the import (IM-3)",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(R.singleton(file, lines("OrganizationId, MemberId")), checked())
      expect(said.code).not.toBe(0)
      expect(said.output).toContain("sort-imports")
      expect(said.output).toContain(`${file}:3`)
    })
  )

  it.effect(
    "passes the names in order, whatever the order of the lines",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const sorted = yield* inTree(R.singleton(file, lines("MemberId, OrganizationId")), checked())
      expect(sorted.code).toBe(0)
      const linesSwapped = `import { MemberId } from "@inventory/kernel/Ids"\nimport * as Effect from "effect/Effect"\n\nexport const uses = [Effect, MemberId]\n`
      const swapped = yield* inTree(R.singleton(file, linesSwapped), checked())
      expect(swapped.code).toBe(0)
    })
  )
})
