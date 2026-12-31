import { describe, expect, it, layer } from "@effect/vitest"
/**
 * `beep mutants` on a small domain package written to a temporary repository, with vitest stood in for: the stand-in
 * reads the copy it is given, as the proofs would, and says a rule broke when the check is gone, a story failed when
 * the label changed, and nothing at all for a change nobody looks at. So every step but vitest itself is the real one:
 * the package is copied, the change made in the copy, the report read, the class and the verdict given, the copy
 * removed. The one thing not to break: a mutant nobody notices fails the run, by name.
 *
 * @packageDocumentation
 */
import { assertFailure, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import {
  Mutant,
  MutantKey,
  MutantsFile,
  PackageFile,
  SampleEntry,
  SuiteFailure,
  TestCase,
  TestFile,
  TrialClass,
  VitestReport
} from "../src/commands/Mutants/Mutants.schema.ts"
import type { MutantsFinding, MutantsFlags } from "../src/commands/Mutants/Mutants.task.ts"
import {
  MutantsFinding as MutantsFindingSchema,
  applyMutant,
  copiesFolder,
  mutants
} from "../src/commands/Mutants/Mutants.task.ts"
import type { VitestAnswer, VitestShape } from "../src/commands/Mutants/Vitest.service.ts"
import { Vitest } from "../src/commands/Mutants/Vitest.service.ts"
import type { TreeResult } from "./support/tree.ts"
import { inTree, json, printed, streamWord } from "./support/tree.ts"

/** A test that reached the Vitest stand-in before setting it up: a defect with a tag. */
class NotSetUp extends S.TaggedError<NotSetUp, { readonly brand: unique symbol }>()("NotSetUp", {
  message: S.String
}) {}

const aggregate = `export const Shop = {
  decide: {
    Sell: Effect.fn("Shop.Sell")(function* (s, cmd) {
      if (cmd.count < 0) return yield* Negative.make({})
      return [Sold.make({ count: cmd.count, label: "sold" })]
    }),
    Count: Effect.fn("Shop.Count")(function* (s, cmd) {
      if (cmd.count < 0) return yield* Negative.make({})
      return [Counted.make({ count: cmd.count })]
    })
  }
}
`

const mutant = (fields: {
  readonly key: string
  readonly old: string
  readonly new: string
  readonly expect: "Rule" | "Story"
  readonly trialRules?: ReadonlyArray<string>
}) =>
  Mutant.make({
    key: fields.key,
    target: "Shop",
    kind: "Check",
    file: "src/Shop.aggregate.ts",
    anchors: ['Effect.fn("Shop.Sell")'],
    until: O.some('Effect.fn("Shop.Count")'),
    old: fields.old,
    new: fields.new,
    proof: O.some("test/Shop.prove.test.ts"),
    expect: fields.expect,
    trialRules: fields.trialRules ?? [],
    trialStories: []
  })

const theCheck = "      if (cmd.count < 0) return yield* Negative.make({})\n"
const sellNegative = mutant({
  key: "sell-negative",
  old: theCheck,
  new: "",
  expect: "Rule",
  trialRules: ["NeverNegative"]
})
const sellLabel = mutant({ key: "sell-label", old: 'label: "sold"', new: 'label: "sale"', expect: "Story" })
const listed = [
  sellNegative,
  sellLabel,
  // A change no test reads: the stand-in's vitest passes it, as a gap in the tests would.
  mutant({ key: "sell-unread", old: "count: cmd.count, label", new: "count: cmd.count + 0, label", expect: "Story" })
]
// Written against code that has changed since: its old text is no longer in the file. Only the files of the tests
// about it hold it, since every run applies every mutant of its file.
const sellStale = mutant({ key: "sell-stale", old: "      if (cmd.count <= 0) return\n", new: "", expect: "Rule" })

const mutantsJson = (config: MutantsFile) => {
  const encoded = MutantsFile.FromJson.encodeResult(config)
  assertTrue(Result.isSuccess(encoded))
  return encoded.success
}

const wireMutant = (fixture: Mutant) => {
  const encoded = Mutant.encodeResult(fixture)
  assertTrue(Result.isSuccess(encoded))
  return encoded.success
}

const tree = {
  "packages/shop/domain/package.json": json({ name: "@x/shop-model", beep: { layer: "domain" } }),
  "packages/shop/domain/vitest.config.ts": 'import { limits } from "../../../vitest.shared.ts"\n',
  "packages/shop/domain/tsconfig.json": json({ extends: "../../../tsconfig.base.json" }),
  "packages/shop/domain/src/Shop.aggregate.ts": aggregate,
  "packages/shop/domain/test/Shop.prove.test.ts": "// the proof\n",
  "packages/shop/domain/test/Shop.story.test.ts": "// the stories\n",
  "packages/shop/domain/mutants/mutants.json": mutantsJson(
    MutantsFile.make({
      stories: ["test/Shop.story.test.ts"],
      sample: [
        SampleEntry.make({ key: "sell-negative", why: "check, rule" }),
        SampleEntry.make({ key: "sell-label", why: "field, story" })
      ],
      mutants: listed
    })
  ),
  "vitest.shared.ts": "export const limits = {}\n",
  "tsconfig.base.json": "{}\n",
  "node_modules/vitest/vitest.mjs": "\n"
}

/** The tree, its mutants file also holding `sell-stale`, the mutant that no longer applies. */
const withStale = {
  ...tree,
  "packages/shop/domain/mutants/mutants.json": mutantsJson(
    MutantsFile.make({
      stories: ["test/Shop.story.test.ts"],
      sample: [
        SampleEntry.make({ key: "sell-negative", why: "check, rule" }),
        SampleEntry.make({ key: "sell-label", why: "field, story" })
      ],
      mutants: [...listed, sellStale]
    })
  )
}

/** The tree, its one mutant held by two rules in its first run. */
const withTwoRules = {
  ...tree,
  "packages/shop/domain/mutants/mutants.json": mutantsJson(
    MutantsFile.make({
      stories: ["test/Shop.story.test.ts"],
      sample: [SampleEntry.make({ key: "sell-negative", why: "check, rule" })],
      mutants: [Struct.assign(sellNegative, { trialRules: ["NeverNegative", "AlwaysCounted"] })]
    })
  )
}

const flags = (given: Partial<MutantsFlags>): MutantsFlags => ({
  folder: "packages/shop/domain",
  all: false,
  sample: false,
  list: false,
  only: O.none(),
  except: "",
  shard: O.none(),
  turn: O.none(),
  night: O.none(),
  judge: "every-file",
  jobs: 2,
  keep: false,
  baseline: true,
  nice: 0,
  timeout: Duration.seconds(60),
  proofLimit: O.none(),
  ...given
})

const passed = (title: string) => TestCase.make({ title, fullName: title, status: "passed", failureMessages: [] })
const failed: {
  (message: string): (title: string) => TestCase
  (title: string, message: string): TestCase
} = dual(2, (title: string, message: string): TestCase =>
  TestCase.make({ title, fullName: title, status: "failed", failureMessages: [O.some(message)] })
)

/** What the stand-in saw of each run: the copy's folder from the root, the files it was given, its proof's text. */
interface Seen {
  readonly copies: ReadonlyArray<string>
  readonly files: ReadonlyArray<ReadonlyArray<string>>
  readonly proofs: ReadonlyArray<string>
}

const proofFile = "test/Shop.prove.test.ts"
const storyFile = "test/Shop.story.test.ts"

/** One run as the stand-in sees it: the copy, the files it was given, and what the copy's source says. */
interface InCopy {
  readonly copy: string
  readonly files: ReadonlyArray<string>
  readonly reachesRoot: boolean
  readonly checkGone: boolean
  readonly labelChanged: boolean
}

/** The tests of the proof file and of the story file, as one run ends them. */
interface Tests {
  readonly proof: ReadonlyArray<TestCase>
  readonly story: ReadonlyArray<TestCase>
}

const ruleBroke = "AssertionError: the proof failed\n✗ NeverNegative\n    ✗ Sell: violated"

/** The tests as the proofs would end them: the rule broken when the check is gone, the story when the label changed. */
const asTheTestsDo = (run: InCopy): Tests => ({
  proof: [run.checkGone || !run.reachesRoot ? failed("Shop is proved", ruleBroke) : passed("Shop is proved")],
  story: [
    run.labelChanged
      ? failed("a sale is labelled sold", "AssertionError: expected 'sale' to be 'sold'")
      : passed("a sale is labelled sold")
  ]
})

/** The report of a run, with a file for each test file it was given, and only those. */
const reported: {
  (tests: Tests): (run: InCopy) => VitestAnswer
  (run: InCopy, tests: Tests): VitestAnswer
} = dual(2, (run: InCopy, tests: Tests): VitestAnswer =>
  Vitest.Answer.cases.Completed.make({
    report: O.some(
      VitestReport.make({
        testResults: A.filterMap(run.files, (file) => {
          const cases = Str.endsWith(".prove.test.ts")(file) ? tests.proof : file === storyFile ? tests.story : []
          const status = A.some(cases, (test) => test.status === "failed") ? "failed" : "passed"
          return A.isReadonlyArrayNonEmpty(cases)
            ? Result.succeed(
                TestFile.make({ name: `${run.copy}/${file}`, status, message: "", assertionResults: cases })
              )
            : Result.failVoid
        })
      })
    ),
    exit: A.some([...tests.proof, ...tests.story], (test) => test.status === "failed") ? 1 : 0,
    tail: ""
  })
)

/** What the stand-in answers to one run. */
type Answer = (run: InCopy) => Effect.Effect<VitestAnswer, RepoError>

const asVitestDoes: Answer = (run) => Effect.succeed(reported(run, asTheTestsDo(run)))

type StandInOptions = { readonly answer?: Answer }

/** Vitest as the proofs would answer, unless the test says otherwise. It reads the copy it is given. */
const standIn: {
  (seen: MutableRef.MutableRef<Seen>, options: StandInOptions): (repo: Repo["Service"]) => VitestShape
  (repo: Repo["Service"], seen: MutableRef.MutableRef<Seen>, options: StandInOptions): VitestShape
} = dual(
  3,
  (
    repo: Repo["Service"],
    seen: MutableRef.MutableRef<Seen>,
    { answer = asVitestDoes }: StandInOptions
  ): VitestShape => {
    const missing: VitestShape["missing"] = Effect.succeedNone
    const run: VitestShape["run"] = Effect.fn("standIn.run")(function* (request): Effect.fn.Return<
      VitestAnswer,
      RepoError
    > {
      const proofText = yield* repo.text(repo.join(request.copy, proofFile))
      MutableRef.update(seen, (s) => ({
        copies: [...s.copies, repo.relative(request.copy, repo.root)],
        files: [...s.files, request.files],
        proofs: [...s.proofs, proofText]
      }))
      // The copy is as deep as the package: what the package reaches three folders up is the root from the copy too.
      const reachesRoot = yield* repo.exists(repo.join(request.copy, "../../../vitest.shared.ts"))
      // Read through the nearest node_modules, as Prove does for an import by package name.
      // Both the baseline and each changed source must agree with the file Vitest runs in this copy.
      const named = repo.join(request.copy, "node_modules/@x/shop-model")
      const source = yield* repo.text(repo.join(named, "src/Shop.aggregate.ts"))
      const direct = yield* repo.text(repo.join(request.copy, "src/Shop.aggregate.ts"))
      expect(source).toBe(direct)
      return yield* answer({
        copy: request.copy,
        files: request.files,
        reachesRoot,
        checkGone: !Str.includes("if (cmd.count < 0) return yield* Negative.make({})\n      return [Sold")(source),
        labelChanged: Str.includes('label: "sale"')(source)
      })
    })
    return { missing, run }
  }
)

interface VitestFixtureShape {
  readonly active: Ref.Ref<O.Option<Vitest["Service"]>>
}

class VitestFixture extends Context.Service<VitestFixture, VitestFixtureShape>()(
  "@beep/repo-cli/test/Mutants.test/VitestFixture"
) {}

const mutantTests = layer(
  Layer.effectContext(
    Effect.gen(function* () {
      const active = yield* Ref.make(O.none<Vitest["Service"]>())
      const current = active.pipe(
        Ref.get,
        Effect.flatMap(
          O.match({
            onNone: () => Effect.die(NotSetUp.make({ message: "The test did not set up its Vitest stand-in" })),
            onSome: Effect.succeed
          })
        )
      )
      return Context.make(VitestFixture, { active }).pipe(
        Context.add(
          Vitest,
          Vitest.of({
            missing: Effect.flatMap(current, (service) => service.missing),
            run: Effect.fn("test.Vitest.run")((request) => Effect.flatMap(current, (service) => service.run(request)))
          })
        )
      )
    })
  ),
  { buildPerTest: true }
)

/** Install one scenario's stand-in and restore the fixture after that scenario. */
const withVitestStandIn =
  (service: Vitest["Service"]) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Effect.flatMap(VitestFixture, ({ active }) =>
      Effect.acquireUseRelease(
        Ref.getAndSet(active, O.some(service)),
        () => effect,
        (previous) => Ref.set(active, previous)
      )
    )

/** A line with its times written as #, since a copy takes what it takes. */
const timeless = (line: string) => Str.replace(/[0-9]+\.[0-9]/g, "#")(line)

type MutantsRun = {
  readonly said: ReadonlyArray<string>
  readonly tsv: string
  readonly report: Report
  readonly lines: ReadonlyArray<string>
  readonly copies: ReadonlyArray<string>
  readonly files: ReadonlyArray<ReadonlyArray<string>>
  readonly proofs: ReadonlyArray<string>
  readonly left: ReadonlyArray<string>
  readonly unchanged: boolean
}
type RunOptions = { readonly files?: Record<string, string>; readonly answer?: Answer }

/**
 * Runs `mutants` on the tree with the stand-in, and gives what it said as it went, its report and what it saw. The
 * stand-in answers as the proofs would, or as `answer` says.
 */
const run: {
  (
    options: RunOptions
  ): (given: Partial<MutantsFlags>) => TreeResult<MutantsRun, RepoError, Repo | Vitest | VitestFixture>
  (given: Partial<MutantsFlags>, options: RunOptions): TreeResult<MutantsRun, RepoError, Repo | Vitest | VitestFixture>
} = dual(
  2,
  (
    given: Partial<MutantsFlags>,
    { files = tree, answer = asVitestDoes }: RunOptions
  ): TreeResult<MutantsRun, RepoError, Repo | Vitest | VitestFixture> =>
    inTree(
      files,
      Effect.gen(function* () {
        const repo = yield* Repo
        const seen = MutableRef.make<Seen>({ copies: [], files: [], proofs: [] })
        const said = MutableRef.make<ReadonlyArray<string>>([])
        const say = (finding: Parameters<typeof MutantsFindingSchema.mutantsSentence>[0]) =>
          Effect.sync(() => {
            const line = MutantsFindingSchema.mutantsSentence(finding)
            MutableRef.update(said, (lines) => [...lines, `${streamWord(line.to)}: ${line.text}`])
          })
        const findings = yield* mutants(flags(given), say).pipe(withVitestStandIn(standIn(repo, seen, { answer })))
        const home = yield* copiesFolder(repo.join(repo.root, "packages/shop/domain"))
        const left = yield* repo.entries(home)
        const results = repo.join(home, "results.tsv")
        const tsv = (yield* repo.exists(results)) ? yield* Effect.map(repo.text(results), timeless) : ""
        const source = yield* repo.text(repo.join(repo.root, "packages/shop/domain/src/Shop.aggregate.ts"))
        return {
          said: said.pipe(MutableRef.get, A.map(timeless)),
          tsv,
          report: render(MutantsFindingSchema.mutantsSentence)(findings),
          lines: A.map(printed(render(MutantsFindingSchema.mutantsSentence)(findings)), timeless),
          copies: MutableRef.get(seen).copies,
          files: MutableRef.get(seen).files,
          proofs: MutableRef.get(seen).proofs,
          left: A.map(left, (entry) => entry.name),
          unchanged: source === aggregate
        }
      })
    )
)

const first = Mutant.make({
  key: "k",
  target: "Shop",
  kind: "Check",
  file: "src/Shop.aggregate.ts",
  anchors: ['Effect.fn("Shop.Sell")'],
  until: O.some('Effect.fn("Shop.Count")'),
  old: theCheck,
  new: "",
  proof: O.some("test/Shop.prove.test.ts"),
  expect: "Rule",
  trialRules: [],
  trialStories: []
})

describe("beep mutants: applying a mutant", () => {
  it("keeps the report tally order", () => {
    expect(TrialClass.literals).toEqual(["Rule", "Proof", "Story", "Neither", "TimedOut", "NotApplied", "NoResult"])
  })

  it("removes the one old text after its anchors and before its end, though the file holds it twice", () => {
    const changed = applyMutant(aggregate, first)
    expect(Result.isSuccess(changed)).toBe(true)
    expect(Result.getOrElse(changed, () => "")).toBe(Str.replace(theCheck, "")(aggregate))
    expect(Str.includes(theCheck)(Result.getOrElse(changed, () => ""))).toBe(true)
  })

  it("refuses an old text found twice in its region, an anchor or an end not found, and a change that changes nothing", () => {
    const say = (m: Mutant) =>
      Result.match(applyMutant(aggregate, m), { onSuccess: () => "applied", onFailure: (why) => why })
    expect(say(Mutant.make(Struct.assign(first, { until: O.none() })))).toBe(
      'old text found 2 times after the anchors, where it must be once: "      if (cmd.count < 0) return yield* Negative.make({})\\n"'
    )
    expect(say(Mutant.make(Struct.assign(first, { anchors: ['Effect.fn("Shop.Buy")'] } as const)))).toBe(
      'anchor not found: "Effect.fn(\\"Shop.Buy\\")"'
    )
    expect(say(Mutant.make(Struct.assign(first, { until: O.some("never") })))).toBe('end not found: "never"')
    expect(say(Mutant.make(Struct.assign(first, { new: theCheck })))).toBe("the change changes nothing")
  })
})

mutantTests("beep mutants <package>", (it) => {
  it.effect(
    "--list gives every mutant in the file's order, without the ones left out, and runs nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ list: true, except: "sell-unread" }, {})
      expect(result.said).toEqual(["out: left out, to be run apart: sell-unread"])
      expect(printed(result.report)).toEqual([
        "out: sell-negative                        Shop         check    rule   src/Shop.aggregate.ts",
        "out: sell-label                           Shop         check    story  src/Shop.aggregate.ts"
      ])
      expect(result.copies).toEqual([])
    })
  )

  it.effect(
    "--sample resolves the package name to each trial's own source and removes the copies afterwards",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ sample: true, jobs: 1 }, {})
      expect(result.report.failed).toBe(false)
      expect(A.filter(result.said, Str.startsWith("out: sell-"))).toEqual([
        "out: sell-negative                        rule         #s  same        NeverNegative (Sell violated)",
        "out: sell-label                           story        #s  same        Shop: a sale is labelled sold"
      ])
      expect(A.take(result.lines, 3)).toEqual([
        "out: class:   rule 1, story 1",
        "out: trial:   rule 1, story 1",
        "out:   Shop           2 mutants  rule   1  proof   0  story   1  neither 0  timeout 0  test time      # s  longest     # s"
      ])
      // The baseline and the two mutants, each in a folder of its own under .scratch, three folders deep as the package is.
      expect(result.copies.length).toBe(3)
      expect(A.every(result.copies, (copy) => Str.startsWith(".scratch/mutants-packages-shop-domain/")(copy))).toBe(
        true
      )
      expect(A.map(result.copies, (copy) => Str.split("/")(copy).length)).toEqual([3, 3, 3])
      expect(result.left).toEqual(["results.tsv"])
      expect(result.unchanged).toBe(true)
    })
  )

  it.effect(
    "a mutant nobody notices fails the run, named, with its change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ only: O.some("sell-negative,sell-unread") }, {})
      expect(result.report.failed).toBe(true)
      expect(A.filter(result.said, Str.includes("sell-unread"))).toEqual([
        "out: sell-unread                          neither      #s  neither     "
      ])
      expect(A.filter(printed(result.report), Str.startsWith("err:"))).toEqual([
        'err: FAIL sell-unread: held by neither. Change in src/Shop.aggregate.ts: "count: cmd.count, label" -> "count: cmd.count + 0, label". Ran test/Shop.prove.test.ts and the stories: '
      ])
      expect(result.left).toEqual(["results.tsv"])
      expect(result.lines).toContain("out: class:   rule 1, neither 1")
      expect(result.tsv).toContain("sell-unread\tShop\tcheck\tstory\tneither\tneither\t#\t-\t-\t-\n")
    })
  )

  it.effect(
    "a mutant with no proof runs the stories alone: held by a story it is the same, unseen it is neither, and kept as held by a rule it is not run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const noProof = (one: Mutant) => Mutant.make(Struct.assign(one, { proof: O.none() }))
      const storiesOnly = {
        ...tree,
        "packages/shop/domain/mutants/mutants.json": mutantsJson(
          MutantsFile.make({
            stories: ["test/Shop.story.test.ts"],
            sample: [],
            mutants: [
              noProof(sellLabel),
              noProof(mutant({ key: "sell-unseen", old: theCheck, new: "", expect: "Story" })),
              noProof(sellNegative)
            ]
          })
        )
      }
      const result = yield* run({ all: true, jobs: 1 }, { files: storiesOnly })
      expect(result.files).toEqual([
        ["test/Shop.story.test.ts"],
        ["test/Shop.story.test.ts"],
        ["test/Shop.story.test.ts"]
      ])
      expect(result.said).toContain(
        "out: NOT RUN sell-negative: kept as held by a rule with no proof: only a proof can show a rule broken"
      )
      expect(result.said).toContain("out: baseline the stories alone pass, # s")
      expect(A.filter(printed(result.report), Str.startsWith("err:"))).toEqual([
        'err: FAIL sell-unseen: held by neither. Change in src/Shop.aggregate.ts: "      if (cmd.count < 0) return yield* Negative.make({})\\n" -> "". Ran the stories alone: ',
        'err: FAIL sell-negative: does not apply. Change in src/Shop.aggregate.ts: "      if (cmd.count < 0) return yield* Negative.make({})\\n" -> "". Ran the stories alone: kept as held by a rule with no proof: only a proof can show a rule broken'
      ])
    })
  )

  it.effect(
    "a mutant whose old text is not in the file is not run, and fails the run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ only: O.some("sell-stale") }, { files: withStale })
      expect(A.filter(result.said, Str.startsWith("out: NOT RUN"))).toEqual([
        'out: NOT RUN sell-stale: old text found 0 times after the anchors, where it must be once: "      if (cmd.count <= 0) return\\n"'
      ])
      expect(A.filter(printed(result.report), Str.startsWith("err:"))).toEqual([
        'err: FAIL sell-stale: does not apply. Change in src/Shop.aggregate.ts: "      if (cmd.count <= 0) return\\n" -> "". Ran test/Shop.prove.test.ts and the stories: old text found 0 times after the anchors, where it must be once: " if (cmd.count <= 0) return\\n"'
      ])
      expect(result.copies).toEqual([])
      expect(result.tsv).toContain(
        'sell-stale\tShop\tcheck\trule\tnotapplied\tnotapplied\t#\t-\t-\told text found 0 times after the anchors, where it must be once: "      if (cmd.count <= 0) return\\n"\n'
      )
    })
  )

  it.effect(
    "--sample also applies every mutant it does not take: one that no longer applies fails the run unrun, and one left out to be run apart is its own run's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const sampled = yield* run({ sample: true, jobs: 1 }, { files: withStale })
      expect(sampled.report.failed).toBe(true)
      expect(A.filter(printed(sampled.report), Str.startsWith("err:"))).toEqual([
        'err: FAIL sell-stale: does not apply, and this run does not take it. Change in src/Shop.aggregate.ts: "      if (cmd.count <= 0) return\\n" -> "". Ran test/Shop.prove.test.ts and the stories: old text found 0 times after the anchors, where it must be once: " if (cmd.count <= 0) return\\n"'
      ])
      expect(A.filter(sampled.copies, Str.includes("sell-stale"))).toEqual([])
      const apart = yield* run({ sample: true, jobs: 1, except: "sell-stale" }, { files: withStale })
      expect(A.filter(printed(apart.report), Str.startsWith("err:"))).toEqual([])
    })
  )

  it.effect(
    "a rule the first run saw that the proof no longer names is weaker, and fails the run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const weaker = {
        ...tree,
        "packages/shop/domain/mutants/mutants.json": mutantsJson(
          MutantsFile.make({
            stories: ["test/Shop.story.test.ts"],
            sample: [],
            mutants: [
              mutant({
                key: "sell-negative",
                old: theCheck,
                new: "",
                expect: "Rule",
                trialRules: ["Violated NeverNegative", "NeverZero"]
              })
            ]
          })
        )
      }
      const result = yield* run({ all: true }, { files: weaker })
      expect(A.filter(printed(result.report), Str.startsWith("err:"))).toEqual([
        'err: FAIL sell-negative: a rule got weaker: no longer named, NeverZero. Change in src/Shop.aggregate.ts: "      if (cmd.count < 0) return yield* Negative.make({})\\n" -> "". Ran test/Shop.prove.test.ts and the stories: NeverNegative (Sell violated)'
      ])
    })
  )

  it.effect(
    "an unchanged copy that does not pass stops the run before any mutant, and nothing is left behind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      // The package's own tests fail: the stand-in reads the check as gone in the unchanged copy too.
      const broken = {
        ...tree,
        "packages/shop/domain/src/Shop.aggregate.ts": Str.replace(
          theCheck,
          "      if (cmd.count < 1) return\n"
        )(aggregate)
      }
      const result = yield* run({ sample: true }, { files: broken })
      expect(result.lines).toEqual([
        "err: BASELINE FAILS for test/Shop.prove.test.ts (# s): rule NeverNegative (Sell violated)\nevery mutant would look held; nothing more is run"
      ])
      expect(result.copies.length).toBe(1)
      expect(result.left).toEqual([])
    })
  )

  it.effect("a run that fails part way leaves no copy behind", () =>
    inTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        const expected = RepoError.make({ path: "vitest", message: "test runner failed" })
        const breaking: VitestShape = {
          missing: Effect.succeedNone,
          run: () => Effect.fail(expected)
        }
        const ended = yield* mutants(flags({ sample: true }), () => Effect.void).pipe(
          withVitestStandIn(breaking),
          Effect.result
        )
        assertFailure(ended, expected)
        const home = yield* copiesFolder(repo.join(repo.root, "packages/shop/domain"))
        const left = yield* repo.entries(home)
        expect(left).toEqual([])
      })
    )
  )

  it.effect(
    "refuses no choice, two choices, an unknown key, and a proof limit past the run's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const none = yield* run({}, {})
      const two = yield* run({ all: true, sample: true }, {})
      const unknown = yield* run({ only: O.some("sell-negative,sell-gone") }, {})
      const limit = yield* run({ all: true, proofLimit: O.some(Duration.seconds(60)) }, {})
      expect([
        ...printed(none.report),
        ...printed(two.report),
        ...printed(unknown.report),
        ...printed(limit.report)
      ]).toEqual([
        "err: choose one of --all, --sample, --only <keys> or --list",
        "err: --all and --sample each choose the mutants: choose one of --all, --sample, --only <keys> or --list",
        "err: unknown keys: sell-gone",
        "err: --proof-limit must be below --timeout: a run stopped from outside leaves no result"
      ])
    })
  )
})

