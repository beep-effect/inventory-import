/**
 * `ci census`'s guard on GitHub's quota and its cache of run attempts' jobs: the calls a listing made, the plan a count
 * gives (all, part under a budget, or a refusal), the sentences it says, and the cache over a file system held in
 * memory: a kept attempt, a miss, a file that does not decode, and an attempt still running that is not kept.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"

import type { RepoError } from "../src/Cli.errors.ts"
import { CensusSpan, SpanListing, WorkflowJob, WorkflowRun } from "../src/commands/Ci/Census.schema.ts"
import type { CensusCacheShape } from "../src/commands/Ci/CensusCache.service.ts"
import { AttemptRef, makeCensusCache } from "../src/commands/Ci/CensusCache.service.ts"
import { listingCalls, listingRefusal, planOf, refusalText, summaryLine } from "../src/commands/Ci/CensusQuota.rules.ts"
import { CallCount, CoreQuota } from "../src/commands/Ci/CensusQuota.schema.ts"

const at = (iso: string): DateTime.Utc => DateTime.makeUnsafe(iso)

const span = CensusSpan.make({ since: at("2026-12-01T00:00:00Z"), until: at("2026-12-02T00:00:00Z") })

const quotaOf = (remaining: number): CoreQuota =>
  CoreQuota.make({ limit: 5000, remaining, resetsAt: at("2026-12-05T20:00:00Z") })

/** A listing of `runs` runs, all made at one time. */
const listingOf = (runs: number): SpanListing =>
  SpanListing.make({
    span,
    total: runs,
    runs: A.makeBy(runs, (index) =>
      WorkflowRun.make({
        id: index + 1,
        event: "push",
        conclusion: O.some("success"),
        head_branch: O.some("main"),
        run_attempt: 1,
        created_at: at("2026-12-01T01:00:00Z")
      })
    )
  })

const countOf = (fields: {
  readonly listing: number
  readonly uncached: number
  readonly remaining: number
  readonly budget?: number
}): CallCount =>
  CallCount.make({
    listing: fields.listing,
    cached: 7,
    uncached: fields.uncached,
    quota: quotaOf(fields.remaining),
    budget: O.fromUndefinedOr(fields.budget)
  })

describe("the calls a listing made", () => {
  it("is one for each page of a hundred runs, and one for a listing that found none", () => {
    expect(listingCalls([listingOf(0), listingOf(100), listingOf(101), listingOf(1000)])).toBe(1 + 1 + 2 + 10)
  })
})

describe("the plan a count of calls gives", () => {
  it("reads every run not kept when the census fits in half of what remains", () => {
    const plan = planOf(countOf({ listing: 2, uncached: 30, remaining: 4000 }))
    expect([plan.need, plan.allowed, plan.reads, plan.left, plan.refused]).toEqual([32, 2000, 30, 0, false])
  })

  it("refuses a census that would take more than half of what remains, reading none", () => {
    const plan = planOf(countOf({ listing: 2, uncached: 300, remaining: 500 }))
    expect([plan.need, plan.allowed, plan.reads, plan.left, plan.refused]).toEqual([302, 250, 0, 300, true])
  })

  it("never refuses a census whose runs are all kept, since its listing is already made", () => {
    const plan = planOf(countOf({ listing: 10, uncached: 0, remaining: 4 }))
    expect(plan.refused).toBe(false)
  })

  it("under a budget, reads what fits after the listing and leaves the rest", () => {
    const plan = planOf(countOf({ listing: 2, uncached: 300, remaining: 500, budget: 52 }))
    expect([plan.allowed, plan.reads, plan.left, plan.refused]).toEqual([52, 50, 250, false])
  })

  it("never lets a budget take more than remains", () => {
    const plan = planOf(countOf({ listing: 2, uncached: 300, remaining: 40, budget: 1000 }))
    expect([plan.allowed, plan.reads, plan.left]).toEqual([40, 38, 262])
  })
})

describe("what a census says about its calls", () => {
  it("refuses with the calls it needs, what remains, the reset and the runs already kept", () => {
    const count = countOf({ listing: 2, uncached: 3000, remaining: 500 })
    expect(refusalText({ count, plan: planOf(count) })).toBe(
      "The census needs 3,002 calls to GitHub (2 to count and list the window, one for each of 3,000 runs not in the cache), and 500 of 5,000 remain until 2026-12-05T20:00:00Z; it makes at most half of what remains (250). 7 runs are already in the cache. Run it again after 2026-12-05T20:00:00Z, or give --budget <calls> to read the oldest runs that fit and keep them for the next census."
    )
  })

  it("refuses a listing that alone would take more than half of what remains, before it is made", () => {
    assertNone(listingRefusal({ runs: 4285, quota: quotaOf(88), budget: O.none() }))
    expect(listingRefusal({ runs: 4285, quota: quotaOf(86), budget: O.none() })).toEqual(
      O.some(
        "Listing the window's 4,285 completed runs needs 44 calls to GitHub (one to count them, one for each hundred listed), and 86 of 5,000 remain until 2026-12-05T20:00:00Z; the census makes at most half of what remains (43). No run was listed. Run it again after 2026-12-05T20:00:00Z, or give a shorter window with --since and --until."
      )
    )
  })

  it("refuses a listing that would take more than the budget, and counts a window with no runs as two calls", () => {
    const said = O.match({ onNone: () => "listed", onSome: () => "refused" })
    expect([
      said(listingRefusal({ runs: 4285, quota: quotaOf(4000), budget: O.some(43) })),
      said(listingRefusal({ runs: 4285, quota: quotaOf(4000), budget: O.some(44) })),
      said(listingRefusal({ runs: 0, quota: quotaOf(4), budget: O.none() })),
      said(listingRefusal({ runs: 0, quota: quotaOf(3), budget: O.none() }))
    ]).toEqual(["refused", "listed", "listed", "refused"])
  })

  it("ends with the calls made, the runs read from the cache and the quota left", () => {
    expect(summaryLine({ made: 10, fromCache: 1400, quota: quotaOf(4990) })).toBe(
      "Calls to GitHub: 10 made; runs read from the cache: 1,400; core quota: 4,990 of 5,000 remain until 2026-12-05T20:00:00Z."
    )
  })
})

