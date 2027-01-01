import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestConsole from "effect/testing/TestConsole"

import type { CheckFailed, RepoError } from "../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { Runner } from "../src/commands/Ci/Runner.service.ts"
import {
  ScanPart,
  SimilarCodeDiscovery,
  SimilarCodeFinding,
  SimilarCodeVerdict,
  SimilarCodeVerdicts,
  answerFindings,
  comparisonCapped,
  formerVerdictsFile,
  gatheredVerdicts,
  halves,
  joinedFindings,
  lastFiles,
  lastFilesConfig,
  measuredFullScan,
  partialFindings,
  scanParts,
  scanRecordFile,
  scanSlices,
  similarCodeFullStep,
  similarCodeScanStep,
  similarCodeSentence,
  similarCodeSplitStep,
  similarCodeStep,
  similarCodeVectorsStep,
  sliceCandidates,
  sliceDiscovery,
  sliceFiles,
  unembedded,
  unreadFiles,
  vectorFiles,
  verdictFileName,
  verdictsFolder,
  verdictsOf
} from "../src/commands/Ci/SimilarCode.task.ts"
import { inTree, json, printed } from "./support/tree.ts"

const decodeDiscovery = (text: string) =>
  S.decodeResult(S.fromJsonString(SimilarCodeDiscovery))(text).pipe(Result.getOrThrow)

interface Discovered {
  readonly status: string
  readonly phases: unknown
  readonly skips: unknown
  readonly candidates?: ReadonlyArray<unknown>
  readonly paths?: ReadonlyArray<string>
}

// What `fallow similar-code --format json` writes, cut to its scope, its completion and a field the gate does not read.
const discoveryText = ({ candidates = [], paths = [], ...completion }: Discovered) =>
  json({
    schema_version: "1",
    generation: { threshold: 0.8, scope: { active: true, paths } },
    candidates,
    completion: { ...completion, cache: { status: "hit", hits: 3, misses: 0, writes: 0, invalid_entries: 0 } }
  })

const discovery = (discovered: Discovered) => decodeDiscovery(discoveryText(discovered))

/** What an argv gives a flag. */
const valueOf = ({ args, flag }: { readonly args: ReadonlyArray<string>; readonly flag: string }) =>
  A.findFirstIndex(args, (arg) => arg === flag).pipe(O.flatMap((index) => A.get(args, index + 1)))

// A fallow whose discovery reaches its comparison limit when it is asked about the files `isCapped` names, with every
// argv it was run with. A run by `--changed-since` covers `changed`, git lists the files `listed`, and a run says it left
// out as many files as `unread` gives for those it is asked about.
const fallowOver = ({
  listed = [],
  unread = () => 0,
  ...input
}: {
  readonly changed: ReadonlyArray<string>
  readonly listed?: ReadonlyArray<string>
  readonly unread?: (files: ReadonlyArray<string>) => number
  readonly isCapped: (files: ReadonlyArray<string>) => boolean
}) => {
  const asked: Array<ReadonlyArray<string>> = []
  const fallow = Effect.fnUntraced(function* (): Effect.fn.Return<Repo["Service"], never, Repo> {
    const repo = yield* Repo
    const answered = Effect.fnUntraced(function* (
      args: ReadonlyArray<string>
    ): Effect.fn.Return<Effect.Success<ReturnType<Repo["Service"]["run"]>>, RepoError> {
      asked.push(args)
      const named = A.map(
        A.filter(A.zip(args, A.drop(args, 1)), ([flag]) => flag === "--file"),
        ([, file]) => file
      )
      const paths = A.contains("--changed-since")(args) ? input.changed : named
      const limit = { phase: "comparison", reason: "comparison-limit", count: 940800 }
      const left = { phase: "extraction", reason: "input-limit", count: unread(paths) }
      const skips = [...(left.count > 0 ? [left] : []), ...(input.isCapped(paths) ? [limit] : [])]
      yield* repo.write(
        repo.resolve(
          repo.root,
          O.getOrElse(valueOf({ args, flag: "--output-file" }), () => "")
        ),
        discoveryText({ status: "partial", phases: [], skips, paths })
      )
      return toolAnswer({ code: 0, stdout: "", stderr: "", bytes: new Uint8Array() })
    })
    return Repo.of({
      ...repo,
      run: dual(
        (args) => P.isString(args[0]),
        (tool: string, args: ReadonlyArray<string>) =>
          tool === "git"
            ? Effect.succeed(
                toolAnswer({
                  code: 0,
                  stdout: A.join(
                    A.map(listed, (file) => `${file}\0`),
                    ""
                  ),
                  stderr: "",
                  bytes: new Uint8Array()
                })
              )
            : answered(args)
      )
    })
  })
  return { asked, fallow }
}

/** Source files for two slices in each part of the night's scan, their names in need of escaping in a glob. */
const twoRounds = A.makeBy(sliceFiles * scanParts * 2, (index) => `f${Str.padStart(4, "0")(`${index}`)}[id].ts`)

/** The files of the last part's second slice, one in each {@link scanParts} of the second round. */
const lastSlice = A.filter(twoRounds, (_, index) => index >= sliceFiles * scanParts && (index + 1) % scanParts === 0)

/** Where that slice's second comparison finds its configuration. */
const lastConfig = lastFilesConfig("slice-015")

/** The configuration that hides these of {@link twoRounds}. */
const hiding = (files: ReadonlyArray<string>) =>
  json({
    extends: "../.fallowrc.jsonc",
    similarCode: { ignore: A.map(files, (file) => Str.replace("[id]", "[[]id[]]")(file)) }
  })

/** Runs the last part of the night's scan over {@link twoRounds}: what it kept, asked, and hid at last. */
const lastPart = (input: Pick<Parameters<typeof fallowOver>[0], "isCapped" | "unread">) => {
  const { asked, fallow } = fallowOver({ ...input, changed: [], listed: twoRounds })
  return inTree(
    {},
    Effect.gen(function* () {
      const repo = yield* fallow()
      const kept = yield* similarCodeFullStep({ dir: "out", part: O.some(scanParts) }).pipe(
        Effect.provideService(Repo, repo)
      )
      return { asked, kept, config: yield* repo.text(repo.join(repo.root, lastConfig)) }
    })
  )
}