/** A tree whose mutants file holds `mutants`, beside the same stories. */
const holding = (mutants: ReadonlyArray<Mutant>) => ({
  ...tree,
  "packages/shop/domain/mutants/mutants.json": mutantsJson(
    MutantsFile.make({ stories: [storyFile], sample: [], mutants })
  )
})

const holdingRaw = (mutant: unknown) => ({
  ...tree,
  "packages/shop/domain/mutants/mutants.json": json({ stories: [storyFile], sample: [], mutants: [mutant] })
})

/** The lines a run printed to standard error. */
const errors = (result: { readonly report: Parameters<typeof printed>[0] }) =>
  A.filter(printed(result.report), Str.startsWith("err:"))

type MutantsOutput = { readonly said: ReadonlyArray<string> }

/** The line a run said for one mutant, its times written as #. */
const ranLine: {
  (key: string): (result: MutantsOutput) => ReadonlyArray<string>
  (result: MutantsOutput, key: string): ReadonlyArray<string>
} = dual(2, (result: MutantsOutput, key: string): ReadonlyArray<string> =>
  A.filter(result.said, Str.startsWith(`out: ${key} `))
)

const proofFails =
  (message: string): Answer =>
  (run) =>
    Effect.succeed(
      reported(run, {
        ...asTheTestsDo(run),
        proof: [run.checkGone ? failed("Shop is proved", message) : passed("Shop is proved")]
      })
    )

