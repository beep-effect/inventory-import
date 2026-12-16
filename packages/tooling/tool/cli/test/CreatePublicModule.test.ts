/**
 * Exercise the creator against disposable copies of two workspace manifests.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type { PlatformError } from "effect/PlatformError"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { inTree, json } from "./support/tree.ts"

const config = "packages/foundation/capability/config-file"
const access = "packages/access/domain"
const invite = "src/People/Invite.rules.ts"
const bytes = "export const invite = (name: string) => name.trim()\r\n"

const fixtures = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const copy = (directory: string) =>
    fs.readFileString(new URL(`../../../../../${directory}/package.json`, import.meta.url).pathname)
  return {
    "package.json": json({ name: "root", workspaces: ["packages/foundation/*/*", "packages/access/*"] }),
    [`${config}/package.json`]: yield* copy(config),
    [`${access}/package.json`]: yield* copy(access),
    [`${access}/${invite}`]: bytes,
    "unrelated.md": "work in progress\n"
  }
})

layer(NodeServices.layer)((it) => {
  it.effect(
    "starts with an exact map and an already public rules file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError, FileSystem.FileSystem> {
      const tree = yield* fixtures
      yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          expect(yield* repo.text(repo.join(repo.root, access, invite))).toBe(bytes)
          expect(tree[`${access}/package.json`]).toContain('"./*.rules": "./src/*.rules.ts"')
          expect(tree[`${config}/package.json`]).not.toContain('"./ConfigSnapshot"')
          expect(yield* repo.exists(repo.join(repo.root, config, "src/ConfigSnapshot.ts"))).toBe(false)
        })
      )
    })
  )
})