/** Runs `ci similar-code-scan` over `fallow`: the discoveries it answers, and those left in its folder. */
const scanned = ({
  fallow,
  before = {}
}: {
  readonly fallow: () => Effect.Effect<Repo["Service"], never, Repo>
  readonly before?: Readonly<Record<string, string>>
}) =>
  inTree(
    before,
    Effect.gen(function* () {
      const repo = yield* fallow()
      const kept = yield* similarCodeScanStep({ base: "HEAD^1", dir: "out" }).pipe(Effect.provideService(Repo, repo))
      const entries = yield* repo.entries(repo.join(repo.root, "out"))
      return {
        kept,
        left: A.sort(
          A.map(entries, (entry) => `out/${entry.name}`),
          Order.String
        )
      }
    })
  )

const saying = (said: { readonly code: number; readonly stdout?: string; readonly stderr?: string }) =>
  toolAnswer({ stdout: "", stderr: "", ...said, bytes: new Uint8Array() })

/** A runner that hands each summary it is given to `summary`, and takes nothing else. */
const summarizing = (summary: (markdown: string) => void) =>
  Runner.of({
    output: Effect.fn("Runner.output")(() => Effect.void),
    env: Effect.fn("Runner.env")(() => Effect.void),
    summary: Effect.fn("Runner.summary")((markdown: string) => Effect.sync(() => summary(markdown)))
  })

/** The runner of a run that writes no summary. */
const withoutSummary = summarizing(() => undefined)

/**
 * Runs `ci similar-code` on one discovery over a fallow that answers `strict` to the review that requires a verdict
 * for each candidate and `plain` to the one that does not: whether each review asked required one, and how it ended.
 */
const reviewedOnce = (input: {
  readonly strict: ReturnType<typeof saying>
  readonly plain: ReturnType<typeof saying>
}) =>
  inTree(
    { "out/slice-000.json": discoveryText({ status: "complete", phases: [], skips: [] }) },
    Effect.gen(function* () {
      const repo = yield* Repo
      const required: Array<boolean> = []
      const fallow = Repo.of({
        ...repo,
        run: dual(
          (args) => P.isString(args[0]),
          (_: string, args: ReadonlyArray<string>) =>
            Effect.sync(() => {
              const asked = A.contains("--require-verdict-for-each-candidate")(args)
              required.push(asked)
              return asked ? input.strict : input.plain
            })
        )
      })
      const ended = yield* Effect.exit(
        similarCodeStep({ paths: ["out"], report: false }).pipe(
          Effect.provideService(Repo, fallow),
          Effect.provideService(Runner, withoutSummary)
        )
      )
      return { required, passed: Exit.isSuccess(ended) }
    })
  )

/**
 * Runs `ci similar-code` on one discovery whose one pair has no verdict, as a report or as the check: whether it passed,
 * and what it wrote to the run's summary.
 */
const openPair = (report: boolean) =>
  inTree(
    { "out/slice-000.json": discoveryText({ status: "complete", phases: [], skips: [] }) },
    Effect.gen(function* () {
      const repo = yield* Repo
      const summaries: Array<string> = []
      const fallow = Repo.of({
        ...repo,
        run: dual(
          (args) => P.isString(args[0]),
          () => Effect.succeed(saying({ code: 8, stdout: reviewed("unverified") }))
        )
      })
      const runner = summarizing((markdown) => {
        summaries.push(markdown)
      })
      const ended = yield* similarCodeStep({ paths: ["out"], report }).pipe(
        Effect.provideService(Repo, fallow),
        Effect.provideService(Runner, runner),
        Effect.exit
      )
      return { passed: Exit.isSuccess(ended), summary: A.join(summaries, "") }
    })
  )

/**
 * Runs `ci similar-code` on the folder `out` of a tree, as a report or as the check, every candidate it reads reviewed:
 * whether it passed, the discoveries it read and what it wrote to the run's summary.
 */
const afterScan = (input: { readonly files: Readonly<Record<string, string>>; readonly report: boolean }) =>
  inTree(
    input.files,
    Effect.gen(function* () {
      const repo = yield* Repo
      const read: Array<string> = []
      const summaries: Array<string> = []
      const fallow = Repo.of({
        ...repo,
        run: dual(
          (args) => P.isString(args[0]),
          (_: string, args: ReadonlyArray<string>) =>
            Effect.sync(() => {
              read.push(...O.toArray(valueOf({ args, flag: "--candidates" })))
              return saying({ code: 0, stdout: reviewed("candidate-id") })
            })
        )
      })
      const runner = summarizing((markdown) => {
        summaries.push(markdown)
      })
      const ended = yield* similarCodeStep({ paths: ["out"], report: input.report }).pipe(
        Effect.provideService(Repo, fallow),
        Effect.provideService(Runner, runner),
        Effect.exit
      )
      return { passed: Exit.isSuccess(ended), read: A.sort(read, Order.String), summaries }
    })
  )

/** Runs `ci similar-code` on `paths` in a tree of `files`, its every candidate reviewed: what it read, by name. */
const reviewedFrom = (input: {
  readonly files: Readonly<Record<string, string>>
  readonly paths: ReadonlyArray<string>
}) =>
  inTree(
    input.files,
    Effect.gen(function* () {
      const repo = yield* Repo
      const read: Array<string> = []
      const answered = (args: ReadonlyArray<string>) =>
        Effect.sync(() => {
          const named = A.filter(A.zip(args, A.drop(args, 1)), ([flag]) => flag === "--candidates")
          read.push(...A.map(named, ([, file]) => file))
          return toolAnswer({ code: 0, stdout: reviewed("candidate-id"), stderr: "", bytes: new Uint8Array() })
        })
      const fallow = Repo.of({
        ...repo,
        run: dual(
          (args) => P.isString(args[0]),
          (_: string, args: ReadonlyArray<string>) => answered(args)
        )
      })
      yield* similarCodeStep({ paths: input.paths, report: false }).pipe(
        Effect.provideService(Repo, fallow),
        Effect.provideService(Runner, withoutSummary)
      )
      return A.sort(A.dedupe(read), Order.String)
    })
  )