/** What broke a set-up: the describe block it is of, or none for the file's own, and the file, the stories by default. */
interface BrokenSetUp {
  readonly suite: O.Option<string>
  readonly said: string
  readonly file?: string
  /** Whether the JUnit report has it; it does unless told. */
  readonly inReport?: boolean
  /** How its one test ended; skipped unless told. */
  readonly status?: TestCase["status"]
}
const notPermitted: BrokenSetUp = { suite: O.some("selling"), said: "NotPermitted" }

/** The tests' own answer, but for one file: failed with no message, its one test in "selling" skipped unless told. */
const setUpFails =
  ({ suite, said, file = storyFile, inReport = true, status = "skipped" }: BrokenSetUp): Answer =>
  (one) =>
    Effect.map(asVitestDoes(one), (given) =>
      Vitest.Answer.cases.Completed.make({
        report: O.map(given.report, (report) =>
          VitestReport.make({
            testResults: A.map(report.testResults, (each) =>
              each.name === `${one.copy}/${file}`
                ? TestFile.make({
                    name: each.name,
                    status: "failed",
                    message: "",
                    assertionResults: [
                      TestCase.make({
                        title: "a sale is labelled sold",
                        fullName: "shop selling a sale is labelled sold",
                        ancestorTitles: ["shop", "selling"],
                        status,
                        failureMessages: []
                      })
                    ]
                  })
                : each
            )
          })
        ),
        failures: inReport ? [SuiteFailure.make({ file: `${one.copy}/${file}`, suite, said })] : [],
        exit: 1,
        tail: ""
      })
    )