/** A file system held in a map of path to text; a path not in it is not found. */
const memoryFileSystem = (files: MutableHashMap.MutableHashMap<string, string>): FileSystem.FileSystem =>
  FileSystem.makeNoop({
    readFileString: (file) =>
      files.pipe(
        MutableHashMap.get(file),
        Effect.fromOption,
        Effect.mapError(() =>
          PlatformError.badArgument({
            module: "FileSystem",
            method: "readFileString",
            description: `${file} is not there`
          })
        )
      ),
    makeDirectory: () => Effect.void,
    writeFileString: (file, text) => Effect.asVoid(Effect.sync(() => MutableHashMap.set(files, file, text)))
  })

const attempt = AttemptRef.make({ repository: "owner/name", id: 42, attempt: 1 })

const keptFile = "/cache/beep/ci-census/owner/name/42-1.json"

const endedJob = WorkflowJob.make({
  name: "Check, test and build",
  conclusion: O.some("success"),
  created_at: at("2026-12-01T01:00:00Z"),
  started_at: O.some(at("2026-12-01T01:00:10Z")),
  completed_at: O.some(at("2026-12-01T01:05:00Z"))
})

const runningJob = WorkflowJob.make({
  name: "Check, test and build",
  conclusion: O.none(),
  created_at: at("2026-12-01T01:00:00Z"),
  started_at: O.some(at("2026-12-01T01:00:10Z")),
  completed_at: O.none()
})

/** What a job says, so two reads compare by it: its name and when it ended. */
const jobsSaid = (jobs: ReadonlyArray<WorkflowJob>): ReadonlyArray<readonly [string, O.Option<number>]> =>
  A.map(jobs, (job) => [job.name, O.map(job.completed_at, DateTime.toEpochMillis)] as const)

/** The cache over `files`, its home `/cache`. */
const cacheOver = (files: MutableHashMap.MutableHashMap<string, string>) =>
  makeCensusCache.pipe(
    Effect.provideService(FileSystem.FileSystem, memoryFileSystem(files)),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromEnv({ env: R.singleton("XDG_CACHE_HOME", "/cache") })
    )
  )

/** A read from GitHub that counts how often it was made and gives `jobs`. */
const freshRead = (input: { readonly calls: Ref.Ref<number>; readonly jobs: ReadonlyArray<WorkflowJob> }) =>
  Ref.update(input.calls, Num.increment).pipe(Effect.as(input.jobs))

/** Reads an attempt through the cache twice and says how many fresh reads it took. */
const readTwice = Effect.fnUntraced(function* (input: {
  readonly cache: CensusCacheShape
  readonly jobs: ReadonlyArray<WorkflowJob>
}): Effect.fn.Return<{ readonly first: ReadonlyArray<WorkflowJob>; readonly calls: number }, RepoError> {
  const calls = yield* Ref.make(0)
  const fresh = freshRead({ calls, jobs: input.jobs })
  const first = yield* input.cache.through({ attempt, fresh })
  yield* input.cache.through({ attempt, fresh })
  const made = yield* Ref.get(calls)
  return { first, calls: made }
})

layer(Path.layer)("the census's cache of attempts' jobs", (it) => {
  it.effect(
    "misses an attempt never kept, keeps an ended one, and reads it back without a call",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Path.Path> {
      const files = MutableHashMap.empty<string, string>()
      const cache = yield* cacheOver(files)
      const before = yield* cache.kept(attempt)
      assertNone(before)
      const read = yield* readTwice({ cache, jobs: [endedJob] })
      expect(read.calls).toBe(1)
      expect(read.first).toEqual([endedJob])
      expect(MutableHashMap.has(files, keptFile)).toBe(true)
      const after = yield* cache.kept(attempt)
      expect(O.map(after, jobsSaid)).toEqual(O.some(jobsSaid([endedJob])))
    })
  )

  it.effect(
    "treats a file that does not decode as a miss, and writes over it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Path.Path> {
      const files = MutableHashMap.empty<string, string>()
      MutableHashMap.set(files, keptFile, "{ not the jobs")
      const cache = yield* cacheOver(files)
      const before = yield* cache.kept(attempt)
      assertNone(before)
      const read = yield* readTwice({ cache, jobs: [endedJob] })
      expect(read.calls).toBe(1)
      const after = yield* cache.kept(attempt)
      expect(O.map(after, jobsSaid)).toEqual(O.some(jobsSaid([endedJob])))
    })
  )

  it.effect(
    "keeps an attempt with a job that has no time of completion, and one with no jobs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Path.Path> {
      const files = MutableHashMap.empty<string, string>()
      const cache = yield* cacheOver(files)
      const unended = yield* readTwice({ cache, jobs: [endedJob, runningJob] })
      expect(unended.calls).toBe(1)
      expect(MutableHashMap.has(files, keptFile)).toBe(true)
      const empty = MutableHashMap.empty<string, string>()
      const second = yield* cacheOver(empty)
      const none = yield* readTwice({ cache: second, jobs: A.empty<WorkflowJob>() })
      expect(none.calls).toBe(1)
      const after = yield* second.kept(attempt)
      expect(O.map(after, jobsSaid)).toEqual(O.some([]))
    })
  )
})
