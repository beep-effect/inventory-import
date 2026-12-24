/**
 * The cases of the baseline of what a check costs, as data: what each runs under `bun`, and the one file the one-file case
 * edits. `check baseline <case>` runs a case and records each run under a label; `check history --summary` reads them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Duration from "effect/Duration"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import type { HostLoad } from "./CheckRecord.schema.ts"
import { RunLabel, RunSubject } from "./CheckRecord.schema.ts"

/**
 * A case of the baseline of what a check costs
 *
 * **Details**
 *
 * A case of the baseline: a warm `bun run check`, `check:changed` after a one-file edit, a push of a code change and
 * of a document change through `ci preflight`, and three single tasks of the CLI package (its types, its promises
 * law, its tests).
 *
 * @see {@link BaselineCase.Encoded} for the input alternatives including `"warm"` and `"changed-one-file"`
 * @category models
 */
// literal-case: typed on the command line (`beep check baseline <case>`)
export const BaselineCase = LiteralKit([
  "warm",
  "changed-one-file",
  "push-code",
  "push-document",
  "types",
  "promises",
  "tests"
]).pipe(
  $I.annotate("BaselineCase", { description: "A case of the baseline of what a check costs" }),
  withStatics((schema) => ({
    /**
     * How long one run of a case takes when this host has recorded none: the estimate the baseline's plan was made with,
     * from the audit's runs on the workstation. A recorded run's time replaces it.
     *
     * @category getters
     */
    caseEstimate: schema.match({
      warm: () => Duration.minutes(5),
      "changed-one-file": () => Duration.minutes(4),
      "push-code": () => Duration.minutes(30),
      "push-document": () => Duration.minutes(30),
      types: () => Duration.minutes(3),
      promises: () => Duration.minutes(1),
      tests: () => Duration.minutes(3)
    })
  }))
)

export type BaselineCase = typeof BaselineCase.Type

export declare namespace BaselineCase {
  /**
   * `BaselineCase` as it is written.
   *
   * @see {@link BaselineCase} for the schema that distinguishes the cases including `"warm"` and `"changed-one-file"`
   * @category models
   */
  export type Encoded = "warm" | "changed-one-file" | "push-code" | "push-document" | "types" | "promises" | "tests"
}

/**
 * The file the one-file case edits: a package nothing else depends on, so the change reaches one package.
 *
 * @category constants
 */
export const baselineFile = "packages/drivers/agent-record-ingest/src/internal/bucket.ts"

/** The words under `bun` before the command `check run` runs. */
const checkRunWords: ReadonlyArray<string> = ["run", "beep", "check", "run", "--"]

/** The words under `bun` that run one CLI task through `check run`, so it is recorded. */
const recordedTask = (words: ReadonlyArray<string>): ReadonlyArray<string> => [
  ...checkRunWords,
  "turbo",
  "run",
  ...words
]

/**
 * The words under `bun` that run a case. A push case is `ci preflight --stage first <ref>`: the hook's own work with
 * no push; with no ref it is the words without one, which the command refuses before it runs anything.
 *
 * @category getters
 */
export const baselineWords = (input: {
  readonly case: BaselineCase
  readonly ref: O.Option<string>
}): ReadonlyArray<string> => {
  const preflight = (): ReadonlyArray<string> => [
    "run",
    "beep",
    "ci",
    "preflight",
    "--stage",
    "first",
    ...O.toArray(input.ref)
  ]
  return BaselineCase.match(input.case, {
    warm: () => ["run", "check"],
    "changed-one-file": () => ["run", "check:changed"],
    "push-code": preflight,
    "push-document": preflight,
    types: () => recordedTask(["check", "--filter=@beep/repo-cli", "--only", "--force"]),
    promises: () => recordedTask(["@beep/repo-cli#promises:check", "--only"]),
    tests: () => recordedTask(["test", "--filter=@beep/repo-cli", "--only", "--force"])
  })
}

