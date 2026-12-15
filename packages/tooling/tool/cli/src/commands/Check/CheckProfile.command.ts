/**
 * Determines whether a job should run for changes since a base revision. The command prints a reason, then
 * `documents` and `run` booleans for GitHub Actions. An unreadable change selects the job and explains why.
 * A command error fails the workflow.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { decodeJsonc, readLine } from "../../Text.schema.ts"
import {
  TurboGlob,
  TurboInput,
  TurboInputText,
  TurboTask,
  TurboTaskKey,
  lawPackage,
  lawsOf
} from "../../Turbo.schema.ts"
import { $I } from "../../internal/identity.ts"
import { changedSince, gitBlob, lockAt, packagesAt, workspacePackages } from "./CheckChange.task.ts"
import type { ChangeProfile, ProfileJob } from "./CheckProfile.schema.ts"
import {
  ChangeRead,
  LockReach,
  ProfilePackage,
  TaskRead,
  documentsOnly,
  lockfile,
  profileOfRead,
  unionPackages
} from "./CheckProfile.schema.ts"
import { lockReach } from "./LockReach.rules.ts"

const ProfileInputCases = S.TaggedUnion({
  Glob: { input: S.toType(TurboInputText) },
  Jit: { globs: TurboInputText.pipe(S.toType, S.Array) }
})

/** A task input names a glob or waits for generated files that match one or more globs. */
const ProfileTaskInput = S.Union([
  TurboInputText.pipe(
    S.decodeTo(ProfileInputCases.cases.Glob, {
      decode: SchemaGetter.transform((input) => ProfileInputCases.cases.Glob.make({ input })),
      encode: SchemaGetter.transform(({ input }) => input)
    })
  ),
  // literal-case: Turbo reads the input hashing mode as "jit" in turbo.json.
  S.Struct({ mode: S.Literal("jit"), globs: S.Array(TurboInputText) }).pipe(
    S.decodeTo(ProfileInputCases.cases.Jit, {
      decode: SchemaGetter.transform(({ globs }) => ProfileInputCases.cases.Jit.make({ globs })),
      encode: SchemaGetter.transform(({ globs }) => ({ mode: "jit" as const, globs }))
    })
  )
]).pipe(S.toTaggedUnion("_tag"))

/** The tasks of a `turbo.json` and the inputs each names. */
class TurboInputs extends S.Opaque<TurboInputs, { readonly brand: unique symbol }>()(
  S.Struct({
    tasks: S.Record(
      S.String,
      S.Struct({
        inputs: S.Array(ProfileTaskInput).pipe(
          S.annotateKey({ description: "The globs whose files the task's hash is taken from" }),
          S.withDecodingDefaultKey(Effect.succeed([]))
        )
      })
    ).pipe(
      S.annotateKey({ description: "The tasks, a root task as //#name, a package's as name#task" }),
      S.withDecodingDefaultKey(Effect.succeed({}))
    )
  }).pipe($I.annotate("TurboInputs", { description: "The inputs each task of a turbo.json names" }))
) {}

/** An input a task reads from the repository's root, and the task. */
type RootInput = { readonly task: TurboTask; readonly glob: string }

/** The inputs a `turbo.json` names from the repository's root, each with the task that names it. */
const rootInputs = (turbo: TurboInputs): ReadonlyArray<RootInput> =>
  A.flatMap(R.toEntries(turbo.tasks), ([key, { inputs }]) =>
    A.flatMap(O.toArray(TurboTaskKey.decodeOption(key)), (task) =>
      A.flatMap(
        A.flatMap(
          inputs,
          ProfileTaskInput.match({
            Glob: ({ input }) => A.of(input),
            Jit: ({ globs }) => globs
          })
        ),
        (input) =>
          TurboInput.guards.Reads(input) && TurboGlob.guards.FromRoot(input.files)
            ? A.of<RootInput>({ task, glob: input.files.glob })
            : A.empty<RootInput>()
      )
    )
  )

/** Every input a package task reads from outside its workspace, from the root's `turbo.json` and each workspace's. */
const taskReadsOf = Effect.fn("Check.profile.taskReads")(function* (): Effect.fn.Return<
  ReadonlyArray<TaskRead>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const read = Effect.fnUntraced(function* (file: string): Effect.fn.Return<TurboInputs, RepoError> {
    if (!(yield* repo.exists(file))) return TurboInputs.make({ tasks: {} })
    const text = yield* repo.text(file)
    return yield* decodeJsonc(TurboInputs)(repo.relative(file, repo.root), text)
  })
  const rootTurbo = yield* read(repo.join(repo.root, "turbo.json"))
  const root = rootInputs(rootTurbo)
  // The root's laws (`//#name`) run on every change, so their inputs decide nothing; `name#task` is one workspace's.
  const nameOfTask = TurboTask.match({
    Root: ({ name }) => name,
    InPackage: ({ task }) => task,
    Every: ({ task }) => task
  })
  const shared = A.flatMap(root, ({ task, glob }) =>
    TurboTask.match(task, {
      Root: () => A.empty<TaskRead>(),
      InPackage: ({ package: reader, task: taskName }) =>
        A.of<TaskRead>(
          TaskRead.cases.One.make({ reader, glob, task: S.decodeUnknownOption(S.NonEmptyString)(taskName) })
        ),
      Every: ({ task: name }) =>
        A.of<TaskRead>(TaskRead.cases.Every.make({ glob, task: S.decodeUnknownOption(S.NonEmptyString)(name) }))
    })
  )
  const workspaces = yield* repo.workspaces
  const own = yield* Effect.forEach(
    workspaces,
    Effect.fnUntraced(function* ({ dir, manifest }): Effect.fn.Return<ReadonlyArray<TaskRead>, RepoError> {
      const turbo = yield* read(repo.join(dir, "turbo.json"))
      // Tooling-package laws also run on documentation-only changes.
      const laws = O.contains(manifest.name, lawPackage)
        ? lawsOf({ root: R.keys(rootTurbo.tasks), own: R.keys(turbo.tasks) })
        : A.empty<string>()
      const inputs = A.filter(
        rootInputs(turbo),
        ({ task }) => !(TurboTask.guards.Every(task) && A.contains(laws, task.task))
      )
      return A.flatMap(O.toArray(manifest.name), (reader) =>
        A.map(inputs, ({ task, glob }): TaskRead =>
          TaskRead.cases.One.make({ reader, glob, task: S.decodeUnknownOption(S.NonEmptyString)(nameOfTask(task)) })
        )
      )
    }),
    { concurrency: 1 }
  )
  return [...shared, ...A.flatten(own)]
})