mutantTests("beep mutants: what keeps a run from passing quietly", (it) => {
  it.effect(
    "each run is given its proof and every story file, and a story file that did not run gives no result",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ only: O.some("sell-negative"), baseline: false }, {})
      expect(result.files).toEqual([[proofFile, storyFile]])
      const dropped = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        { files: tree, answer: (one) => asVitestDoes({ ...one, files: [proofFile] }) }
      )
      expect(dropped.report.failed).toBe(true)
      expect(ranLine(dropped, "sell-negative")).toEqual([
        "out: sell-negative                        error        #s  error       files that did not run: test/Shop.story.test.ts"
      ])
      expect(errors(dropped)).toEqual([
        'err: FAIL sell-negative: no result. Change in src/Shop.aggregate.ts: "      if (cmd.count < 0) return yield* Negative.make({})\\n" -> "". Ran test/Shop.prove.test.ts and the stories: files that did not run: test/Shop.story.test.ts'
      ])
    })
  )

  it.effect(
    "a test file that did not load gives no result, and fails the run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), baseline: false },
        {
          files: tree,
          answer: (one) =>
            Effect.succeed({
              ...reported(one, asTheTestsDo(one)),
              report: O.map(reported(one, asTheTestsDo(one)).report, (report) =>
                VitestReport.make({
                  testResults: A.map(report.testResults, (file) =>
                    Str.endsWith(storyFile)(file.name)
                      ? TestFile.make({
                          name: file.name,
                          status: "failed",
                          message: "SyntaxError: x",
                          assertionResults: []
                        })
                      : file
                  )
                })
              )
            })
        }
      )
      expect(result.report.failed).toBe(true)
      expect(ranLine(result, "sell-label")).toEqual([
        "out: sell-label                           error        #s  error       Shop: did not load: SyntaxError: x"
      ])
    })
  )

  // The shapes below are vitest 5.1.2's own: a describe block whose `beforeAll` failed leaves its file failed with no
  // message and its tests skipped, and only the JUnit report has the error. The first is `found-role` on the access
  // model's People.test.ts.
  it.effect(
    "a file whose set-up failed is a story that noticed: beside a proof naming the rule the mutant is held by the rule",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        { files: tree, answer: setUpFails(notPermitted) }
      )
      expect(result.report.failed).toBe(false)
      expect(ranLine(result, "sell-negative")).toEqual([
        "out: sell-negative                        rule         #s  same        NeverNegative (Sell violated)"
      ])
    })
  )

  it.effect(
    "a file whose set-up failed, with no proof failing, is held by a story, named as a set-up",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), baseline: false },
        { files: tree, answer: setUpFails(notPermitted) }
      )
      expect(result.report.failed).toBe(false)
      expect(ranLine(result, "sell-label")).toEqual([
        'out: sell-label                           story        #s  same        Shop: the set-up of "selling" failed'
      ])
    })
  )

  it.effect(
    "a file's own set-up that failed is held by a story too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), baseline: false },
        { files: tree, answer: setUpFails({ suite: O.none(), said: "Error: file set-up" }) }
      )
      expect(ranLine(result, "sell-label")).toEqual([
        "out: sell-label                           story        #s  same        Shop: the set-up of the file failed"
      ])
    })
  )

  it.effect(
    "a proof whose set-up failed names no rule, so a rule's mutant is held by less",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        { files: tree, answer: setUpFails({ ...notPermitted, file: proofFile }) }
      )
      expect(result.report.failed).toBe(true)
      expect(ranLine(result, "sell-negative")).toEqual([
        'out: sell-negative                        proof        #s  weaker      the set-up of "selling" failed: NotPermitted'
      ])
    })
  )

  it.effect(
    "a set-up out of time notices nothing, and fails the run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), baseline: false },
        {
          files: tree,
          answer: setUpFails({ ...notPermitted, said: "HookTimeoutError: Hook timed out in 60000ms." })
        }
      )
      expect(result.report.failed).toBe(true)
      expect(ranLine(result, "sell-label")).toEqual([
        'out: sell-label                           timeout      #s  timeout     ran out of time, and counted as nothing: Shop: the set-up of "selling" failed'
      ])
    })
  )

  it.effect.each([
    { name: "its tear-down failed after its test passed", status: "passed" as const, inReport: true },
    { name: "its worker died with its test pending", status: "pending" as const, inReport: true },
    { name: "no report has the error", status: "skipped" as const, inReport: false }
  ])(
    "a file that loaded and failed outside its tests and set-ups gives no result: $name",
    Effect.fnUntraced(function* ({ status, inReport }): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), baseline: false },
        { files: tree, answer: setUpFails({ ...notPermitted, inReport, status }) }
      )
      expect(result.report.failed).toBe(true)
      expect(ranLine(result, "sell-label")).toEqual([
        "out: sell-label                           error        #s  error       Shop: failed outside its tests:"
      ])
    })
  )

  it.effect(
    "the baseline fails when a file's set-up does",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ sample: true }, { files: tree, answer: setUpFails(notPermitted) })
      expect(result.report.failed).toBe(true)
      expect(result.lines).toEqual([
        'err: BASELINE FAILS for test/Shop.prove.test.ts (# s): story Shop: the set-up of "selling" failed\nevery mutant would look held; nothing more is run'
      ])
    })
  )

  it.effect(
    "a run stopped at its limit gives no result, says so with what vitest printed, and fails the run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        {
          files: tree,
          answer: () =>
            Effect.succeed(Vitest.Answer.cases.Stopped.make({ report: O.none(), tail: "proving NeverNegative" }))
        }
      )
      expect(result.report.failed).toBe(true)
      expect(ranLine(result, "sell-negative")).toEqual([
        "out: sell-negative                        error        #s  error       stopped after 60 s; no result: proving NeverNegative"
      ])
      expect(result.tsv).toContain(
        "sell-negative\tShop\tcheck\trule\terror\terror\t#\t-\t-\tstopped after 60 s; no result: proving NeverNegative\n"
      )
    })
  )

  it.effect(
    "a test out of time notices nothing: alone it is a timeout, not a failing proof, and fails the run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        { files: tree, answer: proofFails("Error: Test timed out in 5000ms.") }
      )
      expect(result.report.failed).toBe(true)
      expect(ranLine(result, "sell-negative")).toEqual([
        "out: sell-negative                        timeout      #s  timeout     ran out of time, and counted as nothing: Shop.prove: Shop is proved"
      ])
      expect(result.tsv).toContain(
        "sell-negative\tShop\tcheck\trule\ttimeout\ttimeout\t#\t-\t-\tran out of time, and counted as nothing: Shop.prove: Shop is proved\n"
      )
      expect(A.map(errors(result), (line) => Str.split(".")(line)[0])).toEqual([
        "err: FAIL sell-negative: only ran out of time: nothing held it"
      ])
    })
  )

  it.effect(
    "only a rule given as violated holds a mutant by a rule: one not proved is weaker, and fails the run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        { files: tree, answer: proofFails("AssertionError: the proof failed\n✗ NeverNegative\n    ✗ Sell: not proved") }
      )
      expect(ranLine(result, "sell-negative")).toEqual([
        "out: sell-negative                        proof        #s  weaker      NeverNegative (Sell not proved)"
      ])
      expect(A.map(errors(result), (line) => Str.split(". Change")(line)[0])).toEqual([
        "err: FAIL sell-negative: a rule got weaker: no rule is named now, where the trial saw NeverNegative"
      ])
    })
  )

  it.effect.each([
    {
      name: "a command's standing",
      said: "✗ NeverNegative\n    ✗ Sell: not decided",
      why: "NeverNegative (Sell not decided)"
    },
    {
      name: "every command's standing",
      said: "✗ NeverNegative\n    ✗ Sell: not decided\n    ✗ Count: not decided",
      why: "NeverNegative (Sell not decided, Count not decided)"
    },
    {
      name: "a command's standing, beside the commands the rule is proved for",
      said: "✗ NeverNegative\n    ✓ holds on the initial state\n    ✓ proved for Sell, Return\n    ✗ Count: not decided",
      why: "NeverNegative (proved for Sell and Return, Count not decided)"
    },
    { name: "a decision's standing", said: "✗ NeverNegative: not decided", why: "NeverNegative: not decided" },
    {
      name: "a compared line",
      said: "expected [ 'not decided  NeverNegative' ] to deeply equal []",
      why: "not decided NeverNegative"
    },
    {
      name: "a report and a compared line that say the same, said once",
      said: "✗ NeverNegative\n    ✗ Sell: not decided\nexpected [ 'not decided  NeverNegative' ] to deeply equal []",
      why: "NeverNegative (Sell not decided)"
    }
  ])(
    "a rule the prover gave no answer for is undecided, not weaker, and fails the run: $name",
    Effect.fnUntraced(function* ({ said, why }): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        { files: tree, answer: proofFails(`AssertionError: the proof failed\n${said}`) }
      )
      expect(result.report.failed).toBe(true)
      expect(ranLine(result, "sell-negative")).toEqual([
        `out: sell-negative                        proof        #s  undecided   ${why}`
      ])
      expect(A.map(errors(result), (line) => Str.split(". Change")(line)[0])).toEqual([
        "err: FAIL sell-negative: not decided, so whether the rule still notices it is unknown: no full answer for NeverNegative"
      ])
    })
  )

  it.effect(
    "a command whose schema is violated, in the compared lines beside a report, is no rule: a story's mutant is weaker",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), baseline: false },
        {
          files: tree,
          answer: (one) =>
            Effect.succeed(
              reported(one, {
                proof: [
                  one.labelChanged
                    ? failed(
                        "Shop is proved",
                        "AssertionError: the proof failed\n✗ NeverNegative: not proved\nexpected [ 'violated  Sell' ] to deeply equal []"
                      )
                    : passed("Shop is proved")
                ],
                story: [passed("a sale is labelled sold")]
              })
            )
        }
      )
      expect(result.report.failed).toBe(true)
      expect(ranLine(result, "sell-label")).toEqual([
        "out: sell-label                           proof        #s  weaker      NeverNegative: not proved; violated Sell"
      ])
    })
  )

  it.effect.each([
    { name: "not proved", said: "    ✗ Count: not proved" },
    { name: "read wrongly", said: "    ✗ Count: read wrongly" },
    { name: "not supported", said: "    ✗ Count: not supported" },
    { name: "proved for short lists only", said: "    ✗ Count: proved for short lists only" },
    { name: "broken at the start", said: "    ✗ does not hold on the initial state" },
    { name: "not proved in another report", said: "✗ NeverNegative: not proved" },
    {
      name: "not proved in a compared line",
      said: "expected [ 'not proved  NeverNegative' ] to deeply equal []"
    }
  ])(
    "a rule not decided for one command and $name elsewhere is weaker",
    Effect.fnUntraced(function* ({ said }): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        {
          files: tree,
          answer: proofFails(`AssertionError: the proof failed\n✗ NeverNegative\n    ✗ Sell: not decided\n${said}`)
        }
      )
      expect(result.report.failed).toBe(true)
      expect(A.map(errors(result), (line) => Str.split(". Change")(line)[0])).toEqual([
        "err: FAIL sell-negative: a rule got weaker: no rule is named now, where the trial saw NeverNegative"
      ])
    })
  )

  it.effect.each([
    {
      name: "undecided when the other is violated",
      said: "✗ NeverNegative: violated\n✗ AlwaysCounted: not decided",
      what: "not decided, so whether the rule still notices it is unknown: no full answer for AlwaysCounted"
    },
    {
      name: "undecided when neither is decided",
      said: "✗ NeverNegative: not decided\n✗ AlwaysCounted: not decided",
      what: "not decided, so whether the rule still notices it is unknown: no full answer for AlwaysCounted, NeverNegative"
    },
    {
      name: "weaker when the other is not proved",
      said: "✗ NeverNegative: not proved\n✗ AlwaysCounted: not decided",
      what: "a rule got weaker: no rule is named now, where the trial saw NeverNegative; AlwaysCounted"
    },
    {
      name: "weaker when the other is proved",
      said: "✗ AlwaysCounted: not decided",
      what: "a rule got weaker: no rule is named now, where the trial saw NeverNegative; AlwaysCounted"
    }
  ])(
    "a mutant two rules held, one of them not decided now, is $name",
    Effect.fnUntraced(function* ({ said, what }): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        { files: withTwoRules, answer: proofFails(`AssertionError: the proof failed\n${said}`) }
      )
      expect(result.report.failed).toBe(true)
      expect(A.map(errors(result), (line) => Str.split(". Change")(line)[0])).toEqual([
        `err: FAIL sell-negative: ${what}`
      ])
    })
  )

  it.effect(
    "a mutant kept as held by a story is weaker when no story fails, also where a rule is not decided",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), baseline: false },
        {
          files: tree,
          answer: (one) =>
            Effect.succeed(
              reported(one, {
                proof: [
                  one.labelChanged
                    ? failed("Shop is proved", "AssertionError: the proof failed\n✗ NeverNegative: not decided")
                    : passed("Shop is proved")
                ],
                story: [passed("a sale is labelled sold")]
              })
            )
        }
      )
      expect(A.map(errors(result), (line) => Str.split(". Change")(line)[0])).toEqual([
        "err: FAIL sell-label: the trial saw a story fail, and none does now"
      ])
    })
  )

  it.effect(
    "a mutant kept as held by a rule is weaker when only a story notices it, and fails the run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        {
          files: tree,
          answer: (one) =>
            Effect.succeed(
              reported(one, {
                proof: [passed("Shop is proved")],
                story: [
                  one.checkGone
                    ? failed("a negative sale is refused", "AssertionError: expected 'Sold' to be 'Negative'")
                    : passed("a negative sale is refused")
                ]
              })
            )
        }
      )
      expect(ranLine(result, "sell-negative")).toEqual([
        "out: sell-negative                        story        #s  weaker      Shop: a negative sale is refused"
      ])
      expect(A.map(errors(result), (line) => Str.split(". Change")(line)[0])).toEqual([
        "err: FAIL sell-negative: a rule got weaker: no rule is named now, where the trial saw NeverNegative"
      ])
    })
  )

  it.effect(
    "the report's own lines that name no rule are not read as one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        {
          files: tree,
          answer: proofFails(
            "AssertionError: the proof failed\n✗ Import folds every event it records\n✗ NeverNegative\n    ✗ Sell: violated"
          )
        }
      )
      expect(result.report.failed).toBe(false)
      expect(ranLine(result, "sell-negative")).toEqual([
        "out: sell-negative                        rule         #s  same        NeverNegative (Sell violated)"
      ])
    })
  )

  it.effect(
    "a mutant kept as held by a story is weaker when only the proof's numbers move, and same with a story",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const onlyProof: Answer = (one) =>
        Effect.succeed(
          reported(one, {
            proof: [
              one.labelChanged
                ? failed("Shop is proved", "AssertionError: expected 2 to be 3")
                : passed("Shop is proved")
            ],
            story: [passed("a sale is labelled sold")]
          })
        )
      const weaker = yield* run({ only: O.some("sell-label"), baseline: false }, { files: tree, answer: onlyProof })
      expect(ranLine(weaker, "sell-label")).toEqual([
        "out: sell-label                           proof        #s  weaker      expected 3, got 2"
      ])
      expect(A.map(errors(weaker), (line) => Str.split(". Change")(line)[0])).toEqual([
        "err: FAIL sell-label: the trial saw a story fail, and none does now"
      ])
      const both = yield* run(
        { only: O.some("sell-label"), baseline: false },
        {
          files: tree,
          answer: (one) =>
            Effect.succeed(
              reported(one, {
                ...asTheTestsDo(one),
                proof: [
                  one.labelChanged
                    ? failed("Shop is proved", "AssertionError: expected 2 to be 3")
                    : passed("Shop is proved")
                ]
              })
            )
        }
      )
      expect(both.report.failed).toBe(false)
      expect(ranLine(both, "sell-label")).toEqual([
        "out: sell-label                           proof        #s  same        expected 3, got 2"
      ])
    })
  )

  it.effect(
    "a rule where the trial saw a story only is an improvement, named, and passes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), baseline: false },
        {
          files: tree,
          answer: (one) =>
            Effect.succeed(
              reported(one, {
                ...asTheTestsDo(one),
                proof: [one.labelChanged ? failed("Shop is proved", ruleBroke) : passed("Shop is proved")]
              })
            )
        }
      )
      expect(result.report.failed).toBe(false)
      expect(A.filter(printed(result.report), Str.includes("improvement"))).toEqual([
        "out: held by a rule where the trial had a story only (improvement): sell-label"
      ])
    })
  )

  it.effect(
    "a mutant kept as held by a rule on a standing that is not violated is not run, and fails the run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { all: true },
        { files: holding([Mutant.make(Struct.assign(sellNegative, { trialRules: ["Unconfirmed NeverNegative"] }))]) }
      )
      expect(A.filter(result.said, Str.startsWith("out: NOT RUN"))).toEqual([
        "out: NOT RUN sell-negative: kept as held by a rule on a standing that is not a rule violated: Unconfirmed NeverNegative"
      ])
      expect(result.report.failed).toBe(true)
      expect(result.copies).toEqual([])
    })
  )

  it.effect(
    "a mutant whose file changed under the run after its check is not applied in its copy, and fails the run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      // The package's source is edited while the baseline runs: the mutant applied when it was checked, and does not
      // when its copy is made.
      const result = yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          const seen = MutableRef.make<Seen>({ copies: [], files: [], proofs: [] })
          const source = repo.join(repo.root, "packages/shop/domain/src/Shop.aggregate.ts")
          const editing: Answer = (one) =>
            Effect.flatMap(
              Str.includes("/baseline-")(one.copy)
                ? repo.write(source, Str.replace(theCheck, "")(aggregate))
                : Effect.void,
              () => asVitestDoes(one)
            )
          const findings = yield* mutants(flags({ only: O.some("sell-negative") }), () => Effect.void).pipe(
            withVitestStandIn(standIn(repo, seen, { answer: editing }))
          )
          return render(MutantsFindingSchema.mutantsSentence)(findings)
        })
      )
      expect(result.failed).toBe(true)
      expect(
        A.map(A.filter(printed(result), Str.startsWith("err:")), (line) => Str.split(". Change")(line)[0])
      ).toEqual(["err: FAIL sell-negative: does not apply"])
    })
  )

  it.effect(
    "--proof-limit sets the proof's limit in each copy only, and refuses a proof whose limit is not found once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const limited = {
        ...tree,
        "packages/shop/domain/test/Shop.prove.test.ts": 'it.effect("Shop is proved", () => proved,\n    600_000\n  )\n'
      }
      const result = yield* run(
        { only: O.some("sell-negative"), proofLimit: O.some(Duration.seconds(30)) },
        { files: limited }
      )
      expect(result.report.failed).toBe(false)
      expect(result.proofs).toEqual([
        'it.effect("Shop is proved", () => proved,\n    30000\n  )\n',
        'it.effect("Shop is proved", () => proved,\n    30000\n  )\n'
      ])
      const none = yield* run(
        { only: O.some("sell-negative"), proofLimit: O.some(Duration.seconds(30)), baseline: false },
        {}
      )
      expect(ranLine(none, "sell-negative")).toEqual([
        "out: sell-negative                        error        #s  error       the proof's time limit is found 0 times in test/Shop.prove.test.ts, where it must be once"
      ])
      expect(none.report.failed).toBe(true)
    })
  )

  it.effect(
    "each trial claims a folder of its own, so another run's copy of the same mutant is never removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      // Another run of the same mutant, started in the same millisecond, still at work in its copy.
      const other = ".scratch/mutants-packages-shop-domain/sell-negative.0"
      const result = yield* run({ sample: true, jobs: 1 }, { files: R.set(tree, `${other}/kept.txt`, "its copy") })
      expect(result.report.failed).toBe(false)
      expect(result.copies.length).toBe(3)
      // A copy's own folder is mktemp's `sell-negative.XXXXXX`, whose random part may start with 0: it is the other
      // run's folder only when it is that folder or inside it.
      expect(A.every(result.copies, (copy) => copy !== other && !Str.startsWith(`${other}/`)(copy))).toBe(true)
      expect(A.sort(result.left, Order.String)).toEqual(["results.tsv", "sell-negative.0"])
    })
  )

  it.effect(
    "--keep keeps each copy, with the package unchanged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ sample: true, keep: true, jobs: 1 }, {})
      expect(result.left.length).toBe(4)
      expect(A.filter(result.left, (name) => name !== "results.tsv").length).toBe(3)
      expect(result.unchanged).toBe(true)
    })
  )

  it.effect(
    "refuses a key named twice, an unknown key to leave out, and a repository with no vitest",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const twice = yield* run(
        { all: true },
        { files: holding([sellNegative, sellLabel, Mutant.make(Struct.assign(sellLabel, { new: 'label: "sail"' }))]) }
      )
      const unknown = yield* run({ all: true, except: "sell-gone" }, {})
      const noVitest = yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          const seen = MutableRef.make<Seen>({ copies: [], files: [], proofs: [] })
          const findings = yield* mutants(flags({ all: true }), () => Effect.void).pipe(
            withVitestStandIn({
              ...standIn(repo, seen, {}),
              missing: Effect.succeedSome("node_modules/vitest/vitest.mjs")
            })
          )
          return render(MutantsFindingSchema.mutantsSentence)(findings)
        })
      )
      expect([...printed(twice.report), ...printed(unknown.report), ...printed(noVitest)]).toEqual([
        "err: packages/shop/domain/mutants/mutants.json: each key names one mutant, and these name more than one: sell-label",
        "err: unknown keys to leave out: sell-gone",
        "err: vitest not found at node_modules/vitest/vitest.mjs: run bun install first"
      ])
    })
  )

  it.effect("keeps a four-deep workflow copy and a deeper copy level with their shared Vitest imports", () =>
    inTree(
      tree,
      Effect.gen(function* () {
        const repo = yield* Repo
        for (const folder of ["packages/foundation/modeling/workflow", "packages/foundation/modeling/more/workflow"]) {
          const home = yield* copiesFolder(repo.join(repo.root, folder))
          const copy = repo.join(home, "baseline")
          const parents = A.map(Str.split("/")(folder), () => "..")
          expect(repo.join(copy, ...parents, "vitest.shared.ts")).toBe(repo.join(repo.root, "vitest.shared.ts"))
        }
      })
    )
  )

  it.effect(
    "makes a two-deep package's copies in .scratch itself, and refuses one less than two folders below the root, since its copies are made as deep",
    () =>
      inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          const twoDeep = yield* copiesFolder(repo.join(repo.root, "packages/shop"))
          expect(twoDeep).toBe(repo.join(repo.root, ".scratch"))
          const refused = yield* Effect.flip(copiesFolder(repo.join(repo.root, "packages")))
          expect(Str.includes("sits two folders or more below the repository's root")(refused.message)).toBe(true)
        })
      )
  )

  it.effect(
    "--shard splits the chosen mutants round-robin across shards, after --except",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const listedOne = yield* run({ list: true, shard: O.some("1/2") }, {})
      const listedTwo = yield* run({ list: true, shard: O.some("2/2") }, {})
      expect(listedOne.report.failed).toBe(false)
      expect(listedTwo.report.failed).toBe(false)
      expect(printed(listedOne.report)).toEqual([
        "out: sell-negative                        Shop         check    rule   src/Shop.aggregate.ts",
        "out: sell-unread                          Shop         check    story  src/Shop.aggregate.ts"
      ])
      expect(printed(listedTwo.report)).toEqual([
        "out: sell-label                           Shop         check    story  src/Shop.aggregate.ts"
      ])

      const withoutUnread = { all: true, except: "sell-unread", baseline: false, jobs: 1 }
      const ranOne = yield* run({ ...withoutUnread, shard: O.some("1/2") }, {})
      const ranTwo = yield* run({ ...withoutUnread, shard: O.some("2/2") }, {})
      expect(ranOne.report.failed).toBe(false)
      expect(ranTwo.report.failed).toBe(false)
      expect(A.head(ranOne.said)).toEqual(O.some("out: left out, to be run apart: sell-unread"))
      expect(A.head(ranTwo.said)).toEqual(O.some("out: left out, to be run apart: sell-unread"))
      expect(A.filter(ranOne.said, Str.startsWith("out: sell-"))).toEqual([
        "out: sell-negative                        rule         #s  same        NeverNegative (Sell violated)"
      ])
      expect(A.filter(ranTwo.said, Str.startsWith("out: sell-"))).toEqual([
        "out: sell-label                           story        #s  same        Shop: a sale is labelled sold"
      ])
    })
  )

  it.effect(
    "refuses a malformed or out-of-range --shard before running anything",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      for (const bad of ["0/2", "3/2", "1/0", "abc"]) {
        const result = yield* run({ all: true, shard: O.some(bad) }, {})
        expect(result.report.failed).toBe(true)
        expect(result.copies).toEqual([])
        expect(printed(result.report)).toEqual([
          `err: --shard must be <index>/<total> with 1 <= index <= total (got "${bad}")`
        ])
      }
    })
  )
})

