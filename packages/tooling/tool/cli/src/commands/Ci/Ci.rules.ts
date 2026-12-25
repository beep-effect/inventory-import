/**
 * What each `ci` step decides, as pure functions over what it was given and what git, gh or fallow answered: the
 * candidates for the bans' ledgers' base and the one taken, the shared cache's lines, the pin's, the heads a deploy
 * waits on, the reference point's move, the security comment's Markdown and the nightly issue's words. Every sentence a step prints is here.
 *
 * **Details**
 *
 * The one thing not to break: each is what the shell or the script it replaces decided and printed, word for word, so
 * a log reads as it did. The Markdown is jq's byte for byte: a `|` in the evidence becomes `\\|` (two backslashes, as
 * jq's `gsub("\\|"; "\\\\|")` wrote it) and a line break a space, and the text ends with jq's `-r` line break.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Stream } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import type { IssueComment, OpenIssue, ReferenceFacts, RobotPin, SecurityReport } from "./Ci.schema.ts"
import { CacheSettings } from "./Ci.schema.ts"
import {
  BaseCandidate,
  LedgerBase,
  ReferenceMove,
  ReleaseHead,
  RunnerLine,
  StagingFacts,
  StagingSaid,
  StagingTurn
} from "./Ci.schema.ts"

/** A plain line for the runner. */
const plain = (line: { readonly name: string; readonly value: string }): RunnerLine => RunnerLine.cases.Plain.make(line)

/**
 * The candidates for the ledgers' base, in the order they are tried: passing pushes and, on main, the push's
 * `before`. A value left empty is no candidate.
 *
 * **Example** (Trying the successful push before its predecessor)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { baseCandidates } from "./Ci.rules.ts"
 *
 * baseCandidates({ branch: O.some("main"), passed: ["a1"], before: O.some("b2") }) // => ["a1", "b2"]
 * ```
 *
 * @category getters
 */
export const baseCandidates = (input: {
  readonly branch: O.Option<string>
  readonly passed: ReadonlyArray<string>
  readonly before: O.Option<string>
}): ReadonlyArray<string> =>
  A.filter(
    A.map(O.contains(input.branch, "main") ? [...input.passed, ...O.toArray(input.before)] : input.passed, Str.trim),
    Str.isNonEmpty
  )

/**
 * The base the ledgers are compared with: the first candidate that holds the ledgers and that HEAD holds; else the
 * first that holds them whose meeting with HEAD holds them too; else none, and the law takes its own.
 *
 * @category getters
 */
export const ledgerBase = (candidates: ReadonlyArray<BaseCandidate>): LedgerBase =>
  pipe(
    A.findFirst(candidates, BaseCandidate.guards.InHistory),
    O.map((candidate): LedgerBase => LedgerBase.cases.Candidate.make({ commit: candidate.commit })),
    O.orElse(() =>
      A.findFirst(candidates, (candidate) =>
        BaseCandidate.guards.Apart(candidate)
          ? O.map(candidate.joined, (joined) =>
              LedgerBase.cases.Joined.make({ commit: joined, candidate: candidate.commit })
            )
          : O.none()
      )
    ),
    O.getOrElse((): LedgerBase => LedgerBase.cases.LawsOwn.make({}))
  )

/**
 * What the base step hands the runner: `ledger_base=<commit>` when it named one.
 *
 * @category converting
 */
export const ledgerBaseOutput: (base: LedgerBase) => ReadonlyArray<RunnerLine> = LedgerBase.match({
  Candidate: ({ commit }) => A.of(plain({ name: "ledger_base", value: commit })),
  Joined: ({ commit }) => A.of(plain({ name: "ledger_base", value: commit })),
  LawsOwn: () => A.empty()
})

/**
 * The base step's warning when gh cannot list the branch's passing runs: the runner shows it, and the step goes on.
 *
 * @category constants
 */
export const ghWarning =
  "::warning::gh could not list this branch's passing runs, so the bans' ledgers fall back to the push's before or the law's own base"

/**
 * The shared cache for this run, when every setting is given; none keeps turbo's local cache.
 *
 * @category constructors
 */
export const sharedCache = (settings: {
  readonly api: O.Option<string>
  readonly team: O.Option<string>
  readonly token: O.Option<Redacted.Redacted<string>>
  readonly mode: string
}): O.Option<CacheSettings> =>
  O.map(O.all({ api: settings.api, team: settings.team, token: settings.token }), ({ api, team, token }) =>
    CacheSettings.make({ api, team, token, mode: settings.mode })
  )

