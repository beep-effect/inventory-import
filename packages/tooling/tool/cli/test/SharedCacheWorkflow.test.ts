/**
 * The shared turbo cache in CI and release preparation, read from the file GitHub runs and parsed as YAML: each
 * job that runs a cached turbo task takes "The shared cache" step (`bun run beep ci shared-cache`) before its first
 * turbo step, with the four settings word for word, and names the write environment only for a merge group and a push
 * to main the merge queue did not make, once the repository's stack wrote the settings. A job that runs turbo and is
 * in neither list fails here, so a new job is given the cache or a reason it has none. Each expression is also read as
 * GitHub reads it, for a pull request, a merge group, the queue's push to main, another push to main, a release
 * branch and the nightly run of everything on main: the group forces and writes, the queue's push replays, and the
 * night forces every job's turbo steps, the model's too, and writes nothing. What the command does with the settings, with them
 * and without, is `Ci.test.ts`'s.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { parse } from "yaml"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { requiredNames } from "../src/commands/Ci/Census.rules.ts"
import { workflowsFolder } from "./support/rootSources.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

class Step extends S.Opaque<Step, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.optionalKey(S.String),
    if: S.optionalKey(S.String),
    run: S.optionalKey(S.String),
    "continue-on-error": S.optionalKey(S.Boolean),
    env: S.optionalKey(S.Record(S.String, S.Union([S.String, S.Finite])))
  })
) {}

class Job extends S.Opaque<Job, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.optionalKey(S.String),
    if: S.optionalKey(S.String),
    environment: S.optionalKey(S.String),
    steps: S.Array(Step).pipe(S.optionalKey)
  })
) {}

class Workflow extends S.Opaque<Workflow, { readonly brand: unique symbol }>()(
  S.Struct({ env: S.optionalKey(S.Record(S.String, S.String)), jobs: S.Record(S.String, Job) })
) {}

/** Read the workflow GitHub runs, including the inputs of a manual dispatch. */
const workflowSource = Effect.fn("workflowSource")(function* (
  name: string
): Effect.fn.Return<unknown, RepoError, Repo> {
  const repo = yield* Repo
  const source = yield* repo.text(repo.join(repo.root, workflowsFolder, name))
  const parsed: unknown = parse(source)
  return parsed
})

const ciWorkflow = () => workflowSource("fleet-ci.yml").pipe(Effect.flatMap(S.decodeUnknownEffect(Workflow)))

/** The jobs that run cached turbo tasks and write on forcing runs: each takes the shared cache with write settings. */
// literal-case: job names of the CI workflow
const shared = ["laws", "parts", "model"] as const

/**
 * The jobs that run cached turbo tasks and never write: each takes the shared cache read-only, with no write
 * environment. The plan runs the laws of a change of documents alone, and forces them in a merge group.
 */
// literal-case: job names of the CI workflow
const readOnlyShared = ["plan"] as const

const readOnlySettings = {
  API: "${{ vars.TURBO_CACHE_API }}",
  TEAM: "${{ vars.TURBO_CACHE_TEAM }}",
  TOKEN: "${{ secrets.TURBO_CACHE_READ_TOKEN }}",
  MODE: "local:rw,remote:r"
}

/**
 * The jobs whose turbo steps run with `--force`: `laws` and `parts` when the run writes and on the nightly run of
 * everything on main, `model` on the nightly run alone.
 */
// literal-case: job names of the CI workflow
const forced = ["laws", "parts", "model"] as const

/**
 * The jobs that run turbo and take no shared cache. `reason`: its one task is never cached (the ontology
 * package's `turbo.json`), and no run forces it, so a write there could keep a workstation's result.
 */
const localOnly = ["reason"] as const

/** The expression that adds `--force` to the plan's laws: a merge group's alone, as the plan runs none at night. */
const planForce = "${{ github.event_name == 'merge_group' && '--force' || '' }}"