const skipped = (title: string) => TestCase.make({ title, fullName: title, status: "skipped", failureMessages: [] })

type RenamedOptions = { readonly answer?: Answer }

/** The answer `answer` gives, with each test file's path in its report renamed as `rename` says. */
const renamed: {
  (options: RenamedOptions): (rename: (name: string, copy: string) => ReadonlyArray<string>) => Answer
  (rename: (name: string, copy: string) => ReadonlyArray<string>, options: RenamedOptions): Answer
} = dual(
  2,
  (rename: (name: string, copy: string) => ReadonlyArray<string>, { answer = asVitestDoes }: RenamedOptions): Answer =>
    (one) =>
      Effect.map(answer(one), (given) => ({
        ...given,
        report: O.map(given.report, (report) =>
          VitestReport.make({
            testResults: A.flatMap(report.testResults, (file) =>
              A.map(rename(file.name, one.copy), (name) => TestFile.make(Struct.assign(file, { name })))
            )
          })
        )
      }))
)

type MutantsEnd = {
  readonly ended: Result.Result<ReadonlyArray<MutantsFinding>, RepoError>
  readonly shared: string
  readonly copies: ReadonlyArray<string>
}

/** Runs `mutants` on `files` with the stand-in, and gives how it ended and the root's `vitest.shared.ts` after. */
const runEnded: {
  (
    files: Record<string, string>
  ): (given: Partial<MutantsFlags>) => TreeResult<MutantsEnd, RepoError, Repo | Vitest | VitestFixture>
  (
    given: Partial<MutantsFlags>,
    files: Record<string, string>
  ): TreeResult<MutantsEnd, RepoError, Repo | Vitest | VitestFixture>
} = dual(
  2,
  (
    given: Partial<MutantsFlags>,
    files: Record<string, string>
  ): TreeResult<MutantsEnd, RepoError, Repo | Vitest | VitestFixture> =>
    inTree(
      files,
      Effect.gen(function* () {
        const repo = yield* Repo
        const seen = MutableRef.make<Seen>({ copies: [], files: [], proofs: [] })
        const ended = yield* mutants(flags(given), () => Effect.void).pipe(
          withVitestStandIn(standIn(repo, seen, {})),
          Effect.result
        )
        const shared = yield* repo.text(repo.join(repo.root, "vitest.shared.ts"))
        return { ended, shared, copies: MutableRef.get(seen).copies }
      })
    )
)

