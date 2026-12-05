/**
 * The shared turbo cache in `ci.yml` (goals/ci-cache, step 5), read from the file GitHub runs and parsed as YAML: each
 * job that runs a cached turbo task takes "The shared cache" step (`bun run beep ci shared-cache`) before its first
 * turbo step, with the four settings word for word, and names the write environment only on a push to main once the
 * repository's stack wrote the settings. A job that runs turbo and is in neither list fails here, so a new job is
 * given the cache or a reason it has none. What the command does with the settings, with them and without, is
 * `Ci.test.ts`'s.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { parse } from "yaml"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { workflowsFolder } from "./support/rootSources.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

class Step extends S.Opaque<Step, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.optionalKey(S.String),
    run: S.optionalKey(S.String),
    env: S.optionalKey(S.Record(S.String, S.Union([S.String, S.Finite])))
  })
) {}

class Job extends S.Opaque<Job, { readonly brand: unique symbol }>()(
  S.Struct({
    environment: S.optionalKey(S.String),
    steps: S.Array(Step).pipe(S.optionalKey)
  })
) {}

class Workflow extends S.Opaque<Workflow, { readonly brand: unique symbol }>()(
  S.Struct({ jobs: S.Record(S.String, Job) })
) {}

/** `ci.yml`, parsed; keys this test does not read are ignored. */
const ciWorkflow = Effect.fn("ciWorkflow")(function* (): Effect.fn.Return<Workflow, RepoError | S.SchemaError, Repo> {
  const repo = yield* Repo
  const source = yield* repo.text(repo.join(repo.root, workflowsFolder, "ci.yml"))
  const parsed: unknown = parse(source)
  return yield* S.decodeUnknownEffect(Workflow)(parsed)
})

/** The jobs that run cached turbo tasks: each takes the shared cache. */
// literal-case: job names of the CI workflow
const shared = ["rest", "laws", "web", "slow", "model"] as const

/**
 * The jobs that run turbo and take no shared cache. `reason`: its one task is never cached (packages/ontology/
 * turbo.json), and a push to main does not run it with `--force`, so a write there could keep a workstation's result.
 */
const localOnly = ["reason"] as const

const onMain = "github.event_name == 'push' && github.ref == 'refs/heads/main'"
const writeEnvironment = `\${{ ${onMain} && vars.TURBO_CACHE_API != '' && 'turbo-cache-write' || null }}`
const settings = {
  API: "${{ vars.TURBO_CACHE_API }}",
  TEAM: "${{ vars.TURBO_CACHE_TEAM }}",
  TOKEN: `\${{ ${onMain} && secrets.TURBO_CACHE_WRITE_TOKEN || secrets.TURBO_CACHE_READ_TOKEN }}`,
  MODE: `\${{ ${onMain} && 'local:rw,remote:rw' || 'local:rw,remote:r' }}`
}

/** A step that runs turbo: directly, or through the check's `packages` and `laws` groups. */
const runsTurbo = (step: Step) =>
  O.exists(
    O.fromUndefinedOr(step.run),
    (run) =>
      Str.includes("turbo run")(run) || Str.includes("beep check packages")(run) || Str.includes("beep check laws")(run)
  )

const isSharedCache = (step: Step) => step.run === "bun run beep ci shared-cache"

/** What a job does with the shared cache: its environment, and its cache step, which comes before any turbo step. */
const cacheOf = (job: Job) => {
  const steps = job.steps ?? []
  const cache = A.findFirst(steps, isSharedCache)
  return {
    environment: job.environment,
    cacheFirst: O.exists(
      A.findFirst(steps, (step) => isSharedCache(step) || runsTurbo(step)),
      isSharedCache
    ),
    name: cache.pipe(
      O.flatMap((step) => O.fromUndefinedOr(step.name)),
      O.getOrUndefined
    ),
    env: cache.pipe(
      O.flatMap((step) => O.fromUndefinedOr(step.env)),
      O.getOrUndefined
    )
  }
}

const byName = Str.Order

layer(here)("the shared cache in ci.yml", (it) => {
  it.effect(
    "every job that runs turbo is given the shared cache, or is named with the reason it has none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* ciWorkflow()
      const turbo = R.keys(R.filter(jobs, (job) => A.some(job.steps ?? [], runsTurbo)))
      expect(A.sort(turbo, byName)).toEqual(A.sort([...shared, ...localOnly], byName))
    })
  )

  it.effect(
    "each such job names the write environment and sets the cache, with its four settings, before any turbo step",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* ciWorkflow()
      const expected = { environment: writeEnvironment, cacheFirst: true, name: "The shared cache", env: settings }
      for (const name of shared) expect(O.map(R.get(jobs, name), cacheOf), name).toEqual(O.some(expected))
    })
  )

  it.effect(
    "a job without the shared cache names no write environment and calls no cache step",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* ciWorkflow()
      const others = R.filter(jobs, (_, name) => !A.contains(shared, name))
      expect(R.keys(others).length).toBeGreaterThan(0)
      for (const [name, job] of R.toEntries(others)) {
        expect(job.environment, name).toBeUndefined()
        expect(A.some(job.steps ?? [], isSharedCache), name).toBe(false)
      }
    })
  )
})
