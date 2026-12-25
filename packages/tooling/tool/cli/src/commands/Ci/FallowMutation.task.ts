/**
 * The nightly's mutation testing of one group of source files: what its saved results may be reused for, and the run
 * itself, which answers as many edits as its time allows and says how many are left.
 *
 * **Details**
 *
 * decision: fallows-catalog-sample-is-split-at-its-present-size
 *
 * Fallow keeps each edit's answer with a key of its own: the edited file, the test files that reach it and what those
 * import inside the package, and the resolved lockfile. It does not see what lies outside the package's folder (the
 * sources of the workspaces it depends on, the shared test configuration, a patch) nor a file read as text. The name
 * the results are saved under holds those, so a night restores only answers given over the same ones.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { CheckFailed } from "../../Cli.errors.ts"
import { RepoError } from "../../Cli.errors.ts"
import { Repo, ToolCleanup, readRepoTexts } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { gitListed } from "../Alchemy/AlchemyCheck.check.ts"
import { workspacePackages } from "../Check/CheckChange.task.ts"
import type { ProfilePackage } from "../Check/CheckProfile.schema.ts"
import { RunnerLine } from "./Ci.schema.ts"
import type { FallowGroup } from "./FallowGroup.schema.ts"
import { fallowGroups } from "./FallowGroups.data.ts"
import { Runner } from "./Runner.service.ts"

/**
 * The seconds Fallow may take, from its start: its plan, the suite's first run, the edits and their second tries. It
 * starts no edit after them, and finishes the ones it has started.
 *
 * @category constants
 */
export const mutationSeconds = 160

/**
 * How long the command may take before it is stopped, so its job still ends within five minutes: an edit it is on when
 * its time is up can take long to finish.
 *
 * @category constants
 */
export const mutationStop = Duration.seconds(195)

/** How long a stopped command may take to end before it is killed. */
const stopGrace = Duration.seconds(10)

/** What decides an edit's answer beside the sources: only the "fast" project, never the proofs, and its own tests. */
const mutationOptions = ["--runner-project", "fast", "--reach-selection", "on"]

/**
 * What every group's answers depend on outside its package and the workspaces that one depends on: the versions of node
 * and bun, how bun installs, the patches and packed libraries, and the shared configuration of Fallow, TypeScript and
 * vitest.
 */
const sharedInputs = [
  ".bun-version",
  ".fallowrc.jsonc",
  ".tool-versions",
  "bunfig.toml",
  "packages/patches",
  "tsconfig.base.json",
  "vendor",
  "vitest.shared.ts"
]

class ResolvedLock extends S.Opaque<ResolvedLock, { readonly brand: unique symbol }>()(
  S.Struct({
    packages: S.Record(S.String, S.Array(S.Unknown)).pipe(
      S.annotateKey({ description: "Each installed package by its place, its name and version first" })
    ),
    overrides: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "The versions the root puts in place of others" }),
      S.OptionFromOptionalKey
    ),
    patchedDependencies: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "The patch file of each patched package" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("ResolvedLock", { description: "The versions a bun lockfile resolves" }))
) {}

const encodeLock = S.encodeEffect(S.fromJsonString(ResolvedLock))

/** Whether a lockfile entry is a workspace of this repository, whose sources the key holds instead. */
const isWorkspaceEntry = (entry: ReadonlyArray<unknown>): boolean =>
  A.head(entry).pipe(O.filter(P.isString), O.exists(Str.includes("@workspace:")))

/** The lockfile's resolved versions as text, without the ranges the manifests ask for or the workspaces' own versions. */
const resolvedVersions = Effect.fn("Ci.resolvedVersions")(function* (): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const text = yield* repo.text(repo.join(repo.root, "bun.lock"))
  const lock = yield* decodeJsonc(ResolvedLock)("bun.lock", text)
  const installed = R.filter(lock.packages, (entry) => !isWorkspaceEntry(entry))
  return yield* encodeLock(ResolvedLock.make(Struct.assign(lock, { packages: installed }))).pipe(
    Effect.mapError((cause) =>
      RepoError.make({ path: "bun.lock", message: `The resolved versions could not be written: ${cause.message}` })
    )
  )
})

/** The folders of the workspaces a package's code can reach: its own and those every dependency listed leads to. */
const reachedFolders = (input: {
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly root: string
}): ReadonlyArray<string> => {
  const { packages, root } = input
  const grow = (reached: ReadonlyArray<ProfilePackage>): ReadonlyArray<ProfilePackage> => {
    const wanted = A.flatMap(reached, (pkg) => pkg.dependencies)
    const next = A.filter(packages, (pkg) => A.contains(reached, pkg) || A.contains(wanted, pkg.name))
    return next.length === reached.length ? reached : grow(next)
  }
  return A.map(grow(A.filter(packages, (pkg) => pkg.dir === root)), (pkg) => pkg.dir)
}