const buyProof = "test/Buy.prove.test.ts"
const countProof = "test/Count.prove.test.ts"
const refundProof = "test/Refund.prove.test.ts"
const sellProof = "test/Sell.prove.test.ts"

/** Four proofs, in the order a run starts their unchanged copies. */
const fourProofs = [buyProof, countProof, refundProof, sellProof]

/** A tree with a mutant for each of the four proofs, so a run has four unchanged copies to pass before any mutant. */
const withFourProofs = holding(
  A.map(fourProofs, (proof, at) =>
    Mutant.make(Struct.assign(sellNegative, { key: `sell-negative-${at + 1}`, proof: O.some(proof) }))
  )
)

/** Whether a run is of an unchanged copy, by the folder it was given. */
const isBaseline = (one: InCopy) => Str.includes("/baseline-")(one.copy)

/** A run whose proof fails, whatever its copy says. */
const proofBroken: Answer = (one) =>
  Effect.succeed(reported(one, { ...asTheTestsDo(one), proof: [failed("Shop is proved", ruleBroke)] }))

/** The two ways an unchanged copy does not pass: a run that finds something, and one that could not be made. */
const notPassing: ReadonlyArray<{ readonly name: string; readonly later: Answer }> = [
  { name: "fails", later: proofBroken },
  {
    name: "cannot be run",
    later: () => Effect.fail(RepoError.make({ path: "vitest", message: "test runner failed" }))
  }
]

mutantTests("beep mutants: the unchanged copies side by side", (it) => {
  it.effect(
    "with --jobs 2 two unchanged copies run at once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const running = yield* Ref.make(0)
      const most = yield* Ref.make(0)
      const beside = yield* Deferred.make<void>()
      // The first ends only once a second runs beside it: one at a time, it waits until the test's own time limit.
      const meeting: Answer = Effect.fnUntraced(function* (one: InCopy): Effect.fn.Return<VitestAnswer, RepoError> {
        if (!isBaseline(one)) return yield* asVitestDoes(one)
        const now = yield* Ref.updateAndGet(running, Num.increment)
        yield* Ref.update(most, Num.max(now))
        if (now === 2) yield* Deferred.succeed(beside, undefined)
        yield* Deferred.await(beside)
        yield* Ref.update(running, Num.decrement)
        return yield* asVitestDoes(one)
      })
      const result = yield* run({ all: true, jobs: 2 }, { files: withFourProofs, answer: meeting })
      const widest = yield* Ref.get(most)
      expect(widest).toBe(2)
      expect(result.report.failed).toBe(false)
    })
  )

  it.effect(
    "no mutant starts before the unchanged copy of every proof has passed, the slowest included, each once in a folder of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const kinds = yield* Ref.make(A.empty<string>())
      const lastEnded = yield* Deferred.make<void>()
      // The first proof's copy is held until the last proof's has ended, so the other slot is free for three copies'
      // time: a mutant that did not wait for the held one would start in it.
      const firstHeld: Answer = Effect.fnUntraced(function* (one: InCopy): Effect.fn.Return<VitestAnswer, RepoError> {
        const kind = isBaseline(one) ? "baseline" : "mutant"
        yield* Ref.update(kinds, A.append(kind))
        if (isBaseline(one) && A.contains(one.files, buyProof)) yield* Deferred.await(lastEnded)
        if (isBaseline(one) && A.contains(one.files, sellProof)) yield* Deferred.succeed(lastEnded, undefined)
        yield* Ref.update(kinds, A.append(kind))
        return yield* asVitestDoes(one)
      })
      const result = yield* run({ all: true, jobs: 2 }, { files: withFourProofs, answer: firstHeld })
      const order = yield* Ref.get(kinds)
      expect(A.dedupeAdjacent(order)).toEqual(["baseline", "mutant"])
      expect(A.sort(A.filter(result.said, Str.startsWith("out: baseline")), Order.String)).toEqual(
        A.map(fourProofs, (proof) => `out: baseline ${proof} and the stories pass, # s`)
      )
      // Four unchanged copies and four mutants.
      expect(A.dedupe(result.copies).length).toBe(8)
      expect(result.report.failed).toBe(false)
    })
  )

  it.effect.each(notPassing)(
    "an unchanged copy that fails is the one named though a later proof's $name before it, and neither the proof after them nor a mutant starts",
    Effect.fnUntraced(function* ({ later }): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* inTree(
        withFourProofs,
        Effect.gen(function* () {
          const repo = yield* Repo
          const seen = MutableRef.make<Seen>({ copies: [], files: [], proofs: [] })
          const refundCopy = yield* Deferred.make<string>()
          const failing: Answer = Effect.fnUntraced(function* (one: InCopy): Effect.fn.Return<VitestAnswer, RepoError> {
            if (A.contains(one.files, refundProof)) {
              yield* Deferred.succeed(refundCopy, one.copy)
              return yield* later(one)
            }
            if (!A.contains(one.files, countProof)) return yield* asVitestDoes(one)
            // The earlier proof fails only once the later one's copy is gone, which is when that one's run is over.
            const copy = yield* Deferred.await(refundCopy)
            yield* Effect.repeat(repo.exists(copy), { until: (there) => !there })
            return yield* proofBroken(one)
          })
          const findings = yield* mutants(flags({ all: true, jobs: 2 }), () => Effect.void).pipe(
            withVitestStandIn(standIn(repo, seen, { answer: failing }))
          )
          return {
            lines: A.map(printed(render(MutantsFindingSchema.mutantsSentence)(findings)), timeless),
            files: MutableRef.get(seen).files
          }
        })
      )
      expect(result.lines).toEqual([
        "err: BASELINE FAILS for test/Count.prove.test.ts (# s): rule NeverNegative (Sell violated)\nevery mutant would look held; nothing more is run"
      ])
      expect(A.sort(A.map(result.files, A.join(" and ")), Order.String)).toEqual(
        A.map([buyProof, countProof, refundProof], (proof) => `${proof} and ${storyFile}`)
      )
    })
  )
})

