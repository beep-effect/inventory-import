/**
 * Purge selects ignored artifacts in declared workspaces and keeps tracked files and local application state.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"

import { Repo } from "../src/Repo.service.ts"
import { purgeCommand } from "../src/commands/Purge/Purge.command.ts"
import { inGitTree } from "./support/tree.ts"

const run = Command.runWith(purgeCommand, { version: "0.0.0" })

it.effect("purges only build artifacts and removes the lockfile only on request", () =>
  inGitTree(
    {
      ".gitignore": "dist\nnode_modules\n.turbo\n.dev.vars\n.wrangler\n",
      "packages/example/package.json": "{}",
      "packages/example/.dev.vars": "local setting",
      "packages/example/.wrangler/state/db": "local data",
      "scratchpad/example/dist/cache": "separate checkout",
      "dist/keep": "tracked output",
      "bun.lock": "locked versions"
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      const here = (file: string) => repo.join(repo.root, file)
      const added = yield* repo.run("git", ["add", "-f", "dist/keep"])
      expect(added.code).toBe(0)
      for (const file of ["dist/new", ".turbo/cache", "node_modules/lib", "packages/example/dist/new"]) {
        yield* repo.write(here(file), "generated")
      }
      const link = yield* repo.run("ln", ["-s", here("scratchpad/example/dist"), here("packages/example/node_modules")])
      expect(link.code).toBe(0)
      yield* run([])
      for (const file of [
        "dist/new",
        ".turbo",
        "node_modules",
        "packages/example/dist",
        "packages/example/node_modules"
      ]) {
        const exists = yield* repo.exists(here(file))
        expect(exists, file).toBe(false)
      }
      for (const file of [
        "dist/keep",
        "packages/example/.dev.vars",
        "packages/example/.wrangler/state/db",
        "scratchpad/example/dist/cache",
        "bun.lock"
      ]) {
        const exists = yield* repo.exists(here(file))
        expect(exists, file).toBe(true)
      }
      yield* run(["-l"])
      const locked = yield* repo.exists(here("bun.lock"))
      expect(locked).toBe(false)
    }),
    "packages/example"
  )
)