const place = (at: { readonly path: string; readonly name: string; readonly line: number }) => ({
  path: at.path,
  name: at.name,
  start_line: at.line,
  start_column: 1,
  end_line: at.line + 9,
  end_column: 2,
  source_sha256: "c0ffee"
})

const pair = {
  candidate_id: "sc_0001",
  review_key: "scr_0001",
  left: place({ path: "src/a.ts", name: "readRows", line: 12 }),
  right: place({ path: "src/b.ts", name: "loadRows", line: 40 }),
  similarity: 0.91234,
  similarity_band: "very-high"
}

// What `fallow similar-code review --format json` writes for the one candidate, matched as given.
const reviewed = (match: string) =>
  json({ schema_version: "1", candidates: [{ candidate: pair, verdict_match: match, outcome: "needs-human-review" }] })

const findings = (answer: { readonly code: number; readonly stdout: string; readonly stderr: string }) =>
  printed(render(similarCodeSentence)(answerFindings({ answer, file: "similar.json" })))

describe("ci similar-code", () => {
  it("finds nothing undone in a complete discovery", () => {
    const complete = discovery({
      status: "complete",
      phases: [{ phase: "comparison", status: "complete", processed: 10, total: 10 }],
      skips: [{ phase: "extraction", reason: "below-minimum-lines", count: 4 }]
    })
    expect(partialFindings({ discovery: complete, file: "shard-1.json" })).toEqual([])
  })

  it("counts the functions a stopped run left without a vector, and no other skip", () => {
    const stopped = discovery({
      status: "partial",
      phases: [{ phase: "embedding", status: "partial", processed: 5937, total: 6674 }],
      skips: [
        { phase: "extraction", reason: "unsupported-function", count: 66551 },
        { phase: "embedding", reason: "provider-failure", count: 737 },
        { phase: "embedding", reason: "timeout", count: 3 },
        { phase: "embedding", reason: "token-truncation", count: 108 }
      ]
    })
    expect(unembedded(stopped)).toBe(740)
    const said = joinedFindings([partialFindings({ discovery: stopped, file: "similar.json" })])
    assertTrue(render(similarCodeSentence)(said).failed)
    expect(A.filter(said, SimilarCodeFinding.guards.Unembedded)).toEqual([
      SimilarCodeFinding.cases.Unembedded.make({ file: "similar.json", count: 740 })
    ])
  })

  it("warns, without failing, of each phase a partial discovery did not finish and the work it skipped", () => {
    const partial = discovery({
      status: "partial",
      phases: [
        { phase: "extraction", status: "complete", processed: 10, total: 10 },
        { phase: "comparison", status: "partial", processed: 500, total: 900, reason: "max_comparisons reached" },
        { phase: "enrichment", status: "skipped", processed: 0, total: null }
      ],
      skips: [{ phase: "comparison", reason: "comparison-limit", count: 400 }]
    })
    expect(printed(render(similarCodeSentence)(partialFindings({ discovery: partial, file: "shard-1.json" })))).toEqual(
      [
        "out: similar-code WARN  shard-1.json is a partial discovery: fallow stopped at limits it fixes, so other candidates may exist beyond them; what stopped it:",
        "out:   phase comparison partial (500 of 900): max_comparisons reached",
        "out:   phase enrichment skipped (0)",
        "out:   400 skipped in comparison: comparison-limit"
      ]
    )
  })

  it("passes a partial discovery whose every candidate has a verdict, its warning before the count", () => {
    const partial = discovery({
      status: "partial",
      phases: [{ phase: "comparison", status: "partial", processed: 500, total: null, reason: "limit" }],
      skips: []
    })
    const report = render(similarCodeSentence)(
      joinedFindings([
        [
          ...partialFindings({ discovery: partial, file: "a.json" }),
          ...answerFindings({ answer: { code: 0, stdout: reviewed("candidate-id"), stderr: "" }, file: "a.json" })
        ]
      ])
    )
    expect(report.failed).toBe(false)
    expect(printed(report)).toEqual([
      "out: similar-code WARN  a.json is a partial discovery: fallow stopped at limits it fixes, so other candidates may exist beyond them; what stopped it:",
      "out:   phase comparison partial (500): limit",
      "out: similar-code OK  each of the 1 candidates of 1 discoveries has a verdict in .fallow-similar-code-verdicts"
    ])
  })

  it("passes when a verdict matched every candidate", () => {
    expect(findings({ code: 0, stdout: reviewed("review-key"), stderr: "" })).toEqual([
      "out: similar-code OK  each of the 1 candidates of 1 discoveries has a verdict in .fallow-similar-code-verdicts"
    ])
  })

  it("lists each candidate with no verdict, its functions and its score, whatever fallow exits with", () => {
    const lines = findings({ code: 1, stdout: reviewed("unverified"), stderr: "1 candidate has no verdict" })
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatch(
      /^err: similar-code FAIL {2}1 candidates have no verdict in \.fallow-similar-code-verdicts\. /
    )
    expect(lines[0]).toContain("--candidates similar.json")
    expect(lines[1]).toBe("err:   sc_0001  review_key scr_0001  0.912  src/a.ts:12 readRows  src/b.ts:40 loadRows")
  })

  it.effect(
    "fails on a pair with no verdict, and as a report passes and lists the pair in the run's summary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const checked = yield* openPair(false)
      const reported = yield* openPair(true)
      expect(checked).toEqual({ passed: false, summary: "" })
      expect(reported.passed).toBe(true)
      expect(reported.summary).toContain("similar-code FOUND  ")
      expect(reported.summary).toContain("src/a.ts:12")
      expect(reported.summary).toContain("src/b.ts:40")
    })
  )

  it("fails with what fallow said when its review is not JSON", () => {
    expect(findings({ code: 2, stdout: "", stderr: "verdicts file is invalid\n" })).toEqual([
      "err: similar-code FAIL  fallow similar-code review of similar.json ended with exit code 2: verdicts file is invalid"
    ])
  })

  it("counts the candidates of every discovery in one line, or lists what fails in any of them", () => {
    const shard = (at: { readonly match: string; readonly file: string }) =>
      answerFindings({ answer: { code: 0, stdout: reviewed(at.match), stderr: "" }, file: at.file })
    const together = printed(
      render(similarCodeSentence)(
        joinedFindings([
          shard({ match: "candidate-id", file: "a.json" }),
          shard({ match: "review-key", file: "b.json" })
        ])
      )
    )
    expect(together).toEqual([
      "out: similar-code OK  each of the 2 candidates of 2 discoveries has a verdict in .fallow-similar-code-verdicts"
    ])
    const open = joinedFindings([
      shard({ match: "candidate-id", file: "a.json" }),
      shard({ match: "unverified", file: "b.json" })
    ])
    expect(open).toHaveLength(2)
    assertTrue(SimilarCodeFinding.guards.Unreviewed(open[0]))
    assertTrue(SimilarCodeFinding.guards.Open(open[1]))
  })

  it("keeps, for each candidate of the discovery, the verdict on its id, else the first on its review key", () => {
    const listed = discovery({
      status: "complete",
      phases: [],
      skips: [],
      candidates: [
        { candidate_id: "sc_1", review_key: "scr_1" },
        { candidate_id: "sc_2", review_key: "scr_2" }
      ]
    })
    const verdict = (ids: { readonly id: string; readonly key: string }) => ({
      candidate_id: ids.id,
      review_key: ids.key,
      candidate_worthy: true,
      behaviorally_equivalent: false,
      refactor_safe: false,
      outcome: "related-but-distinct",
      rationale: "Both read rows; only one keeps empty cells."
    })
    const verdicts = S.decodeResult(SimilarCodeVerdicts)({
      schema_version: "1",
      verdicts: [
        verdict({ id: "sc_stale", key: "scr_1" }),
        verdict({ id: "sc_1", key: "scr_1" }),
        verdict({ id: "sc_moved", key: "scr_2" }),
        verdict({ id: "sc_gone", key: "scr_gone" })
      ]
    }).pipe(Result.getOrThrow)
    const kept = verdictsOf({ verdicts, discovery: listed })
    expect(A.map(kept.verdicts, (one) => one.candidate_id)).toEqual(["sc_1", "sc_moved"])
    expect(kept.schema_version).toBe("1")
  })

  it("halves a slice only when its discovery left pairs at fallow's comparison limit", () => {
    const capped = discovery({
      status: "partial",
      phases: [{ phase: "comparison", status: "partial", processed: 998991, total: null }],
      skips: [
        { phase: "extraction", reason: "unsupported-function", count: 66923 },
        { phase: "comparison", reason: "comparison-limit", count: 21718179 }
      ]
    })
    const truncated = discovery({
      status: "partial",
      phases: [{ phase: "embedding", status: "partial", processed: 6741, total: 6741 }],
      skips: [{ phase: "embedding", reason: "token-truncation", count: 23 }]
    })
    assertTrue(comparisonCapped(capped))
    expect(comparisonCapped(truncated)).toBe(false)
    expect(halves(["a.ts", "b.ts", "c.ts"])).toEqual([["a.ts", "b.ts"], ["c.ts"]])
  })

  it.effect(
    "scans a change once when fallow compared every pair",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { asked, fallow } = fallowOver({ changed: ["a.ts", "b.ts"], isCapped: () => false })
      const { kept, left } = yield* scanned({ fallow })
      expect(kept).toEqual(["out/slice-000.json"])
      expect(left).toEqual(kept)
      expect(asked).toHaveLength(1)
      expect(asked[0]).toContain("--changed-since")
    })
  )

  it.effect(
    "scans a change again in halves until no discovery reaches fallow's comparison limit, and keeps no capped one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { asked, fallow } = fallowOver({
        changed: ["a.ts", "b.ts", "c.ts"],
        isCapped: (files) => files.length > 1 && A.contains("a.ts")(files)
      })
      const { kept, left } = yield* scanned({ fallow })
      expect(kept).toEqual(["out/slice-000aa.json", "out/slice-000ab.json", "out/slice-000b.json"])
      expect(left).toEqual(kept)
      expect(A.drop(asked, 1)).toEqual([
        sliceDiscovery({ files: ["a.ts", "b.ts"], file: "out/slice-000a.json" }),
        sliceDiscovery({ files: ["a.ts"], file: "out/slice-000aa.json" }),
        sliceDiscovery({ files: ["b.ts"], file: "out/slice-000ab.json" }),
        sliceDiscovery({ files: ["c.ts"], file: "out/slice-000b.json" })
      ])
    })
  )

  it.effect(
    "removes what an earlier scan of the folder left, and nothing else in it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { fallow } = fallowOver({ changed: ["a.ts"], isCapped: () => false })
      const { kept, left } = yield* scanned({
        fallow,
        before: {
          "out/slice-000ab.json": "{}",
          "out/slice-000ab.json.verdicts.json": "{}",
          "out/slice-000b.json": "{}",
          "out/slice-1000b.json": "{}",
          "out/last-1000.json": "{}",
          "out/notes.json": "{}"
        }
      })
      expect(kept).toEqual(["out/slice-000.json"])
      expect(left).toEqual(["out/notes.json", "out/slice-000.json"])
    })
  )

  it.effect(
    "keeps the partial discovery of a change to one file, which cannot be halved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { asked, fallow } = fallowOver({ changed: ["a.ts"], isCapped: () => true })
      const { kept } = yield* scanned({ fallow })
      expect(kept).toEqual(["out/slice-000.json"])
      expect(asked).toHaveLength(1)
    })
  )

  const whole = discoveryText({ status: "complete", phases: [], skips: [] })

  it.effect.each([
    {
      name: "every discovery of a folder, and neither the verdicts beside one nor the list of sources",
      files: {
        "out/sources.txt": "a.ts",
        "out/slice-000b.json": whole,
        "out/slice-000a.json": whole,
        "out/slice-000a.json.verdicts.json": json({ schema_version: "1", verdicts: [] })
      },
      paths: ["out"],
      read: ["out/slice-000a.json", "out/slice-000b.json"]
    },
    {
      name: "the discoveries of a folder named as a file is",
      files: { "similar-code.json/slice-000.json": whole },
      paths: ["similar-code.json"],
      read: ["similar-code.json/slice-000.json"]
    },
    {
      name: "only the files named",
      files: { "out/slice-000.json": whole, "out/slice-001.json": whole },
      paths: ["out/slice-001.json"],
      read: ["out/slice-001.json"]
    }
  ])(
    "reviews $name",
    Effect.fnUntraced(function* ({ files, paths, read }): Effect.fn.Return<void, RepoError | CheckFailed> {
      const found = yield* reviewedFrom({ files, paths })
      expect(found).toEqual(read)
    })
  )

  it.effect.each([
    {
      name: "asks fallow once when every candidate has a verdict",
      strict: saying({ code: 0, stdout: reviewed("candidate-id") }),
      plain: saying({ code: 2, stderr: "not asked" }),
      required: [true],
      passed: true
    },
    {
      name: "asks again without the requirement when fallow refuses, to name the open candidate",
      strict: saying({ code: 2, stderr: "a verdict is required for each candidate" }),
      plain: saying({ code: 0, stdout: reviewed("unverified") }),
      required: [true, false],
      passed: false
    },
    {
      name: "fails on a refusal that leaves no candidate open",
      strict: saying({ code: 2, stderr: "two verdicts resolve to one candidate" }),
      plain: saying({ code: 0, stdout: reviewed("candidate-id") }),
      required: [true, false],
      passed: false
    },
    {
      name: "fails when the answer of a review that passed cannot be read",
      strict: saying({ code: 0, stdout: "" }),
      plain: saying({ code: 0, stdout: reviewed("candidate-id") }),
      required: [true],
      passed: false
    }
  ])(
    "$name",
    Effect.fnUntraced(function* ({ strict, plain, required, passed }): Effect.fn.Return<void, RepoError | CheckFailed> {
      const ended = yield* reviewedOnce({ strict, plain })
      expect(ended).toEqual({ required, passed })
    })
  )

  it.each([1, scanParts - 3, sliceFiles * scanParts, sliceFiles * (scanParts * 2 + 3) + 1])(
    "deals %i files to the parts, each file to exactly one",
    (count) => {
      const files = A.makeBy(count, (index) => `src/file-${index}.ts`)
      const parts = A.map(A.range(1, scanParts), (part) =>
        A.flatMap(scanSlices({ files, part: O.some(part) }), (slice) => slice.files)
      )
      expect(A.sort(A.flatten(parts), Order.String)).toEqual(A.sort(files, Order.String))
      const sizes = A.map(parts, (part) => part.length)
      expect(A.max(sizes, Order.Number) - A.min(sizes, Order.Number)).toBeLessThanOrEqual(1)
    }
  )

  it("deals a folder of neighbours to every part alike", () => {
    const files = A.makeBy(sliceFiles * scanParts * 2, (index) => `src/file-${index}.ts`)
    const folder = A.take(A.drop(files, 100), scanParts * 5)
    const held = A.map(A.range(1, scanParts), (part) =>
      A.intersection(
        A.flatMap(scanSlices({ files, part: O.some(part) }), (slice) => slice.files),
        folder
      )
    )
    expect(A.map(held, (share) => share.length)).toEqual(A.replicate(5, scanParts))
  })

  it("deals every slice of a full scan to exactly one part, under the name the whole scan gives it", () => {
    const files = A.makeBy(sliceFiles * (scanParts * 2 + 3) + 1, (index) => `src/file-${index}.ts`)
    const all = scanSlices({ files, part: O.none() })
    const parts = A.map(A.range(1, scanParts), (part) => scanSlices({ files, part: O.some(part) }))
    const byName = Order.mapInput(Order.String, (slice: { readonly name: string }) => slice.name)
    expect(all).toHaveLength(scanParts * 3)
    expect(A.every(all, (slice) => A.isReadonlyArrayNonEmpty(slice.files) && slice.files.length <= sliceFiles)).toBe(
      true
    )
    expect(A.sort(A.flatten(parts), byName)).toEqual(all)
    expect(A.map(parts, (part) => part.length)).toEqual(A.replicate(3, scanParts))
  })

  it.effect(
    "scans only its part's slices, and leaves their names as the whole scan has them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const files = A.makeBy(sliceFiles * scanParts + 1, (index) => `f${Str.padStart(4, "0")(`${index}`)}.ts`)
      const { asked, fallow } = fallowOver({ changed: [], listed: files, isCapped: () => false })
      const kept = yield* inTree(
        {},
        similarCodeFullStep({ dir: "out", part: O.some(1) }).pipe(Effect.provideServiceEffect(Repo, fallow()))
      )
      expect(kept).toEqual(["out/slice-000.json", "out/slice-008.json"])
      expect(asked).toEqual([
        sliceDiscovery({
          files: A.filter(A.dropRight(files, 1), (_, index) => index % scanParts === 0),
          file: "out/slice-000.json"
        }),
        sliceDiscovery({ files: A.takeRight(files, 1), file: "out/slice-008.json" })
      ])
    })
  )

  const followed = "What the review found follows; with nothing below, it was cut short."

  it.effect(
    "names the slices a stopped scan did not finish, and reads no discovery of theirs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const files = {
        [`out/${scanRecordFile}`]: json({
          slices: ["slice-000", "slice-008", "slice-016", "slice-1000"],
          done: ["slice-000", "slice-008", "slice-1000"]
        }),
        "out/slice-000a.json": whole,
        "out/slice-008.json": whole,
        "out/last-008.json": whole,
        "out/slice-1000b.json": whole,
        // Cut off as it was written.
        "out/slice-016.json": "{"
      }
      const read = ["out/last-008.json", "out/slice-000a.json", "out/slice-008.json", "out/slice-1000b.json"]
      const missing =
        "the scan did not finish 1 of the 4 slices of out, so pairs of functions in them went uncompared: slice-016"
      const checked = yield* afterScan({ files, report: false })
      expect(checked).toEqual({ passed: false, read, summaries: [] })
      const reported = yield* afterScan({ files, report: true })
      expect(reported).toEqual({
        passed: true,
        read,
        summaries: [
          `### Similar functions\n\n3 of 4 slices scanned. ${followed}\n\n`,
          `\`\`\`text\nsimilar-code FOUND  ${missing}\n\`\`\`\n`
        ]
      })
    })
  )

  it.effect.each([
    { name: "no folder", files: {} },
    { name: "a folder with no discovery", files: { "out/sources.txt": "a.ts\n" } },
    {
      name: "a record cut off as it was written",
      files: { [`out/${scanRecordFile}`]: '{"slices":["sli', "out/slice-000.json": whole }
    }
  ])(
    "says in the report that nothing was reviewed: $name",
    Effect.fnUntraced(function* ({ files }): Effect.fn.Return<void, RepoError> {
      const never = yield* afterScan({ files, report: true })
      expect(never).toEqual({
        passed: true,
        read: [],
        summaries: [
          `### Similar functions\n\nHow much was scanned is unknown: the scan left no record that can be read. ${followed}\n\n`,
          "```text\nsimilar-code FOUND  out holds no scan, or one that left no record that can be read: nothing in it was reviewed\n```\n"
        ]
      })
      const checked = yield* afterScan({ files, report: false })
      expect(checked).toEqual({ passed: false, read: [], summaries: [] })
    })
  )

  it.effect(
    "records every slice a full scan sets out to compare, and each it finished before fallow failed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const files = A.makeBy(sliceFiles * scanParts * 2 + 1, (index) => `f${Str.padStart(4, "0")(`${index}`)}.ts`)
      const recorded = (failsOn: string) =>
        inTree(
          {},
          Effect.gen(function* () {
            const { fallow } = fallowOver({ changed: [], listed: files, isCapped: () => false })
            const over = yield* fallow()
            const failing = Repo.of({
              ...over,
              run: dual(
                (args) => P.isString(args[0]),
                (tool: string, args: ReadonlyArray<string>) =>
                  A.contains(args, failsOn) ? Effect.succeed(saying({ code: 1 })) : over.run(tool, args)
              )
            })
            yield* similarCodeFullStep({ dir: "out", part: O.some(1) }).pipe(
              Effect.provideService(Repo, failing),
              Effect.exit
            )
            return yield* over.text(over.join(over.root, "out", scanRecordFile))
          })
        )
      const slices = ["slice-000", "slice-008", "slice-016"]
      const whole = yield* recorded("none")
      const second = yield* recorded("out/slice-008.json")
      const first = yield* recorded("out/slice-000.json")
      expect(whole).toBe(json({ slices, done: slices }))
      expect(second).toBe(json({ slices, done: ["slice-000"] }))
      expect(first).toBe(json({ slices, done: [] }))
    })
  )

  it.effect(
    "scans the first slice alone, then four at once, and records each as it ends, in the slices' order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const files = A.makeBy(sliceFiles * scanParts * 6, (index) => `f${Str.padStart(4, "0")(`${index}`)}.ts`)
      const { fallow } = fallowOver({ changed: [], listed: files, isCapped: () => false })
      const running = yield* Ref.make(0)
      const counts = yield* Ref.make<ReadonlyArray<number>>([])
      const records = yield* Ref.make<ReadonlyArray<string>>([])
      const fourRun = yield* Deferred.make<void>()
      const fifthEnded = yield* Deferred.make<void>()
      // The second slice ends last: after the fifth, which starts only once another has made room for it.
      const held = (args: ReadonlyArray<string>) =>
        A.contains(args, "out/slice-000.json")
          ? Effect.void
          : Deferred.await(A.contains(args, "out/slice-008.json") ? fifthEnded : fourRun)
      const counted = Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const now = yield* Ref.updateAndGet(running, Num.increment)
        yield* Ref.update(counts, A.append(now))
        if (now === 4) yield* Deferred.succeed(fourRun, undefined)
      })
      const kept = yield* inTree(
        {},
        Effect.gen(function* () {
          const over = yield* fallow()
          const watched = Repo.of({
            ...over,
            run: dual(
              (args) => P.isString(args[0]),
              (tool: string, args: ReadonlyArray<string>) =>
                A.contains(args, "similar-code")
                  ? counted().pipe(
                      Effect.andThen(held(args)),
                      Effect.andThen(over.run(tool, args)),
                      Effect.tap(() => Ref.update(running, Num.decrement)),
                      Effect.tap(() =>
                        A.contains(args, "out/slice-040.json") ? Deferred.succeed(fifthEnded, undefined) : Effect.void
                      )
                    )
                  : over.run(tool, args)
            ),
            write: dual(2, (file: string, text: string) =>
              Ref.update(records, (before) =>
                Str.endsWith(scanRecordFile)(file) ? A.append(before, text) : before
              ).pipe(Effect.andThen(over.write(file, text)))
            )
          })
          return yield* similarCodeFullStep({ dir: "out", part: O.some(1) }).pipe(Effect.provideService(Repo, watched))
        })
      )
      const slices = ["slice-000", "slice-008", "slice-016", "slice-024", "slice-032", "slice-040"]
      expect(kept).toEqual(A.map(slices, (name) => `out/${name}.json`))
      const atOnce = yield* Ref.get(counts)
      expect(A.take(atOnce, 5)).toEqual([1, 1, 2, 3, 4])
      expect(A.every(atOnce, (now) => now <= 4)).toBe(true)
      const written = yield* Ref.get(records)
      expect(written).toHaveLength(slices.length + 1)
      expect(A.take(written, 2)).toEqual([json({ slices, done: [] }), json({ slices, done: ["slice-000"] })])
      expect(A.takeRight(written, 2)).toEqual([
        json({ slices, done: A.filter(slices, (name) => name !== "slice-008") }),
        json({ slices, done: slices })
      ])
    })
  )

  it.effect.each([
    { name: "a run of fallow that fails", code: 1, text: "{}", why: "ended with exit code 1" },
    { name: "an answer that cannot be read", code: 0, text: "{", why: "slice-016" }
  ])(
    "fails on $name while three others are scanned, and names its slice",
    Effect.fnUntraced(function* ({ code, text, why }): Effect.fn.Return<void, RepoError> {
      const files = A.makeBy(sliceFiles * scanParts * 6, (index) => `f${Str.padStart(4, "0")(`${index}`)}.ts`)
      const { fallow } = fallowOver({ changed: [], listed: files, isCapped: () => false })
      const othersRun = yield* Deferred.make<void>()
      const others = yield* Ref.make(0)
      const { failed, record } = yield* inTree(
        {},
        Effect.gen(function* () {
          const over = yield* fallow()
          const broken = Repo.of({
            ...over,
            run: dual(
              (args) => P.isString(args[0]),
              (tool: string, args: ReadonlyArray<string>) => {
                if (A.contains(args, "out/slice-016.json")) {
                  return Deferred.await(othersRun).pipe(
                    Effect.andThen(over.write(over.join(over.root, "out/slice-016.json"), text)),
                    Effect.as(saying({ code }))
                  )
                }
                if (tool === "git" || A.contains(args, "out/slice-000.json")) return over.run(tool, args)
                // The other three are under way and never end by themselves.
                return Ref.updateAndGet(others, Num.increment).pipe(
                  Effect.tap((count) => (count === 3 ? Deferred.succeed(othersRun, undefined) : Effect.void)),
                  Effect.andThen(Effect.never)
                )
              }
            )
          })
          const ended = yield* similarCodeFullStep({ dir: "out", part: O.some(1) }).pipe(
            Effect.provideService(Repo, broken),
            Effect.result
          )
          return {
            failed: ended.pipe(Result.flip, Result.getOrThrow),
            record: yield* over.text(over.join(over.root, "out", scanRecordFile))
          }
        })
      )
      expect(failed.message).toContain("slice-016 was not scanned: ")
      expect(`${failed.path} ${failed.message}`).toContain(why)
      const slices = ["slice-000", "slice-008", "slice-016", "slice-024", "slice-032", "slice-040"]
      expect(record).toBe(json({ slices, done: ["slice-000"] }))
    })
  )

  it.effect(
    "says what a scan cost when it passed and when it failed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { fallow } = fallowOver({ changed: [], listed: ["a.ts"], isCapped: () => false })
      const said = (code: number) =>
        inTree(
          {},
          Effect.gen(function* () {
            const over = yield* fallow()
            const answering = Repo.of({
              ...over,
              run: dual(
                (args) => P.isString(args[0]),
                (tool: string, args: ReadonlyArray<string>) =>
                  tool === "git" || code === 0 ? over.run(tool, args) : Effect.succeed(saying({ code }))
              )
            })
            const ended = yield* measuredFullScan({ dir: "out", part: O.none() }).pipe(
              Effect.provideService(Repo, answering),
              Effect.exit
            )
            const lines = yield* TestConsole.logLines
            return { passed: Exit.isSuccess(ended), last: O.map(A.last(lines), String) }
          })
        )
      const last = O.some(
        "similar-code full scan: CPU not measured (not measured in a test), memory not measured (not measured in a test)"
      )
      const passed = yield* said(0)
      const failed = yield* said(1)
      expect(passed).toEqual({ passed: true, last })
      expect(failed).toEqual({ passed: false, last })
    })
  )

  it("compares a slice again only with the last files, and only when it is among them", () => {
    const files = A.makeBy(sliceFiles * 5, (index) => `src/${index}.ts`)
    const slices = A.chunksOf(files, sliceFiles)
    const again = A.map(slices, (slice) => lastFiles({ files, slice, unread: sliceFiles + 1 }))
    const alone = sliceFiles * 3 + 1
    expect(A.map(again, (among) => among.length)).toEqual([0, sliceFiles * 4, alone, alone, alone])
    expect(again[1]).toEqual(A.drop(files, sliceFiles))
    expect(A.flatMap(slices, (slice) => lastFiles({ files, slice, unread: 0 }))).toEqual([])
  })

  it.effect(
    "reads the last files alone when it compares a slice of them again, and hides the others by name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { asked, config, kept } = yield* lastPart({ unread: () => 1, isCapped: () => false })
      expect(kept).toEqual(["out/slice-007.json", "out/slice-015.json", "out/last-015.json"])
      expect(asked).toHaveLength(3)
      expect(A.last(asked)).toEqual(
        O.some([...sliceDiscovery({ files: lastSlice, file: "out/last-015.json" }), "--config", lastConfig])
      )
      expect(config).toBe(hiding(A.difference(A.dropRight(twoRounds, 1 + 2 * sliceFiles), lastSlice)))
    })
  )

  it.effect(
    "takes the most files a slice's halves left out, and halves its second comparison under the same configuration",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const half = sliceFiles / 2
      const [first, second] = halves(lastSlice)
      const { asked, config, kept } = yield* lastPart({
        unread: (files) => (A.some(files, (file) => A.contains(first, file)) ? 100 : 2),
        isCapped: (files) => files.length > half
      })
      expect(kept).toEqual([
        "out/slice-007a.json",
        "out/slice-007b.json",
        "out/slice-015a.json",
        "out/slice-015b.json",
        "out/last-015a.json",
        "out/last-015b.json"
      ])
      expect(A.takeRight(asked, 2)).toEqual([
        [...sliceDiscovery({ files: first, file: "out/last-015a.json" }), "--config", lastConfig],
        [...sliceDiscovery({ files: second, file: "out/last-015b.json" }), "--config", lastConfig]
      ])
      expect(config).toBe(hiding(A.difference(A.dropRight(twoRounds, 100 + 2 * sliceFiles), lastSlice)))
    })
  )

  it.effect(
    "asks fallow for the last files, then for as many before them as it left out and a slice's more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const listed = A.makeBy(vectorFiles * 3, (index) => `src/${index}.ts`)
      const { asked, fallow } = fallowOver({
        changed: [],
        listed,
        unread: () => vectorFiles + 1,
        isCapped: (files) => files.length > sliceFiles
      })
      const kept = yield* inTree({}, similarCodeVectorsStep("out").pipe(Effect.provideServiceEffect(Repo, fallow())))
      expect(kept).toEqual(["out/slice-000.json", "out/vectors-0.json", "out/vectors-1.json"])
      const before = A.takeRight(A.dropRight(listed, sliceFiles), vectorFiles + 1 + sliceFiles)
      expect(asked).toEqual([
        sliceDiscovery({ files: A.takeRight(listed, sliceFiles), file: "out/slice-000.json" }),
        sliceDiscovery({ files: A.take(before, vectorFiles), file: "out/vectors-0.json" }),
        sliceDiscovery({ files: A.takeRight(before, 1 + sliceFiles), file: "out/vectors-1.json" })
      ])
    })
  )

  it.effect(
    "halves the first discovery until it stays under the comparison limit, and asks no more when every file is read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { asked, fallow } = fallowOver({
        changed: [],
        listed: ["a.ts", "b.ts"],
        isCapped: (files) => files.length > 1
      })
      const kept = yield* inTree({}, similarCodeVectorsStep("out").pipe(Effect.provideServiceEffect(Repo, fallow())))
      expect(kept).toEqual(["out/slice-000a.json", "out/slice-000b.json"])
      expect(asked).toHaveLength(3)
    })
  )

  it("counts the files left unread at the limit of functions, and no other skip", () => {
    const skips = [
      { phase: "extraction", reason: "input-limit", count: 821 },
      { phase: "extraction", reason: "below-minimum-lines", count: 4701 },
      { phase: "comparison", reason: "comparison-limit", count: 9 }
    ]
    expect(unreadFiles(discovery({ status: "partial", phases: [], skips }))).toBe(821)
  })

  it("refuses a part no runner has", () => {
    expect(A.map([0, 1, scanParts, scanParts + 1], (part) => S.is(ScanPart)(part))).toEqual([false, true, true, false])
  })

  it("asks fallow for every pair touching a slice's files, all its candidates, into the slice's file", () => {
    expect(sliceDiscovery({ files: ["a.ts", "b.tsx"], file: "out/slice-000.json" })).toEqual([
      "fallow",
      "similar-code",
      "--file",
      "a.ts",
      "--file",
      "b.tsx",
      "--top",
      `${sliceCandidates}`,
      "--format",
      "json",
      "--quiet",
      "--output-file",
      "out/slice-000.json"
    ])
  })

  it("names a verdict's file by its candidate id, keeps two candidates of one review key apart, and refuses a misnamed file", () => {
    const verdict = (ids: { readonly id: string; readonly key: string }) =>
      S.decodeResult(SimilarCodeVerdict)({
        candidate_id: ids.id,
        review_key: ids.key,
        candidate_worthy: true,
        behaviorally_equivalent: false,
        refactor_safe: false,
        outcome: "related-but-distinct",
        rationale: "Both read rows; only one keeps empty cells."
      }).pipe(Result.getOrThrow)
    const first = verdict({ id: "similar-code:candidate:v1:c1", key: "similar-code:review:v1:aa11" })
    const second = verdict({ id: "similar-code:candidate:v1:c2", key: "similar-code:review:v1:aa11" })
    expect(verdictFileName(first.candidate_id)).toBe("c1.json")
    const gathered = gatheredVerdicts([
      { file: "c1.json", verdict: first },
      { file: "c2.json", verdict: second }
    ]).pipe(Result.getOrThrow)
    expect(A.map(gathered.verdicts, (one) => one.candidate_id)).toEqual([first.candidate_id, second.candidate_id])
    expect(gathered.schema_version).toBe("1")
    expect(gatheredVerdicts([{ file: "aa11.json", verdict: first }])).toEqual(
      Result.fail("aa11.json holds the verdict on similar-code:candidate:v1:c1, whose file is c1.json")
    )
  })

  it.effect(
    "moves the verdicts left in the former file into the folder, keeps a file already there, and deletes the former file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const verdict = (ids: { readonly key: string; readonly rationale: string }) => ({
        candidate_id: `similar-code:candidate:v1:${ids.key}`,
        review_key: `similar-code:review:v1:${ids.key}`,
        candidate_worthy: true,
        behaviorally_equivalent: false,
        refactor_safe: false,
        outcome: "related-but-distinct",
        rationale: ids.rationale
      })
      const files = yield* inTree(
        {
          [formerVerdictsFile]: json({
            schema_version: "1",
            verdicts: [
              verdict({ key: "aa11", rationale: "From the branch." }),
              verdict({ key: "bb22", rationale: "New." })
            ]
          }),
          [`${verdictsFolder}/aa11.json`]: json(verdict({ key: "aa11", rationale: "From main." }))
        },
        Effect.gen(function* () {
          yield* similarCodeSplitStep()
          const repo = yield* Repo
          const read = (file: string) =>
            Effect.map(
              repo.json(SimilarCodeVerdict)(repo.join(repo.root, verdictsFolder, file)),
              (one) => one.rationale
            )
          const former = yield* repo.exists(repo.join(repo.root, formerVerdictsFile))
          const kept = yield* read("aa11.json")
          const moved = yield* read("bb22.json")
          return { former, kept, moved }
        })
      )
      expect(files).toEqual({ former: false, kept: "From main.", moved: "New." })
    })
  )
})