mutantTests("beep mutants: what a copy and the baseline are held to", (it) => {
  it.effect(
    "a report's file is matched by its whole path: another file whose path ends the same is no proof",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      // vitest runs every file whose path holds the filter, so a deeper file of the same name runs too.
      const alternate: {
        (copy: string): (name: string) => string
        (name: string, copy: string): string
      } = dual(2, (name: string, copy: string) => `${copy}/test/alternate/${Str.slice(copy.length + 1)(name)}`)
      const onlyOther = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        {
          files: tree,
          answer: renamed((name, copy) => (Str.endsWith(proofFile)(name) ? [alternate(name, copy)] : [name]), {})
        }
      )
      expect(onlyOther.report.failed).toBe(true)
      expect(ranLine(onlyOther, "sell-negative")).toEqual([
        "out: sell-negative                        error        #s  error       files that did not run: test/Shop.prove.test.ts"
      ])
      // Both ran, the proof asked for passing and the other failing: the other is read for nothing.
      const besideIt = yield* run(
        { only: O.some("sell-negative"), baseline: false },
        {
          files: tree,
          answer: renamed((name, copy) => (Str.endsWith(proofFile)(name) ? [name, alternate(name, copy)] : [name]), {
            answer: (one) =>
              Effect.map(asVitestDoes(one), (given) => ({
                ...given,
                report: O.map(given.report, (report) =>
                  VitestReport.make({
                    testResults: A.map(report.testResults, (file, i) =>
                      i === 0 && Str.endsWith(proofFile)(file.name)
                        ? TestFile.make(
                            Struct.assign(file, {
                              status: "passed",
                              assertionResults: [passed("Shop is proved")]
                            } as const)
                          )
                        : file
                    )
                  })
                )
              }))
          })
        }
      )
      expect(ranLine(besideIt, "sell-negative")).toEqual([
        "out: sell-negative                        neither      #s  neither     "
      ])
      expect(besideIt.report.failed).toBe(true)
    })
  )

  it("a mutant's key holds no path, and every key of the form the packages use is one", () => {
    expect(A.map(["sell-negative", "row-rowdecided-importId", "a_b", "7up"], MutantKey.is)).toEqual([
      true,
      true,
      true,
      true
    ])
    expect(A.map(["../../x", "a/b", "..", ".hidden", "", "a b"], MutantKey.is)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false
    ])
    expect(A.map(["src/Shop.aggregate.ts", "test/Shop.prove.test.ts"], PackageFile.is)).toEqual([true, true])
    expect(
      A.map(["../../../vitest.shared.ts", "/etc/passwd", "src/../../x.ts", "./src/a.ts", ""], PackageFile.is)
    ).toEqual([false, false, false, false, false])
  })

  it.effect(
    "refuses a mutants file whose key would take a copy's folder out of the folder of copies",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* runEnded({ all: true }, holdingRaw({ ...wireMutant(sellNegative), key: "../../escaped" }))
      expect(Result.isFailure(result.ended)).toBe(true)
      expect(result.copies).toEqual([])
    })
  )

  it.effect(
    "refuses a mutant or a proof outside the package, and writes nothing there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const outside = mutant({ key: "shared-limits", old: "limits = {}", new: "limits = { x: 1 }", expect: "Story" })
      const written = yield* runEnded(
        { all: true, baseline: false },
        holdingRaw({ ...wireMutant(outside), file: "../../../vitest.shared.ts", anchors: ["export"], until: "\n" })
      )
      expect(Result.isFailure(written.ended)).toBe(true)
      expect(written.shared).toBe("export const limits = {}\n")
      expect(written.copies).toEqual([])
      const proof = yield* runEnded(
        { all: true, proofLimit: O.some(Duration.seconds(30)) },
        holdingRaw({ ...wireMutant(sellNegative), proof: "../../../vitest.shared.ts" })
      )
      expect(Result.isFailure(proof.ended)).toBe(true)
      expect(proof.copies).toEqual([])
    })
  )

  it.effect(
    "the baseline fails when a file it was given passed no test, and passes with a test skipped beside one passed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const allSkipped = yield* run(
        { sample: true },
        {
          files: tree,
          answer: (one) => Effect.succeed(reported(one, { ...asTheTestsDo(one), proof: [skipped("Shop is proved")] }))
        }
      )
      expect(allSkipped.lines).toEqual([
        "err: BASELINE FAILS for test/Shop.prove.test.ts (# s): error no test passed in test/Shop.prove.test.ts\nevery mutant would look held; nothing more is run"
      ])
      const oneSkipped = yield* run(
        { sample: true },
        {
          files: tree,
          answer: (one) =>
            Effect.succeed(
              reported(one, { ...asTheTestsDo(one), proof: [...asTheTestsDo(one).proof, skipped("Shop is fast")] })
            )
        }
      )
      expect(oneSkipped.report.failed).toBe(false)
      expect(A.filter(oneSkipped.said, Str.startsWith("out: baseline"))).toEqual([
        "out: baseline test/Shop.prove.test.ts and the stories pass, # s"
      ])
    })
  )

  it.effect(
    "the baseline fails when vitest ends with a code other than 0, and a mutant's run that does is still read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const unhandled: Answer = (one) =>
        Effect.map(asVitestDoes(one), (given) =>
          Vitest.Answer.cases.Completed.make({ report: given.report, tail: given.tail, exit: 1 })
        )
      const base = yield* run({ sample: true }, { files: tree, answer: unhandled })
      expect(base.lines).toEqual([
        "err: BASELINE FAILS for test/Shop.prove.test.ts (# s): error vitest ended with code 1\nevery mutant would look held; nothing more is run"
      ])
      const mutantsOnly = yield* run({ sample: true, baseline: false, jobs: 1 }, { files: tree, answer: unhandled })
      expect(mutantsOnly.report.failed).toBe(false)
      expect(A.filter(mutantsOnly.said, Str.startsWith("out: sell-"))).toEqual([
        "out: sell-negative                        rule         #s  same        NeverNegative (Sell violated)",
        "out: sell-label                           story        #s  same        Shop: a sale is labelled sold"
      ])
    })
  )
})

const tillFile = "test/Till.story.test.ts"

/** The tree with a second story file, `sell-label` recorded as held by the stories told. */
const withTill = (told: ReadonlyArray<string>) => ({
  ...tree,
  "packages/shop/domain/test/Till.story.test.ts": "// the till's stories\n",
  "packages/shop/domain/mutants/mutants.json": mutantsJson(
    MutantsFile.make({
      stories: [storyFile, tillFile],
      sample: [SampleEntry.make({ key: "sell-label", why: "field, story" })],
      mutants: [sellNegative, Mutant.make(Struct.assign(sellLabel, { trialStories: told }))]
    })
  )
})

/** The stand-in with the till's stories too, which end as `till` says in the runs that are given their file. */
const tillEnds =
  (till: (one: InCopy) => TestCase): Answer =>
  (one) => {
    const known = reported(one, asTheTestsDo(one))
    if (!A.contains(one.files, tillFile)) return Effect.succeed(known)
    const test = till(one)
    const status = test.status === "failed" ? "failed" : "passed"
    const file = TestFile.make({ name: `${one.copy}/${tillFile}`, status, message: "", assertionResults: [test] })
    return Effect.succeed(
      Vitest.Answer.cases.Completed.make({
        report: O.map(known.report, (report) => VitestReport.make({ testResults: A.append(report.testResults, file) })),
        exit: status === "failed" ? 1 : 0,
        tail: ""
      })
    )
  }

const tillPasses = tillEnds(() => passed("the till adds up"))
const tillFails = tillEnds(() => failed("the till adds up", "AssertionError: expected 3 to be 4"))

/** The answer of a run whose story file of the shop did not load, in the runs `when` picks. */
const unloadedWhen =
  (when: (one: InCopy) => boolean): Answer =>
  (one) =>
    Effect.map(tillPasses(one), (given) =>
      when(one)
        ? Vitest.Answer.cases.Completed.make({
            report: O.map(given.report, (report) =>
              VitestReport.make({
                testResults: A.map(report.testResults, (file) =>
                  Str.endsWith(storyFile)(file.name)
                    ? TestFile.make({
                        name: file.name,
                        status: "failed",
                        message: "SyntaxError: x",
                        assertionResults: []
                      })
                    : file
                )
              })
            ),
            exit: 1,
            tail: ""
          })
        : given
    )

const everyFile = [proofFile, storyFile, tillFile]
const labelHeldByShop = ["Shop: a sale is labelled sold"]