/** A count of at least one. */
const Count = S.Int.check(S.isGreaterThanOrEqualTo(1))

/**
 * What check baseline was asked to run
 *
 * **Details**
 *
 * What `check baseline` was asked to run: the case, how many runs one after another, how many copies of each at once,
 * the label every run is recorded under, the commit a push case checks, and the worktrees the copies of a check case
 * run in.
 *
 * @see {@link BaselineRequest.Encoded} for fields such as `case` and `runs`
 * @category models
 */
export class BaselineRequest extends S.Opaque<BaselineRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    case: BaselineCase.pipe(S.annotateKey({ description: "The case" })),
    runs: Count.pipe(S.annotateKey({ description: "Runs, one after another" })),
    atOnce: Count.pipe(S.annotateKey({ description: "Copies of each run started at once" })),
    label: RunLabel.pipe(S.annotateKey({ description: "The label every run is recorded under" })),
    ref: S.String.pipe(S.annotateKey({ description: "The commit a push case checks" }), S.OptionFromOptionalKey),
    worktrees: S.Array(S.String).pipe(
      S.annotateKey({ description: "The worktrees the copies of a check case run in; none: this one" })
    )
  }).pipe($I.annotate("BaselineRequest", { description: "What check baseline was asked to run" }))
) {
  static readonly decodeEffect = S.decodeEffect(BaselineRequest)
}

export declare namespace BaselineRequest {
  /**
   * `BaselineRequest` as it is written.
   *
   * @see {@link BaselineRequest} for the schema that checks fields such as `case` and `runs`
   * @category models
   */
  export interface Encoded {
    readonly case: BaselineCase.Encoded
    readonly runs: number
    readonly atOnce: number
    readonly label: string
    readonly ref?: string
    readonly worktrees: ReadonlyArray<string>
  }
}

/**
 * One child check baseline starts
 *
 * **Details**
 *
 * One child `check baseline` starts: its round (the copies of a round start at once, the rounds one after another),
 * its copy, whether it is the warm-up, the words under `bun`, the folder it runs in, its label, and the line it appends
 * to the one-file case's file, which is put back after it.
 *
 * @see {@link BaselineChild.Encoded} for fields such as `round` and `copy`
 * @category models
 */