/**
 * The turbo steps of a forcing job that do not force: the ledgers' laws, run again against the last passing push,
 * replay what the root laws above them wrote.
 */
const unforcedSteps: ReadonlyArray<string> = ["The bans' ledgers against the last passing push"]

/** The runs that write the shared cache: a merge group, and a push to main the merge queue did not make. */
const writes =
  "(github.event_name == 'merge_group' || github.event_name == 'push' && github.ref == 'refs/heads/main' && " +
  "github.event.pusher.name != 'github-merge-queue[bot]')"
const writeEnvironment = `\${{ ${writes} && vars.TURBO_CACHE_API != '' && 'turbo-cache-write' || null }}`
const settings = {
  API: "${{ vars.TURBO_CACHE_API }}",
  TEAM: "${{ vars.TURBO_CACHE_TEAM }}",
  TOKEN: `\${{ ${writes} && secrets.TURBO_CACHE_WRITE_TOKEN || secrets.TURBO_CACHE_READ_TOKEN }}`,
  MODE: `\${{ ${writes} && 'local:rw,remote:rw' || 'local:rw,remote:r' }}`
}
/** The nightly run of everything on main: scheduled, or asked for again. */
const night = "(github.event_name == 'schedule' || github.event_name == 'workflow_dispatch')"
/** The runs that force `laws` and `parts`: those that write, and the night, which writes nothing. */
const forcing =
  "(github.event_name == 'merge_group' || github.event_name == 'schedule' || " +
  "github.event_name == 'workflow_dispatch' || github.event_name == 'push' && github.ref == 'refs/heads/main' && " +
  "github.event.pusher.name != 'github-merge-queue[bot]')"
/** The expression that adds `--force` to a forcing job's turbo steps: the model's forces on the night alone. */
const forceOfJob = (name: string) => `\${{ ${name === "model" ? night : forcing} && '--force' || '' }}`

/** A step that runs turbo: directly, through the check's `packages` and `laws` groups, or through `ci work`. */
const runsTurbo = (step: Step) =>
  O.exists(O.fromUndefinedOr(step.run), (run) =>
    A.some(["turbo run", "beep check packages", "beep check laws", "beep ci work"], (command) =>
      Str.includes(command)(run)
    )
  )

const isSharedCache = (step: Step) => step.run === "bun run beep ci shared-cache"

/** The step that lets the plan ask which results are stored. It is the plan's alone, beside the one for its laws. */
const isAskedCache = (step: Step) => step.name === "The shared cache the plan asks"