/** A file of the repository with its text. */
interface SourceText {
  readonly file: string
  readonly text: string
}

/** An import of a file as text, by a path from the importing file. */
const rawImport = /["'](\.[^"'?*]+)\?raw["']/g

/**
 * The files that code imports as text (an import whose name ends in `?raw`), from the repository's root: Fallow follows
 * no such import, so an answer would outlive a change to one.
 */
const filesReadAsText = (texts: ReadonlyArray<SourceText>): Effect.Effect<ReadonlyArray<string>, never, Repo> =>
  Effect.map(Repo, (repo) =>
    A.dedupe(
      A.flatMap(texts, ({ file, text }) =>
        A.map(A.fromIterable(Str.matchAll(rawImport)(text)), ([, target = ""]) =>
          repo.normalize(repo.join(repo.dirname(file), target))
        )
      )
    )
  )

/**
 * Reads the key cannot follow: a file through node or Effect's file system, a path from the module's own address, a
 * glob of modules, an import whose name is computed, and a file imported as text by anything but a relative path.
 */
const unfollowedRead =
  /\bimport\.meta\.|["']node:fs|["']effect\/FileSystem["']|(?<![.\w])import\(\s*[^"'\s)]|["'][^."'*][^"'*]*\?raw["']/

/** The files among `texts` that may read another file in a way the key cannot follow. */
const unfollowedReaders = (texts: ReadonlyArray<SourceText>): ReadonlyArray<string> =>
  A.map(
    A.filter(texts, ({ text }) => unfollowedRead.test(text)),
    ({ file }) => file
  )

/** Whether a file is code the "fast" project can load: no declaration, and no test of another project. */
const isFastCode = (file: string): boolean =>
  /\.tsx?$/.test(file) && !/\.d\.ts$|\.(?:prove|verify|explore)\.test\.tsx?$/.test(file)

/** The text of each file of a package that the "fast" project can load. */
const packageTexts = Effect.fn("Ci.packageTexts")(function* (
  root: string
): Effect.fn.Return<ReadonlyArray<SourceText>, RepoError, Repo> {
  const files = yield* gitListed(["--", `${root}/src`, `${root}/test`])
  return yield* readRepoTexts(A.filter(files, isFastCode))
})

const groupNamed = (id: string): Effect.Effect<FallowGroup, RepoError> =>
  A.findFirst(fallowGroups, (group) => group.id === id).pipe(
    Effect.fromOption,
    Effect.mapError(() => RepoError.make({ path: "FallowGroups.data.ts", message: `No mutation group is named ${id}` }))
  )

/** Git's id of each file the group's answers depend on that Fallow's own keys leave out, one file a line. */
const unseenInputs = Effect.fn("Ci.unseenInputs")(function* (input: {
  readonly root: string
  readonly texts: ReadonlyArray<SourceText>
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const { root, texts } = input
  const packages = yield* workspacePackages()
  const ownCode = A.flatMap(["src", "test"], (folder) =>
    A.map(["ts", "tsx"], (extension) => `:(exclude,glob)${root}/${folder}/**/*.${extension}`)
  )
  const folders = [...sharedInputs, ...reachedFolders({ packages, root })]
  const around = yield* gitListed(["--stage", "--", ...folders, ...ownCode])
  const read = yield* filesReadAsText(texts)
  // Git lists every file when it is given no path.
  const raw = A.isReadonlyArrayNonEmpty(read)
    ? yield* gitListed(["--stage", "--", ...A.map(read, (file) => `:(literal)${file}`)])
    : A.empty<string>()
  return A.appendAll(around, raw)
})

/**
 * `ci fallow-group <id>`: the group's folder, the name its results are saved under and the name earlier ones are
 * restored by, as the step's `root`, `key` and `restore`. `restore` is empty, so nothing is reused, while a file of the
 * package may read another in a way the key cannot follow.
 *
 * @category programs
 */
export const fallowGroupStep = Effect.fn("Ci.fallowGroup")(function* (
  id: string
): Effect.fn.Return<void, RepoError, Repo | Runner> {
  const repo = yield* Repo
  const runner = yield* Runner
  const group = yield* groupNamed(id)
  const texts = yield* packageTexts(group.root)
  const unfollowed = unfollowedReaders(texts)
  const versions = yield* resolvedVersions()
  const inputs = yield* unseenInputs({ root: group.root, texts })
  const held = A.join([...mutationOptions, versions, ...inputs, "unfollowed", ...unfollowed], "\n")
  const digest = yield* repo.sha256(new TextEncoder().encode(held))
  const key = `fallow-mutation-${group.id}-${digest}`
  const reuses = A.isReadonlyArrayEmpty(unfollowed)
  if (!reuses) {
    yield* Console.log(
      `${group.id}: WARN  no saved answer is reused: ${A.join(unfollowed, ", ")} may read a file its key does not hold. Import the file as text (?raw), or read it outside the "fast" tests`
    )
  }
  yield* runner.output([
    RunnerLine.cases.Plain.make({ name: "root", value: group.root }),
    RunnerLine.cases.Plain.make({ name: "key", value: key }),
    RunnerLine.cases.Plain.make({ name: "restore", value: reuses ? `${key}-` : "" })
  ])
})

class MutationCounts extends S.Opaque<MutationCounts, { readonly brand: unique symbol }>()(
  S.Struct({
    total: S.Int.pipe(S.annotateKey({ description: "How many edits Fallow would make in the group's files" })),
    killed: S.Int.pipe(S.annotateKey({ description: "Edits a test failed on" })),
    timeout: S.Int.pipe(S.annotateKey({ description: "Edits that made the tests run out of time" })),
    survived: S.Int.pipe(S.annotateKey({ description: "Edits every test passed on" })),
    no_coverage: S.Int.pipe(S.annotateKey({ description: "Edits no test runs" })),
    pending: S.Int.pipe(S.annotateKey({ description: "Edits the run did not reach" })),
    flaky: S.Int.pipe(S.annotateKey({ description: "Edits two runs disagreed on" })),
    runtime_error: S.Int.pipe(S.annotateKey({ description: "Edits the test runner itself failed on" })),
    pruned: S.Int.pipe(S.annotateKey({ description: "Edits a rule of Fallow left out" }))
  }).pipe($I.annotate("MutationCounts", { description: "A mutation run's edits, counted by their answer" }))
) {}

// literal-case: fallow writes its completion status in lowercase.
const MutationStatus = LiteralKit(["complete", "partial"]).pipe(
  $I.annotate("MutationStatus", { description: "Whether a mutation run reached every edit" })
)

class MutationReport extends S.Opaque<MutationReport, { readonly brand: unique symbol }>()(
  S.Struct({
    completion: S.Struct({
      status: S.String.pipe(S.annotateKey({ description: "complete, or partial" })),
      reasons: S.Array(S.String).pipe(S.annotateKey({ description: "Why the run is partial, such as time-budget" }))
    }).pipe(S.annotateKey({ description: "Whether every edit has an answer" })),
    summary: S.Struct({
      counts: MutationCounts.pipe(S.annotateKey({ description: "The edits by their answer" }))
    }).pipe(S.annotateKey({ description: "The run in numbers" })),
    unmatched_paths: S.Array(S.String).pipe(
      S.annotateKey({ description: "The files asked for that are no source file" })
    )
  }).pipe($I.annotate("MutationReport", { description: "What Fallow's mutation report says of its own run" }))
) {}

const named = S.String.pipe(S.annotateKey({ description: "The group's name" }))
const counted = MutationCounts.pipe(S.annotateKey({ description: "The group's edits by their answer" }))

const MutationFinding = S.TaggedUnion({
  Complete: { group: named, counts: counted },
  Unfinished: {
    group: named,
    counts: counted,
    reasons: S.Array(S.String).pipe(S.annotateKey({ description: "Fallow's reasons" }))
  },
  Unmatched: {
    group: named,
    files: S.Array(S.String).pipe(S.annotateKey({ description: "The files of the group Fallow did not find" }))
  },
  Stopped: { group: named },
  Failed: {
    group: named,
    code: S.Int.pipe(S.annotateKey({ description: "The exit code Fallow ended with" })),
    why: S.String.pipe(S.annotateKey({ description: "What it said" }))
  }
}).pipe(
  $I.annotate("MutationFinding", { description: "How a group's mutation run ended, with what it left unanswered" })
)
type MutationFinding = typeof MutationFinding.Type

/** How many edits have an answer. */
const answered = (held: MutationCounts): number =>
  held.total - held.pending - held.flaky - held.runtime_error - held.pruned

/** The edits a run dealt with, in words: those with an answer, and those it reached and got none for. */
const answersOf = (held: MutationCounts): string =>
  A.join(
    [
      `${held.killed + held.timeout} caught`,
      `${held.survived} no test noticed`,
      `${held.no_coverage} no test runs`,
      ...(held.flaky > 0 ? [`${held.flaky} undecided, since two runs disagreed`] : []),
      ...(held.runtime_error > 0 ? [`${held.runtime_error} the test runner failed on`] : []),
      ...(held.pruned > 0 ? [`${held.pruned} left out by a rule`] : [])
    ],
    ", "
  )

const mutationSentence: (finding: MutationFinding) => Line = MutationFinding.match({
  Complete: ({ group, counts }) =>
    out(
      answered(counts) === counts.total
        ? `${group}: complete. Each of its ${counts.total} edits has an answer: ${answersOf(counts)}`
        : `${group}: complete. ${answered(counts)} of its ${counts.total} edits have an answer: ${answersOf(counts)}`
    ),
  Unfinished: (finding) =>
    out(
      `${finding.group}: UNFINISHED (${A.join(finding.reasons, ", ")}). ${answered(finding.counts)} of its ${finding.counts.total} edits have an answer (${answersOf(finding.counts)}) and ${finding.counts.pending} wait for a later night`
    ),
  Unmatched: (finding) =>
    err(
      `${finding.group}: Fallow found no source file for ${A.join(finding.files, ", ")}. Correct the group in FallowGroups.data.ts`
    ),
  Stopped: (finding) =>
    err(
      `${finding.group}: UNFINISHED. The command was stopped after ${Duration.toSeconds(mutationStop)} s, before it wrote its report: none of this run's answers is counted or saved`
    ),
  Failed: (finding) =>
    err(
      `${finding.group}: UNFINISHED. Fallow ended with exit code ${finding.code}, so none of this run's answers is counted or saved: ${finding.why}`
    )
})

/** What a report says of the group's run. */
const reportFindings = (input: {
  readonly group: string
  readonly report: MutationReport
}): ReadonlyArray<MutationFinding> => {
  const { completion, summary, unmatched_paths: files } = input.report
  const ended =
    MutationStatus.is.complete(completion.status) && summary.counts.pending === 0
      ? MutationFinding.cases.Complete.make({ group: input.group, counts: summary.counts })
      : MutationFinding.cases.Unfinished.make({
          group: input.group,
          counts: summary.counts,
          reasons: completion.reasons
        })
  return A.isReadonlyArrayNonEmpty(files)
    ? [ended, MutationFinding.cases.Unmatched.make({ group: input.group, files })]
    : [ended]
}

/** What a run that ended by itself says: its report's findings, or why there is no report to read. */
const endedFindings = Effect.fn("Ci.mutationEnded")(function* (input: {
  readonly group: string
  readonly answer: { readonly code: number; readonly stdout: string; readonly stderr: string }
  readonly file: string
}): Effect.fn.Return<ReadonlyArray<MutationFinding>, RepoError, Repo> {
  const { answer, file } = input
  const repo = yield* Repo
  const written = yield* repo.exists(file)
  if (answer.code !== 0 || !written) {
    const why = Str.trim(`${answer.stderr}\n${answer.stdout}`)
    return A.of(MutationFinding.cases.Failed.make({ group: input.group, code: answer.code, why }))
  }
  const report = yield* repo.json(MutationReport)(file)
  return reportFindings({ group: input.group, report })
})

/**
 * What a run that was stopped says. Fallow writes its report on being told to end, and keeps the answers it had, so
 * those count and are saved; a run that had to be killed leaves no report.
 */
const stoppedFindings = Effect.fn("Ci.mutationStopped")(function* (input: {
  readonly group: string
  readonly file: string
}): Effect.fn.Return<ReadonlyArray<MutationFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const written = yield* repo.exists(input.file)
  if (!written) return A.of(MutationFinding.cases.Stopped.make({ group: input.group }))
  const report = yield* repo.json(MutationReport)(input.file)
  return reportFindings({ group: input.group, report })
})

/**
 * `ci fallow-mutation <id> <report>`: mutates the group's files for as long as its time allows, writes Fallow's report
 * to a file and says, in the log and the run's summary, how many edits have an answer and how many wait. Fails when the
 * command left no report, ended with an error, or did not find a file of the group.
 *
 * @category programs
 */
export const fallowMutationStep = Effect.fn("Ci.fallowMutation")(function* (input: {
  readonly id: string
  readonly report: string
}): Effect.fn.Return<number, RepoError | CheckFailed, Repo | Runner> {
  const repo = yield* Repo
  const runner = yield* Runner
  const { files, id, root } = yield* groupNamed(input.id)
  const file = repo.resolve(input.report)
  // A report an earlier run left would be read as this one's.
  yield* repo.remove(file)
  const answer = yield* repo
    .run("bunx", [
      "fallow",
      "mutation",
      "--root",
      root,
      ...mutationOptions,
      "--time-budget",
      `${mutationSeconds}s`,
      "--format",
      "json",
      "--quiet",
      "--output-file",
      file,
      ...files
    ])
    .pipe(Effect.provideService(ToolCleanup, { forceKillAfter: stopGrace }), Effect.timeoutOption(mutationStop))
  const findings = yield* O.match(answer, {
    onNone: () => stoppedFindings({ group: id, file }),
    onSome: (ended) => endedFindings({ group: id, answer: ended, file })
  })
  yield* runner.summary(
    A.join(
      A.map(findings, (finding) => `- ${mutationSentence(finding).text}\n`),
      ""
    )
  )
  return yield* emit(mutationSentence)(findings)
})