export class BaselineChild extends S.Opaque<BaselineChild, { readonly brand: unique symbol }>()(
  S.Struct({
    round: Count.pipe(S.annotateKey({ description: "The round, from 1" })),
    copy: Count.pipe(S.annotateKey({ description: "The copy in its round, from 1" })),
    warmup: S.Boolean.pipe(S.annotateKey({ description: "Whether it is the warm-up, which the summary leaves out" })),
    words: S.Array(S.String).pipe(S.annotateKey({ description: "The words under bun" })),
    cwd: S.String.pipe(S.annotateKey({ description: "The folder it runs in" })),
    label: RunLabel.pipe(S.annotateKey({ description: "The label it is recorded under" })),
    edit: S.String.pipe(
      S.annotateKey({ description: "The line appended to the one-file case's file while it runs" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("BaselineChild", { description: "One child check baseline starts" }))
) {}

export declare namespace BaselineChild {
  /**
   * `BaselineChild` as it is written.
   *
   * @see {@link BaselineChild} for the schema that checks fields such as `round` and `copy`
   * @category models
   */
  export interface Encoded {
    readonly round: number
    readonly copy: number
    readonly warmup: boolean
    readonly words: ReadonlyArray<string>
    readonly cwd: string
    readonly label: string
    readonly edit?: string
  }
}

/** Whether a case pushes: it runs `ci preflight`, which clones a checkout of its own. */
const pushes = (kind: BaselineCase): boolean => kind === "push-code" || kind === "push-document"

/** A push case's refusal: it needs `--ref`, and takes no worktrees. */
const pushRefusal = (request: BaselineRequest): O.Option<string> => {
  if (O.isNone(request.ref))
    return O.some(`${request.case} needs --ref <commit>: the commit ci preflight checks, which is never pushed.`)
  if (A.isReadonlyArrayNonEmpty(request.worktrees))
    return O.some(
      `${request.case} runs every copy from this worktree, since each preflight clones its own; leave out --worktrees.`
    )
  return O.none()
}

/** A check case's refusal of its flags: no `--ref`, and a warm label short enough for its warm-up's. */
const flagRefusal = (request: BaselineRequest): O.Option<string> => {
  if (O.isSome(request.ref)) return O.some(`--ref is for push-code and push-document; ${request.case} takes none.`)
  // The warm-up round's label is the label and `-warmup`, which must still be a label of at most 64.
  if (request.case === "warm" && request.label.length > 57)
    return O.some(
      `--label ${request.label} is too long for warm, whose warm-up adds -warmup; give at most 57 characters.`
    )
  return O.none()
}

/** A check case's refusal of its copies: as many worktrees as copies at once. */
const copiesRefusal = (request: BaselineRequest): O.Option<string> => {
  const given = request.worktrees.length
  if (request.atOnce > 1 && given !== request.atOnce)
    return O.some(
      `--at-once ${request.atOnce} for ${request.case} needs as many worktrees, one a copy; --worktrees gave ${given}.`
    )
  if (request.atOnce === 1 && given > 1)
    return O.some(`--worktrees gave ${given} worktrees for one copy at a time; give one, or --at-once ${given}.`)
  return O.none()
}

/** A check case's refusal of its worktrees: each clean, and at `origin/main` for the one-file case. */
const worktreeRefusal = (input: {
  readonly request: BaselineRequest
  readonly dirty: ReadonlyArray<string>
  readonly offMain: ReadonlyArray<string>
}): O.Option<string> => {
  if (A.isReadonlyArrayNonEmpty(input.dirty))
    return O.some(
      `${A.join(input.dirty, ", ")} ${input.dirty.length === 1 ? "has" : "have"} changes (git status --porcelain); a baseline runs on a clean worktree.`
    )
  if (input.request.case === "changed-one-file" && A.isReadonlyArrayNonEmpty(input.offMain))
    return O.some(
      `changed-one-file counts a one-file change from origin/main, and the HEAD of ${A.join(input.offMain, ", ")} is not origin/main.`
    )
  return O.none()
}

/**
 * Why check baseline will not run a request, in one sentence; none when it may
 *
 * **Details**
 *
 * `dirty` names the worktrees with changes, `offMain` those whose HEAD is not `origin/main`; the command reads both
 * from git. A push case needs `--ref`, which no other case takes; it runs every copy from this worktree, since each
 * preflight clones its own; a check case needs as many worktrees as copies at once, each clean; the one-file case
 * counts its change from `origin/main`, so each of its worktrees must stand there.
 *
 * @category getters
 */
export const baselineRefusal = (input: {
  readonly request: BaselineRequest
  readonly dirty: ReadonlyArray<string>
  readonly offMain: ReadonlyArray<string>
}): O.Option<string> =>
  pushes(input.request.case)
    ? pushRefusal(input.request)
    : flagRefusal(input.request).pipe(
        O.orElse(() => copiesRefusal(input.request)),
        O.orElse(() => worktreeRefusal(input))
      )

/**
 * The children a request starts, round by round: the copies of a round start at once, the rounds one after another. A
 * warm case first runs one warm-up round, labelled `<label>-warmup`; each round of the one-file case appends its own
 * line to the file it edits.
 *
 * @category constructors
 */
export const baselineRounds = (input: {
  readonly request: BaselineRequest
  readonly here: string
}): ReadonlyArray<ReadonlyArray<BaselineChild>> => {
  const { request } = input
  const folders = A.isReadonlyArrayNonEmpty(request.worktrees)
    ? request.worktrees
    : A.makeBy(request.atOnce, () => input.here)
  const words = baselineWords({ case: request.case, ref: request.ref })
  const warmups = request.case === "warm" ? 1 : 0
  return A.makeBy(request.runs + warmups, (index) =>
    A.map(folders, (cwd, copy) =>
      BaselineChild.make({
        round: index + 1,
        copy: copy + 1,
        warmup: index < warmups,
        words,
        cwd,
        label: index < warmups ? RunLabel.make(`${request.label}-warmup`) : request.label,
        edit: request.case === "changed-one-file" ? O.some(`// baseline ${index + 1}`) : O.none()
      })
    )
  )
}

/**
 * Whether a recorded run is one of a case: a warm check is the loop tier, the one-file case `check changed`, a push
 * case a push by `ci preflight`, a single task its `check run` words.
 *
 * @category predicates
 */
export const caseRecords = (input: { readonly case: BaselineCase; readonly subject: RunSubject }): boolean => {
  const { subject } = input
  return BaselineCase.match(input.case, {
    warm: () => RunSubject.guards.Tier(subject) && subject.tier === "loop",
    "changed-one-file": () => RunSubject.guards.Changed(subject),
    "push-code": () => RunSubject.guards.Push(subject) && subject.via === "Preflight",
    "push-document": () => RunSubject.guards.Push(subject) && subject.via === "Preflight",
    types: () => taskRecords({ case: "types", subject }),
    promises: () => taskRecords({ case: "promises", subject }),
    tests: () => taskRecords({ case: "tests", subject })
  })
}

/** Whether a recorded `check run` ran a single-task case's words. */
const taskRecords = (input: { readonly case: BaselineCase; readonly subject: RunSubject }): boolean =>
  RunSubject.guards.Command(input.subject) &&
  A.join(input.subject.words, " ") ===
    A.join(A.drop(baselineWords({ case: input.case, ref: O.none() }), checkRunWords.length), " ")

/**
 * What a dry run of check baseline prints: each child it would start, round by round, then how long one run takes
 * and how long all of them take, with where the time comes from. It starts nothing.
 *
 * @category formatting
 */
export const baselineDryLines = (input: {
  readonly request: BaselineRequest
  readonly rounds: ReadonlyArray<ReadonlyArray<BaselineChild>>
  readonly each: Duration.Duration
  readonly from: string
}): ReadonlyArray<string> => {
  const { request, rounds } = input
  const children = A.flatten(rounds)
  const head = `check baseline ${request.case}, labelled ${request.label}: ${rounds.length} ${rounds.length === 1 ? "round" : "rounds"} one after another, ${request.atOnce} ${request.atOnce === 1 ? "run" : "runs at once"} in each. Nothing is started (--dry).`
  const lines = A.map(
    children,
    (child) =>
      `  round ${child.round}${request.atOnce > 1 ? `, copy ${child.copy}` : ""}${child.warmup ? " (warm-up)" : ""}: bun ${A.join(child.words, " ")} in ${child.cwd}, label ${child.label}${O.match(child.edit, { onNone: () => "", onSome: (line) => `, appending "${line}" to ${baselineFile} and putting its bytes back` })}`
  )
  const all = Duration.times(input.each, rounds.length)
  return [
    head,
    ...lines,
    `Each round takes about ${Duration.format(input.each)} (${input.from}), so about ${Duration.format(all)} in all, longer when its copies share the host.`
  ]
}

/**
 * The host's load before a round, as check baseline prints it: "host: load 3.1 on 64 CPUs, 81.0 GiB available, 16.0
 * GiB swap in use".
 *
 * @category formatting
 */
export const hostLine = (load: O.Option<HostLoad>): string =>
  O.match(load, {
    onNone: () => "host: its load could not be read",
    onSome: (host) =>
      `host: load ${host.load1} on ${host.cpus} CPUs, ${ByteSize.format(host.available, { precision: 1 })} available, ${ByteSize.format(host.swapUsed, { precision: 1 })} swap in use`
  })