/**
 * Every workspace and every input a task reads from outside its own, as the profile takes them.
 *
 * @category programs
 */
export const profileFacts = Effect.fn("Check.profile.facts")(function* (): Effect.fn.Return<
  { readonly packages: ReadonlyArray<ProfilePackage>; readonly taskReads: ReadonlyArray<TaskRead> },
  RepoError,
  Repo
> {
  const packages = yield* workspacePackages()
  const taskReads = yield* taskReadsOf()
  return { packages, taskReads }
})

/**
 * Reads the change since `base` once, from git, the manifests and every `turbo.json`: a part that cannot be read gives
 * `Unread` with the reason, which runs every job.
 *
 * @category programs
 */
export const readChange = Effect.fn("Check.profile.readChange")(function* (
  base: string
): Effect.fn.Return<ChangeRead, never, Repo> {
  const repo = yield* Repo
  /** A git command's output, or none when git could not be run or refused. */
  const git = (args: ReadonlyArray<string>) =>
    repo
      .run("git", args)
      .pipe(
        Effect.option,
        Effect.map(O.filter((answer) => answer.code === 0)),
        Effect.map(O.map((answer) => answer.stdout))
      )
  const merge = yield* git(["merge-base", "HEAD", base])
  const line = yield* merge.pipe(O.map(readLine), Effect.transposeOption)
  const from = O.filter(line, Str.isNonEmpty)
  if (O.isNone(from)) return ChangeRead.cases.Unread.make({ why: `HEAD has no merge base with ${base}` })
  const changed = yield* changedSince(from.value).pipe(Effect.option)
  if (O.isNone(changed)) return ChangeRead.cases.Unread.make({ why: "git could not list the changed files" })
  const facts = yield* profileFacts().pipe(Effect.result)
  if (Result.isFailure(facts))
    return ChangeRead.cases.Unread.make({
      why: `${facts.failure.path} could not be read (${facts.failure.message})`
    })
  // The base's workspaces too: a branch is judged by `main`'s graph as well as its own, never by its own alone.
  const blobText = (blob: string) => gitBlob(blob).pipe(Effect.provideService(Repo, repo))
  const based = yield* packagesAt({ rev: from.value, blobText }).pipe(Effect.result)
  if (Result.isFailure(based))
    return ChangeRead.cases.Unread.make({
      why: `the workspaces of ${Str.slice(0, 8)(from.value)} could not be read (${based.failure.message})`
    })
  const lock = A.contains(changed.value, lockfile) ? yield* lockSince(from.value) : LockReach.cases.NotRead.make({})
  return ChangeRead.cases.Read.make({
    base: from.value,
    packages: unionPackages(facts.success.packages, based.success),
    taskReads: facts.success.taskReads,
    changedFiles: changed.value,
    lock
  })
})

/** What the working tree's lockfile reaches against the one at a commit; every job when a side cannot be read. */
const lockSince = Effect.fn("Check.profile.lockSince")(function* (
  base: string
): Effect.fn.Return<LockReach, never, Repo> {
  const repo = yield* Repo
  const file = repo.join(repo.root, lockfile)
  const before = yield* lockAt(base).pipe(Effect.orElseSucceed(O.none))
  const present = yield* repo.exists(file).pipe(Effect.orElseSucceed(() => false))
  const after = present ? yield* repo.text(file).pipe(Effect.option) : O.none()
  return lockReach({ before, after })
})

/** Reads the change once and gives the job's profile of it; a part that cannot be read gives the profile that runs. */
const profileOf = Effect.fn("Check.profile.read")(function* (options: {
  readonly job: ProfileJob
  readonly base: string
}): Effect.fn.Return<ChangeProfile, never, Repo> {
  const read = yield* readChange(options.base)
  return profileOfRead(options.job)(read)
})

/**
 * Prints the profile for a job and the two lines a workflow reads.
 *
 * @category programs
 */
export const checkProfile = Effect.fn("Check.profile")(function* (options: {
  readonly job: ProfileJob
  readonly base: string
}): Effect.fn.Return<void, never, Repo> {
  const profile = yield* profileOf(options)
  yield* Console.log(`check:profile ${profile.job}: ${profile.sentence}`)
  yield* Console.log(`documents=${documentsOnly(profile)}`)
  yield* Console.log(`run=${profile.run}`)
})