/** What a job does with the shared cache: its environment, and its cache step, which comes before any turbo step. */
const cacheOf = (job: Job) => {
  const steps = A.filter(job.steps ?? [], (step) => !isAskedCache(step))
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

/** The expressions (`${{ ... }}`) in a step's command. */
const expressionsIn = (run: string): ReadonlyArray<string> =>
  A.map(A.fromIterable(Str.matchAll(/\$\{\{.*?\}\}/g)(run)), (found) => found[0])

/** The expressions that add `--force` to a job's turbo steps, one a step. */
const forcesOf = (job: Job) =>
  A.filter(
    A.flatMap(job.steps ?? [], (step) => expressionsIn(step.run ?? "")),
    Str.includes("'--force'")
  )

/** The expression that adds `--force` to a job's turbo steps, if the job has one. */
const forceOf = (job: Job) => A.head(forcesOf(job))

/**
 * A reading of a GitHub Actions expression, as far as this workflow's cache expressions go: quoted strings, `null`,
 * context paths, `!`, `==` and `!=` (strings compared without regard to case), `&&`, `||` and parentheses. `&&` and
 * `||` give one of their operands, as GitHub's do; a missing path is `null`. Anything else is not read, and the test
 * fails on it.
 */
const wordsOf = (expression: string): ReadonlyArray<string> =>
  A.map(
    A.fromIterable(Str.matchAll(/'(?:[^']|'')*'|==|!=|&&|\|\||[!()]|[A-Za-z_][\w.-]*|\S/g)(expression)),
    (found) => found[0]
  )

const truthy = (value: unknown) =>
  !(value === null || value === false || value === 0 || (P.isString(value) && Str.isEmpty(value)))

/** Whether two values are equal, as GitHub's `==` has them: two strings without regard to case. */
const equalTo = (right: unknown) => (left: unknown) =>
  P.isString(left) && P.isString(right) ? Str.toLowerCase(left) === Str.toLowerCase(right) : left === right

type Reading = O.Option<readonly [unknown, number]>

/** The value of one `${{ ... }}` in a context, or none when it is not read whole. */
const evaluate = (context: unknown) => (expression: string) =>
  O.flatMap(Str.match(/^\$\{\{([\s\S]*)\}\}$/)(expression), ([, inner]) => {
    const words = wordsOf(inner ?? "")
    const wordAt = (at: number) => O.getOrUndefined(A.get(words, at))
    const lookup = (path: string): unknown =>
      A.reduce(Str.split(".")(path), context, (at: unknown, key) =>
        P.isObject(at) && P.hasProperty(at, key) ? (at[key] ?? null) : null
      )
    const primary = (at: number): Reading => {
      const word = wordAt(at)
      if (word === undefined) return O.none()
      if (word === "(") {
        return O.flatMap(either(at + 1), ([value, next]) =>
          wordAt(next) === ")" ? O.some([value, next + 1] as const) : O.none()
        )
      }
      if (word === "!") return O.map(primary(at + 1), ([value, next]) => [!truthy(value), next] as const)
      if (word === "null") return O.some([null, at + 1] as const)
      if (Str.startsWith("'")(word)) return O.some([Str.replaceAll("''", "'")(Str.slice(1, -1)(word)), at + 1] as const)
      if (/^[A-Za-z_]/.test(word)) return O.some([lookup(word), at + 1] as const)
      return O.none()
    }
    const comparison = (at: number): Reading =>
      O.flatMap(primary(at), ([left, next]) => {
        const operator = wordAt(next)
        if (operator !== "==" && operator !== "!=") return O.some([left, next] as const)
        return O.map(primary(next + 1), ([right, after]) => {
          const same = equalTo(right)(left)
          return [operator === "==" ? same : !same, after] as const
        })
      })
    const both = (at: number): Reading =>
      O.flatMap(comparison(at), ([left, next]) =>
        wordAt(next) === "&&"
          ? O.map(both(next + 1), ([right, after]) => [truthy(left) ? right : left, after] as const)
          : O.some([left, next] as const)
      )
    const either = (at: number): Reading =>
      O.flatMap(both(at), ([left, next]) =>
        wordAt(next) === "||"
          ? O.map(either(next + 1), ([right, after]) => [truthy(left) ? left : right, after] as const)
          : O.some([left, next] as const)
      )
    return O.flatMap(either(0), ([value, next]) => (next === words.length ? O.some(value) : O.none()))
  })

/** The runs that reach the expressions, whether each writes the shared cache, and whether it is the night. */
const runs = [
  {
    run: "a pull request",
    github: { event_name: "pull_request", ref: "refs/pull/7/merge", event: {} },
    writes: false,
    night: false
  },
  {
    run: "a merge group",
    github: { event_name: "merge_group", ref: "refs/heads/gh-readonly-queue/main/pr-7-0123abc", event: {} },
    writes: true,
    night: false
  },
  {
    run: "the merge queue's push to main",
    github: { event_name: "push", ref: "refs/heads/main", event: { pusher: { name: "github-merge-queue[bot]" } } },
    writes: false,
    night: false
  },
  {
    run: "a push to main the queue did not make",
    github: { event_name: "push", ref: "refs/heads/main", event: { pusher: { name: "someone" } } },
    writes: true,
    night: false
  },
  {
    run: "a push to main that names no pusher",
    github: { event_name: "push", ref: "refs/heads/main", event: {} },
    writes: true,
    night: false
  },
  {
    run: "a push to a release branch",
    github: { event_name: "push", ref: "refs/heads/release/1.0", event: { pusher: { name: "someone" } } },
    writes: false,
    night: false
  },
  {
    run: "the nightly run of everything on main",
    github: { event_name: "schedule", ref: "refs/heads/main", event: {} },
    writes: false,
    night: true
  },
  {
    run: "the night asked for again",
    github: { event_name: "workflow_dispatch", ref: "refs/heads/main", event: {} },
    writes: false,
    night: true
  }
] as const

const vars = { TURBO_CACHE_API: "https://cache.example", TURBO_CACHE_TEAM: "inventory" }
const readSecret = { TURBO_CACHE_READ_TOKEN: "read" }
/** The write token is a secret of the write environment alone: a job that does not name it does not see it. */
const secretsOf = (environment: O.Option<unknown>) =>
  O.contains(environment, "turbo-cache-write") ? { ...readSecret, TURBO_CACHE_WRITE_TOKEN: "write" } : readSecret

type Run = (typeof runs)[number]

/** What a job's environment, token, mode and force read as on one run, as GitHub reads them. */
const seenOn = (run: Run) => (job: Job) => {
  const environment = evaluate({ github: run.github, vars })(job.environment ?? "")
  const read = evaluate({ github: run.github, vars, secrets: secretsOf(environment) })
  const env = cacheOf(job).env ?? {}
  return {
    environment,
    token: read(String(env.TOKEN)),
    mode: read(String(env.MODE)),
    force: O.flatMap(forceOf(job), read)
  }
}

const writing = { environment: "turbo-cache-write", token: "write", mode: "local:rw,remote:rw" }
const reading = { environment: null, token: "read", mode: "local:rw,remote:r" }

/** Whether a job forces on a run: the model on the night alone, the others on the night and on a run that writes. */
const forcesOn = (run: Run) => (name: string) => run.night || (name !== "model" && run.writes)

/**
 * What they should read: the write settings on a run that writes, the read settings on any other, and `--force` where
 * the job forces on the run.
 */
const expectedOn = (run: Run) => (name: string) => {
  const side = run.writes ? writing : reading
  return {
    environment: O.some(side.environment),
    token: O.some(side.token),
    mode: O.some(side.mode),
    force: A.contains(forced, name) ? O.some(forcesOn(run)(name) ? "--force" : "") : O.none()
  }
}

const byName = Str.Order

layer(here)("the two required names of fleet-ci.yml", (it) => {
  it.effect(
    "start on every run but a push to main, where nothing waits for them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* ciWorkflow()
      for (const required of requiredNames) {
        const job = yield* Effect.fromOption(A.findFirst(R.values(jobs), (one) => one.name === required)).pipe(
          Effect.orDie
        )
        // Without `always()` GitHub skips the job when one it waits for is red, and a skipped required job counts as passed.
        expect(job.if, required).toMatch(/^\$\{\{ always\(\) && /)
        const condition = Str.replace("always()", "always")(job.if ?? "")
        for (const { run, github } of runs) {
          const starts = evaluate({ github, always: true })(condition)
          const toMain = github.event_name === "push" && github.ref === "refs/heads/main"
          expect(O.map(starts, truthy), `${required}, ${run}`).toEqual(O.some(!toMain))
        }
      }
    })
  )
})

layer(here)("the shared cache in prepare-release.yml", (it) => {
  it.effect(
    "starts fresh by default and offers read-only replay before the same release cut",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const parsed = yield* workflowSource("prepare-release.yml")
      expect(parsed).toMatchObject({
        on: { workflow_dispatch: { inputs: { reuse_cache: { type: "boolean", required: false, default: false } } } },
        permissions: { contents: "read" }
      })
      const { jobs } = yield* S.decodeUnknownEffect(Workflow)(parsed)
      const prepare = yield* R.get(jobs, "prepare").pipe(Effect.fromOption, Effect.orDie)
      expect(prepare.environment).toBeUndefined()
      const steps = yield* O.fromUndefinedOr(prepare.steps).pipe(Effect.fromOption, Effect.orDie)
      const selected = A.filter(steps, (step) => isSharedCache(step) || step.run === "bun run beep release cut minor")
      expect(selected).toEqual([
        {
          name: "The shared cache",
          if: "${{ inputs.reuse_cache }}",
          run: "bun run beep ci shared-cache",
          env: readOnlySettings
        },
        {
          name: "Run check:full and cut the minor release locally",
          run: "bun run beep release cut minor",
          env: { TURBO_CONCURRENCY: "1", VITEST_MAX_WORKERS: "1" }
        }
      ])
    })
  )
})