mutantTests("beep mutants: judged on the recorded evidence first", (it) => {
  it.effect(
    "a mutant its record holds runs that one file, which passed unchanged first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { all: true, judge: "evidence-first", jobs: 1 },
        { files: withTill(labelHeldByShop), answer: tillPasses }
      )
      expect(result.files).toEqual([[proofFile], [storyFile], [proofFile], [storyFile]])
      expect(A.map(result.copies, Str.includes("/baseline-"))).toEqual([true, true, false, false])
      expect(A.filter(result.said, Str.startsWith("out: baseline"))).toEqual([
        "out: baseline test/Shop.prove.test.ts pass alone, # s",
        "out: baseline test/Shop.story.test.ts pass alone, # s"
      ])
      expect(result.report.failed).toBe(false)
      expect(result.lines).toContain("out: class:   rule 1, story 1")
    })
  )

  it.effect(
    "a mutant whose record names the wrong file is named, and judged on every file, which passed unchanged first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { all: true, judge: "evidence-first", jobs: 1 },
        { files: withTill(["Till: the till adds up"]), answer: tillPasses }
      )
      expect(result.files).toEqual([[proofFile], [tillFile], [proofFile], [tillFile], everyFile, everyFile])
      expect(A.map(result.copies, Str.includes("/baseline-"))).toEqual([true, true, false, false, true, false])
      expect(result.said).toContain("out: sell-label: not held by test/Till.story.test.ts alone, so every file runs")
      expect(ranLine(result, "sell-label")).toEqual([
        "out: sell-label                           neither      #s  neither     ",
        "out: sell-label                           story        #s  same        Shop: a sale is labelled sold"
      ])
      expect(result.report.failed).toBe(false)
    })
  )

  it.effect(
    "a mutant with no story file on record is named, and judged on every file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), judge: "evidence-first", jobs: 1 },
        { files: withTill(["a sale is labelled sold"]), answer: tillPasses }
      )
      expect(result.said).toContain("out: no file on record as holding them, so every file runs: sell-label")
      expect(result.files).toEqual([everyFile, everyFile])
      expect(result.report.failed).toBe(false)
    })
  )

  it.effect.each([
    {
      name: "the recorded file",
      told: ["Till: the till adds up"],
      files: [[proofFile], [tillFile]],
      fails: "test/Till.story.test.ts alone"
    },
    {
      name: "a file only the whole run reads",
      told: ["a sale is labelled sold"],
      files: [[proofFile], [proofFile], everyFile],
      fails: "test/Shop.prove.test.ts"
    }
  ])(
    "a story file that fails without the change never counts as catching it: $name",
    Effect.fnUntraced(function* ({ told, files, fails }): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { all: true, judge: "evidence-first", jobs: 1 },
        { files: withTill(told), answer: tillFails }
      )
      expect(result.files).toEqual(files)
      expect(ranLine(result, "sell-label")).toEqual([])
      expect(result.lines).toEqual([
        `err: BASELINE FAILS for ${fails} (# s): story Till: the till adds up\nevery mutant would look held; nothing more is run`
      ])
    })
  )

  it.effect(
    "a recorded file that does not load holds nothing: every file runs, and there it is no result still",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), judge: "evidence-first", jobs: 1 },
        { files: withTill(labelHeldByShop), answer: unloadedWhen((one) => one.labelChanged) }
      )
      expect(result.files).toEqual([[storyFile], [storyFile], everyFile, everyFile])
      expect(result.report.failed).toBe(true)
      expect(A.map(errors(result), (line) => Str.split(". Change")(line)[0])).toEqual([
        "err: FAIL sell-label: no result"
      ])
    })
  )

  it.effect(
    "a mutant nothing holds fails the run as it does with every file run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ only: O.some("sell-unread"), judge: "evidence-first" }, {})
      expect(A.map(errors(result), (line) => Str.split(". Change")(line)[0])).toEqual([
        "err: FAIL sell-unread: held by neither"
      ])
    })
  )

  it.effect.each([{ judge: "evidence-first" as const }, { judge: "compare" as const }])(
    "the sample does not take $judge",
    Effect.fnUntraced(function* ({ judge }): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ sample: true, judge }, {})
      expect(result.lines).toEqual(["err: --sample runs every file of each mutant: leave --judge out"])
      expect(result.copies).toEqual([])
    })
  )

  it.effect(
    "without the flag every mutant runs every file, whatever its record says",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ all: true, jobs: 1 }, { files: withTill(labelHeldByShop), answer: tillPasses })
      expect(result.files).toEqual([everyFile, everyFile, everyFile])
      expect(result.left).toEqual(["results.tsv"])
    })
  )
})

mutantTests("beep mutants: both ways of judging compared", (it) => {
  it.effect(
    "says that every verdict agrees, and leaves what it saw beside the results",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { all: true, judge: "compare", jobs: 1 },
        { files: withTill(["Till: the till adds up"]), answer: tillPasses }
      )
      expect(result.lines).toContain(
        "out: recorded evidence first and every file give the same verdict for all 2 mutants"
      )
      expect(result.report.failed).toBe(false)
      expect(A.sort(result.left, Order.String)).toEqual(["observed.json", "results.tsv"])
    })
  )

  it.effect(
    "a verdict that differs is printed, and fails the run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      // With the check gone the proof still breaks, and the shop's stories stop loading: only the whole run sees that.
      const result = yield* run(
        { only: O.some("sell-negative"), judge: "compare", jobs: 1 },
        { files: withTill(labelHeldByShop), answer: unloadedWhen((one) => one.checkGone) }
      )
      expect(errors(result)).toContain(
        "err: DIFFERS sell-negative: same by test/Shop.prove.test.ts alone, error with every file run"
      )
      expect(result.report.failed).toBe(true)
    })
  )

  it.effect(
    "a rule that now holds a story's mutant is a difference too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), judge: "compare", jobs: 1 },
        {
          files: withTill(labelHeldByShop),
          answer: (one) =>
            one.labelChanged
              ? Effect.map(tillPasses(one), (given) => ({
                  ...given,
                  report: O.map(given.report, (report) =>
                    VitestReport.make({
                      testResults: A.map(report.testResults, (file) =>
                        Str.endsWith(proofFile)(file.name)
                          ? TestFile.make({
                              name: file.name,
                              status: "failed",
                              message: "",
                              assertionResults: [failed("Shop is proved", ruleBroke)]
                            })
                          : file
                      )
                    })
                  )
                }))
              : tillPasses(one)
        }
      )
      expect(errors(result)).toEqual([
        "err: DIFFERS sell-label: same by test/Shop.story.test.ts alone, improvement with every file run"
      ])
    })
  )
})

mutantTests("beep mutants: a part dealt by weight, and a turn", (it) => {
  it.effect(
    "each part names its mutants, and the parts have each of them once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const files = withTill(labelHeldByShop)
      const one = yield* run(
        { all: true, judge: "evidence-first", shard: O.some("1/2") },
        { files, answer: tillPasses }
      )
      const two = yield* run(
        { all: true, judge: "evidence-first", shard: O.some("2/2") },
        { files, answer: tillPasses }
      )
      expect(one.said).toContain("out: part 1/2, 1 mutants: sell-negative")
      expect(two.said).toContain("out: part 2/2, 1 mutants: sell-label")
    })
  )

  it.effect(
    "a part with no mutant says so, and does not fail",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), judge: "evidence-first", shard: O.some("1/2") },
        { files: withTill(labelHeldByShop), answer: tillPasses }
      )
      expect(result.said).toEqual(["out: part 1/2, 0 mutants: none to run"])
      expect(result.lines).toEqual([])
      expect(result.report.failed).toBe(false)
    })
  )

  it.effect(
    "a part of a choice that held no mutant fails: no other part has one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { only: O.some("sell-label"), except: "sell-label", judge: "evidence-first", shard: O.some("1/2") },
        { files: withTill(labelHeldByShop), answer: tillPasses }
      )
      expect(result.lines).toContain("err: nothing is left to run")
      expect(result.said).not.toContain("out: part 1/2, 0 mutants: none to run")
      expect(result.report.failed).toBe(true)
    })
  )

  it.effect(
    "a turn runs its mutants with every file, and says which part it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run(
        { all: true, turn: O.some("2/2"), jobs: 1 },
        { files: withTill(labelHeldByShop), answer: tillPasses }
      )
      expect(result.said).toContain("out: turn 2/2 of the rotation, 1 mutants: sell-negative")
      expect(result.files).toEqual([everyFile, everyFile])
    })
  )

  it.effect.each([{ turn: "0" }, { turn: "3/2" }, { turn: "tonight" }])(
    "a turn that is none is refused: $turn",
    Effect.fnUntraced(function* ({ turn }): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ all: true, turn: O.some(turn) }, {})
      expect(result.lines).toEqual([
        `err: --turn must be <total>, or <index>/<total> with 1 <= index <= total (got "${turn}")`
      ])
    })
  )
})

/** The turn a listing says it took, as `<index>/<total>`. */
const turnTaken = Effect.fnUntraced(function* (given: {
  readonly night: O.Option<string>
}): Effect.fn.Return<string, RepoError, VitestFixture | Vitest> {
  const result = yield* run({ list: true, turn: O.some("12"), night: given.night }, {})
  const taken = A.head(A.getSomes(A.map(result.said, Str.match(/^out: turn (\d+\/\d+) of the rotation/))))
  return taken.pipe(
    O.flatMap((found) => A.get(found, 1)),
    O.getOrElse(() => `no turn in: ${A.join([...result.said, ...result.lines], "; ")}`)
  )
})

mutantTests("beep mutants: the night a turn is counted from", (it) => {
  it.effect.each([{ first: 0 }, { first: 1 }, { first: 20_816 }])(
    "twelve numbers in a row from $first take each of twelve turns once, on one day",
    Effect.fnUntraced(function* ({ first }): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const taken = yield* Effect.forEach(
        A.makeBy(12, (after) => first + after),
        (night) => turnTaken({ night: O.some(`${night}`) }),
        { concurrency: 1 }
      )
      expect(A.sort(taken, Order.String)).toEqual(
        A.sort(
          A.map(A.range(1, 12), (index) => `${index}/12`),
          Order.String
        )
      )
    })
  )

  it.effect.each([
    { when: "left out", night: O.none<string>() },
    { when: "empty, as a workflow passes an input nobody typed", night: O.some("") }
  ])(
    "is tonight's own when the number is $when",
    Effect.fnUntraced(function* ({ night }): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      yield* Duration.hours(24 * 5 + 9).pipe(Duration.toMillis, TestClock.setTime)
      const one = yield* turnTaken({ night })
      yield* TestClock.adjust(Duration.days(1))
      const next = yield* turnTaken({ night })
      const named = yield* turnTaken({ night: O.some("5") })
      expect({ one, next, named }).toEqual({ one: "6/12", next: "7/12", named: "6/12" })
    })
  )

  it.effect.each([{ night: "1,5" }, { night: "-1" }, { night: "1e3" }, { night: "tonight" }, { night: " " }])(
    "a number that is not whole is refused, and nothing runs: $night",
    Effect.fnUntraced(function* ({ night }): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ all: true, turn: O.some("2"), night: O.some(night) }, {})
      expect(result.lines).toEqual([
        `err: --night must be a whole number in digits, such as 12, or left empty for tonight's own (got "${night}")`
      ])
      expect(result.files).toEqual([])
    })
  )

  it.effect(
    "a number with no turn to pick is refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, VitestFixture | Vitest> {
      const result = yield* run({ all: true, night: O.some("3") }, {})
      expect(result.lines).toEqual(["err: --night picks a turn's part: give --turn <total> with it"])
      expect(result.files).toEqual([])
    })
  )
})

describe("beep mutants: vitest's report", () => {
  it.effect(
    "reads a test that failed with a value that has no message, which vitest writes as null",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const report = yield* VitestReport.decodeEffect({
        testResults: [
          {
            name: "/copy/test/a.test.ts",
            status: "failed",
            message: "",
            assertionResults: [{ title: "it holds", fullName: "it holds", status: "failed", failureMessages: [null] }]
          }
        ]
      })
      expect(A.flatMap(report.testResults, (file) => A.map(file.assertionResults, (test) => test.status))).toEqual([
        "failed"
      ])
    })
  )
})