/**
 * The four variables turbo reads, for GITHUB_ENV; the token is a secret, never printed.
 *
 * @category converting
 */
export const sharedCacheEnv = (settings: CacheSettings): ReadonlyArray<RunnerLine> => [
  plain({ name: "TURBO_API", value: settings.api }),
  plain({ name: "TURBO_TEAM", value: settings.team }),
  RunnerLine.cases.Secret.make({ name: "TURBO_TOKEN", value: settings.token }),
  plain({ name: "TURBO_CACHE", value: settings.mode })
]

/**
 * What the shared cache's step says.
 *
 * @category formatting
 */
export const sharedCacheSentence = (shared: O.Option<CacheSettings>): string =>
  O.match(shared, {
    onNone: () => "No shared cache for this run: turbo keeps its local cache",
    onSome: (settings) => `The shared cache, team ${settings.team}: ${settings.mode}`
  })

/** A pin's value is plain when it is letters, digits and dots only, as the job's keys and paths need. */
const PlainValue = S.String.check(S.isPattern(/^[A-Za-z0-9.]+$/)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** The pin's three values as text, each plain. */
class PlainPin extends S.Opaque<PlainPin, { readonly brand: unique symbol }>()(
  S.Struct({ release: PlainValue, sha256: PlainValue, javaMajor: PlainValue }).pipe(
    $I.annotate("PlainPin", { description: "The pin's release, hash and Java version, each plain" })
  )
) {}
/** `PlainPin` as it is written. */
declare namespace PlainPin {
  export interface Encoded {
    readonly release: string
    readonly sha256: string
    readonly javaMajor: string
  }
}

/** One value of the pin as text, when it is plain; the key's name when it is not, or is not there. */
const plainOf = (pin: {
  readonly key: keyof PlainPin
  readonly value: O.Option<string | number>
}): Result.Result<string, string> =>
  pipe(
    O.map(pin.value, (one) => `${one}`),
    O.filter(PlainValue.is),
    Result.fromOption(() => pin.key)
  )

/**
 * The pin's release, hash and Java version, each plain, or the first key, in that order, that is not.
 *
 * **Example** (Encoding the numeric Java version for CI)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { RobotPin } from "./Ci.schema.ts"
 * import { plainPin } from "./Ci.rules.ts"
 *
 * const pin = RobotPin.make({ release: O.some("v1.9.11"), sha256: O.some("ab"), javaMajor: O.some(17) })
 * const plain = Result.getOrThrow(plainPin(pin))
 * const fields = [plain.release, plain.sha256, plain.javaMajor]
 * fields // => ["v1.9.11", "ab", "17"]
 * ```
 *
 * @category converting
 */
export const plainPin = (pin: RobotPin): Result.Result<PlainPin, string> =>
  Result.map(
    Result.all({
      release: plainOf({ key: "release", value: pin.release }),
      sha256: plainOf({ key: "sha256", value: pin.sha256 }),
      javaMajor: plainOf({ key: "javaMajor", value: pin.javaMajor })
    }),
    PlainPin.make
  )

/**
 * What the pin step says when a value of the pin is not plain, on standard error.
 *
 * @category formatting
 */
export const pinRefused = (key: string): string => `robot.lock.json has no plain ${key}`

/** Where the reasoner keeps its cache, under the runner's temporary folder. */
const cacheOf = (temp: string) => `${temp}/cache`

/**
 * The cache folder for GITHUB_ENV: the reasoner keeps its jar under it.
 *
 * @category getters
 */
export const pinEnv = (temp: string): ReadonlyArray<RunnerLine> =>
  A.of(plain({ name: "XDG_CACHE_HOME", value: cacheOf(temp) }))

/**
 * The step's outputs: Java's major version, the jar's hash, and the folder the jar is kept in.
 *
 * @category converting
 */
export const pinOutput: {
  /**
   * Data-last. Separating cached releases by version.
   *
   * **Example** (Separating cached releases by version)
   *
   * ```ts
   * import { pinOutput } from "./Ci.rules.ts"
   * import { RobotPin } from "./Ci.schema.ts"
   * import { plainPin } from "./Ci.rules.ts"
   * import * as Result from "effect/Result"
   * import * as O from "effect/Option"
   *
   * const pin = Result.getOrThrow(plainPin(RobotPin.make({ release: O.some("v1"), sha256: O.some("ab"), javaMajor: O.some(17) })))
   *
   * pinOutput("/work")(pin)[2]?.value // => "/work/cache/inventory-import/robot/v1"
   * ```
   */
  (temp: string): (pin: PlainPin) => ReadonlyArray<RunnerLine>
  /**
   * Data-first. Setting the Java major version requested by the pin.
   *
   * **Example** (Setting the Java major version requested by the pin)
   *
   * ```ts
   * import { pinOutput } from "./Ci.rules.ts"
   * import { RobotPin } from "./Ci.schema.ts"
   * import { plainPin } from "./Ci.rules.ts"
   * import * as Result from "effect/Result"
   * import * as O from "effect/Option"
   *
   * const pin = Result.getOrThrow(plainPin(RobotPin.make({ release: O.some("v1"), sha256: O.some("ab"), javaMajor: O.some(17) })))
   *
   * pinOutput(pin, "/work")[0]?.value // => "17"
   * ```
   */
  (pin: PlainPin, temp: string): ReadonlyArray<RunnerLine>
} = dual(2, (pin: PlainPin, temp: string): ReadonlyArray<RunnerLine> => [
  plain({ name: "java", value: pin.javaMajor }),
  plain({ name: "sha256", value: pin.sha256 }),
  plain({ name: "folder", value: `${cacheOf(temp)}/inventory-import/robot/${pin.release}` })
])

/**
 * The commit `git ls-remote` gives for exactly this ref: it lists every ref whose name ends as the one asked for, so
 * only the line whose name is the ref is read.
 *
 * @category getters
 */
export const refAt: {
  /**
   * Data-last. Ignoring a different branch with the same revision.
   *
   * **Example** (Ignoring a different branch with the same revision)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { refAt } from "./Ci.rules.ts"
   *
   * refAt("refs/heads/main")("2222\trefs/heads/topic\n") // => O.none()
   * ```
   */
  (ref: string): (said: string) => O.Option<string>
  /**
   * Data-first. Matching a complete Git ref name.
   *
   * **Example** (Matching a complete Git ref name)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { refAt } from "./Ci.rules.ts"
   *
   * refAt("1111\trefs/heads/a/refs/heads/main\n2222\trefs/heads/main\n", "refs/heads/main") // => O.some("2222")
   * ```
   */
  (said: string, ref: string): O.Option<string>
} = dual(2, (said: string, ref: string): O.Option<string> =>
  A.findFirst(Str.split("\n")(said), (line) => {
    const fields = A.filter(Str.split(/\s+/)(line), Str.isNonEmpty)
    return A.get(fields, 1).pipe(
      O.filter((name) => name === ref),
      O.flatMap(() => A.head(fields))
    )
  })
)

/**
 * Whether staging deploys the commit CI checked: it does unless a newer commit of main has passed CI already, so
 * staging never goes back. The last passing commit being the checked one or an older one deploys; a newer one does
 * not, since its own run deploys it; none listed, or histories that went apart, cannot be judged.
 *
 * @category getters
 */
export const stagingTurn = (facts: StagingFacts): StagingTurn =>
  O.match(facts.passed, {
    onNone: (): StagingTurn => StagingTurn.cases.Unknown.make({}),
    onSome: (passed): StagingTurn =>
      facts.behind
        ? StagingTurn.cases.Newest.make({})
        : facts.ahead
          ? StagingTurn.cases.Passed.make({ checked: facts.checked, newer: passed })
          : StagingTurn.cases.Apart.make({ checked: facts.checked, passed })
  })

/**
 * What staging's step hands the runner: `deploy=true` for the newest commit that passed, `deploy=false` for an older
 * one, and nothing when the job stops.
 *
 * @category converting
 */
export const stagingTurnOutput: (turn: StagingTurn) => ReadonlyArray<RunnerLine> = StagingTurn.match({
  Unknown: () => A.empty(),
  Newest: () => A.of(plain({ name: "deploy", value: "true" })),
  Passed: () => A.of(plain({ name: "deploy", value: "false" })),
  Apart: () => A.empty()
})

/**
 * What staging's step says, and where: nothing for the newest commit that passed.
 *
 * @category formatting
 */
export const stagingTurnSaid: (turn: StagingTurn) => O.Option<StagingSaid> = StagingTurn.match({
  Unknown: () =>
    O.some(
      StagingSaid.cases.Stops.make({
        text: "GitHub listed no passing push run of main, so nothing is deployed."
      })
    ),
  Newest: () => O.none(),
  Passed: ({ checked, newer }) =>
    O.some(
      StagingSaid.cases.Says.make({
        text: `Not deploying ${checked}: ${newer}, a newer commit of main, passed CI already, and its own run deploys staging.`
      })
    ),
  Apart: ({ checked, passed }) =>
    O.some(
      StagingSaid.cases.Stops.make({
        text: `git could not say which of ${checked} and ${passed}, the last commit of main that passed CI, is newer, so nothing is deployed.`
      })
    )
})

/**
 * The reference branch advances after a passing push to main. The repository ruleset restricts who can push to it.
 *
 * @category constants
 */
export const referenceBranch = "reference"

/**
 * The reference point's full ref, as `git ls-remote` lists it and `git push` names it.
 *
 * @category constants
 */
export const referenceRef = `refs/heads/${referenceBranch}`

/**
 * What a passing push run of main does to the reference point, from what git said. Only forward, and only to a
 * commit main's history holds: an older run that passes after a newer one keeps the point where it is.
 *
 * @category getters
 */
export const referenceMove = (facts: ReferenceFacts): ReferenceMove =>
  O.match(facts.main, {
    onNone: (): ReferenceMove => ReferenceMove.cases.Unknown.make({ checked: facts.checked }),
    onSome: (main): ReferenceMove =>
      !facts.onMain
        ? ReferenceMove.cases.NotOnMain.make({ checked: facts.checked, main })
        : O.match(facts.reference, {
            onNone: (): ReferenceMove => ReferenceMove.cases.Start.make({ checked: facts.checked }),
            onSome: (reference): ReferenceMove =>
              facts.holds
                ? ReferenceMove.cases.Kept.make({ reference, checked: facts.checked })
                : facts.behind
                  ? ReferenceMove.cases.Forward.make({ from: reference, checked: facts.checked })
                  : ReferenceMove.cases.Apart.make({ reference, checked: facts.checked })
          })
  })

/**
 * What the step says of a move, and where: a refusal goes to standard error and stops the job.
 *
 * @category formatting
 */
export const referenceSaid: (move: ReferenceMove) => { readonly to: Stream; readonly text: string } =
  ReferenceMove.match({
    Unknown: ({ checked }) => ({
      to: Stream.Enum.Err,
      text: `git could not say where main is, so the reference point stays where it is (asked for ${checked}).`
    }),
    NotOnMain: ({ checked, main }) => ({
      to: Stream.Enum.Err,
      text: `Not moving the reference point to ${checked}: main's history (at ${main}) does not hold it.`
    }),
    Start: ({ checked }) => ({
      to: Stream.Enum.Out,
      text: `The reference point starts at ${checked}, the first commit whose push run of main passed.`
    }),
    Forward: ({ from, checked }) => ({
      to: Stream.Enum.Out,
      text: `The reference point moves from ${from} to ${checked}, whose push run of main passed.`
    }),
    Kept: ({ reference, checked }) => ({
      to: Stream.Enum.Out,
      text:
        reference === checked
          ? `The reference point is at ${checked} already.`
          : `The reference point stays at ${reference}: it holds ${checked} already, so a later run moved it first.`
    }),
    Apart: ({ reference, checked }) => ({
      to: Stream.Enum.Err,
      text: `Not moving the reference point to ${checked}: it is at ${reference}, and neither history holds the other: it was moved off main's history, which the branch's ruleset refuses.`
    })
  })

/**
 * Whether production may deploy a release after its approval, from what `git ls-remote` said of its branch and of
 * its tag's commit.
 *
 * @category getters
 */
export const releaseHead = (input: {
  readonly branch: string
  readonly tag: string
  readonly checked: string
  readonly branchSaid: string
  readonly tagSaid: string
}): ReleaseHead => {
  const head = refAt(input.branchSaid, `refs/heads/${input.branch}`)
  const tagged = refAt(input.tagSaid, `refs/tags/${input.tag}^{}`)
  return O.match(O.all({ head, tagged }), {
    onNone: (): ReleaseHead => ReleaseHead.cases.Unknown.make({ branch: input.branch, tag: input.tag }),
    onSome: (found): ReleaseHead =>
      found.head === input.checked && found.tagged === input.checked
        ? ReleaseHead.cases.Current.make({})
        : ReleaseHead.cases.Replaced.make({
            branch: input.branch,
            tag: input.tag,
            checked: input.checked,
            head: found.head,
            tagged: found.tagged
          })
  })
}

/**
 * The first line of the security comment, by which the step finds its own comment again.
 *
 * @category constants
 */
export const securityMarker = "<!-- fallow-security -->"

/** A finding's evidence as one table cell: each `|` written `\\|`, as jq wrote it, and each line break a space. */
const cell = (evidence: string) => pipe(evidence, Str.replaceAll("|", "\\\\|"), Str.replaceAll("\n", " "))

/**
 * The security comment's Markdown, from fallow's report, with its last line break.
 *
 * @category formatting
 */
export const securityMarkdown = (report: SecurityReport): string => {
  const findings = report.findings
  const table = A.isReadonlyArrayEmpty(findings)
    ? "None."
    : "Candidates to verify, not vulnerabilities. Advisory; nothing here fails the run.\n\n" +
      "| Severity | Rule | Where | Evidence |\n| --- | --- | --- | --- |\n" +
      A.join(
        A.map(
          findings,
          ({ rule, details }) =>
            `| ${details.severity} | ${rule} | \`${details.path}:${details.line}\` | ${cell(details.evidence)} |`
        ),
        "\n"
      )
  return `${securityMarker}\n### fallow: security candidates on changed lines\n\n${table}\n`
}

/**
 * The comment the step wrote before, if any: the first whose body starts with the marker.
 *
 * @category getters
 */
export const stickyComment = (comments: ReadonlyArray<IssueComment>): O.Option<IssueComment> =>
  A.findFirst(comments, (comment) => Str.startsWith(securityMarker)(comment.body))

/**
 * The label on the nightly proofs' issue.
 *
 * @category constants
 */
export const nightlyLabel = "proofs-nightly"

/**
 * The title of the nightly proofs' issue, when one is opened.
 *
 * @category constants
 */
export const nightlyTitle = "The nightly proofs failed"

/**
 * The label on the issue of a turn of the mutants' rotation.
 *
 * **Details**
 *
 * The next night runs another turn, so its passing says nothing of the one that failed, and no green night closes this
 * issue.
 *
 * @category constants
 */
export const rotationLabel = "proofs-rotation"

/**
 * The title of the rotation's issue, when one is opened.
 *
 * @category constants
 */
export const rotationTitle = "A turn of the nightly mutants with every file failed"

/**
 * A run's address on GitHub, as Actions' context builds it.
 *
 * **Example** (A run's address on GitHub, as Actions' context builds it)
 *
 * ```ts
 * import { runAddress } from "./Ci.rules.ts"
 *
 * runAddress({ server: "https://github.com", repository: "o/r", runId: "7" }) // => "https://github.com/o/r/actions/runs/7"
 * ```
 *
 * @category formatting
 */
export const runAddress = (run: {
  readonly server: string
  readonly repository: string
  readonly runId: string
}): string => `${run.server}/${run.repository}/actions/runs/${run.runId}`

/**
 * The comment or issue body: the job's sentence, then the run's address.
 *
 * @category formatting
 */
export const nightlyBody: {
  /**
   * Data-last. Reusing the same run address for a second report.
   *
   * **Example** (Reusing the same run address for a second report)
   *
   * ```ts
   * import { nightlyBody } from "./Ci.rules.ts"
   *
   * const atRun = nightlyBody("run/17")
   * atRun("Search failed") // => "Search failed: run/17"
   * ```
   */
  (address: string): (sentence: string) => string
  /**
   * Data-first. Naming the proof that failed and linking its run.
   *
   * **Example** (Naming the proof that failed and linking its run)
   *
   * ```ts
   * import { nightlyBody } from "./Ci.rules.ts"
   *
   * nightlyBody("Proof failed", "run/42") // => "Proof failed: run/42"
   * ```
   */
  (sentence: string, address: string): string
} = dual(2, (sentence: string, address: string): string => `${sentence}: ${address}`)

/**
 * The open issue to comment on: the first of the list that is not a pull request, which the list holds too.
 *
 * @category getters
 */
export const issueToComment = (open: ReadonlyArray<OpenIssue>): O.Option<OpenIssue> =>
  A.findFirst(open, (issue) => !issue.pullRequest)

/**
 * The label on the issue a red night of everything on `main` opens.
 *
 * @category constants
 */
export const nightRedLabel = "main-nightly"

/**
 * The title of the issue a red night of everything on `main` opens, when none is open.
 *
 * @category constants
 */
export const nightRedTitle = "The nightly run of everything on main is red"

/**
 * The jobs of a run that ended red: failed or out of time.
 *
 * @category getters
 */
export const redJobNames = (
  jobs: ReadonlyArray<{ readonly name: string; readonly conclusion: O.Option<string> }>
): ReadonlyArray<string> =>
  A.map(
    A.filter(jobs, (job) => O.exists(job.conclusion, (end) => end === "failure" || end === "timed_out")),
    (job) => job.name
  )

/**
 * The pull requests a list of `main`'s commit subjects merged, newest first as `git log` lists them: each subject
 * `Merge pull request #<n> from ...`, the words GitHub and its merge queue give a merge.
 *
 * **Example** (Reading the pull requests from `main`'s merges)
 *
 * ```ts
 * import { mergedPulls } from "./Ci.rules.ts"
 *
 * mergedPulls(["Merge pull request #1435 from o/branch", "docs: a note", "Merge pull request #1422 from o/other"])
 * // => [1435, 1422]
 * ```
 *
 * @category getters
 */
export const mergedPulls = (subjects: ReadonlyArray<string>): ReadonlyArray<number> =>
  A.flatMap(subjects, (subject) =>
    A.map(A.fromNullishOr(/^Merge pull request #(\d+)\b/.exec(subject)?.[1]), (digits) => Number.parseInt(digits, 10))
  )

/** The line of the body that names what was merged since the last green night. */
const mergesLine = (input: {
  readonly since: O.Option<string>
  readonly merges: O.Option<ReadonlyArray<number>>
}): string =>
  O.match(input.since, {
    onNone: () => "No green night of everything on main is known yet, so the merges since one cannot be named.",
    onSome: (green) =>
      O.match(input.merges, {
        onNone: () => `The merges since the last green night (${Str.slice(0, 8)(green)}) could not be read from git.`,
        onSome: (merges) =>
          A.isReadonlyArrayNonEmpty(merges)
            ? `Merged since the last green night (${Str.slice(0, 8)(green)}): ${A.join(
                A.map(merges, (pull) => `#${pull}`),
                ", "
              )}.`
            : `Nothing was merged since the last green night (${Str.slice(0, 8)(green)}).`
      })
  })

const mainFailure = "The nightly run of everything on main, every task forced, is red"

/**
 * The comment or issue body of a red night: the run, the checks that are red, the pull requests merged since the last
 * green night, and what stops and what mends it.
 *
 * @category formatting
 */
export const nightRedBody = (input: {
  readonly address: string
  readonly red: ReadonlyArray<string>
  readonly since: O.Option<string>
  readonly merges: O.Option<ReadonlyArray<number>>
}): string =>
  A.join(
    [
      `${mainFailure}: ${input.address}`,
      A.isReadonlyArrayNonEmpty(input.red)
        ? `Red: ${A.join(
            A.map(input.red, (name) => `"${name}"`),
            ", "
          )}.`
        : "No job of the run is red by name: read the run.",
      mergesLine(input),
      'Until it is mended this is main red: `bun run beep pr merge` refuses, unless a pull request says "Mends main: <the job\'s name>" in its body. Once the repair has landed, run the night again with `gh workflow run ci.yml --ref main`.'
    ],
    "\n\n"
  )

/**
 * The label a full green night can clear. Each matrix contributes one result after all its shards finish.
 *
 * @category getters
 */
export const recoveredLabel = (input: { readonly workflow: string; readonly results: string }): O.Option<string> => {
  const results = Str.split(",")(input.results)
  if (!A.every(results, (result) => result === "success")) return O.none()
  if (input.workflow === "CI" && A.length(results) === 9) return O.some(nightRedLabel)
  if (input.workflow === "Proofs, every night" && A.length(results) === 7) return O.some(nightlyLabel)
  return O.none()
}

/**
 * A later run may already have opened the issue or added its own failure to it.
 *
 * @category predicates
 */
export const newerNightReported = (input: {
  readonly issue: OpenIssue
  readonly comments: ReadonlyArray<IssueComment>
  readonly label: string
  readonly prefix: string
  readonly id: number
}): boolean => {
  const later = (report: string): boolean => {
    const [line] = Str.split("\n")(report)
    const [sentence, digits] = Str.split(`: ${input.prefix}`)(line)
    const failure =
      input.label === nightRedLabel
        ? sentence === mainFailure
        : Str.startsWith("The nightly ")(sentence) && Str.includes("failed")(sentence)
    return failure && digits !== undefined && /^\d+$/.test(digits) && Number.parseInt(digits, 10) > input.id
  }
  const byActions = (user: OpenIssue["user"]) => O.exists(user, (author) => author.login === "github-actions[bot]")
  return (
    (byActions(input.issue.user) && O.exists(input.issue.body, later)) ||
    A.some(input.comments, (comment) => byActions(comment.user) && later(comment.body))
  )
}