layer(here)("the shared cache in ci.yml", (it) => {
  it.effect(
    "every job that runs turbo is given the shared cache, or is named with the reason it has none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* ciWorkflow()
      const turbo = R.keys(R.filter(jobs, (job) => A.some(job.steps ?? [], runsTurbo)))
      expect(A.sort(turbo, byName)).toEqual(A.sort([...shared, ...readOnlyShared, ...localOnly], byName))
    })
  )

  it.effect(
    "each such job names the write environment and sets the cache, with its four settings, before any turbo step",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* ciWorkflow()
      const expected = { environment: writeEnvironment, cacheFirst: true, name: "The shared cache", env: settings }
      for (const name of shared) expect(O.map(R.get(jobs, name), cacheOf), name).toEqual(O.some(expected))
      const expectedReadOnly = {
        environment: undefined,
        cacheFirst: true,
        name: "The shared cache",
        env: readOnlySettings
      }
      for (const name of readOnlyShared)
        expect(O.map(R.get(jobs, name), cacheOf), name).toEqual(O.some(expectedReadOnly))
    })
  )

  it.effect(
    "the plan asks what is stored on the queue's push alone, read only, and goes on when the cache cannot be set",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { env, jobs } = yield* ciWorkflow()
      const asking = R.toEntries(R.filter(jobs, (job) => A.some(job.steps ?? [], isAskedCache)))
      expect(A.map(asking, ([name]) => name)).toEqual(["plan"])
      const plan = yield* R.get(jobs, "plan").pipe(Effect.fromOption, Effect.orDie)
      const [asked, planned] = A.filter(plan.steps ?? [], (step) => isAskedCache(step) || step.name === "The plan")
      expect(asked).toEqual({
        name: "The shared cache the plan asks",
        if: "${{ env.QUEUE_PUSH == 'true' }}",
        run: "bun run beep ci shared-cache",
        env: readOnlySettings,
        "continue-on-error": true
      })
      expect(planned?.name).toBe("The plan")
      for (const { run, github } of runs) {
        const queuePush = evaluate({ github })(env?.["QUEUE_PUSH"] ?? "")
        const starts = O.flatMap(queuePush, (value) =>
          evaluate({ env: { QUEUE_PUSH: String(value) } })(asked?.if ?? "")
        )
        expect(starts, run).toEqual(O.some(run === "the merge queue's push to main"))
      }
    })
  )

  it.effect(
    "the jobs that force do so on the runs that write and on the night, the model on the night alone, and no other job forces",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* ciWorkflow()
      const forcing = R.keys(R.filter(jobs, (job) => O.isSome(forceOf(job))))
      expect(A.sort(forcing, byName)).toEqual(A.sort([...forced, ...readOnlyShared], byName))
      for (const name of forced) {
        // Every turbo step of a forcing job but the ledgers' replay forces, each by the same expression: a step that
        // lost its expression is named here, though the job's other steps still force.
        const job = R.get(jobs, name)
        const steps = job.pipe(
          O.match({ onNone: () => A.empty<Step>(), onSome: (found) => found.steps ?? [] }),
          A.filter((step) => runsTurbo(step) && !A.contains(unforcedSteps, step.name ?? ""))
        )
        expect(A.isReadonlyArrayNonEmpty(steps), name).toBe(true)
        for (const step of steps) expect(expressionsIn(step.run ?? ""), step.name ?? name).toContain(forceOfJob(name))
        expect(
          O.map(job, (found) => A.every(forcesOf(found), (one) => one === forceOfJob(name))),
          name
        ).toEqual(O.some(true))
      }
    })
  )

  it.effect(
    "the plan forces its laws in a merge group alone, and compares the ledgers as the laws job does",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* ciWorkflow()
      const stepsOf = (name: string) =>
        R.get(jobs, name).pipe(
          O.flatMap((job) => O.fromUndefinedOr(job.steps)),
          O.getOrElse(A.empty<Step>)
        )
      const laws = A.filter(stepsOf("plan"), (step) => Str.includes("beep check laws")(step.run ?? ""))
      expect(A.map(laws, (step) => step.name)).toEqual(["The root laws", "The documentation laws"])
      for (const step of laws) expect(expressionsIn(step.run ?? ""), step.name ?? "").toContain(planForce)
      const comparison = (name: string) =>
        A.map(
          A.filter(stepsOf(name), (step) => A.contains(unforcedSteps, step.name ?? "")),
          (step) => ({ run: step.run, env: step.env })
        )
      expect(comparison("plan")).toHaveLength(1)
      expect(comparison("plan")).toEqual(comparison("laws"))
    })
  )

  it.effect(
    "a merge group and a push to main the queue did not make force and write; the night forces and reads; every other run replays and reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const cached = R.toEntries(R.filter((yield* ciWorkflow()).jobs, (_, name) => A.contains(shared, name)))
      expect(
        A.sort(
          A.map(cached, ([name]) => name),
          byName
        )
      ).toEqual(A.sort([...shared], byName))
      const cases = A.flatMap(runs, (run) =>
        A.map(cached, ([name, job]) => ({
          on: `${name}, ${run.run}`,
          seen: seenOn(run)(job),
          expected: expectedOn(run)(name)
        }))
      )
      for (const { on, seen, expected } of cases) expect(seen, on).toEqual(expected)
    })
  )

  it.effect(
    "before the stack wrote the settings, a merge group names no environment and has no write token",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const cached = R.toEntries(R.filter((yield* ciWorkflow()).jobs, (_, name) => A.contains(shared, name)))
      expect(
        A.sort(
          A.map(cached, ([name]) => name),
          byName
        )
      ).toEqual(A.sort([...shared], byName))
      const github = runs[1].github
      for (const [name, job] of cached) {
        const environment = evaluate({ github, vars: { TURBO_CACHE_API: "" } })(job.environment ?? "")
        expect(environment, name).toEqual(O.some(null))
        const context = { github, vars: { TURBO_CACHE_API: "" }, secrets: secretsOf(environment) }
        expect(evaluate(context)(settings.TOKEN), name).toEqual(O.some("read"))
      }
    })
  )

  it.effect(
    "a job without the shared cache names no write environment and calls no cache step",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { jobs } = yield* ciWorkflow()
      const others = R.filter(jobs, (_, name) => !A.contains(shared, name) && !A.contains(readOnlyShared, name))
      expect(R.size(others)).toBeGreaterThan(0)
      for (const [name, job] of R.toEntries(others)) {
        // The preview deploys in its own environment, whose secrets are the preview account's, never the cache's.
        expect(job.environment, name).toEqual(name === "preview" ? "preview" : undefined)
        expect(A.some(job.steps ?? [], isSharedCache), name).toBe(false)
      }
    })
  )
})
