/**
 * The worker default of the root's shared Vitest limits: a `vitest run` nothing else bounds starts four workers or
 * fewer; GitHub's runner and a run with `VITEST_MAX_WORKERS` are given nothing, so Vitest's own reading of the variable
 * is never shadowed; and every project of a run takes the same default, since Vitest refuses a run whose projects
 * differ in it.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { defaultMaxWorkers, limits, slowLimits, workerDefault } from "../../../../../vitest.shared.ts"
import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"

/** A host with nothing set: not GitHub's runner, no `VITEST_MAX_WORKERS`. */
const bare = { githubActions: false, variable: O.none<string>() }

describe("the worker default of a Vitest run", () => {
  it("is four or fewer, and nothing on GitHub's runner or where VITEST_MAX_WORKERS is set", () => {
    expect(defaultMaxWorkers({ ...bare, cpus: 64 })).toEqual(O.some(4))
    expect(defaultMaxWorkers({ ...bare, cpus: 48 })).toEqual(O.some(4))
    expect(defaultMaxWorkers({ ...bare, cpus: 5 })).toEqual(O.some(4))
    expect(defaultMaxWorkers({ ...bare, cpus: 4 })).toEqual(O.some(3))
    expect(defaultMaxWorkers({ ...bare, cpus: 2 })).toEqual(O.some(1))
    expect(defaultMaxWorkers({ ...bare, cpus: 1 })).toEqual(O.some(1))
    expect(defaultMaxWorkers({ ...bare, githubActions: true, cpus: 48 })).toEqual(O.none())
    expect(defaultMaxWorkers({ ...bare, variable: O.some("2"), cpus: 48 })).toEqual(O.none())
  })

  it("is the same in every project of a run, fast and slow", () => {
    expect(limits.maxWorkers).toEqual(slowLimits.maxWorkers)
    expect(limits.maxWorkers).toEqual(workerDefault.maxWorkers)
  })
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** Whether a config's text takes the shared limits, by name, from the root's shared file. */
const takesShared = (text: string): boolean =>
  /import\s*\{[^}]*\b(limits|slowLimits|fastAndSlow)\b[^}]*\}\s*from\s*"(\.\.\/)+vitest\.shared\.ts"/.test(text)

/** Whether a config's text merges its package's own base config. */
const mergesBase = (text: string): boolean =>
  /import\s+\w+\s+from\s+"\.\/vitest\.config\.ts"/.test(text) && Str.includes("mergeConfig(")(text)

layer(here)("on this repository", (it) => {
  it.effect(
    "every workspace's Vitest config takes the shared limits, or merges a base that does",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const workspaces = yield* repo.workspaces
      const configs = yield* Effect.forEach(
        workspaces,
        (workspace) =>
          repo.entries(workspace.dir).pipe(
            Effect.map((entries) =>
              A.filter(entries, (entry) => !entry.directory && /^vitest(\.[a-z]+)?\.config\.ts$/.test(entry.name))
            ),
            Effect.flatMap((entries) =>
              Effect.forEach(
                entries,
                (entry) =>
                  Effect.map(repo.text(entry.path), (text) => ({
                    path: repo.relative(repo.root)(entry.path),
                    name: entry.name,
                    text,
                    dir: workspace.dir
                  })),
                { concurrency: 1 }
              )
            )
          ),
        { concurrency: 4 }
      ).pipe(Effect.map(A.flatten))
      expect(A.isReadonlyArrayNonEmpty(configs)).toBe(true)
      const base = (dir: string) =>
        A.findFirst(configs, (config) => config.dir === dir && config.name === "vitest.config.ts")
      const unbounded = A.filter(
        configs,
        (config) =>
          !takesShared(config.text) &&
          !(mergesBase(config.text) && O.exists(base(config.dir), (found) => takesShared(found.text)))
      )
      expect(A.map(unbounded, (config) => config.path)).toEqual([])
    })
  )
})
